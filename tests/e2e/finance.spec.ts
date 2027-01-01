import { test, expect, type Locator } from "@playwright/test";
import ExcelJS from "exceljs";

/** "Tipo" in the entry form: Saiu or Entrou, the rarer ones under "Mais opções". */
async function pickType(form: Locator, type: string) {
  const main = { expense: "Saiu", income: "Entrou" }[type];
  if (main) return form.getByRole("radio", { name: main, exact: true }).check();
  await form.getByRole("button", { name: "Mais opções" }).click();
  await form.locator(`input[name="type"][value="${type}"]`).check();
}
/** "Visibilidade": Da casa or Só meu. */
const pickOwner = (form: Locator, owner: string) =>
  form
    .getByRole("group", { name: "Visibilidade" })
    .getByRole("radio", { name: owner === "me" ? "Só meu" : "Da casa" })
    .check();
test("painel, lançamento, persistência, filtros, orçamento e regra", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByText("Espaço local", { exact: true })).toBeVisible();
  // A new household starts with the first steps, not with cards of zeros.
  await expect(
    page.getByRole("heading", { name: "Comece em 3 passos" }),
  ).toBeVisible();
  await expect(page.getByText("0 de 3")).toBeVisible();
  await page
    .getByRole("button", { name: "Novo lançamento", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Descrição", { exact: true })
    .fill("Compra teste MVP");
  await dialog.getByLabel("Valor (R$)").fill("42,50");
  // Any category, subcategories included, from "Mais categorias".
  await dialog.getByLabel("Mais categorias").selectOption("shopping");
  await expect(
    dialog.getByRole("button", { name: "Compras", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Salvar lançamento" }).click();
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page.getByLabel("Buscar lançamentos").fill("Compra teste MVP");
  await expect(
    page.getByText("Compra teste MVP", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page.getByLabel("Buscar lançamentos").fill("Compra teste MVP");
  await expect(
    page.getByText("Compra teste MVP", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Excluir Compra teste MVP" }).click();
  await expect(page.getByText("Compra teste MVP", { exact: true })).toHaveCount(
    0,
  );
  await page
    .getByRole("button", { name: "Categorias e regras", exact: true })
    .click();
  await page.getByRole("button", { name: "Nova regra", exact: true }).click();
  await page.getByLabel("Se a descrição contém").fill("padaria");
  await page.getByRole("dialog").getByLabel("Categoria").selectOption("food");
  await page.getByRole("button", { name: "Criar regra", exact: true }).click();
  await expect(page.getByText("“padaria”")).toBeVisible();
  expect(errors).toEqual([]);
});
test("central de ajuda pesquisa orientações e abre a funcionalidade", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Ajuda", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Ajuda", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByLabel("Buscar na documentação").fill("importar extrato");
  await expect(
    page.getByRole("heading", { name: "Importar um extrato" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Abrir Importar extrato" }).click();
  await expect(
    page.getByRole("heading", { name: "Importar extrato", exact: true }),
  ).toBeVisible();
});
test("busca rápida mantém o foco enquanto a consulta é digitada", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Busca rápida" }).click();
  const search = page.getByPlaceholder("Buscar páginas e ações");
  await search.click();
  await search.pressSequentially("Ferram");
  await expect(search).toHaveValue("Ferram");
  await expect(search).toBeFocused();
  await expect(
    page.getByRole("option", { name: "Ferramentas" }),
  ).toBeVisible();
});
test("CSV, prévia, deduplicação entre importações e XLSX", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Importar extrato", exact: true })
    .first()
    .click();
  await page
    .getByLabel("Arquivo de extrato")
    .setInputFiles("public/samples/extrato-exemplo.csv");
  await expect(
    page.getByRole("heading", { name: "Revise antes de importar" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirmar 3 lançamentos" }).click();
  await expect(
    page.getByText("3 lançamentos com os filtros atuais"),
  ).toBeVisible();
  const csvDownload = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Exportar 3 lançamentos em CSV" })
    .click();
  expect((await csvDownload).suggestedFilename()).toMatch(/\.csv$/);
  await page.getByLabel("Buscar lançamentos").fill("Uber");
  await expect(
    page.getByRole("button", { name: "Exportar 1 lançamento em CSV" }),
  ).toBeEnabled();
  await expect(
    page.getByText("1 lançamento com os filtros atuais"),
  ).toBeVisible();
  const filteredCsvDownload = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Exportar 1 lançamento em CSV" })
    .click();
  expect((await filteredCsvDownload).suggestedFilename()).toMatch(/\.csv$/);
  await page.getByLabel("Buscar lançamentos").fill("não existe");
  await expect(
    page.getByRole("button", { name: "Exportar 0 lançamentos em CSV" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Importar extrato", exact: true })
    .first()
    .click();
  await page
    .getByLabel("Arquivo de extrato")
    .setInputFiles("public/samples/extrato-exemplo.csv");
  await expect(
    page.getByRole("button", { name: "Confirmar 0 lançamentos" }),
  ).toBeDisabled();
  await expect(page.getByText(/3 duplicatas ignoradas/)).toBeVisible();
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Extrato");
  sheet.addRow(["Data", "Descrição", "Valor", "ID"]);
  sheet.addRow(["23/10/2026", "Teste XLSX", -12.34, "xlsx-001"]);
  const buffer = await book.xlsx.writeBuffer();
  await page.getByLabel("Arquivo de extrato").setInputFiles({
    name: "teste.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(buffer),
  });
  await expect(page.getByText("Teste XLSX", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Confirmar 1 lançamentos" }).click();
  await expect(page.getByText("Teste XLSX", { exact: true })).toBeVisible();
});
test("mobile sem overflow e API privada rejeita acesso anônimo", async ({
  page,
  request,
}) => {
  expect((await request.get("/api/finance")).status()).toBe(401);
  const response = await request.post("/api/finance", {
    headers: { Origin: "https://evil.example" },
    data: { action: "delete", id: "a" },
  });
  expect(response.status()).toBe(403);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Visão geral", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await page.getByRole("button", { name: "Relatórios", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Relatórios", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
});
test("celular: barra inferior navega e cria lançamento; edição em lote só com seleção", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const bar = page.getByRole("navigation", { name: "Atalhos" });
  await bar.getByRole("button", { name: "Novo lançamento" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Descrição", { exact: true }).fill("Padaria");
  await d.getByLabel("Valor (R$)").fill("12,00");
  await d.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(d).toBeHidden();
  const tab = bar.getByRole("button", { name: "Transações", exact: true });
  await tab.click();
  await expect(
    page.getByRole("heading", { name: "Transações", exact: true }),
  ).toBeVisible();
  await expect(tab).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Edição em lote")).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Selecionar Padaria" }).check();
  await expect(page.getByText("Edição em lote")).toBeVisible();
  await page.getByRole("button", { name: "Limpar seleção" }).click();
  await expect(page.getByText("Edição em lote")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
});
test("avisos no dia do vencimento, central no sino e edição de lançamento", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Calendário", exact: true }).click();
  await page.getByRole("button", { name: "Agendar pagamento ou entrada" }).click();
  const form = page.locator(".calendar-form");
  await form.getByLabel("Descrição").fill("Conta de luz");
  await form.getByLabel("Valor (R$)").fill("189,90");
  await form
    .getByLabel("Data")
    .fill(
      new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" }),
    );
  await form.getByRole("button", { name: "Agendar" }).click();
  // The due banner lives on Visão geral only; the bell shows it everywhere.
  await page.getByRole("button", { name: "Visão geral", exact: true }).click();
  await expect(page.getByText(/Vence hoje: Conta de luz/)).toBeVisible();
  await page
    .getByRole("button", { name: "Avisos: 1 conta vence até amanhã" })
    .click();
  const center = page.getByRole("dialog", { name: "Avisos e vencimentos" });
  await expect(center.getByText("Conta de luz")).toBeVisible();
  await expect(center.getByText("vence hoje")).toBeVisible();
  await expect(
    center.getByRole("heading", { name: "Notificações neste aparelho" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Dispensar este aviso" }).click();
  await expect(page.getByText(/Vence hoje: Conta de luz/)).toHaveCount(0);

  await page.keyboard.press("n");
  const d = page.getByRole("dialog", { name: "Novo lançamento" });
  await d.getByLabel("Descrição", { exact: true }).fill("Farmácia");
  await d.getByLabel("Valor (R$)").fill("45,00");
  await d.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(d).toBeHidden();
  await page.keyboard.press("/");
  await expect(page.getByLabel("Buscar lançamentos")).toBeFocused();
  await page.getByRole("button", { name: /^Editar Farmácia/ }).click();
  const e = page.getByRole("dialog", { name: "Editar lançamento" });
  await expect(e.getByLabel("Descrição", { exact: true })).toHaveValue(
    "Farmácia",
  );
  await e.getByLabel("Descrição", { exact: true }).fill("Farmácia do bairro");
  await e.getByLabel("Valor (R$)").fill("52,30");
  await e.getByRole("button", { name: /Salvar alterações/ }).click();
  await expect(e).toBeHidden();
  await expect(
    page.getByText("Farmácia do bairro", { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".tx-table .cell-amount").getByText(/52,30/),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /^Editar Farmácia do bairro/ })
    .click();
  await page
    .getByRole("dialog", { name: "Editar lançamento" })
    .getByRole("button", { name: "Excluir" })
    .click();
  await expect(
    page.getByText("Farmácia do bairro", { exact: true }),
  ).toHaveCount(0);
});
test("saldo do período: gasto novo entra mesmo com filtro; pagar no calendário lança a despesa", async ({
  page,
}) => {
  await page.goto("/");
  const balance = page.locator(".kpi.balance .kpi-value");
  await page
    .getByRole("button", { name: "Novo lançamento", exact: true })
    .click();
  const futureIncome = page.getByRole("dialog");
  await futureIncome
    .getByLabel("Descrição", { exact: true })
    .fill("Renda futura");
  await futureIncome.getByLabel("Valor (R$)").fill("1.000,00");
  await pickType(futureIncome, "income");
  await futureIncome.getByLabel("Data").fill("2099-12-31");
  // A future income is scheduled in the calendar instead of entering the balance.
  await expect(futureIncome.getByRole("status")).toContainText(
    "entrada prevista",
  );
  await futureIncome
    .getByRole("button", { name: "Agendar no calendário" })
    .click();
  await expect(futureIncome).toBeHidden();
  await expect(page.locator(".toast")).toContainText("Calendário");
  // Nothing was recorded yet: no month numbers (the income did not enter them).
  await expect(page.locator(".kpi")).toHaveCount(0);

  await page.getByRole("button", { name: "Só meu", exact: true }).click();
  await page
    .getByRole("button", { name: "Novo lançamento", exact: true })
    .click();
  const d = page.getByRole("dialog");
  // The form follows the active filter, so a personal view adds a personal entry.
  await expect(d.getByRole("radio", { name: "Só meu" })).toBeChecked();
  await d.getByLabel("Descrição", { exact: true }).fill("Lanche");
  await d.getByLabel("Valor (R$)").fill("30,00");
  await d.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(balance).toHaveText(/^−R\$\s?30,00$/);
  await page
    .getByRole("button", { name: "Novo lançamento", exact: true })
    .click();
  await d.getByLabel("Descrição", { exact: true }).fill("Mercado");
  await d.getByLabel("Valor (R$)").fill("70,00");
  await pickOwner(d, "shared");
  await d.getByRole("button", { name: "Salvar lançamento" }).click();
  // A shared entry would be hidden by "Só meu": the view returns to all.
  await expect(balance).toHaveText(/^−R\$\s?100,00$/);
  await expect(
    page.getByRole("button", { name: "Tudo", exact: true }),
  ).toHaveClass(/selected/);

  await page.getByRole("button", { name: "Calendário", exact: true }).click();
  await page.getByRole("button", { name: "Agendar pagamento ou entrada" }).click();
  const form = page.locator(".calendar-form");
  await form.getByLabel("Descrição").fill("Internet");
  await form.getByLabel("Valor (R$)").fill("99,90");
  await form
    .getByLabel("Data")
    .fill(
      new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" }),
    );
  await form.getByRole("button", { name: "Agendar" }).click();
  await page.getByRole("button", { name: "Pagar e lançar" }).click();
  await expect(page.getByText(/Pago e lançado em Transações/)).toBeVisible();
  await page.getByRole("button", { name: "Visão geral", exact: true }).click();
  await expect(balance).toHaveText(/^−R\$\s?199,90$/);
  await page.getByRole("button", { name: "Calendário", exact: true }).click();
  await page.getByRole("button", { name: "Desmarcar" }).click();
  await expect(page.getByText(/Pagamento desmarcado/)).toBeVisible();
  await page.getByRole("button", { name: "Visão geral", exact: true }).click();
  await expect(balance).toHaveText(/^−R\$\s?100,00$/);

  // "Gastos esporádicos" and an outgoing transfer both lower the balance.
  for (const [description, value, type, category] of [
    ["Presente", "40,00", "expense", "sporadic"],
    ["Pix para o pedreiro", "60,00", "transfer_out", "other"],
    // Money moved to another own account stays out of the balance.
    ["Para a poupança", "500,00", "transfer", "other"],
  ]) {
    await page
      .getByRole("button", { name: "Novo lançamento", exact: true })
      .click();
    await d.getByLabel("Descrição", { exact: true }).fill(description);
    await d.getByLabel("Valor (R$)").fill(value);
    await pickType(d, type);
    await d.getByLabel("Mais categorias").selectOption(category);
    await d.getByRole("button", { name: "Salvar lançamento" }).click();
    await expect(d).toBeHidden();
  }
  await expect(balance).toHaveText(/^−R\$\s?200,00$/);
  await expect(
    page.locator(".spend-ring-legend").getByText("Gastos esporádicos"),
  ).toBeVisible();
});
test("modo local: alterna a visibilidade sem novo lançamento", async ({
  page,
}) => {
  await page.goto("/");
  const add = async (description: string, owner: string) => {
    await page
      .getByRole("button", { name: "Novo lançamento", exact: true })
      .click();
    const d = page.getByRole("dialog");
    await expect(d.getByLabel("Data")).toHaveValue(
      new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" }),
    );
    await d.getByLabel("Descrição", { exact: true }).fill(description);
    await d.getByLabel("Valor (R$)").fill("10,00");
    await pickOwner(d, owner);
    await d.getByRole("button", { name: "Salvar lançamento" }).click();
    await expect(d).not.toBeVisible();
  };
  await add("Assinatura teste", "me");
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page
    .getByRole("button", {
      name: "Assinatura teste: só meu. Passar para da casa",
    })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Assinatura teste: da casa. Passar para só meu",
    }),
  ).toBeVisible();
  await expect(page.getByText("Assinatura teste", { exact: true })).toHaveCount(
    1,
  );
  await page.reload();
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Assinatura teste: da casa. Passar para só meu",
    }),
  ).toBeVisible();
});
test("orçamento pessoal: renda, divisão ajustável, gastos por parte e persistência", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page
    .getByRole("button", { name: "Novo lançamento", exact: true })
    .click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Descrição", { exact: true }).fill("Mercado pessoal");
  await d.getByLabel("Valor (R$)").fill("300,00");
  await d.getByLabel("Mais categorias").selectOption("food");
  await pickOwner(d, "me");
  await d.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(d).not.toBeVisible();
  await page
    .getByRole("button", { name: "Orçamento pessoal", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Definir limite" }),
  ).toHaveCount(0);
  await page.getByLabel("Quanto você ganha por mês (R$)").fill("5.000,00");
  const needs = page.locator(".pb-bucket.needs"),
    wants = page.locator(".pb-bucket.wants"),
    savings = page.locator(".pb-bucket.savings");
  await expect(needs).toContainText("R$ 300,00");
  await expect(needs).toContainText("gastos de R$ 2.500,00");
  await expect(wants).toContainText("gastos de R$ 1.500,00");
  await expect(savings).toContainText("sobram · meta de R$ 1.000,00");
  await page.getByLabel("Desejos e estilo de vida (%)").fill("40");
  await expect(page.getByText("Total 110%")).toBeVisible();
  const saveButton = page.getByRole("button", { name: "Salvar orçamento" });
  await expect(saveButton).toBeDisabled();
  await page.getByLabel("Metas e poupança (%)").fill("10");
  await expect(page.getByText("Total 100%")).toBeVisible();
  await expect(wants).toContainText("gastos de R$ 2.000,00");
  await expect(savings).toContainText("sobram · meta de R$ 500,00");
  await page.getByText("O que conta em cada parte").click();
  await page
    .getByLabel("Parte do orçamento para Alimentação")
    .selectOption("wants");
  await expect(wants).toContainText("R$ 300,00");
  await saveButton.click();
  await expect(page.getByText("Orçamento pessoal salvo.")).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Orçamento pessoal", exact: true })
    .click();
  await expect(page.getByLabel("Quanto você ganha por mês (R$)")).toHaveValue(
    "5000,00",
  );
  await expect(page.getByLabel("Desejos e estilo de vida (%)")).toHaveValue(
    "40",
  );
  await expect(wants).toContainText("R$ 300,00");
  await page.getByRole("button", { name: "Usar 50/30/20" }).click();
  await expect(needs).toContainText("gastos de R$ 2.500,00");
  expect(errors).toEqual([]);
});
test("quem pagou, previsão do fim do mês e simuladores de investimento", async ({
  page,
}) => {
  // Fixed indicators: the test must not depend on the Banco Central being up.
  await page.route("**/api/market", (route) =>
    route.fulfill({
      json: {
        updatedAt: "2026-11-12T12:00:00.000Z",
        indicators: {
          selicTarget: { value: 13.75, date: "2026-11-12" },
          selic: { value: 13.65, date: "2026-11-11" },
          cdi: { value: 13.65, date: "2026-11-11" },
          ipca: { value: 4.63, date: "2026-10-01" },
          dollar: { value: 5.6143, date: "2026-11-12" },
          euro: { value: 6.2133, date: "2026-11-12" },
          tr: { value: 0.17, date: "2026-11-11" },
        },
      },
    }),
  );
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  for (const [description, value, payer] of [
    ["Mercado casal", "300,00", "1"],
    ["Luz casal", "100,00", "2"],
  ]) {
    await page
      .getByRole("button", { name: "Novo lançamento", exact: true })
      .click();
    const d = page.getByRole("dialog");
    await d.getByLabel("Descrição", { exact: true }).fill(description);
    await d.getByLabel("Valor (R$)").fill(value);
    await d
      .getByRole("group", { name: "Quem pagou" })
      .locator(`input[value="${payer}"]`)
      .check();
    await d.getByRole("button", { name: "Salvar lançamento" }).click();
    await expect(d).toBeHidden();
  }
  // "Quem pagou" only exists for shared spending.
  await page
    .getByRole("button", { name: "Novo lançamento", exact: true })
    .click();
  const d = page.getByRole("dialog");
  const payerGroup = d.getByRole("group", { name: "Quem pagou" });
  await pickType(d, "income");
  await expect(payerGroup).toHaveCount(0);
  await pickType(d, "expense");
  await pickOwner(d, "me");
  await expect(payerGroup).toHaveCount(0);
  await pickOwner(d, "shared");
  await expect(payerGroup).toBeVisible();
  await page.keyboard.press("Escape");

  // Month-end forecast on the overview.
  const forecast = page.locator(".forecast-card");
  await forecast
    .getByLabel("Quanto a casa espera receber por mês?")
    .fill("5.000,00");
  await forecast.getByRole("button", { name: "Salvar" }).click();
  await expect(forecast.getByText("de R$ 5.000,00 previstos")).toBeVisible();
  await expect(forecast.locator(".forecast-lines")).toContainText("−R$ 400,00");
  await expect(page.locator(".hero-title")).toContainText(
    /Deve sobrar|Pode faltar/,
  );

  // "Acerto do casal" is no longer in the menu.
  await expect(page.getByRole("button", { name: "Acerto do casal", exact: true })).toHaveCount(0);

  // Investments: indicators and the three simulators.
  await page
    .getByRole("button", { name: "Investimentos", exact: true })
    .click();
  await expect(page.locator(".indicator").first()).toContainText("13,75% a.a.");
  await expect(page.locator(".sim-headline")).toContainText(
    "Em 3 anos você terá",
  );
  await page.getByRole("tab", { name: "Comparar aplicações" }).click();
  await expect(page.locator(".sim-ranking li")).toHaveCount(5);
  await page.getByRole("tab", { name: "Quanto guardar por mês" }).click();
  await expect(page.locator(".sim-headline strong")).toContainText("/mês");
  expect(errors).toEqual([]);
});
test("calendário: entrada prevista entra na previsão e, ao receber, vira receita", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Calendário", exact: true }).click();
  const period = page.getByLabel("Período");
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/Cuiaba",
  });
  const nextJune = `${Number(today.slice(0, 4)) + 1}-06`;
  await page.getByRole("button", { name: "Agendar pagamento ou entrada" }).click();
  await period.selectOption(nextJune);
  await expect(page.locator(".calendar-form input[type=date]")).toHaveValue(
    `${nextJune}-01`,
  );
  await period.selectOption(today.slice(0, 7));
  const form = page.locator(".calendar-form");
  await form.getByRole("radio", { name: "Entrada" }).click();
  await form.getByLabel("Descrição").fill("Freela design");
  await form.getByLabel("Valor (R$)").fill("1.500,00");
  await form.getByRole("button", { name: "Agendar entrada" }).click();
  const side = page.locator(".calendar-side");
  await expect(side.getByText("Freela design")).toBeVisible();
  await expect(side.getByText("Entrada prevista · Entra hoje")).toBeVisible();
  await expect(side.locator(".calendar-amount")).toHaveText("+R$ 1.500,00");
  await expect(page.locator(".calendar-summary strong.inflow")).toHaveText(
    "R$ 1.500,00",
  );

  // The forecast counts it as income still to come.
  await page.getByRole("button", { name: "Visão geral", exact: true }).click();
  const forecast = page.locator(".forecast-card");
  const balance = page.locator(".kpi.balance .kpi-value");
  await expect(balance).toHaveText(/^R\$\s?0,00$/);
  await expect(
    forecast.getByText("Freela design", { exact: false }),
  ).toBeVisible();
  await expect(forecast.locator(".forecast-lines")).toContainText(
    "+R$ 1.500,00",
  );

  // Receiving records the income; unmarking removes it again.
  await page.getByRole("button", { name: "Calendário", exact: true }).click();
  await side.getByRole("button", { name: "Receber e lançar" }).click();
  await expect(page.locator(".calendar-page .inline-note")).toContainText(
    "Recebido e lançado",
  );
  await expect(side.getByText("Entrada prevista · Recebido")).toBeVisible();
  await page.getByRole("button", { name: "Visão geral", exact: true }).click();
  await expect(balance).toHaveText(/R\$\s?1\.500,00/);
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page.getByLabel("Buscar lançamentos").fill("Freela design");
  await expect(page.locator(".tx-table .cell-amount")).toContainText(
    "R$ 1.500,00",
  );
  await page.getByRole("button", { name: "Calendário", exact: true }).click();
  await side.getByRole("button", { name: "Desmarcar" }).click();
  await expect(page.locator(".calendar-page .inline-note")).toContainText(
    "Recebimento desmarcado",
  );
});
test("contas e assinaturas: cadastrar, pagar e lançar, editar e remover", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/");
  await page
    .getByRole("button", { name: "Contas e assinaturas", exact: true })
    .click();
  // Only recurring items live here now.
  await expect(page.getByText("Cartões e faturas")).toHaveCount(0);
  await expect(page.getByText("Metas da casa")).toHaveCount(0);
  const add = page.locator(".recurring-add");
  await add.getByRole("button", { name: "Adicionar conta ou assinatura" }).click();
  await add
    .getByRole("group", { name: "Sugestões rápidas" })
    .getByRole("button", { name: "Netflix" })
    .click();
  await expect(add.getByLabel("Nome")).toHaveValue("Netflix");
  await add.getByLabel("Valor por mês (R$)").fill("55,90");
  await add.getByLabel("Dia da cobrança").fill("40");
  await add.getByRole("button", { name: "Adicionar assinatura" }).click();
  await expect(add.getByRole("alert")).toContainText("Informe o dia");
  await add.getByLabel("Dia da cobrança").fill("10");
  await add.getByRole("button", { name: "Adicionar assinatura" }).click();
  const subscriptions = page
    .locator(".recurring-list")
    .filter({ hasText: "Assinaturas" });
  await expect(subscriptions.locator(".recurring-item")).toHaveCount(1);
  await expect(subscriptions).toContainText("Todo dia 10 · Lazer");
  await expect(page.locator(".recurring-stat.main strong")).toHaveText(
    "R$ 55,90",
  );
  // A fixed bill goes to the other list.
  await add.getByRole("radio", { name: "Conta fixa" }).click();
  await add.getByLabel("Nome").fill("Internet fibra");
  await add.getByLabel("Valor por mês (R$)").fill("120,00");
  await add.getByLabel("Dia da cobrança").fill("15");
  await add.getByRole("button", { name: "Adicionar conta" }).click();
  await expect(
    page.locator(".recurring-list").filter({ hasText: "Contas fixas" }),
  ).toContainText("Internet fibra");
  await expect(page.locator(".recurring-stat.main strong")).toHaveText(
    "R$ 175,90",
  );

  // Paying records the expense in its category.
  await subscriptions.getByRole("button", { name: "Pagar e lançar" }).click();
  await expect(subscriptions.locator(".recurring-status")).toHaveText("Paga");
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page.getByLabel("Buscar lançamentos").fill("Netflix");
  await expect(page.locator(".tx-table .cell-amount")).toContainText(
    "R$ 55,90",
  );
  await expect(page.locator(".tx-table .category-pill")).toHaveText(/Lazer/);

  // Edit, then remove.
  await page
    .getByRole("button", { name: "Contas e assinaturas", exact: true })
    .click();
  await subscriptions.getByRole("button", { name: "Editar Netflix" }).click();
  const edit = page.getByRole("form", { name: "Editar Netflix" });
  await edit.getByLabel("Valor (R$)").fill("59,90");
  await edit.getByRole("button", { name: "Salvar" }).click();
  await expect(subscriptions).toContainText("R$ 59,90");
  await subscriptions.getByRole("button", { name: "Editar Netflix" }).click();
  await edit.getByRole("button", { name: "Remover" }).click();
  await expect(subscriptions.locator(".recurring-item")).toHaveCount(0);
  await expect(page.locator(".recurring-stat.main strong")).toHaveText(
    "R$ 120,00",
  );
  expect(errors).toEqual([]);
});
test("transações: filtros por tipo, valor e busca, ordenação e agrupamento por dia", async ({
  page,
}) => {
  await page.goto("/");
  for (const [description, value, type] of [
    ["Mercado grande", "300,00", "expense"],
    ["Salário", "1000,00", "income"],
    ["Pix amigo", "50,00", "transfer_out"],
  ]) {
    await page
      .getByRole("button", { name: "Novo lançamento", exact: true })
      .click();
    const d = page.getByRole("dialog");
    await d.getByLabel("Descrição", { exact: true }).fill(description);
    await d.getByLabel("Valor (R$)").fill(value);
    await pickType(d, type);
    await d.getByRole("button", { name: "Salvar lançamento" }).click();
    await expect(d).toBeHidden();
  }
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  const names = page.locator(
    ".tx-table tbody tr:not(.tx-day) .transaction-name strong",
  );
  // Ordered by date, the list is split by day.
  await expect(page.locator(".tx-day").getByText("Hoje")).toBeVisible();
  await page.getByLabel("Ordenar lançamentos").selectOption("amount-desc");
  await expect(names).toHaveText(["Salário", "Mercado grande", "Pix amigo"]);
  await expect(page.locator(".tx-day")).toHaveCount(0);
  await page.getByRole("button", { name: /^Valor/ }).click();
  await expect(names).toHaveText(["Pix amigo", "Mercado grande", "Salário"]);

  await page.getByRole("button", { name: /^Filtros/ }).click();
  const types = page.getByRole("group", { name: "Tipo de lançamento" });
  await types.getByRole("button", { name: /^Despesas/ }).click();
  await expect(names).toHaveText(["Mercado grande"]);
  await expect(page.getByText("Tipo: Despesas")).toBeVisible();
  await types.getByRole("button", { name: /^Transferências de saída/ }).click();
  await expect(names).toHaveText(["Pix amigo"]);
  await types.getByRole("button", { name: /^Todos/ }).click();
  await page.getByLabel("Valor mínimo").fill("100");
  await expect(names).toHaveText(["Mercado grande", "Salário"]);
  await page.getByLabel("Buscar lançamentos").fill("300");
  await expect(names).toHaveText(["Mercado grande"]);
  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(names).toHaveCount(3);
  await page.getByLabel("Buscar lançamentos").fill("nada parecido");
  await expect(
    page.getByText("Nenhum lançamento com esses filtros"),
  ).toBeVisible();
});
test("tela de acesso: robô reage à senha e ao erro, e o login entra no espaço privado", async ({
  page,
}) => {
  // Its own address for the sign-in limit (5 per minute), shared otherwise by every test's logins.
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.75" });
  await page.goto("/?private=1");
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Entrar com Google" }),
  ).toBeVisible();
  const robot = page.locator(".banker");
  await expect(robot).toHaveClass(/idle/);
  await page.getByLabel("E-mail").fill("test-a@example.test");
  const password = page.getByLabel("Senha", { exact: true });
  await password.fill("senha-errada-123");
  // While the password is hidden the robot covers its eyes; showing it ends that.
  await expect(robot).toHaveClass(/shy/);
  await page.getByRole("button", { name: "Mostrar senha" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await password.focus();
  await expect(robot).not.toHaveClass(/shy/);
  await page.getByRole("button", { name: "Ocultar senha" }).click();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByText("Não foi possível entrar. Confira seu e-mail e senha."),
  ).toBeVisible();
  await expect(robot).toHaveClass(/nope/);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await password.fill("TestOnly-Long-Password-2026");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((url) => !url.searchParams.has("private"));
  await page.goto("/?private=1");
  await expect(page.locator(".avatar-button")).toBeVisible();
  await expect(page.locator(".auth-card")).toHaveCount(0);
});
test("login real, persistência privada, isolamento entre os dois membros e origem", async ({
  page,
  browser,
  request,
}) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.76" });
  await page.goto("/");
  await page.getByRole("button", { name: "Acessar minha conta" }).click();
  await page.getByLabel("E-mail", { exact: true }).fill("test-a@example.test");
  await page
    .getByLabel("Senha", { exact: true })
    .fill("TestOnly-Long-Password-2026");
  await page.getByRole("button", { name: "Entrar com segurança" }).click();
  await expect(
    page.getByText("Espaço privado", { exact: true }).first(),
  ).toBeVisible();
  const add = async (description: string, owner: string) => {
    await page
      .getByRole("button", { name: "Novo lançamento", exact: true })
      .click();
    const d = page.getByRole("dialog");
    await d.getByLabel("Descrição", { exact: true }).fill(description);
    await d.getByLabel("Valor (R$)").fill("25,50");
    await pickOwner(d, owner);
    await d.getByRole("button", { name: "Salvar lançamento" }).click();
    await expect(d).not.toBeVisible();
  };
  // The sidebar's house card opens the house panel with everyone who has access.
  const houseCard = page.locator(".household-card");
  await expect(houseCard).toContainText("Casa de teste");
  await expect(houseCard).toContainText("3 pessoas");
  await houseCard.click();
  const house = page.getByRole("dialog", { name: "Casa de teste" });
  await expect(house.locator(".house-person")).toHaveCount(3);
  await expect(house.getByText("Pessoa Convidada")).toBeVisible();
  await expect(house.getByLabel("Seu nome na casa")).toHaveValue("Pessoa A");
  await expect(house.getByRole("button", { name: "Convidar" })).toHaveCount(0);
  await expect(house.getByRole("button", { name: "Acerto do casal" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(house).toBeHidden();

  await add("Só pessoa A", "me");
  await add("Despesa da casa", "shared");
  const before = await (await page.request.get("/api/finance")).json();
  expect(before.transactions).toHaveLength(2);
  // A typed entry is saved even when identical to an active or a deleted one.
  const descriptions = async () =>
    (await (await page.request.get("/api/finance")).json()).transactions
      .map((t: { description: string }) => t.description)
      .filter((d: string) => d === "Gasto repetido");
  await add("Gasto repetido", "shared");
  await add("Gasto repetido", "shared");
  await expect.poll(descriptions).toHaveLength(2);
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page
    .getByRole("button", { name: "Excluir Gasto repetido" })
    .first()
    .click();
  await expect.poll(descriptions).toHaveLength(1);
  await page.getByRole("button", { name: "Excluir Gasto repetido" }).click();
  await expect.poll(descriptions).toHaveLength(0);
  await add("Gasto repetido", "shared");
  await expect.poll(descriptions).toHaveLength(1);
  await page.getByRole("button", { name: "Excluir Gasto repetido" }).click();
  await expect.poll(descriptions).toHaveLength(0);
  const personal = before.transactions.find(
    (t: { description: string }) => t.description === "Só pessoa A",
  );
  const second = await browser.newContext({
    baseURL: "http://127.0.0.1:3001",
    extraHTTPHeaders: { "x-forwarded-for": "203.0.113.77" },
  });
  const login = await second.request.post("/api/auth/sign-in/email", {
    headers: { Origin: "http://127.0.0.1:3001" },
    data: {
      email: "test-b@example.test",
      password: "TestOnly-Long-Password-2026",
    },
  });
  expect(login.ok()).toBeTruthy();
  const other = await (await second.request.get("/api/finance")).json();
  expect(
    other.transactions.map((t: { description: string }) => t.description),
  ).toEqual(["Despesa da casa"]);
  await second.request.post("/api/finance", {
    headers: { Origin: "http://127.0.0.1:3001" },
    data: { action: "delete", id: personal.id },
  });
  expect(
    (await (await page.request.get("/api/finance")).json()).transactions,
  ).toHaveLength(2);
  const duplicate = await page.request.post("/api/finance", {
    headers: { Origin: "http://127.0.0.1:3001" },
    data: { action: "transactions", transactions: before.transactions },
  });
  expect((await duplicate.json()).inserted).toBe(0);
  expect(
    (
      await page.request.post("/api/finance", {
        headers: { Origin: "https://evil.test" },
        data: { action: "delete", id: personal.id },
      })
    ).status(),
  ).toBe(403);
  const seenByOther = async () =>
    (await (await second.request.get("/api/finance")).json()).transactions.map(
      (t: { description: string }) => t.description,
    );
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  const makeShared = page.getByRole("button", {
    name: "Só pessoa A: só meu. Passar para da casa",
  });
  const makePersonal = page.getByRole("button", {
    name: "Só pessoa A: da casa. Passar para só meu",
  });
  page.once("dialog", (dialog) => dialog.dismiss());
  await makeShared.click();
  await expect(makeShared).toBeEnabled();
  expect(await seenByOther()).toEqual(["Despesa da casa"]);
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toContain("passará a ver");
    return dialog.accept();
  });
  await makeShared.click();
  await expect(makePersonal).toBeVisible();
  expect((await seenByOther()).sort()).toEqual([
    "Despesa da casa",
    "Só pessoa A",
  ]);
  page.once("dialog", (dialog) => dialog.accept());
  await makePersonal.click();
  await expect(makeShared).toBeVisible();
  expect(await seenByOther()).toEqual(["Despesa da casa"]);
  expect(
    (
      await request.post("/api/auth/sign-up/email", {
        headers: { Origin: "http://127.0.0.1:3001" },
        data: {
          email: "third@example.test",
          password: "Long-third-password123",
          name: "Third",
        },
      })
    ).ok(),
  ).toBeFalsy();
  await second.close();
  await page.locator(".avatar-button").click();
  const profile = page.getByRole("dialog", { name: "Seu perfil" });
  await expect(profile.getByText("test-a@example.test")).toBeVisible();
  await profile.getByRole("button", { name: /Sair da conta/ }).click();
  await profile.getByRole("button", { name: "Sair", exact: true }).click();
  await expect(page.getByText("Espaço local", { exact: true })).toBeVisible();
  expect((await page.request.get("/api/finance")).status()).toBe(401);
});

test("membro convidado acessa o app e registra gastos sem atribuir pagador do casal", async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.78" });
  await page.goto("/");
  await page.getByRole("button", { name: "Acessar minha conta" }).click();
  await page.getByLabel("E-mail", { exact: true }).fill("test-c@example.test");
  await page
    .getByLabel("Senha", { exact: true })
    .fill("TestOnly-Long-Password-2026");
  await page.getByRole("button", { name: "Entrar com segurança" }).click();
  await expect(
    page.getByText("Espaço privado", { exact: true }).first(),
  ).toBeVisible();
  await page.locator(".avatar-button").click();
  const profile = page.getByRole("dialog", { name: "Seu perfil" });
  await expect(profile.getByText("Acesso convidado")).toBeVisible();
  await page.keyboard.press("Escape");

  await page
    .getByRole("button", { name: "Novo lançamento", exact: true })
    .click();
  const form = page.getByRole("dialog", { name: "Novo lançamento" });
  await expect(form.getByRole("group", { name: "Quem pagou" })).toHaveCount(0);
  await form
    .getByLabel("Descrição", { exact: true })
    .fill("Despesa do convidado");
  await form.getByLabel("Valor (R$)").fill("23,45");
  await form.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(form).toBeHidden();
  // The balance also counts shared entries left by earlier tests, so check the entry itself.
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page.getByLabel("Buscar lançamentos").fill("Despesa do convidado");
  await expect(page.locator(".tx-table .cell-amount")).toContainText(
    /−R\$\s?23,45/,
  );
});

test("calendário mostra lançamentos do dia e agenda o que tem data futura", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const today = new Date().toLocaleDateString("sv-SE");
  const ahead = new Date(Date.now() + 3 * 86400000).toLocaleDateString("sv-SE");
  const launch = async (description: string, date?: string) => {
    await page
      .getByRole("button", { name: "Novo lançamento", exact: true })
      .click();
    const d = page.getByRole("dialog");
    await d.getByLabel("Descrição", { exact: true }).fill(description);
    await d.getByLabel("Valor (R$)").fill("80,00");
    if (date) await d.getByLabel("Data").fill(date);
    await d
      .getByRole("button", { name: date ? "Agendar no calendário" : "Salvar lançamento" })
      .click();
    await expect(d).toBeHidden();
  };
  await launch("Farmácia de hoje");
  await launch("Conserto agendado", ahead);
  await page.getByRole("button", { name: "Calendário", exact: true }).click();
  if (ahead.slice(0, 7) !== today.slice(0, 7))
    await page.getByLabel("Período").selectOption(ahead.slice(0, 7));
  const day = Number(ahead.slice(8));
  await page
    .locator(".calendar-grid .calendar-day")
    .nth(day - 1)
    .click();
  const side = page.locator(".calendar-side");
  await expect(side.getByText("Conserto agendado")).toBeVisible();
  await expect(side.getByText("Pagamento agendado · A vencer")).toBeVisible();
  if (ahead.slice(0, 7) !== today.slice(0, 7))
    await page.getByLabel("Período").selectOption(today.slice(0, 7));
  await page
    .locator(".calendar-grid .calendar-day")
    .nth(Number(today.slice(8)) - 1)
    .click();
  await expect(side.locator(".calendar-launched-day")).toContainText(
    "Farmácia de hoje",
  );
  expect(errors).toEqual([]);
});

test("planos de compra: planejar, guardar, comprar e ver nos bens da casa", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Planos de compra", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Planos de compra");
  const add = async (name: string, price: string, priority = "medium") => {
    await page.getByRole("button", { name: "Novo plano" }).click();
    const form = page.getByRole("dialog", { name: "Novo plano de compra" });
    await form.getByLabel("O que vocês querem comprar").fill(name);
    await form.getByLabel("Preço estimado (R$)").fill(price);
    await form.getByLabel("Prioridade").selectOption(priority);
    await form.getByRole("button", { name: "Adicionar aos planos" }).click();
    // The sheet closes once the plan is saved.
    await expect(form).toBeHidden();
  };
  await add("Air fryer", "600,00", "high");
  const card = page.locator(".purchase-card", { hasText: "Air fryer" });
  await expect(card).toBeVisible();
  // Saving towards the plan is the main button; "Comprado" comes second.
  await expect(card.getByRole("button", { name: "Guardar" })).toHaveClass(/btn-primary/);
  await expect(card.getByRole("button", { name: "Comprado" })).toHaveClass(/btn-outline/);
  // Big totals keep every digit on a phone: the value shrinks or wraps, never "R$ 3.89…".
  await add("Carro", "123.456,78");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const value of await page.locator(".purchases-stat strong").all()) {
    const fits = await value.evaluate(
      (el) => el.scrollWidth <= el.clientWidth + 1 && getComputedStyle(el).textOverflow !== "ellipsis",
    );
    expect(fits, await value.innerText()).toBe(true);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await card.getByRole("button", { name: "Guardar" }).click();
  await card.getByLabel("Valor (R$)").fill("150,00");
  await card.locator("form").getByRole("button", { name: "Guardar" }).click();
  await expect(card).toContainText("R$ 150,00 de R$ 600,00 guardados (25%)");
  await card.getByRole("button", { name: "Comprado" }).click();
  await card.getByLabel("Valor pago (R$)").fill("580,00");
  // By default a plan does not become spending: the switch starts off.
  await expect(card.getByRole("switch", { name: /Lançar como gasto em Transações/ })).not.toBeChecked();
  await card.getByRole("button", { name: "Confirmar compra" }).click();
  const good = page.locator(".purchase-good", { hasText: "Air fryer" });
  await expect(good).toContainText("R$ 580,00");
  await expect(good).toContainText("Garantia até");
  await expect(good).toContainText("Não conta como gasto");

  // The car, in 10 parts with 2 already paid: controlled here, month by month.
  await page.getByRole("tab", { name: /^Planos/ }).click();
  const car = page.locator(".purchase-card", { hasText: "Carro" });
  await car.getByRole("button", { name: "Comprado" }).click();
  await car.getByLabel("Valor pago (R$)").fill("10.000,00");
  await car.getByRole("combobox", { name: "Parcelas", exact: true }).selectOption("10");
  await car.getByLabel("Parcelas já pagas").fill("2");
  await car.getByRole("button", { name: "Confirmar compra" }).click();
  const carGood = page.locator(".purchase-good", { hasText: "Carro" });
  await expect(carGood.locator(".purchase-parts")).toContainText("10x de R$ 1.000,00");
  await expect(carGood.locator(".purchase-parts")).toContainText("2 de 10 pagas");
  await carGood.getByRole("button", { name: "Paguei a parcela 3" }).click();
  await expect(carGood.locator(".purchase-parts")).toContainText("3 de 10 pagas");
  await expect(carGood.locator(".purchase-parts")).toContainText("falta R$ 7.000,00");
  await expect(page.locator(".purchases-stat", { hasText: "Falta pagar" })).toContainText("R$ 7.000,00");

  // What the goods cost and the plans still in line, at the top.
  const spent = page.locator(".purchases-stat", { hasText: "Já gasto em bens" });
  await expect(spent).toContainText("R$ 10.580,00");
  await expect(spent).toContainText("2 itens · R$ 7.000,00 ainda em parcelas");
  await expect(page.locator(".purchases-stat", { hasText: "Orçamento dos planos" })).toContainText(
    "Nada planejado ainda",
  );
  await expect(page.locator(".purchases-stat", { hasText: "Já pago" })).toHaveCount(0);

  // A good already at home goes straight to the goods, not to the spending.
  await page.getByRole("button", { name: "Adicionar bem" }).click();
  const sheet = page.getByRole("dialog", { name: "Adicionar bem" });
  await sheet.getByLabel("O que é").fill("Sofá antigo");
  await expect(sheet.getByRole("switch")).toHaveCount(0);
  await sheet.getByLabel("Valor pago (R$)").fill("0");
  await sheet.getByRole("button", { name: "Adicionar aos bens" }).click();
  await expect(sheet.getByRole("alert")).toHaveText("Informe o valor pago.");
  await sheet.getByLabel("Valor pago (R$)").fill("2.000,00");
  await sheet.getByRole("button", { name: "Adicionar aos bens" }).click();
  await expect(sheet).toBeHidden();
  const sofa = page.locator(".purchase-good", { hasText: "Sofá antigo" });
  await expect(sofa).toContainText("R$ 2.000,00");
  await expect(sofa).toContainText("Não conta como gasto");
  await expect(spent).toContainText("R$ 12.580,00");
  await expect(spent).toContainText("3 itens");

  // Neither purchase went to Transações.
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page.getByLabel("Buscar lançamentos").fill("Air fryer");
  await expect(page.locator(".tx-table .cell-amount")).toHaveCount(0);
  await page.getByLabel("Buscar lançamentos").fill("Sofá antigo");
  await expect(page.locator(".tx-table .cell-amount")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("compra antiga lançada sai dos gastos e do Calendário pelo botão, guardando as parcelas", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (dialog) => dialog.accept());
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
  const month = (by: number) => {
    const d = new Date(`${today.slice(0, 7)}-10T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + by);
    return d.toISOString().slice(0, 10);
  };
  // Bought before the choice existed: 3 card parts recorded in Transações.
  await page.addInitScript(
    (dates) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      const part = (i: number) => ({
        id: `esc-${i}`, date: dates[i], description: `Escrivaninha (${i + 1}/3)`, amount: -40000,
        category: "other", owner: "shared", account: "Conta principal", kind: "expense",
        externalId: `purchase:esc:${i}`,
      });
      localStorage.setItem(
        "nexo-local-v1",
        JSON.stringify({
          transactions: [part(0), part(1), part(2)],
          categories: [],
          rules: [],
          budgets: {},
          planning: {
            incomes: [0, 0], goals: [], payments: [], bills: [], inflows: [], cards: [],
            purchases: [{
              id: "esc", name: "Escrivaninha", price: 120000, priority: "medium", saved: 0,
              createdAt: dates[0], bought: { date: dates[0], price: 120000 },
            }],
          },
        }),
      );
    },
    [month(-1), month(0), month(1)],
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Planos de compra", exact: true }).click();
  await page.getByRole("tab", { name: /^Bens da casa/ }).click();
  const good = page.locator(".purchase-good", { hasText: "Escrivaninha" });
  await expect(good).toContainText("Lançado em Transações");
  await good.getByRole("button", { name: "Tirar dos gastos" }).click();
  await expect(good).toContainText("Não conta como gasto");
  await expect(good.locator(".purchase-parts")).toContainText("3x de R$ 400,00");
  await expect(good.getByRole("button", { name: "Tirar dos gastos" })).toHaveCount(0);
  await page.getByRole("button", { name: "Calendário", exact: true }).first().click();
  await page.getByLabel("Período").selectOption(month(1).slice(0, 7));
  await expect(page.locator(".calendar-page")).not.toContainText("Escrivaninha");
  expect(errors).toEqual([]);
});

test("compras antigas que ficaram em Transações saem dos gastos pelo aviso", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (dialog) => dialog.accept());
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
  await page.addInitScript((date) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    const row = (id: string, description: string, amount: number, extra = {}) => ({
      id, date, description, amount, category: "other", owner: "shared", account: "Conta principal", kind: "expense", ...extra,
    });
    localStorage.setItem(
      "nexo-local-v1",
      JSON.stringify({
        transactions: [
          row("o1", "Escrivaninha", -96300, { externalId: "purchase:gone-1:a" }),
          row("o2", "Mesa", -30000, { externalId: "purchase:gone-2:b" }),
          row("m", "Mercado", -5000),
        ],
        categories: [],
        rules: [],
        budgets: {},
        planning: {
          incomes: [0, 0], goals: [], payments: [], bills: [], inflows: [], cards: [],
          purchases: [{ id: "p", name: "Escrivaninha", price: 96300, priority: "medium", saved: 0, createdAt: date }],
        },
      }),
    );
  }, today);
  await page.goto("/");
  await page.getByRole("button", { name: "Planos de compra", exact: true }).click();
  const note = page.locator(".purchases-orphans");
  await expect(note).toContainText("2 compras antigas ainda contam como gasto");
  await expect(note).toContainText("Escrivaninha (R$ 963,00)");
  await note.getByRole("button", { name: "Tirar dos gastos" }).click();
  await expect(note).toHaveCount(0);
  await page.getByRole("button", { name: "Calendário", exact: true }).first().click();
  await expect(page.locator(".calendar-page")).toContainText("Mercado");
  await expect(page.locator(".calendar-page")).not.toContainText("Escrivaninha");
  expect(errors).toEqual([]);
});

test("celular: frequentes preenchem o lançamento, lançar de novo e modo discreto esconde valores", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const bar = page.getByRole("navigation", { name: "Atalhos" });
  const add = async (description: string, value: string) => {
    await bar.getByRole("button", { name: "Novo lançamento" }).click();
    const d = page.getByRole("dialog", { name: "Novo lançamento" });
    await d.getByLabel("Valor (R$)").fill(value);
    await d.getByLabel("Descrição", { exact: true }).fill(description);
    await d.getByRole("button", { name: "Salvar lançamento" }).click();
    await expect(d).toBeHidden();
  };
  await add("Padoca Frequente", "12,00");
  await add("Padoca Frequente", "13,50");

  // The usual entry is a shortcut: one tap fills value, description and category.
  await bar.getByRole("button", { name: "Novo lançamento" }).click();
  const d = page.getByRole("dialog", { name: "Novo lançamento" });
  await d.getByRole("button", { name: /Padoca Frequente/ }).click();
  await expect(d.getByLabel("Valor (R$)")).toHaveValue("13,50");
  await expect(d.getByLabel("Descrição", { exact: true })).toHaveValue("Padoca Frequente");
  await d.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(d).toBeHidden();
  // Typing a description that a rule knows picks its category.
  await bar.getByRole("button", { name: "Novo lançamento" }).click();
  await d.getByLabel("Descrição", { exact: true }).fill("Uber para casa");
  await expect(d.locator('input[name="category"]')).toHaveValue("transport");
  await expect(
    d.getByRole("button", { name: "Transporte", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");

  // A saved entry can be launched again today.
  await bar.getByRole("button", { name: "Transações", exact: true }).click();
  await page.getByLabel("Buscar lançamentos").fill("Padoca Frequente");
  await page.getByRole("button", { name: /^Editar Padoca Frequente/ }).first().click();
  const e = page.getByRole("dialog", { name: "Editar lançamento" });
  await e.getByRole("button", { name: "Lançar de novo hoje" }).click();
  await expect(d.getByLabel("Descrição", { exact: true })).toHaveValue("Padoca Frequente");
  await page.keyboard.press("Escape");

  // Discreet mode: no amount on screen, then back.
  await page.getByRole("button", { name: "Esconder valores" }).click();
  await expect(page.getByText("R$ •••").first()).toBeVisible();
  await expect(page.getByText(/R\$\s?13,50/)).toHaveCount(0);
  await page.getByRole("button", { name: "Mostrar valores" }).click();
  await expect(page.getByText(/R\$\s?13,50/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("previstos: data futura conta em A pagar, move para o calendário e 'Ainda não paguei'", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (dialog) => dialog.accept());
  const ahead = new Date(Date.now() + 3 * 86400000).toLocaleDateString("sv-SE", {
    timeZone: "America/Cuiaba",
  });
  // An entry launched before the calendar existed: dated ahead, never paid.
  await page.addInitScript((date) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(
      "nexo-local-v1",
      JSON.stringify({
        transactions: [
          { id: "prev-1", date, description: "Aluguel previsto", amount: -150000, category: "home", owner: "shared", account: "Conta principal", kind: "expense" },
        ],
        categories: [],
        rules: [],
        budgets: {},
      }),
    );
  }, ahead);
  await page.goto("/");
  await page.getByRole("button", { name: "Calendário", exact: true }).first().click();
  await page.getByLabel("Período").selectOption(ahead.slice(0, 7));
  const summary = page.locator(".calendar-summary");
  // A launch dated ahead has not gone out yet: no "Saiu" for the month.
  await expect(page.locator(".cal-summary-line")).toHaveCount(0);
  await expect(summary.locator(".cal-stat.due strong")).toHaveText(/1\.500,00/);
  const banner = page.locator(".cal-planned");
  await expect(banner).toContainText("1 lançamento com data futura ainda não foi pago");
  await banner.getByRole("button", { name: "Mover para A pagar" }).click();
  await expect(page.locator(".calendar-page .inline-note")).toContainText("Movido para A pagar");
  await expect(banner).toHaveCount(0);
  await expect(summary.locator(".cal-stat.due strong")).toHaveText(/1\.500,00/);
  await expect(page.locator(".calendar-month-list")).toContainText("Aluguel previsto");

  // A bill of today not paid yet goes to the calendar too.
  await page.getByRole("button", { name: "Visão geral", exact: true }).first().click();
  await page.getByRole("button", { name: "Novo lançamento", exact: true }).first().click();
  const d = page.getByRole("dialog", { name: "Novo lançamento" });
  await d.getByLabel("Valor (R$)").fill("45,00");
  await d.getByLabel("Descrição", { exact: true }).fill("Conta de água");
  await d.getByText("Ainda não paguei").click();
  await d.getByRole("button", { name: "Salvar em A pagar" }).click();
  await expect(d).toBeHidden();
  await expect(page.getByText(/Anotado em A pagar no Calendário/)).toBeVisible();
  expect(errors).toEqual([]);
});
test("visualização: comparação, linha do mês, toque no gráfico, filtro salvo, subcategoria, etiquetas e mapa", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (dialog) => dialog.accept());
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
  const back = (k: number) => {
    const d = new Date(`${today.slice(0, 7)}-15T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - k);
    // Day 1: the comparison stops at the same day of the month as today.
    return `${d.toISOString().slice(0, 7)}-01`;
  };
  await page.addInitScript(
    ({ today, months }) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      const row = (id: string, date: string, description: string, amount: number, extra = {}) => ({
        id, date, description, amount, category: "food", owner: "shared", account: "Conta principal", ...extra,
      });
      localStorage.setItem(
        "nexo-local-v1",
        JSON.stringify({
          transactions: [
            ...months.map((m: string, i: number) => row(`old-${i}`, m, "Mercado antigo", -20000)),
            row("trip", months[0], "Pousada", -90000, { category: "leisure", tags: ["viagem"], note: "2 diárias" }),
            row("now", today, "Mercado do mês", -40000),
          ],
          categories: [],
          rules: [],
          budgets: {},
        }),
      );
    },
    { today, months: [back(1), back(2), back(3)] },
  );
  await page.goto("/");

  await expect(page.locator(".timeline svg")).toBeVisible();

  // Tapping a category of the ring opens its entries.
  await page
    .locator(".spend-ring-legend")
    .getByRole("button", { name: /^Alimentação/ })
    .click();
  await expect(page.locator(".filter-chips")).toContainText("Categoria: Alimentação");
  await expect(page.locator(".tx-table")).toContainText("Mercado do mês");

  // Saving the filters keeps them on top of Transações.
  await page.getByRole("button", { name: "Salvar filtro" }).click();
  await page.getByLabel("Nome do filtro").fill("Mercado");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  const saved = page.locator(".saved-filters");
  await expect(saved.getByRole("button", { name: "Mercado", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await saved.getByRole("button", { name: "Mercado", exact: true }).click();
  await expect(page.locator(".filter-chips")).toContainText("Categoria: Alimentação");

  // A subcategory inside Alimentação.
  await page.getByRole("button", { name: "Categorias e regras", exact: true }).first().click();
  await page.getByRole("button", { name: "Nova categoria" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome da categoria").fill("Delivery");
  await dialog.getByLabel("Fica dentro de").selectOption({ label: "Alimentação" });
  await dialog.getByRole("button", { name: "Criar categoria" }).click();
  await expect(page.locator(".category-list .subcategory")).toContainText("Delivery");

  // A new entry with tags shows them in the list.
  await page.getByRole("button", { name: "Transações", exact: true }).first().click();
  await page.getByRole("button", { name: "Novo lançamento", exact: true }).first().click();
  const entry = page.getByRole("dialog", { name: "Novo lançamento" });
  await entry.getByLabel("Valor (R$)").fill("120,00");
  await entry.getByLabel("Descrição", { exact: true }).fill("iFood sexta");
  await entry.getByLabel("Mais categorias").selectOption({ label: "Alimentação › Delivery" });
  await entry.getByText("Etiquetas e observação").click();
  await entry.locator("input[name=tags]").fill("Praia, #viagem");
  await entry.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(entry).toBeHidden();
  await expect(page.locator(".tx-table")).toContainText("#praia");

  // Relatórios: the tag adds up across months; the year portrait is there.
  await page.getByRole("button", { name: "Relatórios", exact: true }).first().click();
  const tags = page.locator(".tag-panel");
  await expect(tags).toContainText("#viagem");
  await tags.getByRole("button", { name: /#viagem/ }).click();
  await expect(tags).toContainText("Pousada");
  await expect(tags).toContainText("iFood sexta");
  await expect(page.locator(".year-panel")).toContainText(`Retrato de ${today.slice(0, 4)}`);
  // Next to the usual: food (400 + the 120 of Delivery, its subcategory)
  // against 200 on average in the three months before.
  const compare = page.locator(".compare-panel");
  await expect(compare).toContainText("Alimentação");
  await expect(compare).toContainText("160% acima");

  // Calendar: the days with spending are tinted.
  await page.getByRole("button", { name: "Calendário", exact: true }).first().click();
  await expect(page.locator(".calendar-day.heat").first()).toBeVisible();
  expect(errors).toEqual([]);
});
test("calendário: arrastar muda a data, desfazer volta, e conta mensal muda só no mês", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
  const shift = (k: number) => {
    const d = new Date(`${today.slice(0, 7)}-15T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + k);
    return d.toISOString().slice(0, 7);
  };
  const next = shift(1),
    after = shift(2),
    mm = next.slice(5, 7);
  await page.addInitScript((next) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(
      "nexo-local-v1",
      JSON.stringify({
        transactions: [],
        categories: [],
        rules: [],
        budgets: {},
        planning: {
          incomes: [0, 0],
          goals: [],
          cards: [],
          bills: [{ id: "b1", name: "Internet", amount: 9990, day: 12, paidMonths: [] }],
          payments: [{ id: "p1", name: "Aluguel", amount: 100000, date: `${next}-10`, paid: false }],
          inflows: [],
        },
      }),
    );
  }, next);
  // The whole month on screen: a test drag does not scroll the page (a person's
  // does), and a month of 5 weeks has taller rows that push day 15 down.
  await page.setViewportSize({ width: 1280, height: 1100 });
  await page.goto("/");
  await page.getByRole("button", { name: "Calendário", exact: true }).first().click();
  await page.getByLabel("Período").selectOption(next);
  // While the month slides in, the page is a picture: wait before dragging.
  await page.waitForFunction(() => !document.documentElement.dataset.monthStep);
  await page.waitForTimeout(400);
  const days = page.locator(".calendar-grid .calendar-day");
  const note = page.locator(".calendar-page .inline-note");

  // Drag "Aluguel" from day 10 to day 15.
  await days.nth(9).locator(".calendar-chip", { hasText: "Aluguel" }).dragTo(days.nth(14));
  await expect(note).toContainText(`Aluguel agora em 15/${mm}.`);
  await expect(days.nth(14)).toContainText("Aluguel");
  await expect(days.nth(9)).not.toContainText("Aluguel");
  const agenda = page.locator(".calendar-month-list");
  await expect(agenda.locator(".cal-agenda-day", { hasText: "Aluguel" }).locator(".cal-date strong")).toHaveText("15");

  // Undo puts it back.
  await note.getByRole("button", { name: "Desfazer" }).click();
  await expect(note).toContainText(`Aluguel agora em 10/${mm}.`);
  await expect(days.nth(9)).toContainText("Aluguel");

  // A monthly bill moves only in this month, from the "⋯" menu.
  await days.nth(11).click();
  const side = page.locator(".calendar-side");
  await side.getByLabel("Mais ações: Internet").click();
  await side.getByRole("button", { name: "Mudar data" }).click();
  const sheet = page.getByRole("dialog", { name: "Mudar data" });
  await expect(sheet).toContainText("Item mensal");
  await sheet.locator("input[type=date]").fill(`${next}-20`);
  await sheet.getByRole("button", { name: "Mover" }).click();
  await expect(note).toContainText(`Internet agora em 20/${mm}.`);
  await expect(days.nth(19)).toContainText("Internet");
  await page.getByLabel("Período").selectOption(after);
  await expect(agenda.locator(".cal-agenda-day", { hasText: "Internet" }).locator(".cal-date strong")).toHaveText("12");

  // Visão geral shows the same "A pagar no mês" as the Calendário.
  await page.getByRole("button", { name: "Visão geral", exact: true }).first().click();
  await page.getByLabel("Período").selectOption(next);
  const toPay = page.locator(".kpi", { hasText: "A pagar no mês" });
  await expect(toPay.locator(".kpi-value")).toHaveText(/1\.099,90/);
  await toPay.getByRole("button", { name: "A pagar no mês: ver no Calendário" }).click();
  await expect(page.locator(".calendar-summary .cal-stat.due strong")).toHaveText(/1\.099,90/);
  expect(errors).toEqual([]);
});
test("tema claro e escuro: botão no topo, escolha guardada no aparelho e sem piscar ao abrir", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Usar tema claro" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  // The page background follows the theme (a light colour).
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const [r, g, b] = bg.match(/\d+/g)!.map(Number);
  expect(r + g + b).toBeGreaterThan(650);
  // Reopening keeps the choice, already set before the app loads.
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  expect(
    await page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute("content")),
  ).toBe("#f4f6f9");
  await page.getByRole("button", { name: "Usar tema escuro" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  // "Automático" follows the system.
  await page.evaluate(() => localStorage.setItem("nexo-theme", "system"));
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  expect(errors).toEqual([]);
});
test("previsão: salário do histórico, sem contar o aluguel duas vezes, premissas e quanto dá por dia", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
  const month = today.slice(0, 7);
  const back = (k: number, day: string) => {
    const d = new Date(`${month}-15T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - k);
    return `${d.toISOString().slice(0, 7)}-${day}`;
  };
  await page.addInitScript(
    ({ month, months }) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      const row = (id: string, date: string, description: string, amount: number, category: string) => ({
        id, date, description, amount, category, owner: "shared", account: "Conta principal",
      });
      localStorage.setItem(
        "nexo-local-v1",
        JSON.stringify({
          transactions: [
            ...months.flatMap(([salary, rent, m1, m2]: string[], i: number) => [
              row(`sal${i}`, salary, "Salário", 650000, "income"),
              // Rent paid by hand before; this month it is in the calendar.
              row(`rent${i}`, rent, "Aluguel", -200000, "home"),
              row(`m1-${i}`, m1, "Mercado", -40000, "food"),
              row(`m2-${i}`, m2, "Mercado", -30000, "food"),
            ]),
            row("today", `${month}-01`, "Padaria", -2000, "food"),
          ],
          categories: [],
          rules: [],
          budgets: {},
          planning: {
            incomes: [0, 0],
            goals: [],
            bills: [],
            cards: [],
            payments: [{ id: "rent", name: "Aluguel", amount: 200000, date: `${month}-28`, paid: false }],
            // A one-off income in the calendar must not hide the usual salary.
            inflows: [{ id: "free", name: "Freela", amount: 30000, date: `${month}-27`, repeat: "once", received: [] }],
          },
        }),
      );
    },
    {
      month,
      months: [1, 2, 3].map((k) => [back(k, "28"), back(k, "10"), back(k, "04"), back(k, "18")]),
    },
  );
  await page.goto("/");
  const forecast = page.locator(".forecast-card");
  const salary = forecast.getByRole("switch", { name: /Salário/ });
  await expect(salary).toBeChecked();
  await expect(forecast.locator(".forecast-assumptions")).toContainText("Entra todo dia 28");
  // Salary and Freela still to come; no question about the monthly income.
  const pending = forecast.locator(".forecast-lines > div").nth(1);
  await expect(pending.locator("dd")).toHaveText("+R$ 6.800,00");
  await expect(forecast.getByLabel("Quanto a casa espera receber por mês?")).toHaveCount(0);
  // The rent counts once: the calendar's, not as a detected bill nor in the daily pace.
  await expect(forecast.getByRole("switch", { name: /Aluguel/ })).toHaveCount(0);
  await expect(forecast.locator(".forecast-lines")).toContainText("Aluguel");
  await expect(forecast.locator(".forecast-lines")).toContainText("sem as contas");
  // The answer leads the overview; the card below shows how it is made.
  const hero = page.locator(".hero");
  await expect(hero.locator(".hero-title")).toContainText("Deve sobrar");
  await expect(hero.getByRole("group", { name: "Dá para gastar hoje" })).toBeVisible();
  await expect(forecast.locator(".forecast-total")).toContainText("Deve sobrar");
  await expect(forecast.locator(".timeline-end")).toContainText("Fim do mês");

  // Switching the salary off takes it out, and the choice stays.
  await forecast.locator("label.assumption", { hasText: "Salário" }).click();
  await expect(salary).not.toBeChecked();
  await expect(pending.locator("dd")).toHaveText("+R$ 300,00");
  await expect(hero.locator(".hero-title")).toContainText(/Atenção: pode faltar|Pode faltar/);
  await page.reload();
  await expect(forecast.getByRole("switch", { name: /Salário/ })).not.toBeChecked();
  await forecast.locator("label.assumption", { hasText: "Salário" }).click();
  await expect(forecast.getByRole("switch", { name: /Salário/ })).toBeChecked();

  // The month still running is marked in the six-month chart.
  await expect(page.locator(".evolution")).toContainText("até hoje");

  // Year portrait: pointing at a month shows its values; a click opens it.
  await page.getByRole("button", { name: "Relatórios", exact: true }).first().click();
  const current = page.locator(".year-month.current");
  await current.hover();
  await expect(page.locator(".year-readout")).toContainText("até hoje");
  await expect(page.locator(".year-readout")).toContainText("Saiu R$ 20,00");
  await current.click();
  await expect(page.locator(".forecast-card")).toBeVisible();
  expect(errors).toEqual([]);
});
test("retrato do ano no celular: o primeiro toque mostra os valores, o segundo abre o mês", async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:3001",
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
  await page.addInitScript((today) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(
      "nexo-local-v1",
      JSON.stringify({
        transactions: [
          { id: "a", date: today, description: "Mercado", amount: -4500, category: "food", owner: "shared", account: "Conta principal" },
        ],
        categories: [],
        rules: [],
        budgets: {},
      }),
    );
  }, today);
  await page.goto("/");
  await page.getByRole("button", { name: "Abrir menu" }).tap();
  await page.locator(".sidebar").getByRole("button", { name: "Relatórios", exact: true }).tap();
  const current = page.locator(".year-month.current");
  await current.tap();
  await expect(page.locator(".year-readout")).toContainText("Saiu R$ 45,00");
  await expect(page.locator(".year-panel")).toBeVisible();
  await current.tap();
  await expect(page.locator(".forecast-card")).toBeVisible();
  await context.close();
});

test("avisos: o toque abre o dia no Calendário e “Marcar como paga” confirma e lança a despesa", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
  // Another day of this month, so the calendar visibly moves to it.
  const other = `${today.slice(0, 7)}-${today.slice(8) === "01" ? "02" : "01"}`;
  const longDate = (date: string) =>
    new Date(`${date}T12:00:00Z`).toLocaleDateString("pt-BR", {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
  await page.addInitScript((day) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(
      "nexo-local-v1",
      JSON.stringify({
        transactions: [],
        categories: [],
        rules: [],
        budgets: {},
        planning: {
          incomes: [0, 0],
          goals: [],
          cards: [],
          payments: [],
          inflows: [],
          bills: [{ id: "b1", name: "Internet", amount: 12990, day, paidMonths: [], type: "bill" }],
        },
      }),
    );
  }, Number(today.slice(8)));
  // Without action buttons (iPhone), tapping the notification opens its day.
  await page.goto(`/?calendario=${other}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Calendário");
  await expect(page.locator(".cal-day-head h2")).toHaveText(longDate(other));
  await expect(page).not.toHaveURL(/calendario=/);
  // "Marcar como paga" opens the app asking to confirm that very bill.
  await page.goto(`/?pagar=bill&item=b1&dia=${today}`);
  const confirm = page.getByRole("dialog", { name: "Marcar como paga?" });
  await expect(confirm).toContainText("Internet");
  await expect(confirm).toContainText(/R\$\s129,90/);
  await expect(page).not.toHaveURL(/pagar=/);
  await confirm.getByRole("button", { name: "Marcar como paga" }).click();
  await expect(confirm).toBeHidden();
  await expect(page.locator(".toast")).toContainText("Internet marcada como paga");
  await expect(page.locator(".cal-day-head h2")).toHaveText(longDate(today));
  await expect(page.locator(".calendar-side")).toContainText("Pago");
  // Recorded once, as when paying from the calendar; a second tap only says so.
  await page.goto(`/?pagar=bill&item=b1&dia=${today}`);
  await expect(page.locator(".toast")).toContainText("já está marcada como paga");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page.getByLabel("Buscar lançamentos").fill("Internet");
  await expect(page.locator(".tx-table .cell-amount")).toHaveCount(1);
  // Something no longer there (or someone else's personal item) is not found.
  await page.goto(`/?pagar=payment&item=nao-existe&dia=${today}&pessoal=1`);
  await expect(page.locator(".toast")).toContainText("não está mais no calendário");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("retrospectiva: “Seu mês” nos primeiros dias, seis cartões com toque e teclas, e Relatórios", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const month = new Date()
    .toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" })
    .slice(0, 7);
  const before = (k: number) => {
    const d = new Date(`${month}-15T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - k);
    return d.toISOString().slice(0, 7);
  };
  const names = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const last = before(1),
    older = before(2),
    lastName = names[Number(last.slice(5)) - 1],
    olderName = names[Number(older.slice(5)) - 1];
  // Day 3 of this month: the month that ended is offered on the overview.
  await page.clock.setFixedTime(new Date(`${month}-03T12:00:00-04:00`));
  await page.addInitScript(
    ({ last, older }) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      const row = (id: string, date: string, description: string, amount: number, category: string) => ({
        id, date, description, amount, category, owner: "shared", account: "Conta principal",
      });
      localStorage.setItem(
        "nexo-local-v1",
        JSON.stringify({
          transactions: [
            row("o1", `${older}-05`, "Salário", 500000, "income"),
            row("o2", `${older}-06`, "Aluguel", -100000, "home"),
            row("o3", `${older}-10`, "Mercado", -80000, "food"),
            row("o4", `${older}-20`, "Cinema", -10000, "leisure"),
            row("l1", `${last}-05`, "Salário", 600000, "income"),
            row("l2", `${last}-06`, "Aluguel", -100000, "home"),
            row("l3", `${last}-10`, "Mercado", -60000, "food"),
            row("l4", `${last}-20`, "Show", -40000, "leisure"),
          ],
          categories: [],
          rules: [],
          budgets: {},
          planning: {
            incomes: [0, 0],
            goals: [{ id: "g1", name: "Viagem", target: 800000, saved: 600000, deadline: "2030-01-01" }],
            bills: [],
            cards: [],
            payments: [],
          },
        }),
      );
    },
    { last, older },
  );
  await page.goto("/");
  const card = page.locator(".recap-card");
  await expect(card.getByRole("heading")).toHaveText(`Seu ${lastName}`);
  await card.getByRole("button", { name: "Ver retrospectiva" }).click();
  const story = page.getByRole("dialog", { name: `Retrospectiva de ${lastName}` });
  const live = story.locator("[aria-live]");
  await expect(live).toHaveText(`Cartão 1 de 6: Seu ${lastName}`);
  // A tap on the right side moves on; on the left, it goes back.
  const box = (await story.locator(".recap-slide").boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height / 2);
  await expect(live).toHaveText("Cartão 2 de 6: Entrou, saiu e sobrou");
  await expect(story).toContainText(/Entrou\s*R\$\s6\.000,00/);
  await expect(story).toContainText(/Saiu\s*R\$\s2\.000,00/);
  await expect(story).toContainText(/Sobrou\s*R\$\s4\.000,00/);
  await page.mouse.click(box.x + box.width * 0.1, box.y + box.height / 2);
  await expect(live).toHaveText(`Cartão 1 de 6: Seu ${lastName}`);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(live).toHaveText("Cartão 3 de 6: Maior gasto");
  await expect(story).toContainText("Aluguel");
  await expect(story).toContainText(/R\$\s1\.000,00/);
  await story.getByRole("button", { name: "Próximo cartão" }).click();
  await expect(story).toContainText(/Mais subiu\s*Lazer\s*\+R\$\s300,00 \(\+300%\)/);
  await expect(story).toContainText(/Mais caiu\s*Alimentação\s*−R\$\s200,00 \(−25%\)/);
  await story.getByRole("button", { name: "Próximo cartão" }).click();
  await expect(story).toContainText("75%");
  await expect(story).toContainText(/Viagem\s*Meta · faltam R\$\s2\.000,00/);
  await story.getByRole("button", { name: "Próximo cartão" }).click();
  await expect(story).toContainText(/fechou no azul/);
  // Shared as text through the phone's share sheet (or as an image).
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        (window as unknown as { shared: ShareData }).shared = data;
      },
    });
  });
  await story.getByRole("button", { name: "Compartilhar texto" }).click();
  const shared = await page.evaluate(
    () => (window as unknown as { shared: ShareData }).shared.text,
  );
  expect(shared).toContain(`Meu ${lastName} no Oika`);
  expect(shared).toContain("Sobrou R$");
  await story.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(story).toBeHidden();
  // Dismissed, the card stays away for this month on this device.
  await card.getByRole("button", { name: `Dispensar a retrospectiva de ${lastName}` }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  // The overview is back (its numbers show) and the card does not return.
  await expect(page.locator(".kpi").first()).toBeVisible();
  await expect(page.locator(".recap-card")).toHaveCount(0);
  // Relatórios opens the story of any past month, without motion when asked.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Relatórios", exact: true }).click();
  const launcher = page.locator(".recap-launcher");
  await launcher.getByLabel("Mês").selectOption(older);
  await launcher.getByRole("button", { name: "Ver retrospectiva" }).click();
  const olderStory = page.getByRole("dialog", { name: `Retrospectiva de ${olderName}` });
  await expect(olderStory).toBeVisible();
  expect(
    await olderStory
      .locator(".recap-slide > *")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe("none");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("o que o outro aparelho lança aparece aqui: ao voltar para a janela e a cada minuto", async ({
  page,
  browser,
}) => {
  const origin = { Origin: "http://127.0.0.1:3001" };
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.91" });
  await page.clock.install();
  expect(
    (
      await page.request.post("/api/auth/sign-in/email", {
        headers: origin,
        data: { email: "test-a@example.test", password: "TestOnly-Long-Password-2026" },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/?private=1");
  await expect(page.locator(".avatar-button")).toBeVisible();
  const other = await browser.newContext({
    baseURL: "http://127.0.0.1:3001",
    extraHTTPHeaders: { "x-forwarded-for": "203.0.113.92", ...origin },
  });
  expect(
    (
      await other.request.post("/api/auth/sign-in/email", {
        data: { email: "test-b@example.test", password: "TestOnly-Long-Password-2026" },
      })
    ).ok(),
  ).toBeTruthy();
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
  const add = async (description: string) => {
    const res = await other.request.post("/api/finance", {
      data: {
        action: "transactions",
        transactions: [
          { id: description, date: today, description, amount: -1234, category: "other", owner: "shared", account: "Conta principal", externalId: `outro-aparelho:${description}` },
        ],
      },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  };
  // Back to the window (another app, another tab): the other phone's entry shows.
  await add("Lançado no outro celular");
  await expect(page.getByText("Lançado no outro celular").first()).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("Lançado no outro celular").first()).toBeVisible();
  // Left open on the screen: it catches up within a minute.
  await add("Lançado com a tela parada");
  await page.clock.runFor(61_000);
  await expect(page.getByText("Lançado com a tela parada").first()).toBeVisible();
  // Clean up for the other tests.
  const state = await (await other.request.get("/api/finance")).json();
  for (const t of state.transactions.filter((t: { externalId?: string }) => t.externalId?.startsWith("outro-aparelho:")))
    await other.request.post("/api/finance", { data: { action: "delete", id: t.id } });
  await other.close();
});

test("salvar de novo depois de perder a resposta não duplica; o erro aparece à vista; igual a um existente é avisado", async ({
  page,
}) => {
  const origin = { Origin: "http://127.0.0.1:3001" };
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.93" });
  await page.setViewportSize({ width: 390, height: 664 });
  expect(
    (
      await page.request.post("/api/auth/sign-in/email", {
        headers: origin,
        data: { email: "test-a@example.test", password: "TestOnly-Long-Password-2026" },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/?private=1");
  await expect(page.locator(".avatar-button")).toBeVisible();
  const saved = async (description: string) =>
    (await (await page.request.get("/api/finance")).json()).transactions.filter(
      (t: { description: string }) => t.description === description,
    );
  const open = async (description: string, value: string) => {
    await page.getByRole("button", { name: "Novo lançamento", exact: true }).first().click();
    const d = page.getByRole("dialog", { name: "Novo lançamento" });
    await d.getByLabel("Valor (R$)").fill(value);
    await d.getByLabel("Descrição", { exact: true }).fill(description);
    return d;
  };

  // The server saves, but the answer never reaches the phone.
  let lose = true;
  await page.route("**/api/finance", async (route) => {
    if (route.request().method() !== "POST" || !lose) return route.continue();
    lose = false;
    await route.fetch();
    await route.abort("connectionreset");
  });
  const d = await open("Panela de pressão", "189,90");
  await d.getByRole("button", { name: "Salvar lançamento" }).click();
  // The failure is on screen, next to where the person is looking.
  await expect(d.getByRole("alert")).toBeInViewport();
  expect(await saved("Panela de pressão")).toHaveLength(1);
  // Trying again in the same window keeps one entry.
  await d.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(d).toBeHidden();
  expect(await saved("Panela de pressão")).toHaveLength(1);
  await expect(page.getByText("Panela de pressão").first()).toBeVisible();

  // The same purchase again, in a new window: it says so next to the button.
  const again = await open("panela de pressão", "189,90");
  await expect(again.getByRole("status")).toContainText("Já existe “Panela de pressão” de R$ 189,90");
  // Seen together with the button that saves.
  await again.getByRole("button", { name: "Salvar lançamento" }).scrollIntoViewIfNeeded();
  await expect(again.getByRole("status")).toBeInViewport();
  // Saving on purpose records a second one.
  await again.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(again).toBeHidden();
  expect(
    (await (await page.request.get("/api/finance")).json()).transactions.filter(
      (t: { description: string }) => t.description.toLowerCase() === "panela de pressão",
    ),
  ).toHaveLength(2);

  // Clean up for the other tests.
  const state = await (await page.request.get("/api/finance")).json();
  for (const t of state.transactions.filter((t: { description: string }) => t.description.toLowerCase() === "panela de pressão"))
    await page.request.post("/api/finance", { headers: origin, data: { action: "delete", id: t.id } });
});
