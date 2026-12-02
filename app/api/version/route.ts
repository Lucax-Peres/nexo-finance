export const dynamic = "force-dynamic";

/** The commit this deployment runs; an open app compares it with its own. */
export function GET() {
  return Response.json(
    { version: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
