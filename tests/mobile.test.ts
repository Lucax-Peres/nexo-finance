import test from "node:test";
import assert from "node:assert/strict";
import { emptyState, type State, type Transaction } from "../lib/domain";
import { emptyPlanning } from "../lib/planning";
import { frequentEntries } from "../lib/quick-entry";
import { nfceUrl, parseNfcePage, parseNfceQr } from "../lib/nfce";
import { weeklySummary } from "../lib/weekly";
import { brl, setMoneyHidden } from "../lib/money";

let n = 0;
const tx = (t: Partial<Transaction> & Pick<Transaction, "date" | "amount">): Transaction => ({
  id: `t${++n}`,
  description: "Lançamento",
  category: "food",
  owner: "shared",
  account: "Conta principal",
  ...t,
});

test("frequentes: os mais repetidos com o último valor, sem cartão, contas e transferências", () => {
  const list = frequentEntries(
    [
      tx({ date: "2026-11-02", amount: -2000, description: "Padaria" }),
      tx({ date: "2026-11-20", amount: -2350, description: "padaria " }),
      tx({ date: "2026-11-25", amount: -2500, description: "Padaria", owner: "me" }),
      tx({ date: "2026-11-10", amount: -6000, description: "Uber", category: "transport" }),
      tx({ date: "2026-11-12", amount: -6400, description: "Uber", category: "transport" }),
      tx({ date: "2026-11-05", amount: 650000, description: "Salário", category: "income", kind: "income" }),
      tx({ date: "2026-10-05", amount: 650000, description: "Salário", category: "income", kind: "income" }),
      // Only once: not frequent.
      tx({ date: "2026-11-15", amount: -9000, description: "Farmácia" }),
      // Card purchases, bills and transfers are not typed by hand.
      tx({ date: "2026-11-03", amount: -1000, description: "Café", cardId: "nu" }),
      tx({ date: "2026-11-04", amount: -1000, description: "Café", cardId: "nu" }),
      tx({ date: "2026-11-06", amount: -50000, description: "Poupança", kind: "transfer_out" }),
      tx({ date: "2026-11-07", amount: -50000, description: "Poupança", kind: "transfer_out" }),
      // Too old.
      tx({ date: "2026-06-01", amount: -100, description: "Banca" }),
      tx({ date: "2026-06-02", amount: -100, description: "Banca" }),
    ],
    "2026-12-01",
  );
  assert.deepEqual(
    list.map((f) => [f.description, f.amount, f.count, f.type, f.owner]),
    [
      ["Padaria", 2500, 3, "expense", "me"],
      ["Uber", 6400, 2, "expense", "shared"],
      ["Salário", 650000, 2, "income", "shared"],
    ],
  );
});

test("NFC-e: só endereços .gov.br; a chave dá o mês e a nota offline traz dia e valor", () => {
  assert.equal(nfceUrl("https://exemplo.com/nfce?p=1"), null);
  assert.equal(nfceUrl("https://sefaz.mt.gov.br.evil.com/nfce"), null);
  assert.equal(nfceUrl("javascript:alert(1)"), null);
  assert.equal(nfceUrl("https://user:x@www.sefaz.mt.gov.br/nfce"), null);
  const key = "51261212345678000199650010000123451123456789";
  const online = nfceUrl(`http://www.sefaz.mt.gov.br/nfce/consultanfce?p=${key}|2|1|1|ABCDEF`)!;
  assert.ok(online);
  assert.deepEqual(parseNfceQr(online), { month: "2026-12" });
  const offline = nfceUrl(`https://www.sefaz.mt.gov.br/nfce/consultanfce?p=${key}|2|1|07|64.25|6162636465|1|ABC`)!;
  assert.deepEqual(parseNfceQr(offline), { month: "2026-12", amount: 6425, date: "2026-12-07" });
});

test("NFC-e: lê loja, valor a pagar e data da página da Sefaz", () => {
  const html = `<div id="u20" class="txtTopo">SUPERMERCADO  BOM PRE&Ccedil;O LTDA</div>
    <div id="totalNota"><label>Qtd. total de itens:</label><span class="totalNumb">3</span>
    <label>Valor a pagar R$:</label><span class="totalNumb txtMax">1.234,56</span></div>
    <li><strong>Emissão: </strong>02/12/2026 10:31:07 - Via Consumidor</li>`;
  const data = parseNfcePage(html);
  assert.equal(data.amount, 123456);
  assert.equal(data.date, "2026-12-02");
  assert.equal(data.store, "SUPERMERCADO BOM PREÇO LTDA");
  assert.deepEqual(parseNfcePage("<html>layout desconhecido</html>"), {});
});

test("resumo do domingo: últimos 7 dias e o que vence nos próximos 7", () => {
  const s: State = emptyState();
  s.planning = emptyPlanning();
  s.planning.payments = [
    { id: "ipva", name: "IPVA", amount: 152000, date: "2026-12-09", paid: false },
    { id: "longe", name: "Seguro", amount: 50000, date: "2026-12-20", paid: false },
  ];
  s.transactions = [
    tx({ date: "2026-12-01", amount: -64250 }),
    tx({ date: "2026-12-06", amount: 35000, kind: "income", category: "income" }),
    tx({ date: "2026-11-29", amount: -99999 }),
  ];
  const { title, body } = weeklySummary(s, "2026-12-06");
  assert.equal(title, "Oika · Sua semana");
  // The app's words: Entrou, Saiu and Sobrou (or Faltou).
  assert.match(
    body,
    /^Últimos 7 dias: entrou R\$\s350,00, saiu R\$\s642,50 e faltou R\$\s292,50\./,
  );
  assert.match(body, /1 conta \(R\$\s1\.520,00\), a primeira IPVA em 09\/12/);
  s.transactions.push(tx({ date: "2026-12-05", amount: 100000, kind: "income", category: "income" }));
  assert.match(weeklySummary(s, "2026-12-06").body, /entrou R\$\s1\.350,00, saiu R\$\s642,50 e sobrou R\$\s707,50/);
  const empty = weeklySummary({ ...emptyState(), planning: emptyPlanning() }, "2026-12-06");
  assert.match(empty.body, /Nenhum lançamento/);
  assert.match(empty.body, /Nada vence/);
});

test("modo discreto esconde os valores; negativo usa o sinal de menos", () => {
  assert.match(brl(64250), /R\$\s642,50/);
  assert.match(brl(-64250), /^−R\$\s642,50$/);
  setMoneyHidden(true);
  assert.equal(brl(64250), "R$ •••");
  setMoneyHidden(false);
});
