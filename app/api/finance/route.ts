import { auth } from "@/lib/auth";
import {
  membership,
  readStateWithIds,
  insertTransactions,
  saveSettings,
  setDeleted,
  savePreferences,
  saveForecastAssumptions,
  restoreTransactions,
  restoreConfiguration,
  setTransactionOwner,
} from "@/lib/store";
import {
  categorySchema,
  transactionSchema,
  dateSchema,
  type State,
} from "@/lib/domain";
import { backupStateSchema } from "@/lib/backup";
import { personalScheduleSchema, planningSchema } from "@/lib/planning";
import { setScheduledPaid } from "@/lib/calendar";
import {
  buyPurchase,
  orphanPurchaseEntries,
  unrecordPurchase,
} from "@/lib/purchases";
import { personalBudgetSchema } from "@/lib/personal-budget";
import { execute, query, transaction } from "@/lib/db";
import { z } from "zod";
import { recordChanges, undoHistory, HistoryConflict } from "@/lib/history";
import { importProfileSchema, settlementSchema } from "@/lib/preferences";
import { transferCandidates } from "@/lib/analysis";
import { withPayer } from "@/lib/couple";
import { readSnapshot } from "@/lib/snapshots";
import { receiptInHousehold } from "@/lib/receipts";
import { moveToSchedule } from "@/lib/planned";
import { parentProblem } from "@/lib/categories";
import { savedFiltersSchema } from "@/lib/transaction-filters";
import { forecastAssumptionsSchema } from "@/lib/month-end";
import { pixKeySchema } from "@/lib/pix";
export const dynamic = "force-dynamic";
async function authorize(req: Request) {
  const session = await auth.api.getSession({ headers: req.headers });
  return session ? membership(session.user.id) : undefined;
}
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(req: Request) {
  const member = await authorize(req);
  if (!member)
    return json({ error: "Faça login para acessar o espaço privado." }, 401);
  return json(await readStateWithIds(member));
}
const mutation = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("notificationSettings"),
    settings: z.object({
      emailAlerts: z.boolean(),
      monthlySummary: z.boolean(),
      weeklySummary: z.boolean().optional(),
    }),
  }),
  z.object({ action: z.literal("undoHistory"), id: z.string().max(100) }),
  z.object({ action: z.literal("restoreSnapshot"), id: z.string().max(100) }),
  z.object({
    action: z.literal("importProfile"),
    profile: importProfileSchema,
  }),
  z.object({ action: z.literal("settlement"), settlement: settlementSchema }),
  z.object({
    action: z.literal("deleteSettlement"),
    id: z.string().max(100),
  }),
  // The viewer's own Pix key for the settlement; null removes it.
  z.object({
    action: z.literal("pixKey"),
    pix: pixKeySchema.omit({ slot: true }).nullable(),
  }),
  z.object({ action: z.literal("removeBill"), id: z.string().max(100) }),
  z.object({
    action: z.literal("payers"),
    ids: z.array(z.string().max(100)).min(1).max(2000),
    paidBy: z.union([z.literal(1), z.literal(2)]),
  }),
  z.object({
    action: z.literal("matchBill"),
    id: z.string().max(100),
    billId: z.string().max(100),
  }),
  z.object({
    action: z.literal("payer"),
    id: z.string().max(100),
    paidBy: z.union([z.literal(1), z.literal(2)]),
  }),
  z.object({
    action: z.literal("splitShare"),
    id: z.string().max(100),
    splitShare: z.number().int().min(0).max(100),
  }),
  z.object({
    action: z.literal("reconcile"),
    outgoing: z.string().max(100),
    incoming: z.string().max(100),
  }),
  z.object({
    action: z.literal("matchInvoice"),
    id: z.string().max(100),
    cardId: z.string().max(100),
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  }),
  z.object({ action: z.literal("backup"), state: backupStateSchema }),
  z.object({ action: z.literal("planning"), planning: planningSchema }),
  z.object({
    action: z.literal("bulk"),
    ids: z.array(z.string().max(100)).min(1).max(5000),
    category: z.string().max(80),
    kind: z
      .enum([
        "income",
        "expense",
        "transfer",
        "transfer_out",
        "card_purchase",
        "card_payment",
      ])
      .optional(),
    keyword: z.string().trim().min(1).max(80).optional(),
  }),
  z.object({
    action: z.literal("transactions"),
    transactions: z
      .array(transactionSchema.extend({ owner: z.enum(["me", "shared"]) }))
      .min(1)
      .max(5000),
  }),
  z.object({
    action: z.literal("visibility"),
    id: z.string().max(100),
    owner: z.enum(["me", "shared"]),
  }),
  z.object({
    action: z.literal("calendarPaid"),
    kind: z.enum(["payment", "bill", "inflow"]),
    id: z.string().max(100),
    date: dateSchema,
    paid: z.boolean(),
    record: z.boolean(),
    personal: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("personalSchedule"),
    schedule: personalScheduleSchema,
  }),
  z.object({
    action: z.literal("purchaseBought"),
    id: z.string().max(100),
    input: z.object({
      date: dateSchema,
      price: z.number().int().min(1).max(100000000000),
      store: z.string().trim().max(80).optional(),
      warrantyUntil: dateSchema.optional(),
      remindWarranty: z.boolean().optional(),
      // Off unless the couple asks: the plan stays out of Transações.
      record: z.boolean().optional(),
      installments: z.number().int().min(1).max(48).optional(),
      firstDue: dateSchema.optional(),
      installmentsPaid: z.number().int().min(0).max(48).optional(),
      owner: z.enum(["shared", "me"]),
      paidBy: z.union([z.literal(1), z.literal(2)]).optional(),
      payment: z.union([
        z.object({ method: z.literal("account") }),
        z.object({
          method: z.literal("card"),
          cardId: z.string().max(100),
          installments: z.number().int().min(1).max(48),
        }),
      ]),
    }),
  }),
  z.object({
    action: z.literal("edit"),
    id: z.string().max(100),
    changes: transactionSchema
      .pick({
        description: true,
        amount: true,
        date: true,
        category: true,
        kind: true,
      })
      .extend({
        owner: z.enum(["me", "shared"]),
        // Omitted keeps the current payer; null clears it.
        paidBy: z
          .union([z.literal(1), z.literal(2)])
          .nullable()
          .optional(),
        // Omitted keeps the receipt photo; null detaches it.
        receiptId: z.string().max(100).nullable().optional(),
        // Omitted keeps them; an empty list or null clears them.
        tags: transactionSchema.shape.tags.unwrap().nullable().optional(),
        note: z.string().trim().max(500).nullable().optional(),
      }),
  }),
  z.object({ action: z.literal("delete"), id: z.string().max(100) }),
  // A bought item leaves Transações: its entries go, the item stays in the plans.
  z.object({ action: z.literal("purchaseUnrecord"), id: z.string().max(100) }),
  // Entries left behind by goods that were removed: they leave Transações.
  z.object({ action: z.literal("purchaseOrphansRemove") }),
  // Planned launches (dated after today) become calendar items to pay or receive.
  z.object({
    action: z.literal("moveToSchedule"),
    ids: z.array(z.string().max(100)).min(1).max(500),
  }),
  z.object({ action: z.literal("restore"), id: z.string().max(100) }),
  z.object({
    action: z.literal("personalBudget"),
    budget: personalBudgetSchema,
  }),
  z.object({ action: z.literal("resetBudgets") }),
  z.object({
    action: z.literal("budget"),
    category: z.string().max(80),
    amount: z.number().int().min(0).max(100000000000),
  }),
  z.object({ action: z.literal("category"), category: categorySchema }),
  // Puts a category inside another one, or back at the top level (null).
  z.object({
    action: z.literal("categoryParent"),
    id: z.string().max(80),
    parent: z.string().max(80).nullable(),
  }),
  z.object({ action: z.literal("savedFilters"), filters: savedFiltersSchema }),
  // The household's switches are shared; one from personal entries stays private.
  z.object({
    action: z.literal("forecastAssumptions"),
    assumptions: forecastAssumptionsSchema,
  }),
  z.object({
    action: z.literal("rule"),
    rule: z.object({
      id: z.string().max(100),
      keyword: z.string().trim().min(1).max(80),
      category: z.string().max(80),
    }),
  }),
]);
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (
    !origin ||
    origin !== new URL(process.env.BETTER_AUTH_URL || req.url).origin
  )
    return json({ error: "Origem inválida." }, 403);
  const member = await authorize(req);
  if (!member) return json({ error: "Sessão inválida." }, 401);
  if (Number(req.headers.get("content-length") || 0) > 3000000)
    return json({ error: "Solicitação muito grande." }, 413);
  try {
    const body = mutation.parse(await req.json());
    const snapshot =
      body.action === "restoreSnapshot"
        ? await readSnapshot(member, body.id)
        : null;
    return await transaction(async (connection) => {
      if (process.env.DATABASE_URL)
        await query(
          "SELECT id FROM household WHERE id=? FOR UPDATE",
          [member.household_id],
          connection,
        );
      let state: State = await readStateWithIds(member, connection);
      const before = structuredClone(state);
      let inserted = 0;
      if (body.action === "restoreSnapshot") {
        if (!snapshot) throw Error("Backup indisponível.");
        for (const tx of state.transactions)
          await setDeleted(member, tx.id, true, connection);
        inserted = await restoreTransactions(
          member,
          snapshot.transactions,
          connection,
        );
        await saveSettings(
          member,
          restoreConfiguration(state, snapshot),
          connection,
        );
        if (snapshot.importProfiles)
          await savePreferences(
            member,
            { importProfiles: snapshot.importProfiles },
            connection,
          );
      } else if (body.action === "undoHistory") {
        await undoHistory(member, body.id, connection);
      } else if (body.action === "notificationSettings") {
        await savePreferences(
          member,
          { notificationSettings: body.settings },
          connection,
        );
      } else if (body.action === "importProfile") {
        const profiles = [
          ...(state.importProfiles ?? []).filter(
            (p) => p.id !== body.profile.id && p.name !== body.profile.name,
          ),
          body.profile,
        ];
        if (profiles.length > 50)
          return json({ error: "Limite de 50 padrões." }, 400);
        await savePreferences(member, { importProfiles: profiles }, connection);
      } else if (body.action === "settlement") {
        if (!dateSchema.safeParse(body.settlement.date).success)
          return json({ error: "Data inválida." }, 400);
        state.settlements = [...(state.settlements ?? []), body.settlement];
        await saveSettings(member, state, connection);
      } else if (body.action === "deleteSettlement") {
        if (!state.settlements?.some((s) => s.id === body.id))
          return json({ error: "Acerto não encontrado." }, 404);
        state.settlements = state.settlements.filter((s) => s.id !== body.id);
        await saveSettings(member, state, connection);
      } else if (body.action === "pixKey") {
        // Each member saves only their own key; a guest is outside the settlement.
        if (member.slot !== 1 && member.slot !== 2)
          return json({ error: "Só os dois membros do casal cadastram chave Pix." }, 403);
        const slot = member.slot as 1 | 2;
        const keys = [
          ...(state.pixKeys ?? []).filter((k) => k.slot !== slot),
          ...(body.pix
            ? [
                {
                  slot,
                  key: body.pix.key,
                  ...(body.pix.city ? { city: body.pix.city } : {}),
                },
              ]
            : []),
        ].sort((a, b) => a.slot - b.slot);
        if (keys.length) state.pixKeys = keys;
        else delete state.pixKeys;
        await saveSettings(member, state, connection);
      } else if (body.action === "removeBill") {
        // Saving the planning keeps bills it does not list (another member's
        // entries may point to them), so removing one is its own action.
        // Entries already linked keep their link; it just stops matching.
        if (!state.planning?.bills.some((b) => b.id === body.id))
          return json({ error: "Conta recorrente não encontrada." }, 404);
        state.planning = {
          ...state.planning,
          bills: state.planning.bills.filter((b) => b.id !== body.id),
        };
        await saveSettings(member, state, connection);
      } else if (body.action === "payers") {
        const targets = state.transactions.filter(
          (t) =>
            body.ids.includes(t.id) && t.owner === "shared" && t.amount < 0,
        );
        if (!targets.length)
          return json({ error: "Nenhuma despesa da casa." }, 400);
        for (const tx of targets)
          await execute(
            "UPDATE finance_transaction SET payload=? WHERE id=? AND household_id=? AND owner_id IS NULL AND deleted_at=0",
            [
              JSON.stringify({ ...tx, id: undefined, paidBy: body.paidBy }),
              tx.id,
              member.household_id,
            ],
            connection,
          );
      } else if (
        body.action === "payer" ||
        body.action === "splitShare" ||
        body.action === "matchInvoice" ||
        body.action === "matchBill"
      ) {
        const tx = state.transactions.find((t) => t.id === body.id);
        if (!tx) return json({ error: "Lançamento não encontrado." }, 404);
        if (body.action === "payer" && tx.owner !== "shared")
          return json({ error: "Apenas despesas da casa." }, 400);
        if (body.action === "splitShare" &&
          (tx.owner !== "shared" || tx.amount >= 0))
          return json({ error: "Apenas despesas da casa." }, 400);
        if (
          body.action === "matchInvoice" &&
          (!state.planning?.cards.some((c) => c.id === body.cardId) ||
            tx.amount >= 0)
        )
          return json({ error: "Cartão ou valor inválido." }, 400);
        if (
          body.action === "matchBill" &&
          (!state.planning?.bills.some((b) => b.id === body.billId) ||
            tx.amount >= 0)
        )
          return json({ error: "Conta recorrente inválida." }, 400);
        const next =
          body.action === "matchBill"
            ? { ...tx, recurringBillId: body.billId }
            : body.action === "payer"
              ? { ...tx, paidBy: body.paidBy }
              : body.action === "splitShare"
                ? { ...tx, splitShare: body.splitShare }
              : {
                  ...tx,
                  kind: "card_payment",
                  cardId: body.cardId,
                  statementMonth: body.month,
                };
        await execute(
          "UPDATE finance_transaction SET payload=? WHERE id=? AND household_id=? AND (owner_id IS NULL OR owner_id=?)",
          [
            JSON.stringify({ ...next, id: undefined }),
            tx.id,
            member.household_id,
            member.user_id,
          ],
          connection,
        );
      } else if (body.action === "reconcile") {
        const match = transferCandidates(state.transactions).find(
          (p) =>
            p.outgoing.id === body.outgoing && p.incoming.id === body.incoming,
        );
        if (!match)
          return json(
            {
              error:
                "Par não corresponde aos valores, contas e datas esperados.",
            },
            400,
          );
        const reconciliationId = crypto.randomUUID();
        for (const tx of [match.outgoing, match.incoming])
          await execute(
            "UPDATE finance_transaction SET payload=? WHERE id=? AND household_id=? AND (owner_id IS NULL OR owner_id=?)",
            [
              JSON.stringify({
                ...tx,
                id: undefined,
                kind: "transfer",
                reconciliationId,
              }),
              tx.id,
              member.household_id,
              member.user_id,
            ],
            connection,
          );
      } else if (body.action === "backup") {
        {
          const incoming = body.state;
          const config = {
            ...state,
            categories: [
              ...state.categories,
              ...incoming.categories.filter(
                (c) => !state.categories.some((e) => e.id === c.id),
              ),
            ],
            rules: [
              ...incoming.rules,
              ...state.rules.filter(
                (r) => !incoming.rules.some((i) => i.id === r.id),
              ),
            ],
            budgets: { ...state.budgets, ...incoming.budgets },
            planning: incoming.planning ?? state.planning,
            settlements: incoming.settlements ?? state.settlements,
          };
          await saveSettings(
            member,
            restoreConfiguration(state, config),
            connection,
          );
          if (incoming.importProfiles)
            await savePreferences(
              member,
              { importProfiles: incoming.importProfiles },
              connection,
            );
          inserted = await insertTransactions(
            member,
            incoming.transactions,
            connection,
          );
        }
      } else if (body.action === "bulk") {
        if (!state.categories.some((c) => c.id === body.category))
          return json({ error: "Categoria inválida." }, 400);
        {
          for (const tx of state.transactions.filter((t) =>
            body.ids.includes(t.id),
          )) {
            const updated = {
              ...tx,
              category: body.category,
              ...(body.kind ? { kind: body.kind } : {}),
            };
            await execute(
              "UPDATE finance_transaction SET payload=? WHERE id=? AND household_id=? AND (owner_id IS NULL OR owner_id=?)",
              [
                JSON.stringify({ ...updated, id: undefined }),
                tx.id,
                member.household_id,
                member.user_id,
              ],
              connection,
            );
          }
          if (body.keyword) {
            state.rules.unshift({
              id: crypto.randomUUID(),
              keyword: body.keyword,
              category: body.category,
            });
            await saveSettings(member, state, connection);
          }
        }
      } else if (body.action === "planning") {
        state.planning = restoreConfiguration(state, {
          ...state,
          planning: body.planning,
        }).planning;
        await saveSettings(member, state, connection);
      } else if (body.action === "transactions") {
        if (
          body.transactions.some(
            (t) => !state.categories.some((c) => c.id === t.category),
          )
        )
          return json({ error: "Categoria inválida." }, 400);
        for (const t of body.transactions)
          if (t.receiptId && !(await receiptInHousehold(member, t.receiptId)))
            return json({ error: "Comprovante não encontrado." }, 400);
        // Only shared spending has a payer.
        inserted = await insertTransactions(
          member,
          body.transactions.map((t) => withPayer(t, t.paidBy)),
          connection,
        );
      } else if (body.action === "purchaseBought") {
        // The good and the spending it caused are saved together.
        const result = buyPurchase(state, body.id, body.input, () =>
          crypto.randomUUID(),
        );
        if (!result)
          return json(
            { error: "Compra não encontrada ou já marcada como comprada." },
            404,
          );
        state.planning = result.planning;
        await saveSettings(member, state, connection);
        inserted = await insertTransactions(
          member,
          result.transactions.map((t) => withPayer(t, t.paidBy)),
          connection,
        );
      } else if (body.action === "purchaseUnrecord") {
        const result = unrecordPurchase(
          state,
          body.id,
          new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" }),
        );
        if (!result)
          return json({ error: "Compra não encontrada ou já fora de Transações." }, 404);
        state.planning = result.planning;
        await saveSettings(member, state, connection);
        for (const id of result.remove) await setDeleted(member, id, true, connection);
      } else if (body.action === "purchaseOrphansRemove") {
        for (const t of orphanPurchaseEntries(state))
          await setDeleted(member, t.id, true, connection);
      } else if (body.action === "personalSchedule") {
        if (
          [...body.schedule.payments, ...body.schedule.inflows].some(
            (i) => i.category && !state.categories.some((c) => c.id === i.category),
          )
        )
          return json({ error: "Categoria inválida." }, 400);
        await savePreferences(
          member,
          { personalSchedule: body.schedule },
          connection,
        );
      } else if (body.action === "savedFilters") {
        await savePreferences(
          member,
          { savedFilters: body.filters },
          connection,
        );
      } else if (body.action === "forecastAssumptions") {
        await saveForecastAssumptions(member, body.assumptions.off, connection);
      } else if (body.action === "categoryParent") {
        const category = state.categories.find((c) => c.id === body.id);
        if (!category) return json({ error: "Categoria inválida." }, 400);
        const problem = parentProblem(body.id, body.parent, state.categories);
        if (problem) return json({ error: problem }, 400);
        if (body.parent) category.parent = body.parent;
        else delete category.parent;
        await saveSettings(member, state, connection);
      } else if (body.action === "personalBudget") {
        await savePreferences(
          member,
          { personalBudget: body.budget },
          connection,
        );
      } else if (body.action === "resetBudgets") {
        state.budgets = {};
        await saveSettings(member, state, connection);
      } else if (body.action === "visibility") {
        const tx = state.transactions.find((t) => t.id === body.id);
        if (!tx) return json({ error: "Lançamento não encontrado." }, 404);
        if (tx.owner !== body.owner) {
          if (tx.reconciliationId)
            return json(
              {
                error:
                  "Este lançamento faz parte de uma transferência conciliada e precisa manter a mesma visibilidade do par.",
              },
              400,
            );
          if (!(await setTransactionOwner(member, tx, body.owner, connection)))
            return json(
              {
                error:
                  "Já existe um lançamento igual com essa visibilidade. Exclua um deles antes de continuar.",
              },
              409,
            );
        }
      } else if (body.action === "moveToSchedule") {
        const result = moveToSchedule(
          state,
          body.ids,
          new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" }),
          () => crypto.randomUUID(),
        );
        if (!result.moved.length)
          return json(
            { error: "Nenhum lançamento com data futura para mover." },
            400,
          );
        if (result.planning) {
          state.planning = result.planning;
          await saveSettings(member, state, connection);
        }
        if (result.personalSchedule)
          await savePreferences(
            member,
            { personalSchedule: result.personalSchedule },
            connection,
          );
        for (const t of result.moved)
          await setDeleted(member, t.id, true, connection);
      } else if (body.action === "calendarPaid") {
        // Paying from the calendar also records the household expense, in the same transaction.
        const result = setScheduledPaid(
          state,
          {
            kind: body.kind,
            sourceId: body.id,
            date: body.date,
            personal: body.personal,
          },
          body.paid,
          {
            record: body.record,
            today: new Date().toLocaleDateString("sv-SE", {
              timeZone: "America/Cuiaba",
            }),
            id: crypto.randomUUID(),
            uuid: crypto.randomUUID(),
          },
        );
        if (!result)
          return json({ error: "Item do calendário não encontrado." }, 404);
        if (result.personalSchedule)
          await savePreferences(
            member,
            { personalSchedule: result.personalSchedule },
            connection,
          );
        else {
          state.planning = result.planning;
          await saveSettings(member, state, connection);
        }
        if (result.add)
          await insertTransactions(member, [result.add], connection);
        for (const id of result.remove)
          await setDeleted(member, id, true, connection);
      } else if (body.action === "edit") {
        const tx = state.transactions.find((t) => t.id === body.id),
          changes = body.changes;
        if (!tx) return json({ error: "Lançamento não encontrado." }, 404);
        if (!state.categories.some((c) => c.id === changes.category))
          return json({ error: "Categoria inválida." }, 400);
        if (
          tx.reconciliationId &&
          (changes.amount !== tx.amount ||
            changes.date !== tx.date ||
            changes.owner !== tx.owner ||
            (changes.kind ?? null) !== (tx.kind ?? null))
        )
          return json(
            {
              error:
                "Este lançamento faz parte de uma transferência conciliada. Só a descrição e a categoria podem mudar.",
            },
            400,
          );
        // The deduplication identity stays tied to the original data, so a later
        // re-import of the same statement still recognizes this entry.
        if (
          changes.owner !== tx.owner &&
          !(await setTransactionOwner(member, tx, changes.owner, connection))
        )
          return json(
            {
              error:
                "Já existe um lançamento igual com essa visibilidade. Exclua um deles antes de continuar.",
            },
            409,
          );
        if (
          changes.receiptId &&
          !(await receiptInHousehold(member, changes.receiptId))
        )
          return json({ error: "Comprovante não encontrado." }, 400);
        const { kind, paidBy, receiptId, tags, note, ...rest } = changes,
          merged = { ...tx, ...rest, ...(kind ? { kind } : {}) };
        if (!kind) delete merged.kind;
        if (receiptId) merged.receiptId = receiptId;
        else if (receiptId === null) delete merged.receiptId;
        if (tags?.length) merged.tags = [...new Set(tags)];
        else if (tags !== undefined) delete merged.tags;
        if (note) merged.note = note;
        else if (note !== undefined) delete merged.note;
        const updated = withPayer(
          merged,
          paidBy === undefined ? tx.paidBy : paidBy,
        );
        await execute(
          "UPDATE finance_transaction SET payload=? WHERE id=? AND household_id=? AND deleted_at=0 AND (owner_id IS NULL OR owner_id=?)",
          [
            JSON.stringify({ ...updated, id: undefined }),
            tx.id,
            member.household_id,
            member.user_id,
          ],
          connection,
        );
      } else if (body.action === "delete" || body.action === "restore")
        await setDeleted(member, body.id, body.action === "delete", connection);
      else {
        if (body.action === "category") {
          if (
            state.categories.some(
              (c) =>
                c.id === body.category.id ||
                c.name.toLowerCase() === body.category.name.toLowerCase(),
            )
          )
            return json({ error: "Categoria já existe." }, 400);
          const problem = parentProblem(
            body.category.id,
            body.category.parent ?? null,
            state.categories,
          );
          if (problem) return json({ error: problem }, 400);
          state.categories.push(body.category);
        } else {
          const category =
            body.action === "rule" ? body.rule.category : body.category;
          if (!state.categories.some((c) => c.id === category))
            return json({ error: "Categoria inválida." }, 400);
          if (body.action === "budget")
            state.budgets[body.category] = body.amount;
          else state.rules.unshift(body.rule);
        }
        await saveSettings(member, state, connection);
      }
      state = await readStateWithIds(member, connection);
      await recordChanges(member, before, state, body.action, connection);
      return json({ state, inserted });
    });
  } catch (error) {
    if (error instanceof HistoryConflict)
      return json({ error: error.message }, 409);
    return json(
      { error: "Dados inválidos. Revise os campos e tente novamente." },
      400,
    );
  }
}
