import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type State, type Transaction } from "../lib/domain";
import { emptyPlanning } from "../lib/planning";
import { monthRecap, recapMonths, recapText, recapToOffer } from "../lib/recap";
import { setMoneyHidden } from "../lib/money";

let n = 0;
const tx = (
  t: Partial<Transaction> & Pick<Transaction, "date" | "amount">,
): Transaction => ({
  id: `t${++n}`,
  description: "Lançamento",
  category: "food",
  owner: "shared",
  account: "Conta principal",
  ...t,
});

function household(): State {
  const s = emptyState();
  s.categories.push({
    id: "delivery",
    name: "Delivery",
    color: "#ff8800",
    parent: "food",
  });
  s.planning = {
    ...emptyPlanning(),
    goals: [
      {
        id: "g1",
        name: "Viagem",
        target: 500000,
        saved: 400000,
        deadline: "2027-06-01",
      },
      {
        id: "g2",
        name: "Reserva",
        target: 100000,
        saved: 100000,
        deadline: "2027-01-01",
      },
    ],
    purchases: [
      {
        id: "p1",
        name: "Geladeira",
        price: 100000,
        saved: 90000,
        priority: "high",
        wantedBy: 0,
        createdAt: "2026-10-01",
      },
      {
        id: "p2",
        name: "Sofá",
        price: 50000,
        saved: 49000,
        priority: "low",
        wantedBy: 0,
        createdAt: "2026-10-01",
        bought: { date: "2026-11-10", price: 50000 },
      },
    ],
  };
  s.transactions = [
    // October.
    tx({
      date: "2026-10-05",
      amount: 300000,
      category: "income",
      kind: "income",
    }),
    tx({ date: "2026-10-08", amount: -50000, category: "food" }),
    tx({ date: "2026-10-20", amount: -10000, category: "leisure" }),
    // November.
    tx({
      date: "2026-11-05",
      amount: 200000,
      category: "income",
      kind: "income",
    }),
    tx({ date: "2026-11-07", amount: -20000, category: "food" }),
    tx({ date: "2026-11-09", amount: -10000, category: "delivery" }),
    tx({
      date: "2026-11-15",
      amount: -40000,
      category: "leisure",
      description: "Show",
    }),
    tx({
      date: "2026-11-18",
      amount: -5000,
      category: "transport",
      owner: "me",
    }),
    // Moving money between own accounts never counts.
    tx({
      date: "2026-11-20",
      amount: -999999,
      category: "other",
      kind: "transfer",
    }),
  ];
  return s;
}

test("retrospectiva: entrou, saiu e sobrou, maior gasto e categorias que mais mudaram", () => {
  const recap = monthRecap(household(), "2026-11", "2026-12-03");
  assert.equal(recap.entries, 5);
  assert.equal(recap.income, 200000);
  assert.equal(recap.expenses, 75000);
  assert.equal(recap.balance, 125000);
  assert.equal(recap.previousExpenses, 60000);
  assert.deepEqual(
    {
      name: recap.biggest?.description,
      amount: recap.biggest?.amount,
      category: recap.biggest?.categoryName,
    },
    { name: "Show", amount: 40000, category: "Lazer" },
  );
  // Subcategories add up to their group: food went from 500 to 300 (delivery included).
  assert.equal(recap.comparable, true);
  assert.deepEqual(
    { id: recap.up?.id, change: recap.up?.change, percent: recap.up?.percent },
    { id: "leisure", change: 30000, percent: 300 },
  );
  assert.deepEqual(
    {
      id: recap.down?.id,
      change: recap.down?.change,
      percent: recap.down?.percent,
    },
    { id: "food", change: -20000, percent: -40 },
  );
  // Closest to done: the purchase plan at 90% (bought items and finished goals are out).
  assert.deepEqual(recap.nearest, {
    kind: "purchase",
    name: "Geladeira",
    saved: 90000,
    target: 100000,
    progress: 90,
    missing: 10000,
  });
  assert.equal(
    recap.line,
    "Novembro fechou no azul. Bora repetir em dezembro!",
  );
});

test("retrospectiva: cada pessoa vê só o próprio estado", () => {
  // The partner's state has no access to the viewer's personal entries.
  const partner = household();
  partner.transactions = partner.transactions.filter((t) => t.owner !== "me");
  assert.equal(monthRecap(partner, "2026-11", "2026-12-03").expenses, 70000);
  assert.equal(
    monthRecap(household(), "2026-11", "2026-12-03").expenses,
    75000,
  );
});

test("retrospectiva: frases de incentivo seguem o mês", () => {
  const s = household();
  // Less spending than October and money left.
  s.transactions = s.transactions.filter(
    (t) => t.category !== "leisure" || t.date < "2026-11-01",
  );
  assert.match(
    monthRecap(s, "2026-11", "2026-12-03").line,
    /^Saiu menos que em outubro e ainda sobrou/,
  );
  // More out than in, but still less than October.
  s.transactions = s.transactions.filter((t) => !(t.date === "2026-11-05"));
  assert.match(
    monthRecap(s, "2026-11", "2026-12-03").line,
    /^Saiu mais do que entrou, mas menos que em outubro/,
  );
  const empty = monthRecap(s, "2026-09", "2026-12-03");
  assert.equal(empty.entries, 0);
  assert.equal(empty.biggest, null);
  assert.equal(empty.comparable, false);
  assert.equal(empty.up, null);
  assert.match(empty.line, /^Nada anotado em setembro/);
});

test("retrospectiva: aparece nos 7 primeiros dias do mês e Relatórios lista os meses passados", () => {
  const s = household();
  assert.equal(recapToOffer(s, "2026-12-01"), "2026-11");
  assert.equal(recapToOffer(s, "2026-12-07"), "2026-11");
  assert.equal(recapToOffer(s, "2026-12-08"), null);
  // Nothing in the month that ended: nothing to offer.
  assert.equal(recapToOffer(s, "2027-01-03"), null);
  s.transactions.push(tx({ date: "2026-12-02", amount: -1000 }));
  assert.deepEqual(recapMonths(s, "2026-12-10"), ["2026-11", "2026-10"]);
});

test("retrospectiva: texto para compartilhar, que respeita o modo discreto", () => {
  const recap = monthRecap(household(), "2026-11", "2026-12-03");
  const text = recapText(recap);
  assert.match(text, /^Meu novembro no Oika\n/);
  assert.match(
    text,
    /Entrou R\$\s2\.000,00 · Saiu R\$\s750,00 · Sobrou R\$\s1\.250,00/,
  );
  assert.match(text, /Maior gasto: Show, R\$\s400,00/);
  assert.match(text, /Mais subiu: Lazer \(\+R\$\s300,00\)/);
  assert.match(text, /Mais caiu: Alimentação \(−R\$\s200,00\)/);
  assert.match(text, /Mais perto: Geladeira, 90% \(faltam R\$\s100,00\)/);
  setMoneyHidden(true);
  try {
    assert.doesNotMatch(recapText(recap), /2\.000/);
  } finally {
    setMoneyHidden(false);
  }
});
