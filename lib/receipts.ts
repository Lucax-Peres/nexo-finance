import { execute, query } from "./db";
import { imageTypes } from "./profile";
import { readStateWithIds, type Membership } from "./store";

/** A receipt photo is compressed on the phone; this is generous for that. */
export const MAX_RECEIPT_BYTES = 900 * 1024;

export function parseReceipt(dataUrl: string) {
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(
    dataUrl,
  );
  if (!match) return null;
  const kind = imageTypes[match[1] as keyof typeof imageTypes],
    bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > MAX_RECEIPT_BYTES || !kind.magic(bytes))
    return null;
  return { contentType: kind.mime, data: match[2] };
}

export async function saveReceipt(
  member: Membership,
  photo: { contentType: string; data: string },
) {
  const id = crypto.randomUUID();
  await execute(
    "INSERT INTO finance_receipt(id,household_id,user_id,content_type,data,created_at) VALUES (?,?,?,?,?,?)",
    [id, member.household_id, member.user_id, photo.contentType, photo.data, Date.now()],
  );
  return id;
}

/** Whether `id` is a receipt of this household (a transaction may point to it). */
export async function receiptInHousehold(member: Membership, id: string) {
  const [row] = await query<{ id: string }>(
    "SELECT id FROM finance_receipt WHERE id=? AND household_id=?",
    [id, member.household_id],
  );
  return Boolean(row);
}

/**
 * The photo, for a member who can see an entry that points to it, or who sent
 * it (between sending and saving the entry). A personal entry's receipt stays
 * private like the entry.
 */
export async function readReceipt(member: Membership, id: string) {
  const [row] = await query<{ user_id: string; content_type: string; data: string }>(
    "SELECT user_id,content_type,data FROM finance_receipt WHERE id=? AND household_id=?",
    [id, member.household_id],
  );
  if (!row) return null;
  if (row.user_id !== member.user_id) {
    const state = await readStateWithIds(member);
    if (!state.transactions.some((t) => t.receiptId === id)) return null;
  }
  return { contentType: row.content_type, bytes: Buffer.from(row.data, "base64") };
}

/** Only who sent it removes it; the entry keeps working without the photo. */
export async function removeReceipt(member: Membership, id: string) {
  await execute(
    "DELETE FROM finance_receipt WHERE id=? AND household_id=? AND user_id=?",
    [id, member.household_id, member.user_id],
  );
}
