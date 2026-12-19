/**
 * Reference screenshots for the visual redesign.
 *
 * Starts the production build in local mode (no DATABASE_URL) on port 3002,
 * seeds the browser store with demoState(), then photographs every page in
 * both themes and both viewports.
 *
 * Run: npm run build && npm run screens -- <label>
 * Output: work/screens/<label>/<page>-<theme>-<desktop|mobile>.png
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium, type Page } from "@playwright/test";
import { demoState } from "../lib/domain";

const PORT = 3002;
const URL = `http://127.0.0.1:${PORT}`;
const label = process.argv[2] ?? "atual";
const out = `work/screens/${label}`;
const pages = [
  ["overview", "Visão geral"],
  ["transactions", "Transações"],
  ["calendar", "Calendário"],
  ["reports", "Relatórios"],
  ["planning", "Contas e assinaturas"],
  ["budgets", "Orçamento pessoal"],
  ["invest", "Investimentos"],
  ["purchases", "Planos de compra"],
  ["categories", "Categorias e regras"],
  ["workspace", "Ferramentas"],
] as const;
const themes = ["dark", "light"] as const;
const viewports = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
} as const;

async function waitForServer(server: ReturnType<typeof spawn>) {
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) throw new Error("O servidor encerrou ao subir.");
    try {
      if ((await fetch(URL)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("O servidor não respondeu em 60s.");
}

async function open(page: Page, name: string, mobile: boolean) {
  const item = page.getByRole("button", { name, exact: true }).first();
  // On phones the menu is a drawer that sits off-screen until opened.
  const box = await item.boundingBox();
  if (mobile && (!box || box.x < 0 || box.x + box.width > 390)) {
    await page.getByLabel("Abrir menu").click();
    await page.waitForTimeout(500);
  }
  await item.click();
  await page.waitForTimeout(700);
}

async function main() {
  mkdirSync(out, { recursive: true });
  const env = { ...process.env };
  delete env.DATABASE_URL;
  delete env.VERCEL;
  const server = spawn("npm", ["run", "start", "--", "--port", String(PORT)], {
    env,
    stdio: "ignore",
    detached: true,
  });
  const stop = () => {
    try {
      process.kill(-server.pid!, "SIGTERM");
    } catch {}
  };
  process.on("SIGINT", () => {
    stop();
    process.exit(130);
  });
  const state = JSON.stringify(demoState());
  let count = 0;
  try {
    await waitForServer(server);
    const browser = await chromium.launch({ channel: "chrome" });
    try {
      for (const theme of themes)
        for (const [vp, size] of Object.entries(viewports)) {
          const context = await browser.newContext({
            viewport: size,
            reducedMotion: "reduce",
          });
          await context.addInitScript(
            ([s, t]) => {
              localStorage.setItem("nexo-local-v1", s);
              localStorage.setItem("nexo-theme", t);
            },
            [state, theme],
          );
          const page = await context.newPage();
          // demoState() has data up to 2026-10-28: freeze "today" inside that
          // month so the pages show data and the photos are reproducible.
          await page.clock.setFixedTime(new Date("2026-10-29T15:00:00Z"));
          await page.goto(URL);
          await page.waitForTimeout(1200);
          for (const [id, name] of pages) {
            await open(page, name, vp === "mobile");
            await page.screenshot({
              path: `${out}/${id}-${theme}-${vp}.png`,
              fullPage: true,
            });
            count++;
          }
          await context.close();
        }
    } finally {
      await browser.close();
    }
  } finally {
    stop();
  }
  console.log(`${count} fotos em ${out}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
