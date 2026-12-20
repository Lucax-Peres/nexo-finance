import { test, expect, type Page } from "@playwright/test";

/**
 * Framing check: on every page, with and without data, on a computer and a
 * phone, no text may touch the edge of the card (panel, chip, badge) it sits
 * in, nor spill out of it. Measures the real text boxes in the browser.
 */
const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
const month = today.slice(0, 7);
const back = (k: number, day: string) => {
  const d = new Date(`${month}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - k);
  return `${d.toISOString().slice(0, 7)}-${day}`;
};
const row = (id: string, date: string, description: string, amount: number, category: string, extra = {}) => ({
  id, date, description, amount, category, owner: "shared", account: "Conta principal", ...extra,
});
const seeded = {
  transactions: [
    ...[1, 2, 3].flatMap((k) => [
      row(`s${k}`, back(k, "05"), "Salário", 650000, "income"),
      row(`m${k}`, back(k, "09"), "Mercado", -60000, "food"),
    ]),
    row("p", `${month}-01`, "Padaria", -2400, "food", { tags: ["festa"], note: "pão" }),
  ],
  categories: [],
  rules: [{ id: "r", keyword: "uber", category: "transport" }],
  budgets: {},
  planning: {
    incomes: [0, 0],
    goals: [],
    cards: [],
    bills: [{ id: "b1", name: "Internet", amount: 12990, day: 10, paidMonths: [], type: "bill" }],
    payments: [{ id: "p1", name: "Aluguel", amount: 100000, date: `${month}-20`, paid: false }],
    inflows: [],
  },
};
const empty = { transactions: [], categories: [], rules: [], budgets: {} };
const pages = [
  "Visão geral", "Transações", "Calendário", "Relatórios", "Contas e assinaturas",
  "Orçamento pessoal", "Investimentos", "Planos de compra",
  "Categorias e regras", "Ferramentas", "Configurações",
];

async function framingProblems(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    const isFrame = (el: Element) => {
      const cs = getComputedStyle(el);
      const border = ["Top", "Right", "Bottom", "Left"].some(
        (s) =>
          parseFloat(cs.getPropertyValue(`border-${s.toLowerCase()}-width`)) > 0 &&
          cs.getPropertyValue(`border-${s.toLowerCase()}-style`) !== "none",
      );
      const fill = cs.backgroundColor !== "rgba(0, 0, 0, 0)" || cs.backgroundImage !== "none";
      return (
        (border || fill) &&
        parseFloat(cs.borderTopLeftRadius) >= 8 &&
        !["BUTTON", "INPUT", "SELECT", "TEXTAREA", "LABEL", "A"].includes(el.tagName)
      );
    };
    const main = document.querySelector("main")!;
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const text = node.textContent?.trim();
      const el = node.parentElement;
      if (!text || !el) continue;
      if (el.closest("[aria-hidden=true], .sr-only, svg, table, .sim-tabs")) continue;
      if (el.closest("details:not([open])") && !el.closest("summary")) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      let frame: Element | null = isFrame(el) ? el : el.parentElement;
      while (frame && frame !== main && !isFrame(frame)) frame = frame.parentElement;
      if (!frame || frame === main) continue;
      // Text wholly cut off by an ancestor that clips its overflow is not
      // painted (the agenda's type on a hidden second line), so it touches nothing.
      let clipped = false;
      for (let a: Element | null = el; a && a !== frame && !clipped; a = a.parentElement) {
        const acs = getComputedStyle(a);
        if (acs.overflowX === "visible" && acs.overflowY === "visible") continue;
        const c = a.getBoundingClientRect();
        clipped = r.bottom <= c.top || r.top >= c.bottom || r.right <= c.left || r.left >= c.right;
      }
      if (clipped) continue;
      const f = frame.getBoundingClientRect();
      const min = f.height < 48 ? 2 : 10;
      const gaps = [r.left - f.left, f.right - r.right, r.top - f.top, f.bottom - r.bottom];
      if (gaps.some((g) => g < min - 0.5))
        out.push(`"${text.slice(0, 40)}" em .${String(frame.className).split(" ")[0]} (${gaps.map(Math.round).join("/")})`);
    }
    return [...new Set(out)];
  });
}

for (const [label, data] of [["vazio", empty], ["com dados", seeded]] as const)
  for (const [device, viewport] of [
    ["computador", { width: 1440, height: 900 }],
    ["celular", { width: 390, height: 844 }],
  ] as const)
    test(`enquadramento: nada encosta na borda (${device}, ${label})`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await seed(page, data);
      await page.goto("/");
      const problems: string[] = [];
      for (const name of pages) {
        if (device === "celular") await page.getByRole("button", { name: "Abrir menu" }).click();
        const sidebar = page.locator(".sidebar");
        await (name === "Configurações"
          ? sidebar.getByRole("button", { name: "Configurações" })
          : sidebar.getByRole("button", { name, exact: true })
        ).click();
        await page.waitForTimeout(350);
        for (const p of await framingProblems(page)) problems.push(`${name}: ${p}`);
      }
      expect(problems).toEqual([]);
    });

/** Opens a page from the menu on the phone (the menu slides in first). */
async function openOnPhone(page: Page, name: string) {
  await page.getByRole("button", { name: "Abrir menu" }).click();
  const sidebar = page.locator(".sidebar");
  await (name === "Configurações"
    ? sidebar.getByRole("button", { name: "Configurações" })
    : sidebar.getByRole("button", { name, exact: true })
  ).click();
  await page.waitForTimeout(350);
}

async function seed(page: Page, data: object) {
  await page.addInitScript((d) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("nexo-local-v1", JSON.stringify(d));
  }, data);
}

test("390px: nenhuma página rola na horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, seeded);
  await page.goto("/");
  const wide: string[] = [];
  for (const name of pages) {
    await openOnPhone(page, name);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    if (width > 390) wide.push(`${name}: ${width}px`);
  }
  expect(wide).toEqual([]);
});

test.describe("toque", () => {
  test.use({ hasTouch: true });
  test("390px: deslizar troca o mês na Visão geral", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, seeded);
    await page.goto("/");
    const period = page.getByLabel("Período").first();
    await expect(period).toHaveValue(month);
    // A real finger: down on the month's result, a quick drag to the right, up.
    const box = (await page.locator(".hero-amount").boundingBox())!;
    const y = box.y + box.height / 2;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: x === undefined ? [] : [{ x, y }],
      });
    await touch("touchStart", 40);
    for (const x of [120, 200, 300]) await touch("touchMove", x);
    await touch("touchEnd");
    await expect(period).toHaveValue(back(1, "01").slice(0, 7));
  });
});

test("Visão geral: a ordem na tela é a ordem do DOM (e do Tab)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Entrance motion moves blocks by a few pixels; measure them at rest.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seed(page, seeded);
  await page.goto("/");
  await expect(page.locator(".overview-grid > .hero")).toBeVisible();
  await expect(page.locator(".chart-grid > .spending")).toBeVisible();
  const boxes = (selector: string) =>
    page.locator(selector).evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          name: String(el.className).split(" ").slice(0, 2).join("."),
          top: Math.round(r.top),
          left: Math.round(r.left),
        };
      }),
    );
  // Each top-level section starts no higher than the one before it in the DOM.
  const sections = await boxes(".overview-grid > *");
  expect(sections.length).toBeGreaterThan(3);
  const outOfOrder = sections.filter((s, i) => i > 0 && s.top < sections[i - 1].top);
  expect(outOfOrder, JSON.stringify(sections)).toEqual([]);
  // Inside the chart row, reading order: a panel either starts lower than the
  // one before it, or on the same line and further right.
  const charts = await boxes(".chart-grid > *");
  expect(charts.length).toBe(2);
  const chartsOutOfOrder = charts.filter((c, i) => {
    if (i === 0) return false;
    const prev = charts[i - 1];
    const sameLine = Math.abs(c.top - prev.top) <= 1;
    return sameLine ? c.left <= prev.left : c.top < prev.top;
  });
  expect(chartsOutOfOrder, JSON.stringify(charts)).toEqual([]);
});

test("Calendário: o dia e a agenda acompanham a rolagem; no celular o dia vem logo embaixo do mapa", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seed(page, seeded);
  await page.goto("/");
  await page.locator(".sidebar").getByRole("button", { name: "Calendário", exact: true }).click();
  // Computer: the day and the month's agenda in the right column, which stays
  // under the top bar (64px + 16px) while the grid scrolls.
  const aside = page.locator(".cal-aside");
  await expect(aside.locator(".calendar-side")).toBeVisible();
  await expect(aside.locator(".calendar-month-list")).toBeVisible();
  await page.mouse.move(400, 600);
  await page.mouse.wheel(0, 2000);
  await expect.poll(async () => Math.round((await aside.boundingBox())!.y)).toBe(80);
  await expect(aside.locator(".calendar-side")).toBeInViewport();

  // Phone: the small map, then the day, then the agenda by week.
  await page.setViewportSize({ width: 390, height: 844 });
  const bottom = async (selector: string) => {
    const b = (await page.locator(selector).boundingBox())!;
    return b.y + b.height;
  };
  const top = async (selector: string) => (await page.locator(selector).boundingBox())!.y;
  expect(await top(".calendar-side")).toBeGreaterThan(await bottom(".cal-heat"));
  expect(await top(".calendar-weeks")).toBeGreaterThan(await bottom(".calendar-side"));
});
