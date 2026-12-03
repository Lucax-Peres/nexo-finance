import { z } from "zod";
import { privateJson, requestMember, sameOrigin } from "@/lib/access";
import { query } from "@/lib/db";
import {
  isSubscribed,
  notifyMember,
  pushPublicKey,
  pushReady,
  removeSubscription,
  saveSubscription,
  subscriptionSchema,
} from "@/lib/push";
export const dynamic = "force-dynamic";

/** Whether the server can send pushes, and if this device's endpoint is already registered. */
export async function GET(request: Request) {
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  const endpoint = new URL(request.url).searchParams.get("endpoint");
  return privateJson({
    enabled: pushReady(),
    publicKey: pushPublicKey(),
    subscribed: endpoint ? await isSubscribed(member, endpoint) : false,
  });
}

async function guarded(
  request: Request,
  run: (member: NonNullable<Awaited<ReturnType<typeof requestMember>>>, body: unknown) => Promise<Response>,
) {
  if (!sameOrigin(request))
    return privateJson({ error: "Origem inválida." }, 403);
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  if (Number(request.headers.get("content-length") || 0) > 4096)
    return privateJson({ error: "Solicitação inválida." }, 413);
  try {
    return await run(member, await request.json());
  } catch {
    return privateJson({ error: "Dados inválidos." }, 400);
  }
}

export async function POST(request: Request) {
  return guarded(request, async (member, body) => {
    // A real push through the server, so the person can confirm delivery with the app closed.
    if (z.object({ test: z.literal(true) }).safeParse(body).success) {
      if (!pushReady())
        return privateJson(
          { error: "As notificações ainda não foram configuradas no servidor." },
          503,
        );
      const claim = await query<{ id: string }>(
        "INSERT INTO finance_jobs(id,completed_at) VALUES (?,?) ON CONFLICT(id) DO NOTHING RETURNING id",
        [`push-test:${member.user_id}:${Math.floor(Date.now() / 60000)}`, Date.now()],
      );
      if (!claim.length)
        return privateJson({ error: "Aguarde um minuto para testar de novo." }, 429);
      const sent = await notifyMember(member.user_id, {
        title: "Oikonomos · Teste de aviso",
        body: "Tudo certo: os lembretes de vencimento chegam mesmo com o app fechado.",
        tag: "nexo-test",
        url: "/?avisos=1",
      });
      return privateJson({ sent });
    }
    const { subscription } = z
      .object({ subscription: subscriptionSchema })
      .parse(body);
    if (!pushReady())
      return privateJson(
        { error: "As notificações ainda não foram configuradas no servidor." },
        503,
      );
    await saveSubscription(member, subscription);
    return privateJson({ ok: true });
  });
}

export async function DELETE(request: Request) {
  return guarded(request, async (member, body) => {
    const { endpoint } = z
      .object({ endpoint: z.string().max(1000) })
      .parse(body);
    await removeSubscription(member, endpoint);
    return privateJson({ ok: true });
  });
}
