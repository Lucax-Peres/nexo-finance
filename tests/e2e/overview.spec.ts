import { test, expect, type Page } from "@playwright/test";

const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
const month = today.slice(0, 7);
const shift = (k: number, day = "15") => {
  const d = new Date(`${month}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + k);
  return `${d.toISOString().slice(0, 7)}-${day}`;
};
const row = (id: string, date: string, description: string, amount: number, category: string) => ({
  id, date, description, amount, category, owner: "shared", account: "Conta principal",
});
/** A household with history, two bills due now and one later this month. */
const household = () => ({
  transactions: [1, 2, 3].flatMap((k) => [
    row(`s${k}`, shift(-k, "05"), "Salário", 650000, "income"),
    row(`m${k}`, shift(-k, "09"), "Mercado", -60000, "food"),
  ]),
  categories: [],
  rules: [],
  budgets: {},
  planning: {
    incomes: [0, 0],
    goals: [],
    cards: [],
    bills: [],
    inflows: [],
    payments: [
      { id: "p1", name: "Aluguel", amount: 100000, date: today, paid: false },
      { id: "p2", name: "Internet", amount: 9990, date: today, paid: false },
    ],
  },
});
async function seed(page: Page, data: object, extra: Record<string, string> = {}) {
  await page.addInitScript(
    ({ data, extra }) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("nexo-local-v1", JSON.stringify(data));
      for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
    },
    { data, extra },
  );
}

test("visão geral no celular: a resposta na primeira tela e Pagar com desfazer", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  // Signed in there is no local note; the due banner stays, as for the couple.
  await seed(page, household(), { "nexo-local-banner": "off" });
  await page.goto("/");
  const hero = page.locator(".hero");
  await expect(hero.locator(".hero-title")).toContainText(/Deve sobrar|pode faltar|Pode faltar/);
  // The answer, the daily amount and the next bill fit above the bottom bar.
  const fold = 844 - 90;
  for (const part of [
    hero.locator(".hero-amount"),
    hero.getByRole("group", { name: "Dá para gastar hoje" }),
    hero.getByRole("button", { name: "Pagar Aluguel" }),
  ])
    expect((await part.boundingBox())!.y + (await part.boundingBox())!.height).toBeLessThan(fold);
  // The month in numbers is a two-column grid: nothing hidden sideways, no
  // value cut short, and the order on screen is the DOM (and Tab) order.
  const strip = hero.locator(".hero-kpis");
  await expect(strip.locator(".kpi")).toHaveCount(5);
  const kpis = await strip.evaluate((el) => ({
    overflow: el.scrollWidth > el.clientWidth,
    cells: [...el.querySelectorAll<HTMLElement>(".kpi")].map((k) => {
      const r = k.getBoundingClientRect();
      const v = k.querySelector<HTMLElement>(".kpi-value")!;
      return { id: k.className, x: r.x, y: r.y, right: r.right, cut: v.scrollWidth > v.clientWidth };
    }),
  }));
  expect(kpis.overflow).toBe(false);
  for (const c of kpis.cells) {
    expect(c.right).toBeLessThanOrEqual(390);
    expect(c.cut, c.id).toBe(false);
  }
  const reading = [...kpis.cells].sort((a, b) => a.y - b.y || a.x - b.x).map((c) => c.id);
  expect(reading).toEqual(kpis.cells.map((c) => c.id));
  expect(kpis.cells.map((c) => c.id.replace("kpi ", "").split(" ")[0])).toEqual(["in", "out", "balance", "due", "receivable"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // One tap pays and records it; "Desfazer" brings the bill back.
  const out = strip.locator(".kpi.out .kpi-value");
  await expect(out).toHaveText(/^R\$\s?0,00$/);
  await hero.getByRole("button", { name: "Pagar Aluguel" }).click();
  const toast = page.locator(".toast");
  await expect(toast).toContainText("Aluguel: pago e lançado em Transações.");
  await expect(hero.getByRole("button", { name: "Pagar Aluguel" })).toHaveCount(0);
  await expect(out).toHaveText(/1\.000,00/);
  await toast.getByRole("button", { name: "Desfazer" }).click();
  await expect(hero.getByRole("button", { name: "Pagar Aluguel" })).toBeVisible();
  await expect(out).toHaveText(/^R\$\s?0,00$/);
  expect(errors).toEqual([]);
});

test("período ao lado do título: setas e lista com Planejar e Anteriores", async ({ page }) => {
  await seed(page, { ...household(), transactions: [row("old", shift(-2, "10"), "Farmácia", -3000, "health")] });
  await page.goto("/");
  const period = page.getByLabel("Período");
  await expect(period).toHaveValue(month);
  const groups = await period.evaluate((s) => ({
    first: (s as HTMLSelectElement).options[0].value,
    labels: [...s.querySelectorAll("optgroup")].map((g) => g.label),
    before: [...s.querySelectorAll('optgroup[label="Anteriores"] option')].map((o) => (o as HTMLOptionElement).value),
  }));
  expect(groups.first).toBe(month);
  expect(groups.labels).toEqual(["Planejar", "Anteriores"]);
  // Twelve months back, with or without entries.
  expect(groups.before.slice(0, 2)).toEqual([shift(-1).slice(0, 7), shift(-2).slice(0, 7)]);
  expect(groups.before).toHaveLength(12);
  await page.getByRole("button", { name: "Próximo mês" }).click();
  await expect(period).toHaveValue(shift(1).slice(0, 7));
  await page.getByRole("button", { name: "Mês anterior" }).click();
  await page.getByRole("button", { name: "Mês anterior" }).click();
  await expect(period).toHaveValue(shift(-1).slice(0, 7));
  // Same control on the other month pages, next to their title.
  await page.getByRole("button", { name: "Calendário", exact: true }).click();
  await expect(page.locator(".page-title").getByLabel("Período")).toHaveValue(shift(-1).slice(0, 7));
});

test("primeiro uso: três passos, nada de −R$ 0,00 e páginas vazias que explicam", async ({ page }) => {
  await page.goto("/");
  const steps = page.locator(".first-steps");
  await expect(steps.getByRole("heading", { name: "Comece em 3 passos" })).toBeVisible();
  await expect(steps).toContainText("0 de 3");
  // No cards or charts full of zeros before there is something to show.
  await expect(page.locator(".hero, .chart-grid, .forecast-card")).toHaveCount(0);
  await steps.getByLabel("Renda da casa por mês (R$)").fill("8.500,00");
  await steps.getByRole("button", { name: "Salvar renda" }).click();
  await expect(steps).toContainText("1 de 3");
  await expect(page.locator(".hero-title")).toContainText("Deve sobrar");
  await expect(page.getByText(/−R\$\s?0,00/)).toHaveCount(0);

  await page.getByRole("button", { name: "Calendário", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^Nada agendado em / })).toBeVisible();
  await page.getByRole("button", { name: "Contas e assinaturas", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Nenhuma conta fixa ainda" })).toBeVisible();
  await expect(page.locator(".recurring-stats")).toHaveCount(0);
});

test("lançamento adicionado tem Desfazer e Transações resume numa linha", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Novo lançamento", exact: true }).click();
  const d = page.getByRole("dialog", { name: "Novo lançamento" });
  await d.getByLabel("Valor (R$)").fill("30,00");
  await d.getByLabel("Descrição", { exact: true }).fill("Padaria do teste");
  const visibility = d.getByRole("group", { name: "Visibilidade" });
  await expect(visibility.getByRole("radio", { name: "Da casa" })).toBeChecked();
  await expect(visibility.locator("label")).toHaveText(["Da casa", "Só meu"]);
  await d.getByRole("button", { name: "Salvar lançamento" }).click();
  const toast = page.locator(".toast");
  await expect(toast).toContainText("Lançamento adicionado.");

  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await expect(page.locator(".tx-panel .summary-line")).toHaveText(
    /Saiu R\$\s?30,00\s*Entrou R\$\s?0,00\s*Faltou R\$\s?30,00/,
  );
  await expect(page.locator(".tx-stats")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Tudo", exact: true })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Novo lançamento", exact: true }).click();
  await d.getByLabel("Valor (R$)").fill("12,00");
  await d.getByLabel("Descrição", { exact: true }).fill("Engano");
  await d.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(page.getByText("Engano", { exact: true })).toBeVisible();
  await toast.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByText("Engano", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Padaria do teste", { exact: true })).toBeVisible();
});

test("um aviso só no topo quando há vencimento e espaço local", async ({ page }) => {
  await seed(page, household());
  await page.goto("/");
  const banner = page.locator(".due-banner");
  await expect(banner).toHaveCount(1);
  await expect(banner).toContainText("Vencem hoje: Aluguel e mais 1");
  await expect(banner).toContainText("Espaço local");
  await expect(page.locator(".demo-banner")).toHaveCount(0);
  // Dismissing what is due leaves the local note on its own.
  await page.getByRole("button", { name: "Dispensar este aviso" }).click();
  await expect(banner).toHaveCount(0);
  await expect(page.locator(".demo-banner")).toContainText("Espaço local");
});

for (const local of [true, false])
test(`aviso do topo no celular: o × não cobre o texto longo (${local ? "modo local" : "conta"})`, async ({ page }) => {
  const day = (k: number) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + k);
    return d.toISOString().slice(0, 10);
  };
  const pay = (id: string, name: string, date: string) => ({ id, name, amount: 10000, date, paid: false });
  const data = household();
  data.planning.payments = [
    // The longest name first, so it is the one the banner names.
    { ...pay("p1", "Financiamento do apartamento", today), amount: 900000 },
    pay("p2", "Internet", today),
    pay("p3", "Telefone", today),
    pay("p4", "Condomínio do prédio", day(1)),
    pay("p5", "Seguro do carro", day(-3)),
  ];
  await page.setViewportSize({ width: 360, height: 800 });
  {
    await seed(page, data, local ? {} : { "nexo-local-banner": "off" });
    await page.goto("/");
    const banner = page.locator(".due-banner");
    await expect(banner).toContainText("Financiamento do apartamento");
    const hits = await banner.evaluate((b) => {
      const x = b.querySelector(".due-banner-close")!.getBoundingClientRect();
      const meets = (r: DOMRect) =>
        r.right > x.left && r.left < x.right && r.bottom > x.top && r.top < x.bottom;
      const range = document.createRange();
      range.selectNodeContents(b.querySelector(":scope > p:not(.due-banner-local)")!);
      return {
        text: [...range.getClientRects()].some(meets),
        open: meets(b.querySelector(".due-banner-open")!.getBoundingClientRect()),
      };
    });
    expect(hits).toEqual({ text: false, open: false });
    await expect(banner.locator(".due-banner-local")).toHaveCount(local ? 1 : 0);
  }
});

test("aviso do topo: o Tab segue a ordem da esquerda para a direita", async ({ page }) => {
  await seed(page, household());
  await page.goto("/");
  const banner = page.locator(".due-banner");
  await expect(banner).toContainText("Espaço local");
  const names = ["Ver avisos", "Acessar minha conta", "Dispensar este aviso"];
  // Tab from the first link walks the rest in order.
  await banner.getByRole("button", { name: names[0] }).focus();
  for (const name of names.slice(1)) {
    await page.keyboard.press("Tab");
    await expect(banner.getByRole("button", { name })).toBeFocused();
  }
  // On the computer the three sit on one line, left to right in that order.
  const boxes = await Promise.all(
    names.map(async (name) => (await banner.getByRole("button", { name }).boundingBox())!),
  );
  for (let i = 1; i < boxes.length; i++) {
    expect(Math.abs(boxes[i].y + boxes[i].height / 2 - (boxes[0].y + boxes[0].height / 2))).toBeLessThan(4);
    expect(boxes[i].x).toBeGreaterThan(boxes[i - 1].x + boxes[i - 1].width);
  }
});
