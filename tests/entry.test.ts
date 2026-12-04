import test from "node:test";
import assert from "node:assert/strict";
import { categories, defaultRules, type Transaction } from "../lib/domain";
import {
  centsText,
  nextTyped,
  pressKey,
  readAmount,
  typedCents,
  typedFor,
  typedText,
} from "../lib/amount-input";
import { parseQuickCapture, parseSentence } from "../lib/quick-capture";
import {
  categoriesByUse,
  suggestCategory,
  unusualAmount,
} from "../lib/entry-suggest";

/** Types keys one by one at the end of the field, as a person would. */
const typeKeys = (keys: string, from = "") =>
  [...keys].reduce((typed, key) => pressKey(typed, key), from);

test("valor: dígitos enchem a partir dos centavos, como no app do banco", () => {
  assert.equal(typedText(typeKeys("4")), "0,04");
  assert.equal(typedText(typeKeys("45")), "0,45");
  assert.equal(typedText(typeKeys("4590")), "45,90");
  assert.equal(typedText(typeKeys("459000")), "4.590,00");
  assert.equal(typedCents(typeKeys("4590")), 4590);
  // Leading zeros and the thousands dot change nothing.
  assert.equal(typeKeys("004590"), "4590");
  assert.equal(typedText(typeKeys("4.590")), "45,90");
  assert.equal(typedText(""), "");
});

test("valor: a vírgula fecha os reais", () => {
  assert.equal(typedText(typeKeys("4590,")), "4.590,00");
  assert.equal(typedText(typeKeys("4590,00")), "4.590,00");
  assert.equal(typedText(typeKeys("45,9")), "45,90");
  assert.equal(typedText(typeKeys("45,90")), "45,90");
  assert.equal(typedText(typeKeys("1.250,90")), "1.250,90");
  assert.equal(typedText(typeKeys(",5")), "0,50");
  // Two decimals at most, one comma.
  assert.equal(typedText(typeKeys("45,999")), "45,99");
  assert.equal(typedText(typeKeys("45,,9")), "45,90");
  assert.equal(typedCents(typeKeys("4590,")), 459000);
});

test("valor: apagar desfaz a última tecla", () => {
  assert.equal(typedText(typeKeys("4590").slice(0, -1)), "4,59");
  const shown = typedText("45,9");
  assert.equal(nextTyped("45,9", shown, shown.slice(0, -1)), "45,");
  assert.equal(nextTyped("4", "0,04", "0,0"), "");
});

test("valor: colar ou preencher de uma vez lê o que está escrito", () => {
  // Playwright's fill() and a paste replace the whole field.
  assert.equal(typedText(nextTyped("", "", "45,90")), "45,90");
  assert.equal(typedText(nextTyped("", "", "1.500,00")), "1.500,00");
  assert.equal(typedText(nextTyped("1350", "13,50", "1.250,90")), "1.250,90");
  assert.equal(typedText(nextTyped("", "", "R$ 1.250,90")), "1.250,90");
  // A key typed at the end, or over everything selected.
  assert.equal(nextTyped("459", "4,59", "4,590"), "4590");
  assert.equal(nextTyped("4590", "45,90", "45,90,"), "4590,");
  assert.equal(nextTyped("4590", "45,90", "7"), "7");
  // An edit in the middle reads the whole field.
  assert.equal(typedText(nextTyped("4590", "45,90", "415,90")), "415,90");
  // Something that is not an amount changes nothing.
  assert.equal(nextTyped("4590", "45,90", "45,90abc"), "4590");
  assert.equal(nextTyped("4590", "45,90", ""), "");
});

test("valor: leitura de valores escritos por extenso", () => {
  assert.equal(readAmount("1.250,90"), 125090);
  assert.equal(readAmount("R$ 45"), 4500);
  assert.equal(readAmount("1250.90"), 125090);
  assert.equal(readAmount("45.9"), 4590);
  assert.equal(readAmount("1.250"), 125000);
  assert.equal(readAmount(",5"), 50);
  assert.equal(readAmount("abc"), null);
  assert.equal(readAmount("12.3.4"), null);
  assert.equal(readAmount(","), null);
  assert.equal(centsText(459000), "4.590,00");
  assert.equal(centsText(5), "0,05");
  assert.equal(typedFor(4590), "4590");
  assert.equal(typedFor(0), "");
});

test("frase: valor, descrição, data e se saiu ou entrou", () => {
  const today = "2026-11-28";
  assert.deepEqual(parseSentence("gastei 32,50 no mercado ontem", today), {
    date: "2026-11-27",
    amount: 3250,
    type: "expense",
    description: "Mercado",
  });
  assert.deepEqual(parseSentence("recebi 1.250,00 de projeto", today), {
    amount: 125000,
    type: "income",
    description: "Projeto",
  });
  assert.deepEqual(parseSentence("uber 25", today), {
    amount: 2500,
    description: "Uber",
  });
  assert.deepEqual(parseSentence("aluguel 1200 dia 5", today), {
    date: "2026-11-05",
    amount: 120000,
    description: "Aluguel",
  });
  assert.deepEqual(parseSentence("32 reais e 50 centavos na padaria", today), {
    amount: 3250,
    description: "Padaria",
  });
  assert.equal(parseSentence("comprei 2 pães 8 reais", today).amount, 800);
  assert.equal(parseSentence("comprei 2 pães 8 reais", today).description, "2 pães");
  assert.equal(parseSentence("paguei a conta de luz 180", today).description, "Conta de luz");
  assert.equal(parseSentence("almoço com a Ana 60", today).description, "Almoço com a Ana");
  assert.equal(parseSentence("geladeira 2 mil", today).amount, 200000);
  assert.equal(parseSentence("farmácia 40 20/11", today).date, "2026-11-20");
  // Still typing: only what is already there.
  assert.deepEqual(parseSentence("gastei 3", today), { amount: 300, type: "expense" });
  assert.deepEqual(parseSentence("mercado", today), { description: "Mercado" });
  assert.deepEqual(parseSentence("", today), {});
  // "Paguei" wins over the word "salário".
  assert.equal(parseSentence("paguei o salário da diarista 300", today).type, "expense");
});

test("frase: lançamento inteiro para o leitor de comprovante", () => {
  const capture = parseQuickCapture("gastei 32,50 no mercado", "2026-11-28", defaultRules);
  assert.equal(capture?.amount, -3250);
  assert.equal(capture?.category, "food");
  assert.equal(parseQuickCapture("sem valor", "2026-11-28", []), null);
});

let n = 0;
const tx = (
  description: string,
  amount: number,
  category: string,
  date = "2026-11-10",
  extra: Partial<Transaction> = {},
): Transaction => ({
  id: `e${++n}`,
  date,
  description,
  amount,
  category,
  owner: "shared",
  account: "Conta principal",
  ...extra,
});

test("categoria: a mais usada para a mesma descrição vem do histórico", () => {
  const history = [
    ...Array.from({ length: 6 }, (_, i) => tx("Mercado", -9000, "food", `2026-0${i + 1}-10`)),
    tx("Mercado", -9000, "shopping"),
    tx("Mercado Natural", -20000, "food"),
    tx("Farmácia Bem Viver", -5000, "health"),
    tx("Uber · viagem", -2500, "transport"),
  ];
  // A rule pointing elsewhere does not beat the household's own habit.
  const rules = [{ id: "r", keyword: "mercado", category: "home" }];
  assert.equal(suggestCategory(history, "Mercado", "expense", rules, categories), "food");
  assert.equal(suggestCategory(history, "  mercado ", "expense", rules, categories), "food");
  // Without the same description: the rules, then similar descriptions.
  assert.equal(suggestCategory(history, "Supermercado Extra", "expense", rules, categories), "home");
  assert.equal(suggestCategory(history, "Farm", "expense", [], categories), "health");
  assert.equal(suggestCategory(history, "Uber para casa", "expense", [], categories), "transport");
  assert.equal(suggestCategory(history, "Cinema", "expense", [], categories), null);
  assert.equal(suggestCategory(history, "M", "expense", rules, categories), null);
  // Money coming in learns only from income.
  assert.equal(suggestCategory(history, "Mercado", "income", [], categories), null);
  assert.equal(
    suggestCategory([tx("Freela", 50000, "income")], "Freela", "income", [], categories),
    "income",
  );
  // A rule for income does not dress an expense.
  assert.equal(suggestCategory([], "Salário", "expense", defaultRules, categories), null);
  // Deleted categories are not suggested.
  assert.equal(suggestCategory([tx("Pet", -100, "gone")], "Pet", "expense", [], categories), null);
});

test("categoria: chips na ordem de uso, os de receita só em Entrou", () => {
  const history = [
    tx("Uber", -2000, "transport"),
    tx("Uber", -2000, "transport"),
    tx("Farmácia", -2000, "health"),
    tx("Salário", 500000, "income"),
    // Older than six months: does not count.
    tx("Mercado", -2000, "food", "2025-01-10"),
  ];
  const list = [...categories, { id: "delivery", name: "Delivery", color: "#22d3c5", parent: "food" }];
  const out = categoriesByUse(history, "expense", list, "2026-11-28");
  assert.deepEqual(out.slice(0, 4), ["transport", "health", "home", "food"]);
  // Subcategories come after the main ones; "Rendimentos" goes last for spending.
  assert.equal(out.at(-1), "income");
  assert.ok(out.indexOf("delivery") > out.indexOf("other"));
  assert.equal(categoriesByUse(history, "income", list, "2026-11-28")[0], "income");
});

test("valor fora do comum: 6× o normal para Mercado", () => {
  const history = [
    tx("Mercado", -8000, "food", "2026-11-01"),
    tx("mercado", -7500, "food", "2026-11-08"),
    tx("Mercado", -8500, "food", "2026-11-15"),
    tx("Café", -800, "food", "2026-11-02"),
    tx("Café", -900, "food", "2026-11-03"),
  ];
  const entry = { description: "Mercado", category: "food", side: "expense" as const };
  assert.deepEqual(
    unusualAmount(history, { ...entry, amount: 48000 }, categories, "2026-11-28"),
    { times: 6, usual: 8000, label: "Mercado" },
  );
  assert.equal(unusualAmount(history, { ...entry, amount: 12000 }, categories, "2026-11-28"), null);
  // A cheap thing a bit pricier is no news.
  assert.equal(
    unusualAmount(history, { ...entry, description: "Café", amount: 3000 }, categories, "2026-11-28"),
    null,
  );
  // By category, only beyond the largest one seen.
  const category = { description: "Feira", category: "food", side: "expense" as const };
  assert.equal(unusualAmount(history, { ...category, amount: 8000 }, categories, "2026-11-28"), null);
  assert.deepEqual(
    unusualAmount(history, { ...category, amount: 459000 }, categories, "2026-11-28"),
    { times: 61, usual: 7500, label: "Alimentação" },
  );
  // Too little history: nothing to compare.
  assert.equal(
    unusualAmount(history.slice(0, 2), { ...entry, amount: 90000 }, categories, "2026-11-28"),
    null,
  );
});
