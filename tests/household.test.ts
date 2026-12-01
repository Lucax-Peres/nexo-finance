import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";

test("membro adiciona o segundo membro e depois um convidado, respeitando o limite da casa", async () => {
  mkdirSync("work", { recursive: true });
  Object.assign(process.env, {
    DATABASE_PATH: `./work/household-${crypto.randomUUID()}.sqlite`,
    BETTER_AUTH_SECRET: "isolated-household-test-secret-1234567890123456789",
    BETTER_AUTH_URL: "http://127.0.0.1:3000",
    GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "test-only-google-secret",
  });
  delete process.env.DATABASE_URL;
  delete process.env.SMTP_HOST;
  const run = (script: string, extra: Record<string, string> = {}) =>
    execFileSync(process.execPath, ["--import", "tsx", script], {
      env: { ...process.env, ...extra },
      stdio: "pipe",
    });
  run("scripts/setup.ts");
  run("scripts/provision.ts", {
    NEXO_USER_EMAIL: "first@example.test",
    NEXO_USER_PASSWORD: "OnlyForTest-long-password1",
    NEXO_PARTNER_EMAIL: "",
  });
  const {
    addHouseholdPerson,
    householdName,
    householdPeople,
    HouseholdError,
    removeGuest,
    renameHousehold,
  } = await import("../lib/household");
  const { membership } = await import("../lib/store");
  const { query, closeDatabase } = await import("../lib/db");
  try {
    const [{ id }] = await query<{ id: string }>('SELECT id FROM "user"');
    const first = (await membership(id))!;
    const rejects = (promise: Promise<unknown>, status: number) =>
      assert.rejects(
        promise,
        (error) => error instanceof HouseholdError && error.status === status,
      );

    await rejects(addHouseholdPerson(first, "não é e-mail"), 400);
    await rejects(addHouseholdPerson(first, "FIRST@example.test"), 409);
    // Without Google sign-in or e-mail delivery the new person could never get in.
    const clientId = process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_ID;
    await rejects(addHouseholdPerson(first, "partner@example.test"), 400);
    process.env.GOOGLE_CLIENT_ID = clientId;

    const partner = await addHouseholdPerson(first, " Partner@Example.test ");
    assert.equal(partner.person.slot, 2);
    assert.equal(partner.person.email, "partner@example.test");
    assert.equal(partner.emailSent, false);

    const guest = await addHouseholdPerson(first, "guest@example.test");
    assert.equal(guest.person.slot, 0);
    const guestAccess = (await membership(guest.person.id))!;
    assert.equal(guestAccess.slot, 0);
    await rejects(addHouseholdPerson(guestAccess, "other@example.test"), 403);

    await rejects(addHouseholdPerson(first, "fourth@example.test"), 409);
    assert.deepEqual(
      (await householdPeople(first.household_id)).map((p) => p.slot),
      [1, 2, 0],
    );
    // Each new person got a credential with an unknown password, and no stray user was left behind.
    assert.equal(
      (await query("SELECT 1 FROM account WHERE \"providerId\"='credential'"))
        .length,
      3,
    );
    assert.equal((await query('SELECT 1 FROM "user"')).length, 3);

    // Renaming the house is for members; names are trimmed and bounded.
    assert.equal(
      await renameHousehold(first, "  Casa   da Praia "),
      "Casa da Praia",
    );
    assert.equal(await householdName(first.household_id), "Casa da Praia");
    await rejects(renameHousehold(first, "x"), 400);
    await rejects(renameHousehold(guestAccess, "Outra casa"), 403);

    // Only the guest can be removed, and only by a member; the account stays.
    const partnerAccess = (await membership(partner.person.id))!;
    await rejects(removeGuest(guestAccess, guest.person.id), 403);
    await rejects(removeGuest(first, partner.person.id), 404);
    await removeGuest(partnerAccess, guest.person.id);
    assert.equal(await membership(guest.person.id), undefined);
    assert.equal((await query('SELECT 1 FROM "user"')).length, 3);

    // Inviting the same e-mail again restores that account instead of creating another.
    const back = await addHouseholdPerson(first, "guest@example.test");
    assert.equal(back.person.id, guest.person.id);
    assert.equal((await membership(guest.person.id))?.slot, 0);
    assert.equal((await query('SELECT 1 FROM "user"')).length, 3);
    await rejects(addHouseholdPerson(first, "partner@example.test"), 409);
  } finally {
    await closeDatabase();
  }
});

test("a vaga livre de membro é preenchida antes da vaga de convidado", async () => {
  const { nextAccess } = await import("../lib/household");
  assert.deepEqual(nextAccess([]), { role: "member", slot: 1 });
  assert.deepEqual(nextAccess([{ slot: 2 }]), { role: "member", slot: 1 });
  assert.deepEqual(nextAccess([{ slot: 1 }, { slot: 2 }]), { role: "guest" });
  assert.equal(nextAccess([{ slot: 1 }, { slot: 2 }, { slot: 0 }]), null);
});
