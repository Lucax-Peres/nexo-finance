import { test, expect } from "@playwright/test";
import ExcelJS from "exceljs";
test("painel, lançamento, persistência, filtros, orçamento e regra", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByText("Espaço local", { exact: true })).toBeVisible();
  await expect(
    page.getByText("R$ 0,00", { exact: true }).first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Nova transação", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Descrição", { exact: true })
    .fill("Compra teste MVP");
  await dialog.getByLabel("Valor (R$)").fill("42,50");
  await dialog
    .getByLabel("Categoria", { exact: true })
    .selectOption("shopping");
  await dialog.getByRole("button", { name: "Salvar transação" }).click();
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page.getByLabel("Buscar transações").fill("Compra teste MVP");
  await expect(
    page.getByText("Compra teste MVP", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page.getByLabel("Buscar transações").fill("Compra teste MVP");
  await expect(
    page.getByText("Compra teste MVP", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Excluir Compra teste MVP" }).click();
  await expect(page.getByText("Compra teste MVP", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Orçamentos", exact: true }).click();
  await page
    .getByRole("button", { name: "Definir limite", exact: true })
    .click();
  await page.getByRole("dialog").getByLabel("Categoria").selectOption("food");
  await page.getByLabel("Limite mensal (R$)").fill("2200,00");
  await page.getByRole("button", { name: "Salvar limite" }).click();
  await expect(page.getByText("de R$ 2.200,00")).toBeVisible();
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
    page.getByRole("heading", { name: /Uma visão clara/ }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await page.getByRole("button", { name: "Insights", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Seus números têm algo a dizer." }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
});
test("modo local: alterna a visibilidade sem novo lançamento", async ({
  page,
}) => {
  await page.goto("/");
  const add = async (description: string, owner: string) => {
    await page
      .getByRole("button", { name: "Nova transação", exact: true })
      .click();
    const d = page.getByRole("dialog");
    await expect(d.getByLabel("Data")).toHaveValue(
      new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" }),
    );
    await d.getByLabel("Descrição", { exact: true }).fill(description);
    await d.getByLabel("Valor (R$)").fill("10,00");
    await d.getByLabel("Visibilidade").selectOption(owner);
    await d.getByRole("button", { name: "Salvar transação" }).click();
    await expect(d).not.toBeVisible();
  };
  await add("Assinatura teste", "me");
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page
    .getByRole("button", {
      name: "Assinatura teste: pessoal. Tornar compartilhado",
    })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Assinatura teste: compartilhado. Tornar pessoal",
    }),
  ).toBeVisible();
  await expect(page.getByText("Assinatura teste", { exact: true })).toHaveCount(
    1,
  );
  await page.reload();
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Assinatura teste: compartilhado. Tornar pessoal",
    }),
  ).toBeVisible();
});
test("modo local: zera os orçamentos só depois de confirmar", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Orçamentos", exact: true }).click();
  const reset = page.getByRole("button", { name: "Zerar orçamentos" });
  await expect(reset).toHaveCount(0);
  await page
    .getByRole("button", { name: "Definir limite", exact: true })
    .click();
  await page.getByRole("dialog").getByLabel("Categoria").selectOption("food");
  await page.getByLabel("Limite mensal (R$)").fill("2200,00");
  await page.getByRole("button", { name: "Salvar limite" }).click();
  await expect(page.getByText("de R$ 2.200,00")).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await reset.click();
  await expect(page.getByText("de R$ 2.200,00")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await reset.click();
  await expect(page.getByText("de R$ 2.200,00")).toHaveCount(0);
  await expect(reset).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Orçamentos", exact: true }).click();
  await expect(page.getByText("de R$ 2.200,00")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Definir limite", exact: true })
    .click();
  await page.getByRole("dialog").getByLabel("Categoria").selectOption("food");
  await page.getByLabel("Limite mensal (R$)").fill("100,00");
  await page.getByRole("button", { name: "Salvar limite" }).click();
  await expect(page.getByText("de R$ 100,00")).toBeVisible();
});
test("calendário: agenda, marca como pago, persiste e remove pagamento futuro", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Calendário", exact: true }).click();
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/Cuiaba",
  });
  const form = page.locator(".calendar-form");
  await expect(form.getByLabel("Data")).toHaveValue(today);
  await form.getByLabel("Descrição").fill("IPVA teste");
  await form.getByLabel("Valor (R$)").fill("850,00");
  await form.getByLabel("Data").fill(`${today.slice(0, 7)}-28`);
  await form.getByRole("button", { name: "Agendar" }).click();
  await expect(page.locator(".inline-note")).toContainText(
    "Pagamento agendado",
  );
  const day = page.getByRole("button", { name: /^28 de .*1 pagamento/ });
  await expect(day).toHaveAttribute("aria-pressed", "true");
  const entry = () =>
    page.locator(".calendar-side .calendar-entry", { hasText: "IPVA teste" });
  await expect(entry()).toContainText("R$ 850,00");
  await expect(page.locator(".calendar-month-list")).toContainText(
    "IPVA teste",
  );
  await entry().getByRole("button", { name: "Marcar como pago" }).click();
  await expect(entry()).toContainText("Pago");
  await page.reload();
  await page.getByRole("button", { name: "Calendário", exact: true }).click();
  await page.getByRole("button", { name: /^28 de .*1 pagamento/ }).click();
  await expect(entry()).toContainText("Pago");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Remover IPVA teste" }).click();
  await expect(entry()).toHaveCount(1);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Remover IPVA teste" }).click();
  await expect(page.locator(".calendar-side")).toContainText(
    "Nenhum pagamento neste dia.",
  );
  expect(errors).toEqual([]);
});
test("login real, persistência privada, isolamento entre os dois membros e origem", async ({
  page,
  browser,
  request,
}) => {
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
      .getByRole("button", { name: "Nova transação", exact: true })
      .click();
    const d = page.getByRole("dialog");
    await d.getByLabel("Descrição", { exact: true }).fill(description);
    await d.getByLabel("Valor (R$)").fill("25,50");
    await d.getByLabel("Visibilidade").selectOption(owner);
    await d.getByRole("button", { name: "Salvar transação" }).click();
    await expect(d).not.toBeVisible();
  };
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
  const second = await browser.newContext({ baseURL: "http://127.0.0.1:3001" });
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
    name: "Só pessoa A: pessoal. Tornar compartilhado",
  });
  const makePersonal = page.getByRole("button", {
    name: "Só pessoa A: compartilhado. Tornar pessoal",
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
  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await expect(page.getByText("Espaço local", { exact: true })).toBeVisible();
  expect((await page.request.get("/api/finance")).status()).toBe(401);
});
