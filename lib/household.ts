import { randomBytes } from "node:crypto";
import { z } from "zod";
import { auth, googleLoginEnabled } from "./auth";
import { execute, query, transaction } from "./db";
import { mailReady } from "./mail";
import { logEvent } from "./observability";
import type { Membership } from "./store";

/** Slot 1 and 2 are the couple; 0 is the single guest outside the settlement. */
export type HouseholdPerson = {
  id: string;
  name: string;
  email: string;
  slot: number;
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

export async function householdPeople(householdId: string) {
  const people = await query<HouseholdPerson>(
    `SELECT u.id,u.name,u.email,m.slot FROM member m JOIN "user" u ON u.id=m.user_id WHERE m.household_id=?
     UNION ALL
     SELECT u.id,u.name,u.email,0 AS slot FROM household_guest g JOIN "user" u ON u.id=g.user_id WHERE g.household_id=?`,
    [householdId, householdId],
  );
  // Members by slot, then the guest.
  return people
    .map((p) => ({ ...p, slot: Number(p.slot) }))
    .sort((a, b) => (a.slot || 3) - (b.slot || 3));
}

export function nextAccess(people: HouseholdPerson[]): NextAccess | null {
  const slots = people.filter((p) => p.slot !== 0).map((p) => p.slot);
  if (slots.length < 2) return { role: "member", slot: slots.includes(1) ? 2 : 1 };
  if (!people.some((p) => p.slot === 0)) return { role: "guest" };
  return null;
}

/** How a new person can get in: Google sign-in and/or a password link by e-mail. */
export async function entryOptions() {
  return { google: googleLoginEnabled(), mail: await mailReady() };
}

/**
 * Gives a new e-mail access to the caller's household. The account gets an
 * unknown random password: the person enters with Google or sets a password
 * through the e-mailed link. Unique constraints on the member slot and on the
 * household's guest reject a concurrent second add.
 */
export async function addHouseholdPerson(by: Membership, rawEmail: string) {
  if (by.slot !== 1 && by.slot !== 2)
    throw new HouseholdError(
      "Somente os membros principais podem adicionar pessoas à casa.",
      403,
    );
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
  if (
    (await query('SELECT 1 FROM "user" WHERE lower(email)=?', [email])).length
  )
    throw new HouseholdError("Este e-mail já possui uma conta no NEXO.", 409);

  const context = await auth.$context;
  const user = await context.internalAdapter.createUser(
    {
      email,
      name: next.role === "guest" ? "Convidado" : "Cônjuge",
      emailVerified: false,
    },
    { method: "admin" },
  );
  try {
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
    await execute('DELETE FROM account WHERE "userId"=?', [user.id]);
    await execute('DELETE FROM "user" WHERE id=?', [user.id]);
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
  });
  return {
    person: {
      id: user.id,
      name: user.name,
      email,
      slot: next.role === "guest" ? 0 : next.slot,
    } satisfies HouseholdPerson,
    emailSent,
  };
}
