import { query, execute, transaction, type Connection } from "./db";
import {
  emptyState,
  fingerprint,
  withDefaultCategories,
  type Transaction,
  type State,
} from "./domain";
import { personalBudgetSchema } from "./personal-budget";
import { personalScheduleSchema } from "./planning";
import { savedFiltersSchema } from "./transaction-filters";
import { forecastAssumptionsSchema, splitAssumptions } from "./month-end";
import { pixKeysSchema } from "./pix";
export type Membership = {
  user_id: string;
  household_id: string;
  /** 0 is an invited guest outside the couple's two-person settlement. */
  slot: number;
};
export async function membership(userId: string) {
  const [member] = await query<Membership>(
    "SELECT user_id,household_id,slot FROM member WHERE user_id=?",
    [userId],
  );
  if (member) return member;
  const [guest] = await query<Omit<Membership, "slot">>(
    "SELECT user_id,household_id FROM household_guest WHERE user_id=?",
    [userId],
  );
  return guest ? { ...guest, slot: 0 } : undefined;
}
export async function readStateWithIds(
  member: Membership,
  connection?: Connection,
): Promise<State> {
  const [settings] = await query<{ payload: string }>(
    "SELECT payload FROM household_settings WHERE household_id=?",
    [member.household_id],
    connection,
  );
  const config = {
    ...emptyState(),
    ...(settings ? JSON.parse(settings.payload) : {}),
  };
  // The couple's Pix keys (a CPF, a phone) are for the two members only, not
  // for an invited guest. saveSettings keeps them when a guest saves.
  const pixKeys = pixKeysSchema.safeParse(config.pixKeys);
  delete config.pixKeys;
  delete config.coupleNames;
  // The household's forecast switches; each member's private ones are added below.
  const householdForecast = forecastAssumptionsSchema.safeParse(
    config.forecastAssumptions,
  );
  delete config.forecastAssumptions;
  if (member.slot !== 0 && pixKeys.success && pixKeys.data.length)
    config.pixKeys = pixKeys.data;
  const rows = await query<{
    id: string;
    payload: string;
    owner_id: string | null;
  }>(
    "SELECT id,payload,owner_id FROM finance_transaction WHERE household_id=? AND (owner_id IS NULL OR owner_id=?) AND deleted_at=0",
    [member.household_id, member.user_id],
    connection,
  );
  const preferences = (
    await query<{ payload: string }>(
      "SELECT payload FROM finance_preferences WHERE user_id=? AND household_id=?",
      [member.user_id, member.household_id],
      connection,
    )
  )[0];
  const personalBudget = personalBudgetSchema.safeParse(
    preferences ? JSON.parse(preferences.payload).personalBudget : undefined,
  );
  const personalSchedule = personalScheduleSchema.safeParse(
    preferences ? JSON.parse(preferences.payload).personalSchedule : undefined,
  );
  const savedFilters = savedFiltersSchema.safeParse(
    preferences ? JSON.parse(preferences.payload).savedFilters : undefined,
  );
  const forecastAssumptions = forecastAssumptionsSchema.safeParse(
    preferences
      ? JSON.parse(preferences.payload).forecastAssumptions
      : undefined,
  );
  const transactions: Transaction[] = rows.map((r) => ({
    ...JSON.parse(r.payload),
    id: r.id,
    owner: r.owner_id === null ? "shared" : "me",
  }));
  const shared = transactions.filter((t) => t.owner === "shared");
  // Before the household kept them, each member saved every switch in their own
  // preferences: their household part counts for both until someone saves again.
  const householdOff = householdForecast.success
    ? householdForecast.data.off
    : (
        await query<{ payload: string }>(
          "SELECT payload FROM finance_preferences WHERE household_id=? ORDER BY user_id",
          [member.household_id],
          connection,
        )
      ).flatMap((p) => {
        const saved = forecastAssumptionsSchema.safeParse(
          JSON.parse(p.payload).forecastAssumptions,
        );
        return saved.success
          ? splitAssumptions(saved.data.off, shared).household
          : [];
      });
  const forecastOff = [
    ...new Set([
      ...householdOff,
      ...(forecastAssumptions.success
        ? splitAssumptions(forecastAssumptions.data.off, shared).personal
        : []),
    ]),
  ];
  // Names only: the couple sees each other's name in the settlement screen.
  const members = await query<{ slot: number | string; name: string | null }>(
    'SELECT m.slot AS slot, u.name AS name FROM member m JOIN "user" u ON u.id=m.user_id WHERE m.household_id=? ORDER BY m.slot',
    [member.household_id],
    connection,
  );
  return {
    ...config,
    members: members.map((m) => ({
      slot: Number(m.slot) === 2 ? 2 : 1,
      name: m.name ?? "",
    })),
    categories: withDefaultCategories(config.categories),
    importProfiles: preferences
      ? (JSON.parse(preferences.payload).importProfiles ?? [])
      : [],
    notificationSettings: preferences
      ? (JSON.parse(preferences.payload).notificationSettings ?? {
          emailAlerts: false,
          monthlySummary: false,
        })
      : { emailAlerts: false, monthlySummary: false },
    viewerSlot: member.slot,
    ...(personalBudget.success ? { personalBudget: personalBudget.data } : {}),
    ...(personalSchedule.success
      ? { personalSchedule: personalSchedule.data }
      : {}),
    savedFilters: savedFilters.success ? savedFilters.data : [],
    ...(forecastOff.length ||
    householdForecast.success ||
    forecastAssumptions.success
      ? { forecastAssumptions: { off: forecastOff } }
      : {}),
    transactions,
  };
}
export const readState = readStateWithIds;
const identityKey = (tx: Transaction, ownerId: string | null) =>
  fingerprint({ ...tx, owner: "me" }) + `:${ownerId ?? "shared"}`;
// Visibility is part of the deduplication identity, so owner_id and fingerprint change together.
// Returns false, without writing, when an active identical entry already has the target visibility.
export async function setTransactionOwner(
  member: Membership,
  tx: Transaction,
  owner: "me" | "shared",
  connection: Connection,
) {
  const ownerId = owner === "shared" ? null : member.user_id,
    key = identityKey(tx, ownerId);
  const [twin] = await query<{ id: string; deleted_at: number | string }>(
    "SELECT id,deleted_at FROM finance_transaction WHERE household_id=? AND fingerprint=? AND id<>?",
    [member.household_id, key, tx.id],
    connection,
  );
  // deleted_at arrives as a string from PostgreSQL BIGINT columns.
  if (twin && Number(twin.deleted_at) === 0) return false;
  // A deleted entry must not block the move; it stays restorable under a retired key.
  if (twin)
    await execute(
      "UPDATE finance_transaction SET fingerprint=? WHERE id=? AND household_id=?",
      [`retired:${twin.id}:${key}`, twin.id, member.household_id],
      connection,
    );
  await execute(
    "UPDATE finance_transaction SET owner_id=?,fingerprint=?,payload=? WHERE id=? AND household_id=? AND deleted_at=0 AND (owner_id IS NULL OR owner_id=?)",
    [
      ownerId,
      key,
      JSON.stringify({ ...tx, id: undefined, owner }),
      tx.id,
      member.household_id,
      member.user_id,
    ],
    connection,
  );
  return true;
}
export async function insertTransactions(
  member: Membership,
  txs: Transaction[],
  existingConnection?: Connection,
) {
  const write = async (connection: Connection) => {
    let inserted = 0;
    for (const tx of txs) {
      const owner = tx.owner === "shared" ? null : member.user_id;
      const key = identityKey(tx, owner);
      const id = crypto.randomUUID();
      const rows = await query<{ id: string }>(
        "INSERT INTO finance_transaction(id,household_id,owner_id,fingerprint,payload) VALUES (?,?,?,?,?) ON CONFLICT(household_id,fingerprint) DO NOTHING RETURNING id",
        [
          id,
          member.household_id,
          owner,
          key,
          JSON.stringify({ ...tx, id: undefined }),
        ],
        connection,
      );
      inserted += rows.some((row) => row.id === id) ? 1 : 0;
    }
    return inserted;
  };
  return existingConnection ? write(existingConnection) : transaction(write);
}
export async function saveSettings(
  member: Membership,
  state: State,
  connection?: Connection,
) {
  const {
    transactions: _,
    importProfiles: _profiles,
    viewerSlot: _slot,
    members: _members,
    notificationSettings: _notifications,
    personalBudget: _personalBudget,
    personalSchedule: _personalSchedule,
    savedFilters: _savedFilters,
    forecastAssumptions: _forecastAssumptions,
    coupleNames: _coupleNames,
    ...settings
  } = state;
  const [old] = await query<{ payload: string }>(
    "SELECT payload FROM household_settings WHERE household_id=?",
    [member.household_id],
    connection,
  );
  const stored = old ? JSON.parse(old.payload) : {};
  // A guest never reads the Pix keys (see readStateWithIds): keep the stored ones.
  if (member.slot === 0) {
    if (stored.pixKeys) settings.pixKeys = stored.pixKeys;
    else delete settings.pixKeys;
  }
  // The state carries the viewer's private forecast switches too, so the
  // household's are kept as stored; saveForecastAssumptions changes them.
  await execute(
    "INSERT INTO household_settings(household_id,payload) VALUES (?,?) ON CONFLICT(household_id) DO UPDATE SET payload=excluded.payload",
    [
      member.household_id,
      JSON.stringify({
        ...settings,
        ...(stored.forecastAssumptions
          ? { forecastAssumptions: stored.forecastAssumptions }
          : {}),
      }),
    ],
    connection,
  );
}
/**
 * Saves the forecast switches the viewer sees: the household's part for both
 * members, the part from the viewer's personal entries in their preferences.
 */
export async function saveForecastAssumptions(
  member: Membership,
  off: string[],
  connection?: Connection,
) {
  const shared = (
    await query<{ payload: string }>(
      "SELECT payload FROM finance_transaction WHERE household_id=? AND owner_id IS NULL AND deleted_at=0",
      [member.household_id],
      connection,
    )
  ).map((r) => JSON.parse(r.payload) as Transaction);
  const { household, personal } = splitAssumptions(off, shared);
  const [old] = await query<{ payload: string }>(
    "SELECT payload FROM household_settings WHERE household_id=?",
    [member.household_id],
    connection,
  );
  await execute(
    "INSERT INTO household_settings(household_id,payload) VALUES (?,?) ON CONFLICT(household_id) DO UPDATE SET payload=excluded.payload",
    [
      member.household_id,
      JSON.stringify({
        ...(old ? JSON.parse(old.payload) : {}),
        forecastAssumptions: { off: household },
      }),
    ],
    connection,
  );
  await savePreferences(
    member,
    { forecastAssumptions: { off: personal } },
    connection,
  );
}
export async function setDeleted(
  member: Membership,
  id: string,
  deleted: boolean,
  connection?: Connection,
) {
  return execute(
    "UPDATE finance_transaction SET deleted_at=? WHERE id=? AND household_id=? AND (owner_id IS NULL OR owner_id=?)",
    [deleted ? Date.now() : 0, id, member.household_id, member.user_id],
    connection,
  );
}
export async function savePreferences(
  member: Membership,
  patch: Record<string, unknown>,
  connection?: Connection,
) {
  const [old] = await query<{ payload: string }>(
    "SELECT payload FROM finance_preferences WHERE user_id=? AND household_id=?",
    [member.user_id, member.household_id],
    connection,
  );
  await execute(
    "INSERT INTO finance_preferences(user_id,household_id,payload) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET payload=excluded.payload",
    [
      member.user_id,
      member.household_id,
      JSON.stringify({ ...(old ? JSON.parse(old.payload) : {}), ...patch }),
    ],
    connection,
  );
}
export async function restoreTransactions(
  member: Membership,
  txs: Transaction[],
  connection: Connection,
) {
  let inserted = 0;
  for (const tx of txs) {
    const owner = tx.owner === "shared" ? null : member.user_id,
      key = identityKey(tx, owner);
    const [existing] = await query<{ id: string }>(
      "SELECT id FROM finance_transaction WHERE household_id=? AND fingerprint=? AND (owner_id IS NULL OR owner_id=?)",
      [member.household_id, key, member.user_id],
      connection,
    );
    if (existing)
      await execute(
        "UPDATE finance_transaction SET payload=?,deleted_at=0 WHERE id=? AND household_id=? AND (owner_id IS NULL OR owner_id=?)",
        [
          JSON.stringify({ ...tx, id: undefined }),
          existing.id,
          member.household_id,
          member.user_id,
        ],
        connection,
      );
    else inserted += await insertTransactions(member, [tx], connection);
  }
  return inserted;
}
// Retain identities introduced after a snapshot: another member's private rows may reference them.
export function restoreConfiguration(current: State, snapshot: State): State {
  const keep = <T extends { id: string }>(restored: T[], present: T[]) => [
    ...restored,
    ...present.filter((item) => !restored.some((old) => old.id === item.id)),
  ];
  return {
    ...current,
    ...snapshot,
    categories: keep(snapshot.categories, current.categories),
    planning: snapshot.planning
      ? {
          ...snapshot.planning,
          cards: keep(snapshot.planning.cards, current.planning?.cards ?? []),
          bills: keep(snapshot.planning.bills, current.planning?.bills ?? []),
        }
      : current.planning,
  };
}
