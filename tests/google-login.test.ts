import { test } from "node:test";
import assert from "node:assert/strict";
process.env.DATABASE_PATH = ":memory:";
delete process.env.DATABASE_URL;
process.env.BETTER_AUTH_SECRET =
  "test-only-secret-never-use-outside-isolated-tests-123456789";
process.env.BETTER_AUTH_URL = "https://nexo.example.test";
process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET = "test-only-google-secret";
const { db } = await import("../lib/db");
const { createAuth, googleLoginEnabled } = await import("../lib/auth");
const { getMigrations } = await import("better-auth/db/migration");
const { handleOAuthUserInfo } = await import("better-auth/oauth2");

const auth = createAuth(true);
await (await getMigrations(auth.options)).runMigrations();
const member = await auth.api.signUpEmail({
  body: {
    email: "membro@example.test",
    password: "TestOnly-Long-Password-2026",
    name: "Membro",
  },
});
const context = { context: await auth.$context };
// Same decision the Google callback makes, with the options from lib/auth.ts.
const googleSignIn = (email: string, emailVerified: boolean, sub: string) =>
  handleOAuthUserInfo(
    context as never,
    {
      userInfo: { id: sub, email, emailVerified, name: "Pessoa Google" },
      account: { providerId: "google", accountId: sub },
      disableSignUp: auth.options.socialProviders?.google?.disableSignUp,
    } as never,
  );
const users = () =>
  (
    db.prepare('SELECT email FROM "user" ORDER BY email').all() as {
      email: string;
    }[]
  ).map((u) => u.email);

test("login com Google só é oferecido com as duas credenciais configuradas", () => {
  assert.equal(googleLoginEnabled(), true);
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_CLIENT_SECRET;
  assert.equal(googleLoginEnabled(), false);
  assert.deepEqual(createAuth().options.socialProviders, {});
  process.env.GOOGLE_CLIENT_SECRET = secret;
});

test("botão leva ao Google com a volta para o próprio site", async () => {
  const result = (await auth.api.signInSocial({
    body: { provider: "google", callbackURL: "/?private=1" },
  })) as { url: string; redirect: boolean };
  const url = new URL(result.url);
  assert.equal(url.origin, "https://accounts.google.com");
  assert.equal(url.searchParams.get("client_id"), process.env.GOOGLE_CLIENT_ID);
  assert.equal(
    url.searchParams.get("redirect_uri"),
    "https://nexo.example.test/api/auth/callback/google",
  );
  assert.equal(url.searchParams.get("prompt"), "select_account");
  assert.match(url.searchParams.get("scope") ?? "", /email/);
});

test("conta Google desconhecida não cria usuário", async () => {
  const result = await googleSignIn("estranho@gmail.com", true, "g-estranho");
  assert.equal(result.data, null);
  assert.equal(result.error, "signup disabled");
  assert.deepEqual(users(), ["membro@example.test"]);
});

test("e-mail não verificado pelo Google não é vinculado ao membro", async () => {
  const result = await googleSignIn("membro@example.test", false, "g-falso");
  assert.equal(result.data, null);
  assert.equal(result.error, "account not linked");
  assert.equal(
    (
      db
        .prepare("SELECT count(*) c FROM account WHERE providerId='google'")
        .get() as { c: number }
    ).c,
    0,
  );
});

test("Gmail verificado do membro entra na conta existente e fica vinculado", async () => {
  const first = await googleSignIn("Membro@Example.test", true, "g-membro");
  assert.equal(first.error, null);
  assert.equal(first.data?.user.id, member.user.id);
  assert.ok(first.data?.session.token);
  const again = await googleSignIn("membro@example.test", true, "g-membro");
  assert.equal(again.data?.user.id, member.user.id);
  assert.deepEqual(users(), ["membro@example.test"]);
  const linked = db
    .prepare("SELECT userId FROM account WHERE providerId='google'")
    .all() as { userId: string }[];
  assert.deepEqual(linked, [{ userId: member.user.id }]);
});
