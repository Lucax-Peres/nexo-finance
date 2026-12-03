import { query, execute, type Connection } from "./db";
import {
  readStateWithIds,
  saveSettings,
  setTransactionOwner,
  type Membership,
} from "./store";
import type { State, Transaction } from "./domain";
export class HistoryConflict extends Error {}
export function settingsOf(state: State) {
  const {
    transactions: _,
    viewerSlot: _slot,
    // Read from the accounts at request time, not household settings.
    members: _members,
    importProfiles: _profiles,
    notificationSettings: _notifications,
    // Private to its owner; household history entries are visible to both members.
    personalBudget: _personalBudget,
    personalSchedule: _personalSchedule,
    savedFilters: _savedFilters,
    forecastAssumptions: _forecastAssumptions,
    // Each member edits only their own key: undoing someone else's change
    // must not bring an old key back, and a guest never sees them.
    pixKeys: _pixKeys,
    coupleNames: _coupleNames,
    ...settings
  } = state;
  return settings;
}
type Change = { before: Transaction | null; after: Transaction | null };
export type HistoryPayload =
  | { type: "transactions"; changes: Change[] }
  | {
      type: "settings";
      before: ReturnType<typeof settingsOf>;
      after: ReturnType<typeof settingsOf>;
    };
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
export async function recordChanges(
  member: Membership,
  before: State,
  after: State,
  action: string,
  connection: Connection,
) {
  const old = new Map(before.transactions.map((t) => [t.id, t])),
    fresh = new Map(after.transactions.map((t) => [t.id, t])),
    shared: Change[] = [],
    personal: Change[] = [];
  for (const id of new Set([...old.keys(), ...fresh.keys()])) {
    const previous = old.get(id) ?? null,
      next = fresh.get(id) ?? null;
    if (canonical(previous) === canonical(next)) continue;
    ((previous ?? next)!.owner === "shared" ? shared : personal).push({
      before: previous,
      after: next,
    });
  }
  if (shared.length)
    await write(
      member,
      null,
      action,
      { type: "transactions", changes: shared },
      connection,
    );
  if (personal.length)
    await write(
      member,
      member.user_id,
      action,
      { type: "transactions", changes: personal },
      connection,
    );
  const previous = settingsOf(before),
    next = settingsOf(after);
  if (canonical(previous) !== canonical(next))
    await write(
      member,
      null,
      action,
      { type: "settings", before: previous, after: next },
      connection,
    );
}
async function write(
  member: Membership,
  owner: string | null,
  action: string,
  payload: HistoryPayload,
  connection: Connection,
) {
  await execute(
    "INSERT INTO finance_audit(id,household_id,owner_id,actor_id,action,created_at,payload) VALUES (?,?,?,?,?,?,?)",
    [
      crypto.randomUUID(),
      member.household_id,
      owner,
      member.user_id,
      action,
      Date.now(),
      JSON.stringify(payload),
    ],
    connection,
  );
}
export async function listHistory(member: Membership) {
  const rows = await query<{
    id: string;
    action: string;
    created_at: number | string;
    payload: string;
    name: string | null;
    actor_id: string;
  }>(
    'SELECT a.id,a.action,a.created_at,a.actor_id,a.payload,u.name FROM finance_audit a LEFT JOIN "user" u ON u.id=a.actor_id WHERE a.household_id=? AND (a.owner_id IS NULL OR a.owner_id=?) ORDER BY a.created_at DESC,a.id DESC LIMIT 100',
    [member.household_id, member.user_id],
  );
  return rows.map((r) => {
    const data = JSON.parse(r.payload) as HistoryPayload;
    return {
      id: r.id,
      action: r.action,
      date: Number(r.created_at),
      actor:
        r.actor_id === member.user_id
          ? "Você"
          : r.name && r.name !== "Você"
            ? r.name
            : "Outro membro",
      description:
        data.type === "transactions"
          ? data.changes.length === 1
            ? (data.changes[0].after ?? data.changes[0].before)!.description
            : `${data.changes.length} lançamentos ${data.changes[0].after?.owner === "shared" || data.changes[0].before?.owner === "shared" ? "compartilhados" : "pessoais"}`
          : "Configurações compartilhadas",
      type: data.type,
    };
  });
}
export async function undoHistory(
  member: Membership,
  id: string,
  connection: Connection,
) {
  const [row] = await query<{ payload: string }>(
    "SELECT payload FROM finance_audit WHERE id=? AND household_id=? AND (owner_id IS NULL OR owner_id=?)",
    [id, member.household_id, member.user_id],
    connection,
  );
  if (!row) throw new HistoryConflict("Alteração não encontrada.");
  const change = JSON.parse(row.payload) as HistoryPayload,
    current = await readStateWithIds(member, connection);
  if (change.type === "settings") {
    if (canonical(settingsOf(current)) !== canonical(change.after))
      throw new HistoryConflict(
        "As configurações atuais não correspondem mais a esta versão. Revise as alterações mais recentes.",
      );
    const references = await query<{ payload: string }>(
      "SELECT payload FROM finance_transaction WHERE household_id=? AND deleted_at=0",
      [member.household_id],
      connection,
    );
    const active = references.map(
      (row) => JSON.parse(row.payload) as Transaction,
    );
    const removedCategories = current.categories.filter(
      (c) => !change.before.categories.some((old) => old.id === c.id),
    );
    if (active.some((t) => removedCategories.some((c) => c.id === t.category)))
      throw new HistoryConflict(
        "Há lançamentos da casa que usam uma categoria desta configuração. Preserve a categoria ou revise suas referências antes de reverter.",
      );
    const removedCards = (current.planning?.cards ?? []).filter(
      (c) => !change.before.planning?.cards.some((old) => old.id === c.id),
    );
    if (active.some((t) => removedCards.some((c) => c.id === t.cardId)))
      throw new HistoryConflict(
        "Há lançamentos da casa vinculados a um cartão que seria removido. Preserve o cartão antes de reverter.",
      );
    const removedBills = (current.planning?.bills ?? []).filter(
      (b) => !change.before.planning?.bills.some((old) => old.id === b.id),
    );
    if (
      active.some((t) => removedBills.some((b) => b.id === t.recurringBillId))
    )
      throw new HistoryConflict(
        "Há lançamentos da casa vinculados a uma recorrência que seria removida. Preserve a recorrência antes de reverter.",
      );
    await saveSettings(member, { ...current, ...change.before }, connection);
  } else {
    const present = new Map(current.transactions.map((t) => [t.id, t]));
    for (const entry of change.changes) {
      const tx = (entry.after ?? entry.before)!;
      if (canonical(present.get(tx.id) ?? null) !== canonical(entry.after))
        throw new HistoryConflict(
          "Um lançamento mudou depois desta alteração. O lote não foi revertido.",
        );
    }
    for (const entry of change.changes) {
      const tx = (entry.after ?? entry.before)!;
      if (
        entry.before &&
        entry.after &&
        entry.before.owner !== entry.after.owner
      ) {
        const restored = await setTransactionOwner(
          member,
          entry.before,
          entry.before.owner === "shared" ? "shared" : "me",
          connection,
        );
        if (!restored)
          throw new HistoryConflict(
            "Já existe um lançamento igual com a visibilidade anterior. O lote não foi revertido.",
          );
      } else if (entry.before)
        await execute(
          "UPDATE finance_transaction SET payload=?,deleted_at=0 WHERE id=? AND household_id=? AND (owner_id IS NULL OR owner_id=?)",
          [
            JSON.stringify({ ...entry.before, id: undefined }),
            tx.id,
            member.household_id,
            member.user_id,
          ],
          connection,
        );
      else
        await execute(
          "UPDATE finance_transaction SET deleted_at=? WHERE id=? AND household_id=? AND (owner_id IS NULL OR owner_id=?)",
          [Date.now(), tx.id, member.household_id, member.user_id],
          connection,
        );
    }
  }
}
