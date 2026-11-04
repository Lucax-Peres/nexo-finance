import { requestMember, privateJson } from "@/lib/access";
import { listHistory } from "@/lib/history";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  return privateJson({ events: await listHistory(member) });
}
