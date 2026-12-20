import { test, expect, type Page } from "@playwright/test";
import { palette } from "../../lib/palette";

const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
const month = today.slice(0, 7);
const day1 = `${month}-01`;
const row = (id: string, date: string, description: string, amount: number, category: string) => ({
  id, date, description, amount, category, owner: "shared", account: "Conta principal",
});
/** Only this month has entries: more went out than came in. */
const negativeMonth = () => ({
  transactions: [
    row("s1", day1, "Salário", 100000, "income"),
    row("a1", day1, "Aluguel", -120000, "home"),
    row("m1", today, "Mercado", -30000, "food"),
  ],
  categories: [],
  rules: [],
  budgets: {},
});
async function seed(page: Page, data: object) {
  await page.addInitScript((data) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("nexo-local-v1", JSON.stringify(data));
    localStorage.setItem("nexo-local-banner", "off");
  }, data);
}

test("fluxo do mês: mês negativo termina abaixo de zero na cor de despesa", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page, negativeMonth());
  await page.goto("/");
  const flow = page.locator(".overview-flow");
  await expect(flow.getByRole("heading", { name: "Fluxo do mês" })).toBeVisible();
  // Read as a statement: in, each group out, then what was missing.
  await expect(flow.locator("figcaption")).toHaveText(
    /Entrou: R\$\s1\.000,00; Moradia: −R\$\s1\.200,00; Alimentação: −R\$\s300,00; Faltou: −R\$\s500,00/,
  );
  const bars = flow.locator(".recharts-bar-rectangle rect");
  await expect(bars).toHaveCount(4);
  const total = bars.last();
  const theme = (await page.locator("html").getAttribute("data-theme")) === "light" ? "light" : "dark";
  await expect(total).toHaveAttribute("fill", palette[theme].expense);
  // The total bar runs from the result up to the zero line: it ends left of it.
  // Polled: when motion is allowed the bars grow in from the zero line. The
  // total ends at zero and starts a third of the scale to its left (−500 of
  // a scale running from −500 to 1.000).
  // Both read on every try: the chart lays itself out again once its width is known.
  const zero = flow.locator(".recharts-reference-line line");
  await expect
    .poll(async () => {
      const zeroX = Number(await zero.getAttribute("x1"));
      return total.evaluate((r, zero) => {
        const x = Number(r.getAttribute("x")),
          w = Number(r.getAttribute("width"));
        return Math.abs(x + w - zero) < 1 && x < zero - 10;
      }, zeroX);
    })
    .toBe(true);
  await expect(page.locator("body")).not.toContainText("NaN");
  expect(errors).toEqual([]);
});

test("mês vazio: cascata e calendário de calor mostram o estado vazio", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page, negativeMonth());
  await page.goto("/");
  await expect(page.locator(".overview-flow .recharts-surface")).toBeVisible();
  await page.getByRole("button", { name: "Mês anterior" }).click();
  const flow = page.locator(".overview-flow");
  await expect(flow.getByRole("heading", { name: "Nada lançado neste mês" })).toBeVisible();
  await expect(flow.locator(".recharts-surface")).toHaveCount(0);
  await page.getByRole("button", { name: "Relatórios", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Nenhum gasto neste mês" })).toBeVisible();
  await expect(page.locator(".heat-grid")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("NaN");
  expect(errors).toEqual([]);
});

test("mês só com lançamentos por vir: a cascata diz que nada aconteceu ainda", async ({ page }) => {
  const [y, m] = month.split("-").map(Number);
  const next = `${m === 12 ? y + 1 : y}-${String((m % 12) + 1).padStart(2, "0")}`;
  const data = negativeMonth();
  data.transactions.push(row("f1", `${next}-10`, "Aluguel", -120000, "home"));
  await seed(page, data);
  await page.goto("/");
  await expect(page.locator(".overview-flow .recharts-surface")).toBeVisible();
  await page.getByRole("button", { name: "Próximo mês" }).click();
  const flow = page.locator(".overview-flow");
  await expect(flow.getByRole("heading", { name: "Nada aconteceu ainda neste mês" })).toBeVisible();
  await expect(flow.locator(".recharts-surface")).toHaveCount(0);
});

test("retrato do ano: melhor e pior mês vizinhos não se sobrepõem com o ano cheio", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Every month of this year so far, on day 1: January is the best month
  // (+9,3 mil) and February, right next to it, the worst (−1,2 mil); both are
  // closed from March on, and in December the chart has its twelve columns.
  const [y, m] = month.split("-").map(Number);
  const transactions = Array.from({ length: m }, (_, i) => {
    const first = `${y}-${String(i + 1).padStart(2, "0")}-01`;
    return [
      row(`s${i}`, first, "Salário", 1000000, "income"),
      row(`e${i}`, first, "Aluguel", i === 0 ? -66000 : i === 1 ? -1120000 : -400000, "home"),
    ];
  }).flat();
  await seed(page, { transactions, categories: [], rules: [], budgets: {} });
  await page.goto("/");
  await page.getByRole("button", { name: "Relatórios", exact: true }).click();
  const flags = page.locator(".year-flag");
  await expect(flags).toHaveCount(m >= 3 ? 2 : m === 2 ? 1 : 0);
  const boxes = await flags.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    }),
  );
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
      expect(apart, JSON.stringify({ a, b })).toBe(true);
    }
});

test("calendário de calor: tocar num dia abre o Calendário nesse dia", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, negativeMonth());
  await page.goto("/");
  // On the phone Relatórios lives in the side menu.
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await page.getByRole("button", { name: "Relatórios", exact: true }).click();
  const heat = page.locator(".heat-panel");
  await expect(heat.getByRole("heading", { name: "Gastos por dia" })).toBeVisible();
  // The heaviest day is the darkest step; days with nothing are step 0.
  // Day 1 has the rent (and the market too when today is the 1st).
  const amount = today === day1 ? "1\\.500,00" : "1\\.200,00";
  const first = heat.getByRole("button", {
    name: new RegExp(`^.+, 1 de .+: saiu R\\$\\s${amount}\\. Abrir no Calendário$`),
  });
  await expect(first).toHaveAttribute("data-level", "4");
  // Nothing wider than the phone.
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
  await first.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Calendário");
  const long = new Date(`${day1}T12:00:00Z`).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  await expect(page.locator(".cal-day-head h2")).toHaveText(long);
});
