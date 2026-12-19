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
  // Every text the amount and the kpis ever show after the click is recorded.
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __seen: string[] }).__seen = seen;
    new MutationObserver(() => {
      const t = [...document.querySelectorAll(".hero-amount, .kpi-value")]
        .map((e) => e.textContent)
        .join("|");
      if (seen.at(-1) !== t) seen.push(t);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  const before = await amount.textContent();
  await page.getByRole("button", { name: "Mês anterior" }).click();
  await expect(amount).not.toHaveText(before!);
  await page.waitForTimeout(900);
  const seen = await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen);
  const final = seen.at(-1)!;
  // The final value shows up at once: after the month changes, nothing in
  // between is ever rendered (a count would leave several distinct texts).
  expect(seen.filter((t) => t !== final && t !== seen[0]).length).toBe(0);
  expect(final).toContain("R$");
});
