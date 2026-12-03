import { mkdirSync, writeFileSync } from "node:fs";
import nodemailer from "nodemailer";
import { z } from "zod";
import { query } from "./db";
import { decryptSecret } from "./secrets";
const configSchema = z.object({
  host: z.string(),
  port: z.number(),
  user: z.string(),
  pass: z.string(),
  from: z.string(),
});
export function mailConfigured() {
  return Boolean(
    process.env.SMTP_HOST &&
    process.env.MAIL_FROM &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS,
  );
}
async function configuration(email?: string) {
  if (mailConfigured())
    return {
      host: process.env.SMTP_HOST!,
      port: Number(process.env.SMTP_PORT || 465),
      user: process.env.SMTP_USER!,
      pass: process.env.SMTP_PASS!,
      from: process.env.MAIL_FROM!,
    };
  const [record] = email
    ? await query<{ payload: string; id: string }>(
        // Guests receive links through the same household sender as members.
        "SELECT s.id,s.payload FROM finance_secret s JOIN (SELECT user_id,household_id FROM member UNION ALL SELECT user_id,household_id FROM household_guest) m ON s.id='smtp:'||m.household_id JOIN \"user\" u ON u.id=m.user_id WHERE lower(u.email)=lower(?)",
        [email],
      )
    : await query<{ payload: string; id: string }>(
        "SELECT id,payload FROM finance_secret WHERE id LIKE 'smtp:%' LIMIT 1",
      );
  return record
    ? configSchema.parse(decryptSecret(record.payload, record.id))
    : null;
}
export async function mailReady() {
  try {
    return Boolean(await configuration());
  } catch {
    return false;
  }
}
export function mailTransport(config: z.infer<typeof configSchema>) {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: true,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    auth: { user: config.user, pass: config.pass },
  });
}
export async function sendPasswordLink(email: string, url: string) {
  const config = await configuration(email);
  if (!config) {
    if (!process.env.VERCEL && process.env.NEXO_LOCAL_RESET_DELIVERY === "1") {
      mkdirSync("work", { recursive: true, mode: 0o700 });
      writeFileSync(
        "work/first-access.json",
        JSON.stringify({ url, expiresAt: Date.now() + 3600000 }),
        { mode: 0o600 },
      );
      return;
    }
    throw Error("Entrega de e-mail ainda não configurada.");
  }
  await mailTransport(config).sendMail({
    from: config.from,
    to: email,
    subject: "Oikonomos · Definir nova senha",
    text: `Use este link privado para definir sua senha: ${url}\nSe você não solicitou, ignore esta mensagem.`,
  });
}
export async function sendDigest(email: string, subject: string, text: string) {
  const config = await configuration(email);
  if (!config) throw Error("Entrega não configurada.");
  await mailTransport(config).sendMail({
    from: config.from,
    to: email,
    subject,
    text,
  });
}
