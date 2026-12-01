import { buildCalendarFeed, memberByFeedToken } from "@/lib/calendar-feed";
import { readStateWithIds } from "@/lib/store";
export const dynamic = "force-dynamic";

/**
 * The calendar file that Google Calendar or the iPhone fetch on their own,
 * without a session: the secret in the address is the access.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const member = await memberByFeedToken(token.replace(/\.ics$/, ""));
  if (!member) return new Response("Calendário não encontrado.", { status: 404 });
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/Cuiaba",
  });
  return new Response(buildCalendarFeed(await readStateWithIds(member), today), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="nexo-finance.ics"',
      "Cache-Control": "private, max-age=900",
      "X-Robots-Tag": "noindex",
    },
  });
}
