import { requestMember, sameOrigin, privateJson } from "@/lib/access";
import { query, execute } from "@/lib/db";
import { encryptSecret } from "@/lib/secrets";
import { mailTransport } from "@/lib/mail";
import { z } from "zod";
export const dynamic = "force-dynamic";
const schema = z.object({
  appPassword: z
    .string()
    .max(100)
    .transform((value) => value.replace(/\s/g, ""))
    .pipe(z.string().regex(/^[a-zA-Z]{16}$/)),
});
export async function POST(request: Request) {
  if (!sameOrigin(request))
    return privateJson({ error: "Origem inválida." }, 403);
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  if (member.slot !== 1)
    return privateJson(
      { error: "A configuração de envio pertence ao primeiro membro." },
      403,
    );
  if (Number(request.headers.get("content-length") || 0) > 1024)
    return privateJson({ error: "Solicitação inválida." }, 413);
  try {
    const input = schema.parse(await request.json());
    const [user] = await query<{ email: string }>(
      'SELECT email FROM "user" WHERE id=?',
      [member.user_id],
    );
    if (!user || !/@gmail\.com$/i.test(user.email))
      return privateJson(
        {
          error:
            "Esta configuração usa uma conta Gmail. Para outro provedor, configure SMTP no ambiente privado.",
        },
        400,
      );
    const id = "smtp:" + member.household_id;
    const [previous] = await query<{ updated_at: number | string }>(
      "SELECT updated_at FROM finance_secret WHERE id=?",
      [id],
    );
    if (previous && Date.now() - Number(previous.updated_at) < 60000)
      return privateJson(
        { error: "Aguarde um minuto antes de configurar novamente." },
        429,
      );
    const claim = await query<{ id: string }>(
      "INSERT INTO finance_jobs(id,completed_at) VALUES (?,?) ON CONFLICT(id) DO NOTHING RETURNING id",
      [
        `smtp-check:${member.user_id}:${Math.floor(Date.now() / 60000)}`,
        Date.now(),
      ],
    );
    if (!claim.length)
      return privateJson(
        { error: "Aguarde um minuto antes de testar novamente." },
        429,
      );
    const config = {
        host: "smtp.gmail.com",
        port: 465,
        user: user.email,
        pass: input.appPassword,
        from: user.email,
      },
      transport = mailTransport(config);
    await transport.verify();
    const encrypted = encryptSecret(config, id);
    await transport.sendMail({
      from: user.email,
      to: user.email,
      subject: "Oikonomos · Envio de e-mail configurado",
      text: "O envio de e-mails do Oikonomos foi testado. A recuperação de acesso está disponível no login. Se você não realizou essa configuração, revise seu acesso e revogue a senha de app do Google.",
    });
    await execute(
      "INSERT INTO finance_secret(id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at",
      [id, encrypted, Date.now()],
    );
    return privateJson({ configured: true });
  } catch {
    return privateJson(
      {
        error:
          "Não foi possível validar o envio. Confira a senha de app do Google e a disponibilidade do SMTP. Nenhuma senha foi salva.",
      },
      400,
    );
  }
}
