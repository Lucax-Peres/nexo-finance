import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Transaction } from "../lib/domain";
import { emptyPlanning, planningSchema } from "../lib/planning";
import {
  billType,
  presets,
  recurringItems,
  recurringSuggestions,
  recurringSummary,
} from "../lib/recurring";
import { setCalendarPaid } from "../lib/calendar";

const bill = (
  id: string,
  amount: number,
  day: number,
  extra: Partial<ReturnType<typeof emptyPlanning>["bills"][number]> = {},
) => ({ id, name: id, amount, day, paidMonths: [] as string[], ...extra });

test("contas antigas valem como conta fixa; tipo e categoria são opcionais", () => {
  const old = bill("Aluguel", 200000, 10);
  assert.equal(billType(old), "bill");
  assert.ok(
    planningSchema.safeParse({ ...emptyPlanning(), bills: [old] }).success,
  );
  assert.ok(
    planningSchema.safeParse({
      ...emptyPlanning(),
      bills: [{ ...old, type: "subscription", category: "leisure" }],
    }).success,
  );
  assert.ok(
    !planningSchema.safeParse({
      ...emptyPlanning(),
      bills: [{ ...old, type: "weekly" }],
    }).success,
  );
  assert.ok(presets.subscription.some((p) => p.name === "Netflix"));
});

test("lista por dia de cobrança, com situação do mês, e totais por tipo", () => {
  const planning = {
    ...emptyPlanning(),
    bills: [
      bill("Netflix", 5590, 20, { type: "subscription" as const }),
      bill("Aluguel", 200000, 5, { paidMonths: ["2026-11"] }),
      bill("Spotify", 2190, 31, { type: "subscription" as const }),
    ],
  };
  const items = recurringItems(planning, "2026-11", "2026-11-20");
  assert.deepEqual(
    items.map((b) => [b.name, b.date, b.status]),
    [
      ["Aluguel", "2026-11-05", "paid"],
      ["Netflix", "2026-11-20", "today"],
      ["Spotify", "2026-11-30", "upcoming"],
    ],
  );
  const summary = recurringSummary(planning, "2026-11", "2026-11-20");
  assert.equal(summary.monthly, 207780);
  assert.equal(summary.yearly, 207780 * 12);
  assert.deepEqual(summary.subscriptions, { count: 2, total: 7780 });
  assert.deepEqual(summary.bills, { count: 1, total: 200000 });
  assert.deepEqual(summary.paid, { count: 1, total: 200000 });
});

test("sugere gastos repetidos em 3 meses que ainda não estão cadastrados", () => {
  const s = emptyState();
  const tx = (
    id: string,
    description: string,
    date: string,
    amount: number,
    extra: Partial<Transaction> = {},
  ): Transaction => ({
    id,
    description,
    date,
    amount,
    category: "leisure",
    owner: "shared",
    account: "Conta",
    ...extra,
  });
  s.transactions = [
    tx("n1", "NETFLIX.COM", "2026-09-12", -5590),
    tx("n2", "NETFLIX.COM", "2026-10-12", -5590),
    tx("n3", "NETFLIX.COM", "2026-11-13", -5990),
    // Only two months: not yet a pattern.
    tx("g1", "Uber", "2026-10-02", -2500),
    tx("g2", "Uber", "2026-11-02", -2500),
    // Already registered as a bill.
    tx("a1", "Aluguel apto", "2026-09-05", -200000),
    tx("a2", "Aluguel apto", "2026-10-05", -200000),
    tx("a3", "Aluguel apto", "2026-11-05", -200000),
    // Card installments are not subscriptions.
    ...["09", "10", "11"].map((m, i) =>
      tx(`p${i}`, "Geladeira", `2026-${m}-01`, -30000, {
        installments: 3,
        installment: i + 1,
      }),
    ),
  ];
  s.planning = { ...emptyPlanning(), bills: [bill("Aluguel", 200000, 5)] };
  assert.deepEqual(recurringSuggestions(s), [
    {
      name: "NETFLIX.COM",
      amount: 5990,
      day: 13,
      category: "leisure",
      months: 3,
    },
  ]);
});

test("pagar uma recorrente lança a despesa na categoria escolhida", () => {
  const s = emptyState();
  s.planning = {
    ...emptyPlanning(),
    bills: [bill("Netflix", 5590, 20, { category: "leisure" })],
  };
  const paid = setCalendarPaid(
    s,
    { kind: "bill", sourceId: "Netflix", date: "2026-11-20" },
    true,
    { record: true, today: "2026-11-20", id: "tx", uuid: "u" },
  )!;
  assert.equal(paid.add!.category, "leisure");
  assert.equal(paid.add!.recurringBillId, "Netflix");
  // A category that no longer exists falls back to the rules.
  s.planning.bills[0].category = "apagada";
  assert.equal(
    setCalendarPaid(
      s,
      { kind: "bill", sourceId: "Netflix", date: "2026-11-20" },
      true,
      { record: true, today: "2026-11-20", id: "tx", uuid: "u" },
    )!.add!.category,
    "leisure",
  );
});
