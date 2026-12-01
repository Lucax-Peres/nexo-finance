import { z } from "zod";
import { auth } from "@/lib/auth";
import { privateJson, requestMember, sameOrigin } from "@/lib/access";
import {
  addHouseholdPerson,
  entryOptions,
  householdName,
  householdPeople,
  HouseholdError,
  nextAccess,
  parsePersonName,
  removeGuest,
  renameHousehold,
} from "@/lib/household";
export const dynamic = "force-dynamic";

/** The caller's household: its name, who has access and whether one more can be added. */
export async function GET(request: Request) {
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  const people = await householdPeople(member.household_id),
    canManage = member.slot === 1 || member.slot === 2;
  return privateJson({
    name: await householdName(member.household_id),
    people: people.map((p) => ({
      id: p.id,
      name: p.name,
      // The guest sees who is in the house, not the members' addresses.
      email: canManage || p.id === member.user_id ? p.email : null,
      slot: p.slot,
      photo: p.photo,
      you: p.id === member.user_id,
    })),
    canManage,
    next: canManage ? nextAccess(people) : null,
    entry: canManage ? await entryOptions() : null,
  });
}

/** Origin, session and size checks shared by every change, then the JSON body. */
async function guarded(request: Request) {
  if (!sameOrigin(request))
    return { error: privateJson({ error: "Origem inválida." }, 403) };
  const member = await requestMember(request);
  if (!member) return { error: privateJson({ error: "Faça login." }, 401) };
  if (Number(request.headers.get("content-length") || 0) > 1024)
    return { error: privateJson({ error: "Solicitação inválida." }, 413) };
  try {
    return { member, body: (await request.json()) as unknown };
  } catch {
    return { error: privateJson({ error: "Solicitação inválida." }, 400) };
  }
}

async function run(action: () => Promise<unknown>) {
  try {
    return privateJson((await action()) ?? { ok: true });
  } catch (error) {
    if (error instanceof HouseholdError)
      return privateJson({ error: error.message }, error.status);
    if (error instanceof z.ZodError)
      return privateJson({ error: "Solicitação inválida." }, 400);
    return privateJson({ error: "Não foi possível concluir agora." }, 500);
  }
}

/** Adds the next person by e-mail. */
export async function POST(request: Request) {
  const { member, body, error } = await guarded(request);
  if (!member) return error;
  return run(() => {
    const { email } = z.object({ email: z.string().max(254) }).parse(body);
    return addHouseholdPerson(member, email);
  });
}

/** Renames the household (members) or the caller's own display name (anyone). */
export async function PATCH(request: Request) {
  const { member, body, error } = await guarded(request);
  if (!member) return error;
  return run(async () => {
    const input = z
      .union([
        z.object({ houseName: z.string().max(200) }),
        z.object({ myName: z.string().max(200) }),
      ])
      .parse(body);
    if ("houseName" in input)
      return { name: await renameHousehold(member, input.houseName) };
    const name = parsePersonName(input.myName);
    await auth.api.updateUser({ headers: request.headers, body: { name } });
    return { myName: name };
  });
}

/** Removes the guest's access. */
export async function DELETE(request: Request) {
  const { member, body, error } = await guarded(request);
  if (!member) return error;
  return run(() => {
    const { userId } = z.object({ userId: z.string().max(100) }).parse(body);
    return removeGuest(member, userId);
  });
}
