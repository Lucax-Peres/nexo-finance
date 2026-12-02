import { betterAuth } from "better-auth";
import { twoFactor } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { sendPasswordLink } from "./mail";
import { nextCookies } from "better-auth/next-js";
import { getAuthDatabase } from "./db";

// Google sign-in is offered only when both OAuth credentials are configured.
export const googleLoginEnabled = () =>
  Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export function createAuth(bootstrap = false) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32 || secret.startsWith("replace-"))
    throw Error(
      "Configure BETTER_AUTH_SECRET com pelo menos 32 caracteres aleatórios. Execute npm run setup.",
    );
  return betterAuth({
    database: getAuthDatabase(),
    secret,
    baseURL: process.env.BETTER_AUTH_URL || "http://127.0.0.1:3000",
    emailAndPassword: {
      enabled: true,
      disableSignUp: !bootstrap,
      minPasswordLength: 12,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) =>
        sendPasswordLink(user.email, url),
    },
    // Google never creates accounts: it signs in an existing household member
    // whose address Google has verified, linking that Google account on first use.
    // Local addresses are not marked verified, which is safe only because
    // sign-up is closed and accounts are provisioned by the administrator.
    socialProviders: googleLoginEnabled()
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            disableSignUp: true,
            prompt: "select_account",
          },
        }
      : {},
    account: {
      accountLinking: { enabled: true, requireLocalEmailVerified: false },
    },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: { "/sign-in/email": { window: 60, max: 5 } },
    },
    advanced: {
      useSecureCookies:
        process.env.BETTER_AUTH_URL?.startsWith("https://") ?? false,
      // Production does not run Better Auth's migration script: the app adds
      // missing tables itself (lib/db.ts, e.g. passkey) before handling auth
      // requests. The runtime check would reject requests first, so it is off.
      database: { validateSchema: false },
    },
    plugins: [
      twoFactor({ issuer: "NEXO Finance" }),
      // Face ID, Touch ID or the phone's fingerprint. Registering one needs a
      // signed-in session, so only existing members can add a passkey.
      passkey({ rpName: "NEXO Finance" }),
      nextCookies(),
    ],
  });
}
export const auth = createAuth();
