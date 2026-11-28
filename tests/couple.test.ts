import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Transaction } from "../lib/domain";
import { emptyPlanning } from "../lib/planning";
import {
  coupleSettlement,
  memberLabel,
  memberOneShare,
  settlementDirection,
  settlementHistory,
  splitTotal,
  withPayer,
} from "../lib/couple";

const base: Transaction = {
  id: "a",
  date: "2026-11-05",
  description: "Mercado",
  amount: -30000,
  category: "food",
  owner: "shared",
  account: "Conta principal",
};

test("divisão: meio a meio, pela renda e personalizada sempre somam o total", () => {
  assert.deepEqual(
    splitTotal(10001, { mode: "equal", share: 50 }, [9, 1]),
    [5001, 5000],
  );
  assert.deepEqual(
    splitTotal(10000, { mode: "income", share: 50 }, [6000, 4000]),
    [6000, 4000],
  );
  assert.deepEqual(
    splitTotal(10000, { mode: "income", share: 50 }, [0, 0]),
    [5000, 5000],
  );
  assert.deepEqual(
    splitTotal(10001, { mode: "custom", share: 70 }, [0, 0]),
    [7001, 3000],
  );
  assert.equal(memberOneShare({ mode: "income", share: 50 }, [3, 1]), 75);
});

test("acerto: quem pagou mais recebe a diferença, acertos registrados zeram", () => {
  const s = emptyState();
  s.planning = { ...emptyPlanning(), split: { mode: "equal", share: 50 } };
  s.transactions = [
    { ...base, paidBy: 1 },
    { ...base, id: "b", amount: -10000, paidBy: 2 },
    // Personal, income, transfers and other months never enter the split.
    { ...base, id: "c", owner: "me", paidBy: 1 },
    { ...base, id: "d", amount: 50000, category: "income" },
    { ...base, id: "e", kind: "transfer", paidBy: 2 },
    { ...base, id: "f", date: "2026-10-30", paidBy: 2 },
  ];
  const month = coupleSettlement(s, "2026-11");
  assert.equal(month.total, 40000);
  assert.deepEqual(month.paid, [30000, 10000]);
  // Each owes 20000: member 1 paid 10000 more, so member 2 owes 10000.
  assert.equal(month.memberOneOwes, -10000);
  assert.deepEqual(settlementDirection(month.memberOneOwes), {
    from: 2,
    to: 1,
    amount: 10000,
  });
  s.settlements = [
    { id: "x", date: "2026-11-20", amount: 10000, from: 2, note: "" },
  ];
  assert.equal(coupleSettlement(s, "2026-11").memberOneOwes, 0);
  assert.equal(settlementDirection(0), null);
});

test("despesa sem pagador fica de fora do saldo provisório", () => {
  const s = emptyState();
  s.planning = { ...emptyPlanning(), split: { mode: "equal", share: 50 } };
  s.transactions = [
    { ...base, amount: -20000, paidBy: 1 },
    { ...base, id: "b", amount: -50000 },
  ];
  const month = coupleSettlement(s, "2026-11");
  assert.equal(month.unassigned, 50000);
  assert.deepEqual(month.shares, [35000, 35000]);
  // Only the 20000 with a known payer is split: member 2 owes half of it.
  assert.equal(month.memberOneOwes, -10000);
});

test("cada despesa pode ter uma divisão personalizada", () => {
  const s = emptyState();
  s.planning = { ...emptyPlanning(), split: { mode: "equal", share: 50 } };
  s.transactions = [
    { ...base, amount: -10000, paidBy: 1, splitShare: 70 },
    { ...base, id: "b", amount: -20000, paidBy: 2, splitShare: 25 },
  ];
  const month = coupleSettlement(s, "2026-11");
  assert.deepEqual(month.shares, [12000, 18000]);
  assert.deepEqual(month.paid, [10000, 20000]);
  assert.equal(month.memberOneOwes, 2000);
});

test("histórico mostra só meses com despesas ou acertos, do mais recente", () => {
  const s = emptyState();
  s.transactions = [
    { ...base, paidBy: 1 },
    { ...base, id: "b", date: "2026-09-02", paidBy: 2 },
  ];
  assert.deepEqual(
    settlementHistory(s, "2026-11").map((m) => m.month),
    ["2026-11", "2026-09"],
  );
});

test("nomes: você e o primeiro nome do par; pagador só em despesa compartilhada", () => {
  const s = emptyState();
  s.viewerSlot = 2;
  s.members = [
    { slot: 1, name: "Ana Paula Souza" },
    { slot: 2, name: "Lucas" },
  ];
  assert.equal(memberLabel(s, 2), "Você");
  assert.equal(memberLabel(s, 1), "Ana");
  s.members = [{ slot: 2, name: "Lucas" }];
  assert.equal(memberLabel(s, 1), "Parceiro(a)");
  s.members = [{ slot: 1, name: "Você" }];
  assert.equal(memberLabel(s, 1), "Parceiro(a)");
  assert.equal(withPayer(base, 2).paidBy, 2);
  assert.equal(withPayer({ ...base, owner: "me" }, 2).paidBy, undefined);
  assert.equal(withPayer({ ...base, amount: 100 }, 2).paidBy, undefined);
  assert.equal(withPayer({ ...base, paidBy: 1 }, null).paidBy, undefined);
});
