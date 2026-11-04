import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
async function main() {
  const { mailReady } = await import("../lib/mail");
  const canSend = await mailReady();
  if (
    !canSend &&
    !(process.env.NEXO_LOCAL_RESET_DELIVERY === "1" && !process.env.VERCEL)
  )
    throw Error(
      "Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS e MAIL_FROM antes de enviar o primeiro acesso.",
    );
  if (!process.env.NEXO_USER_EMAIL)
    throw Error("Defina NEXO_USER_EMAIL com o e-mail autorizado.");
  execFileSync(process.execPath, ["--import", "tsx", "scripts/provision.ts"], {
    env: {
      ...process.env,
      NEXO_USER_PASSWORD: randomBytes(48).toString("base64url"),
      NEXO_PARTNER_EMAIL: "",
      NEXO_PARTNER_PASSWORD: "",
    },
    stdio: "pipe",
  });
  try {
    const { auth } = await import("../lib/auth");
    await auth.api.requestPasswordReset({
      body: {
        email: process.env.NEXO_USER_EMAIL,
        redirectTo: process.env.BETTER_AUTH_URL + "/?private=1",
      },
    });
    console.log(
      canSend
        ? "Acesso criado. Link enviado ao e-mail autorizado."
        : "Acesso criado. Link disponível apenas na página local /primeiro-acesso.",
    );
  } finally {
    const { closeDatabase } = await import("../lib/db");
    await closeDatabase();
  }
}
main().catch(() => {
  console.error(
    "Não foi possível concluir o convite. Confira a configuração de e-mail e se a conta já existe. Se a conta foi criada, solicite outro link no login.",
  );
  process.exitCode = 1;
});
