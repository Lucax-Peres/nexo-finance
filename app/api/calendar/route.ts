import { privateJson, requestMember, sameOrigin } from "@/lib/access";
import { createFeedToken, feedStatus, revokeFeed } from "@/lib/calendar-feed";
export const dynamic = "force-dynamic";

const feedUrl = (request: Request, token: string) =>
  `${new URL(process.env.BETTER_AUTH_URL || request.url).origin}/api/calendar/feed/${token}.ics`;

/** Whether the person has a calendar link (the link itself is shown only when created). */
export async function GET(request: Request) {
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  return privateJson(await feedStatus(member));
}

/** Creates the link, replacing (and so revoking) any previous one. */
export async function POST(request: Request) {
  if (!sameOrigin(request))
    return privateJson({ error: "Origem inválida." }, 403);
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  const token = await createFeedToken(member);
  return privateJson({ active: true, url: feedUrl(request, token) });
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request))
    return privateJson({ error: "Origem inválida." }, 403);
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  await revokeFeed(member);
  return privateJson({ active: false });
}
