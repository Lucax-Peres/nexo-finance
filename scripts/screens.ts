/**
 * Reference screenshots for the visual redesign.
 *
 * Starts the production build in local mode (no DATABASE_URL) on port SCREENS_PORT (default 3002),
 * seeds the browser store with demoState(), then photographs every page in
 * both themes and both viewports.
 *
 * Run: npm run build && npm run screens -- <label>
 * Output: work/screens/<label>/<page>-<theme>-<desktop|mobile>.png
 */
import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { chromium, type Page } from "@playwright/test";
import { demoState, type State } from "../lib/domain";
import { emptyPlanning, type Purchase } from "../lib/planning";
import type { MarketData } from "../lib/market";

const PORT = Number(process.env.SCREENS_PORT ?? 3002);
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

/** demoState() plus what it lacks: purchase plans, open bills and income. */
function seededState(): State {
  const state = demoState();
  const purchases: Purchase[] = [
    { id: "p1", name: "Sofá retrátil", price: 420000, priority: "high", wantedBy: 0, saved: 150000, targetDate: "2027-02-15", createdAt: "2026-08-10", notes: "Medir a sala antes." },
    { id: "p2", name: "Viagem de aniversário", price: 880000, priority: "medium", wantedBy: 1, saved: 310000, targetDate: "2027-06-20", createdAt: "2026-09-01" },
    { id: "p3", name: "Fone com cancelamento de ruído", price: 189900, priority: "low", wantedBy: 2, saved: 40000, createdAt: "2026-09-18", link: "https://example.com/fone" },
    { id: "p4", name: "Geladeira inverter", price: 389900, priority: "high", wantedBy: 0, saved: 389900, createdAt: "2026-05-02", bought: { date: "2026-07-14", price: 369900, store: "Casa & Conforto", warrantyUntil: "2027-07-14", installments: 10, installmentsPaid: 3, firstDue: "2026-08-14" } },
    { id: "p5", name: "Aspirador robô", price: 159900, priority: "medium", wantedBy: 0, saved: 159900, createdAt: "2026-03-20", bought: { date: "2026-04-22", price: 139900, store: "Mercado Digital", warrantyUntil: "2027-04-22" } },
  ];
  state.planning = {
    ...emptyPlanning(),
    incomes: [850000, 620000],
    bills: [
      { id: "b1", name: "Condomínio", amount: 69000, day: 30, paidMonths: [], type: "bill", category: "home" },
      { id: "b2", name: "Plano de saúde", amount: 98000, day: 31, paidMonths: [], type: "bill", category: "health" },
      { id: "b3", name: "Streaming de filmes", amount: 3990, day: 30, paidMonths: [], type: "subscription", category: "leisure" },
    ],
    payments: [{ id: "s1", name: "IPVA do carro", amount: 112000, date: "2026-10-30", paid: false }],
    inflows: [{ id: "i1", name: "Venda da bicicleta", amount: 85000, date: "2026-10-31", repeat: "once", received: [] }],
    purchases,
  };
  return state;
}

// Fixed Banco Central readings, so the photos need no network.
const market: MarketData = {
  updatedAt: "2026-10-29T12:00:00.000Z",
  indicators: {
    selicTarget: { value: 14.5, date: "2026-10-28" },
    selic: { value: 14.4, date: "2026-10-28" },
    cdi: { value: 14.4, date: "2026-10-28" },
    ipca: { value: 4.7, date: "2026-09-30" },
    dollar: { value: 5.4213, date: "2026-10-28" },
    euro: { value: 6.2845, date: "2026-10-28" },
    tr: { value: 0.18, date: "2026-10-28" },
  },
};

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
  await page.locator("main h1").first().waitFor({ state: "visible" });
  await page.waitForFunction(
    () => !document.body.innerText.includes("Consultando o Banco Central"),
  );
  await page.waitForTimeout(400);
}

async function main() {
  mkdirSync(out, { recursive: true });
  mkdirSync("work/screens", { recursive: true });
  const env = { ...process.env };
  delete env.DATABASE_URL;
  delete env.VERCEL;
  const log = openSync("work/screens/server.log", "w");
  const server = spawn("npm", ["run", "start", "--", "--port", String(PORT)], {
    env,
    stdio: ["ignore", log, log],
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
  const state = JSON.stringify(seededState());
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
          await context.route("**/api/market", (route) =>
            route.fulfill({ json: market }),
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
    closeSync(log);
  }
  console.log(`${count} fotos em ${out}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
