import { z } from "zod";
import { privateJson, requestMember, sameOrigin } from "@/lib/access";
import {
  addHouseholdPerson,
  entryOptions,
  householdPeople,
  HouseholdError,
  nextAccess,
} from "@/lib/household";
export const dynamic = "force-dynamic";

/** People with access to the caller's household and whether one more can be added. */
export async function GET(request: Request) {
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  const people = await householdPeople(member.household_id),
    canManage = member.slot === 1 || member.slot === 2;
  return privateJson({
    people: people.map((p) => ({
      id: p.id,
      name: p.name,
      // The guest sees who is in the house, not the members' addresses.
      email: canManage || p.id === member.user_id ? p.email : null,
      slot: p.slot,
      you: p.id === member.user_id,
    })),
    canManage,
    next: canManage ? nextAccess(people) : null,
    entry: canManage ? await entryOptions() : null,
  });
}

export async function POST(request: Request) {
  if (!sameOrigin(request))
    return privateJson({ error: "Origem inválida." }, 403);
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  if (Number(request.headers.get("content-length") || 0) > 1024)
    return privateJson({ error: "Solicitação inválida." }, 413);
  let email: string;
  try {
    ({ email } = z
      .object({ email: z.string().max(254) })
      .parse(await request.json()));
  } catch {
    return privateJson({ error: "Informe um e-mail válido." }, 400);
  }
  try {
    return privateJson(await addHouseholdPerson(member, email));
  } catch (error) {
    if (error instanceof HouseholdError)
      return privateJson({ error: error.message }, error.status);
    return privateJson(
      { error: "Não foi possível adicionar a pessoa agora." },
      500,
    );
  }
}
