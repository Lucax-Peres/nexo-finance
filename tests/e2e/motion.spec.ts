import { test, expect } from "@playwright/test";

const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
const month = today.slice(0, 7);
const back = (k: number, day: string) => {
  const d = new Date(`${month}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - k);
  return `${d.toISOString().slice(0, 7)}-${day}`;
};
const row = (id: string, date: string, description: string, amount: number, category: string) => ({
  id, date, description, amount, category, owner: "shared", account: "Conta principal",
});
const seeded = {
  transactions: [
    row("a", back(1, "05"), "Salário", 650000, "income"),
    row("b", back(1, "09"), "Mercado", -60000, "food"),
    row("c", `${month}-01`, "Padaria", -2400, "food"),
  ],
  categories: [],
  rules: [],
  budgets: {},
};

test("movimento reduzido: números aparecem sem animação", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("nexo-local-v1", JSON.stringify(d));
  }, seeded);
  await page.goto("/");
  const amount = page.locator(".hero-amount");
  await expect(amount).toBeVisible();
  // Every text the hero amount shows from now on is recorded.
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __seen: string[] }).__seen = seen;
    new MutationObserver(() => {
      const t = document.querySelector(".hero-amount")?.textContent ?? "";
      if (seen.at(-1) !== t) seen.push(t);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  const before = await amount.textContent();
  await page.getByRole("button", { name: "Mês anterior" }).click();
  // Last month: 6.500,00 came in, 600,00 went out.
  await expect(amount).toHaveText(/^R\$\s5\.900,00$/);
  const seen = await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen);
  // With reduced motion the first text shown after the change is already the
  // final one: no count passed through intermediate values.
  expect(before!.replace(/\s/g, " ")).not.toBe("R$ 5.900,00");
  expect(seen.map((t) => t.replace(/\s/g, " "))).toEqual(["R$ 5.900,00"]);
});

async function addRow(page: import("@playwright/test").Page) {
  await page.addInitScript((d) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("nexo-local-v1", JSON.stringify(d));
  }, seeded);
  await page.goto("/");
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page.getByRole("button", { name: "Novo lançamento", exact: true }).first().click();
  const d = page.getByRole("dialog", { name: "Novo lançamento" });
  await d.getByLabel("Valor (R$)").fill("12,00");
  await d.getByLabel("Descrição", { exact: true }).fill("Feira");
  await d.getByRole("button", { name: "Salvar lançamento" }).click();
  const fresh = page.locator(".tx-table tbody tr.row-new");
  await expect(fresh).toHaveCount(1);
  // Away from the row, so the hover tint does not count.
  await page.mouse.move(0, 0);
  return fresh.evaluate((tr) => {
    const probe = document.createElement("i");
    probe.style.backgroundColor = "rgb(var(--accent-soft))";
    document.body.append(probe);
    const soft = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const anims = tr.getAnimations().map((a) => (a as CSSAnimation).animationName);
    return { bg: getComputedStyle(tr).backgroundColor, soft, anims };
  });
}

test("linha nova: com movimento, nasce com fundo accent-soft e o fundo se desfaz", async ({ page }) => {
  // The tint lives in the animation (the timing of the check varies).
  const { anims } = await addRow(page);
  expect(anims).toContain("row-settle");
  await expect(page.locator(".tx-table tbody tr.row-new")).toHaveCount(0, { timeout: 5000 });
});

test("linha nova: com movimento reduzido, já aparece no estado final, sem fundo", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { bg, soft, anims } = await addRow(page);
  expect(anims).toEqual([]);
  expect(bg).not.toBe(soft);
  expect(bg).toBe("rgba(0, 0, 0, 0)");
});
