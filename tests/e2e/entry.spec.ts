import { test, expect, type Locator, type Page } from "@playwright/test";

const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
const yesterday = new Date(Date.parse(`${today}T12:00:00Z`) - 86400000)
  .toISOString()
  .slice(0, 10);
const back = (k: number) => {
  const d = new Date(`${today.slice(0, 7)}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - k);
  return `${d.toISOString().slice(0, 7)}-10`;
};
const row = (id: string, date: string, description: string, amount: number, category: string, owner = "shared") => ({
  id, date, description, amount, category, owner, account: "Conta principal",
});
/** Six "Sacolão" in Alimentação: no rule knows the word, only the history does. */
const history = () => ({
  transactions: [
    ...[1, 2, 3, 4, 5, 6].map((k) => row(`s${k}`, back(k % 3), "Sacolão", -8000, "food")),
    row("f", today, "Farmácia", -4500, "health"),
    row("p", today, "Presente da mãe", -9000, "shopping", "me"),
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
  }, data);
}
const openEntry = async (page: Page) => {
  await page.getByRole("button", { name: "Novo lançamento", exact: true }).first().click();
  return page.getByRole("dialog", { name: "Novo lançamento" });
};

test("frase preenche o lançamento enquanto escreve; Desfazer tira o que entrou", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const d = await openEntry(page);
  // The sentence is the first field, ready to type.
  const sentence = d.getByLabel("Escrever em uma frase");
  await expect(sentence).toBeFocused();
  await sentence.pressSequentially("gastei 32,50 no mercado ontem");
  await expect(d.getByLabel("Valor (R$)")).toHaveValue("32,50");
  await expect(d.getByLabel("Descrição", { exact: true })).toHaveValue("Mercado");
  await expect(d.getByLabel("Data")).toHaveValue(yesterday);
  await expect(d.getByRole("radio", { name: "Saiu" })).toBeChecked();
  await expect(d.getByRole("button", { name: "Alimentação", exact: true })).toHaveAttribute("aria-pressed", "true");
  // An amount fixed by hand stays while the sentence changes elsewhere.
  await d.getByLabel("Valor (R$)").fill("35,00");
  await sentence.fill("gastei 32,50 no mercadinho ontem");
  await expect(d.getByLabel("Descrição", { exact: true })).toHaveValue("Mercadinho");
  await expect(d.getByLabel("Valor (R$)")).toHaveValue("35,00");
  // Money coming in, said in words.
  await sentence.fill("recebi 1.500 do freela");
  await expect(d.getByRole("radio", { name: "Entrou" })).toBeChecked();
  await expect(d.getByLabel("Valor (R$)")).toHaveValue("1.500,00");
  await expect(d.getByLabel("Data")).toHaveValue(today);
  await sentence.fill("gastei 32,50 no mercado ontem");
  // Enter in the sentence saves, and the toast can take it back.
  await sentence.press("Enter");
  await expect(d).toBeHidden();
  const toast = page.locator(".toast");
  await expect(toast).toContainText("Lançamento adicionado.");
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await expect(page.getByText("Mercado", { exact: true })).toBeVisible();
  await toast.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByText("Lançamento desfeito.")).toBeVisible();
  await expect(page.getByText("Mercado", { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("voz: o que foi falado vai para a frase; sem reconhecimento, sem microfone", async ({ page }) => {
  await page.addInitScript(() => {
    // A stand-in for the browser's speech recognition, with what was "heard".
    class FakeRecognition {
      lang = "";
      interimResults = false;
      continuous = false;
      maxAlternatives = 1;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        (window as unknown as { heardLang: string }).heardLang = this.lang;
        setTimeout(() => {
          this.onresult?.({ results: [[{ transcript: "paguei 80 reais na farmácia" }]] });
          this.onend?.();
        }, 50);
      }
      stop() {
        this.onend?.();
      }
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: FakeRecognition, webkitSpeechRecognition: undefined });
  });
  await page.goto("/");
  const d = await openEntry(page);
  await d.getByRole("button", { name: "Falar o lançamento" }).click();
  await expect(d.getByLabel("Escrever em uma frase")).toHaveValue("paguei 80 reais na farmácia");
  await expect(d.getByLabel("Valor (R$)")).toHaveValue("80,00");
  await expect(d.getByLabel("Descrição", { exact: true })).toHaveValue("Farmácia");
  expect(await page.evaluate(() => (window as unknown as { heardLang: string }).heardLang)).toBe("pt-BR");

  const other = await page.context().newPage();
  await other.addInitScript(() => {
    Object.assign(window, { SpeechRecognition: undefined, webkitSpeechRecognition: undefined });
  });
  await other.goto("/");
  const e = await openEntry(other);
  await expect(e.getByLabel("Escrever em uma frase")).toBeVisible();
  await expect(e.getByRole("button", { name: "Falar o lançamento" })).toHaveCount(0);
});

test("valor: dígitos enchem os centavos, vírgula fecha os reais, colar e preencher leem o escrito", async ({ page }) => {
  await page.goto("/");
  const d = await openEntry(page);
  const amount = d.getByLabel("Valor (R$)");
  await amount.click();
  // How the digits go in, while typing.
  await expect(d.getByText("vira 45,90")).toBeVisible();
  await amount.pressSequentially("4590");
  await expect(amount).toHaveValue("45,90");
  await amount.press("Backspace");
  await expect(amount).toHaveValue("4,59");
  await amount.pressSequentially("0,");
  await expect(amount).toHaveValue("4.590,00");
  await amount.fill("");
  await amount.pressSequentially("45,9");
  await expect(amount).toHaveValue("45,90");
  await amount.fill("45,90");
  await expect(amount).toHaveValue("45,90");
  await amount.fill("1.500,00");
  await expect(amount).toHaveValue("1.500,00");
  // A pasted amount replaces what was there.
  await amount.evaluate((input) => {
    const data = new DataTransfer();
    data.setData("text/plain", "R$ 1.250,90");
    input.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(amount).toHaveValue("1.250,90");
  await d.getByLabel("Descrição", { exact: true }).fill("Geladeira");
  await d.getByRole("button", { name: "Salvar lançamento" }).click();
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await expect(page.locator(".tx-table .cell-amount")).toContainText(/−R\$\s?1\.250,90/);
});

test("categoria pelo histórico, chips por uso e aviso de valor fora do comum", async ({ page }) => {
  await seed(page, history());
  await page.goto("/");
  const d = await openEntry(page);
  const chips = d.getByRole("group", { name: "Categoria" });
  // The most used first.
  await expect(chips.getByRole("button").first()).toHaveText("Alimentação");
  await d.getByLabel("Descrição", { exact: true }).fill("Sacol");
  await expect(chips.getByRole("button", { name: "Alimentação" })).toHaveAttribute("aria-pressed", "true");
  await d.getByLabel("Descrição", { exact: true }).fill("Farmácia do centro");
  await expect(chips.getByRole("button", { name: "Saúde" })).toHaveAttribute("aria-pressed", "true");
  await d.getByLabel("Descrição", { exact: true }).fill("Sacolão");
  await expect(chips.getByRole("button", { name: "Alimentação" })).toHaveAttribute("aria-pressed", "true");
  // Picked by hand, it stays.
  await chips.getByRole("button", { name: "Moradia" }).click();
  await d.getByLabel("Descrição", { exact: true }).fill("Sacolão da esquina");
  await expect(chips.getByRole("button", { name: "Moradia" })).toHaveAttribute("aria-pressed", "true");
  // Far above the usual: a soft warning, nothing blocked.
  await d.getByLabel("Descrição", { exact: true }).fill("Sacolão");
  await d.getByLabel("Valor (R$)").fill("480,00");
  await expect(d.locator(".entry-amount-note")).toContainText("6× o normal para Sacolão");
  await d.getByLabel("Valor (R$)").fill("85,00");
  await expect(d.locator(".entry-amount-note")).not.toContainText("o normal");
  // "Mais opções": the rarer types, explained.
  await d.getByRole("button", { name: "Mais opções" }).click();
  await expect(d.getByRole("radio", { name: /Transferência entre minhas contas/ })).toBeVisible();
  await expect(d.getByText("Não entra no saldo.")).toBeVisible();
});

test("editar: mesma ordem do novo, com Quem pagou na despesa da casa", async ({ page }) => {
  await seed(page, history());
  await page.goto("/");
  await page.getByRole("button", { name: "Transações", exact: true }).click();
  await page.getByRole("button", { name: /^Editar Farmácia/ }).click();
  const e = page.getByRole("dialog", { name: "Editar lançamento" });
  const y = async (field: Locator) => (await field.boundingBox())!.y;
  expect(await y(e.getByLabel("Valor (R$)"))).toBeLessThan(
    await y(e.getByLabel("Descrição", { exact: true })),
  );
  await expect(e.getByRole("radio", { name: "Saiu" })).toBeChecked();
  await expect(e.getByRole("button", { name: "Saúde", exact: true })).toHaveAttribute("aria-pressed", "true");
  const payer = e.getByRole("group", { name: "Quem pagou" });
  await expect(payer.getByRole("radio", { name: "Não informado" })).toBeChecked();
  await payer.getByRole("radio", { name: "Você" }).check();
  await e.getByLabel("Valor (R$)").fill("52,30");
  await e.getByRole("button", { name: /Salvar alterações/ }).click();
  await expect(e).toBeHidden();
  await expect(page.locator(".tx-table .cell-amount").getByText(/52,30/)).toBeVisible();
  await page.getByRole("button", { name: /^Editar Farmácia/ }).click();
  await expect(payer.getByRole("radio", { name: "Você" })).toBeChecked();
  await page.keyboard.press("Escape");
  // Personal spending has no payer to choose.
  await page.getByRole("button", { name: /^Editar Presente da mãe/ }).click();
  await expect(e.getByRole("radio", { name: "Só meu" })).toBeChecked();
  await expect(payer).toHaveCount(0);
});

test("celular: campos com 16px e o Salvar fixo não cobre o fim do formulário", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("navigation", { name: "Atalhos" }).getByRole("button", { name: "Novo lançamento" }).click();
  const d = page.getByRole("dialog", { name: "Novo lançamento" });
  await d.getByText("Etiquetas e observação").click();
  // iOS zooms into fields under 16px.
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("input, select, textarea")]
      .filter((el) => !["checkbox", "radio", "hidden"].includes((el as HTMLInputElement).type))
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
      .map((el) => el.getAttribute("name") ?? el.getAttribute("aria-label") ?? el.outerHTML.slice(0, 60)),
  );
  expect(small).toEqual([]);
  // Scrolled to the end, the last fields sit above the sticky button.
  await d.evaluate((modal) => modal.scrollTo(0, modal.scrollHeight));
  const bar = (await d.locator(".entry-submit").boundingBox())!;
  for (const target of [d.locator(".entry-unpaid"), d.locator(".entry-more")]) {
    const box = (await target.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 1);
  }
  // Focusing a field near the end leaves it in sight above the button.
  await d.evaluate((modal) => modal.scrollTo(0, 0));
  await d.locator("textarea[name=note]").focus();
  await page.waitForTimeout(300);
  const note = (await d.locator("textarea[name=note]").boundingBox())!;
  const barNow = (await d.locator(".entry-submit").boundingBox())!;
  expect(note.y + note.height).toBeLessThanOrEqual(barNow.y + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});

test("ainda não paguei vai para A pagar, e Desfazer tira do calendário", async ({ page }) => {
  await page.goto("/");
  const d = await openEntry(page);
  await d.getByLabel("Valor (R$)").fill("45,00");
  await d.getByLabel("Descrição", { exact: true }).fill("Conta de água");
  await d.getByText("Ainda não paguei").click();
  await d.getByRole("button", { name: "Salvar em A pagar" }).click();
  const toast = page.locator(".toast");
  await expect(toast).toContainText("Anotado em A pagar");
  await toast.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByText("Agendamento desfeito.")).toBeVisible();
  await page.getByRole("button", { name: "Calendário", exact: true }).first().click();
  await expect(page.locator(".calendar-page")).toBeVisible();
  await expect(page.getByText("Conta de água")).toHaveCount(0);
});

test("recorrente nova também tem Desfazer", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Contas e assinaturas", exact: true }).click();
  const add = page.locator(".recurring-add");
  await add.getByRole("button", { name: "Adicionar conta ou assinatura" }).click();
  await add.getByRole("group", { name: "Sugestões rápidas" }).getByRole("button", { name: "Netflix" }).click();
  await add.getByLabel("Valor por mês (R$)").fill("55,90");
  await add.getByLabel("Dia da cobrança").fill("10");
  await add.getByRole("button", { name: "Adicionar assinatura" }).click();
  await expect(page.locator(".recurring-item")).toHaveCount(1);
  const toast = page.locator(".toast");
  await expect(toast).toContainText("Recorrente adicionada: Netflix.");
  await toast.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByText("Recorrente desfeita: Netflix.")).toBeVisible();
  await expect(page.locator(".recurring-item")).toHaveCount(0);
});
