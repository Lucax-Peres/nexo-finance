import { randomBytes } from "node:crypto";
import { z } from "zod";
import { auth, googleLoginEnabled } from "./auth";
import { execute, query, transaction } from "./db";
import { mailReady } from "./mail";
import { logEvent } from "./observability";
import { avatarUrl } from "./profile";
import type { Membership } from "./store";

/** Slot 1 and 2 are the couple; 0 is the single guest outside the settlement. */
export type HouseholdPerson = {
  id: string;
  name: string;
  email: string;
  slot: number;
  photo: string | null;
};
export type NextAccess = { role: "member"; slot: 1 | 2 } | { role: "guest" };

export class HouseholdError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const isMember = (m: Membership) => m.slot === 1 || m.slot === 2;
function requireMember(by: Membership, action: string) {
  if (!isMember(by))
    throw new HouseholdError(
      `Somente os membros principais podem ${action}.`,
      403,
    );
}

export async function householdPeople(
  householdId: string,
): Promise<HouseholdPerson[]> {
  const people = await query<Omit<HouseholdPerson, "photo"> & { image: string | null }>(
    `SELECT u.id,u.name,u.email,u.image,m.slot FROM member m JOIN "user" u ON u.id=m.user_id WHERE m.household_id=?
     UNION ALL
     SELECT u.id,u.name,u.email,u.image,0 AS slot FROM household_guest g JOIN "user" u ON u.id=g.user_id WHERE g.household_id=?`,
    [householdId, householdId],
  );
  // Members by slot, then the guest.
  return Promise.all(
    people
      .map((p) => ({ ...p, slot: Number(p.slot) }))
      .sort((a, b) => (a.slot || 3) - (b.slot || 3))
      .map(async ({ image, ...p }) => ({
        ...p,
        photo: await avatarUrl(p.id, image),
      })),
  );
}

export async function householdName(householdId: string) {
  const [row] = await query<{ name: string }>(
    "SELECT name FROM household WHERE id=?",
    [householdId],
  );
  return row?.name ?? "Nossa casa";
}

export function nextAccess(
  people: Pick<HouseholdPerson, "slot">[],
): NextAccess | null {
  const slots = people.filter((p) => p.slot !== 0).map((p) => p.slot);
  if (slots.length < 2)
    return { role: "member", slot: slots.includes(1) ? 2 : 1 };
  if (!people.some((p) => p.slot === 0)) return { role: "guest" };
  return null;
}

/** How a new person can get in: Google sign-in and/or a password link by e-mail. */
export async function entryOptions() {
  return { google: googleLoginEnabled(), mail: await mailReady() };
}

const displayName = z
  .string()
  .transform((value) => value.replace(/\s+/g, " ").trim())
  .pipe(z.string().min(2).max(40));

export async function renameHousehold(by: Membership, raw: string) {
  requireMember(by, "renomear a casa");
  const name = displayName.safeParse(raw);
  if (!name.success)
    throw new HouseholdError("Use de 2 a 40 caracteres no nome da casa.");
  await execute("UPDATE household SET name=? WHERE id=?", [
    name.data,
    by.household_id,
  ]);
  return name.data;
}

export function parsePersonName(raw: string) {
  const name = displayName.safeParse(raw);
  if (!name.success)
    throw new HouseholdError("Use de 2 a 40 caracteres no seu nome.");
  return name.data;
}

/**
 * Gives an e-mail access to the caller's household. A new account gets an
 * unknown random password: the person enters with Google or sets a password
 * through the e-mailed link. An existing account without any household (a
 * guest whose access was removed) is attached again. Unique constraints on
 * the member slot and on the household's guest reject a concurrent second add.
 */
export async function addHouseholdPerson(by: Membership, rawEmail: string) {
  requireMember(by, "adicionar pessoas à casa");
  const parsed = z.email().max(254).safeParse(rawEmail.trim().toLowerCase());
  if (!parsed.success) throw new HouseholdError("Informe um e-mail válido.");
  const email = parsed.data;
  const entry = await entryOptions();
  if (!entry.google && !entry.mail)
    throw new HouseholdError(
      "Ative o login com Google ou configure o envio de e-mail em Central NEXO → Integrações antes de adicionar alguém.",
    );
  const next = nextAccess(await householdPeople(by.household_id));
  if (!next)
    throw new HouseholdError(
      "A casa já está completa: dois membros e um convidado.",
      409,
    );

  const [existing] = await query<{ id: string; name: string }>(
    'SELECT id,name FROM "user" WHERE lower(email)=?',
    [email],
  );
  if (
    existing &&
    (
      await query(
        "SELECT 1 FROM member WHERE user_id=? UNION ALL SELECT 1 FROM household_guest WHERE user_id=?",
        [existing.id, existing.id],
      )
    ).length
  )
    throw new HouseholdError("Este e-mail já tem acesso a uma casa.", 409);

  const context = await auth.$context;
  const user =
    existing ??
    (await context.internalAdapter.createUser(
      {
        email,
        name: next.role === "guest" ? "Convidado" : "Cônjuge",
        emailVerified: false,
      },
      { method: "admin" },
    ));
  try {
    if (!existing)
      await context.internalAdapter.linkAccount({
        userId: user.id,
        providerId: "credential",
        accountId: user.id,
        password: await context.password.hash(
          randomBytes(48).toString("base64url"),
        ),
      });
    await transaction(async (connection) => {
      if (next.role === "guest")
        await execute(
          "INSERT INTO household_guest(user_id,household_id) VALUES (?,?)",
          [user.id, by.household_id],
          connection,
        );
      else
        await execute(
          "INSERT INTO member(user_id,household_id,slot) VALUES (?,?,?)",
          [user.id, by.household_id, next.slot],
          connection,
        );
    });
  } catch {
    if (!existing) {
      await execute('DELETE FROM account WHERE "userId"=?', [user.id]);
      await execute('DELETE FROM "user" WHERE id=?', [user.id]);
    }
    throw new HouseholdError(
      "A casa mudou enquanto o acesso era criado. Atualize e tente novamente.",
      409,
    );
  }

  let emailSent = false;
  if (entry.mail)
    try {
      await auth.api.requestPasswordReset({
        body: {
          email,
          redirectTo: (process.env.BETTER_AUTH_URL ?? "") + "/?private=1",
        },
      });
      emailSent = true;
    } catch {
      // The access exists; the person can still use Google or ask for a new link.
    }
  logEvent("info", "household_person_added", {
    role: next.role,
    emailSent,
    returning: Boolean(existing),
  });
  return {
    person: {
      id: user.id,
      name: user.name,
      email,
      slot: next.role === "guest" ? 0 : next.slot,
      photo: null,
    } satisfies HouseholdPerson,
    emailSent,
  };
}

/**
 * Ends the guest's access and signs them out everywhere. The account and its
 * personal entries stay, so adding the same e-mail again restores them; the
 * couple's members cannot be removed, since the settlement depends on both.
 */
export async function removeGuest(by: Membership, userId: string) {
  requireMember(by, "remover acessos");
  const removed = await execute(
    "DELETE FROM household_guest WHERE user_id=? AND household_id=?",
    [userId, by.household_id],
  );
  if (!removed)
    throw new HouseholdError(
      "Só o acesso de convidado pode ser removido.",
      404,
    );
  await execute('DELETE FROM session WHERE "userId"=?', [userId]);
  logEvent("info", "household_guest_removed");
}
