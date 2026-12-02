import { auth } from "./auth";
import { membership } from "./store";
import { initializeDatabase } from "./db";
export async function requestMember(request: Request) {
  await initializeDatabase();
  const session = await auth.api.getSession({ headers: request.headers });
  return session ? membership(session.user.id) : undefined;
}
export function sameOrigin(request: Request) {
  return (
    request.headers.get("origin") ===
    new URL(process.env.BETTER_AUTH_URL || request.url).origin
  );
}
export const privateJson = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
