import { execute, query } from "./db";
import type { Membership } from "./store";

const MAX_BYTES = 300 * 1024;
export const imageTypes = {
  jpeg: {
    mime: "image/jpeg",
    magic: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  png: {
    mime: "image/png",
    magic: (b: Buffer) =>
      b
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  webp: {
    mime: "image/webp",
    magic: (b: Buffer) =>
      b.subarray(0, 4).toString("latin1") === "RIFF" &&
      b.subarray(8, 12).toString("latin1") === "WEBP",
  },
} as const;

/**
 * Parses a data URL from the photo picker. The bytes must really be a JPEG,
 * PNG or WebP (checked by signature, not by the declared type) and small.
 */
export function parsePhoto(dataUrl: string) {
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(
    dataUrl,
  );
  if (!match) return null;
  const kind = imageTypes[match[1] as keyof typeof imageTypes],
    bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > MAX_BYTES || !kind.magic(bytes))
    return null;
  return { contentType: kind.mime, data: match[2] };
}

/** URL the app shows: the uploaded photo (versioned for caching), else the login provider's picture. */
export async function avatarUrl(userId: string, fallback?: string | null) {
  const [row] = await query<{ updated_at: number | string }>(
    "SELECT updated_at FROM profile_photo WHERE user_id=?",
    [userId],
  );
  return row
    ? `/api/profile?photo=${encodeURIComponent(userId)}&v=${Number(row.updated_at)}`
    : (fallback ?? null);
}

export async function savePhoto(
  member: Membership,
  photo: { contentType: string; data: string },
) {
  await execute(
    "INSERT INTO profile_photo(user_id,household_id,content_type,data,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET household_id=excluded.household_id,content_type=excluded.content_type,data=excluded.data,updated_at=excluded.updated_at",
    [
      member.user_id,
      member.household_id,
      photo.contentType,
      photo.data,
      Date.now(),
    ],
  );
}

export async function removePhoto(member: Membership) {
  await execute("DELETE FROM profile_photo WHERE user_id=?", [member.user_id]);
}

/** A photo is visible only to members of the same household. */
export async function readPhoto(member: Membership, userId: string) {
  const [row] = await query<{ content_type: string; data: string }>(
    "SELECT content_type,data FROM profile_photo WHERE user_id=? AND household_id=?",
    [userId, member.household_id],
  );
  return row
    ? { contentType: row.content_type, bytes: Buffer.from(row.data, "base64") }
    : null;
}
