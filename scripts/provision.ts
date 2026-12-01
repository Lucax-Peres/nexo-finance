import { existsSync } from "node:fs";
import { z } from "zod";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
async function main() {
  const entries = [
    {
      email: process.env.NEXO_USER_EMAIL,
      password: process.env.NEXO_USER_PASSWORD,
    },
    ...(process.env.NEXO_PARTNER_EMAIL
      ? [
          {
            email: process.env.NEXO_PARTNER_EMAIL,
            password: process.env.NEXO_PARTNER_PASSWORD,
          },
        ]
      : []),
  ];
  if (
    entries.some(
      (e) =>
        !z.email().safeParse(e.email).success ||
        !e.password ||
        e.password.length < 12,
    ) ||
    new Set(entries.map((e) => e.email?.toLowerCase())).size !== entries.length
  )
    throw Error(
      "Defina NEXO_USER_EMAIL e NEXO_USER_PASSWORD (mínimo 12 caracteres). O segundo acesso é opcional: NEXO_PARTNER_EMAIL e NEXO_PARTNER_PASSWORD devem ser diferentes.",
    );
  const { query, execute, transaction, closeDatabase } =
    await import("../lib/db");
  try {
    const { createAuth } = await import("../lib/auth");
    const auth = createAuth(true);
    const existing = await query<{ user_id: string; slot: number }>(
      "SELECT user_id,slot FROM member",
    );
    const guests = await query<{ user_id: string }>(
      "SELECT user_id FROM household_guest",
    );
    if (guests.length && existing.length !== 2)
      throw Error(
        "Há um acesso convidado sem dois membros principais. Nenhuma conta foi alterada.",
      );
    if (existing.length >= 2 && guests.length >= 1)
      throw Error("A casa já possui três acessos. Nenhuma conta foi alterada.");
    if (existing.length && entries.length !== 1)
      throw Error(
        "Para adicionar um acesso, informe apenas NEXO_USER_EMAIL e NEXO_USER_PASSWORD da nova pessoa.",
      );
    for (const e of entries)
      if (
        (
          await query('SELECT 1 FROM "user" WHERE lower(email)=lower(?)', [
            e.email!,
          ])
        ).length
      )
        throw Error("Um dos e-mails já existe. Nenhuma conta foi criada.");
    const users: { id: string }[] = [];
    try {
      for (const e of entries)
        users.push(
          (
            await auth.api.signUpEmail({
              body: {
                email: e.email!,
                password: e.password!,
                name:
                  existing.length === 2
                    ? "Convidado"
                    : existing.length || users.length
                      ? "Cônjuge"
                      : "Você",
              },
            })
          ).user,
        );
      await transaction(async (connection) => {
        await execute(
          "INSERT INTO household(id,name) VALUES (?,?) ON CONFLICT(id) DO NOTHING",
          ["nexo-household", "Nossa casa"],
          connection,
        );
        for (const [i, u] of users.entries()) {
          if (existing.length === 2) {
            await execute(
              "INSERT INTO household_guest(user_id,household_id) VALUES (?,?)",
              [u.id, "nexo-household"],
              connection,
            );
          } else {
            await execute(
              "INSERT INTO member(user_id,household_id,slot) VALUES (?,?,?)",
              [
                u.id,
                "nexo-household",
                existing.length ? (existing[0].slot === 1 ? 2 : 1) : i + 1,
              ],
              connection,
            );
          }
        }
      });
    } catch (error) {
      for (const user of users) {
        await execute('DELETE FROM session WHERE "userId"=?', [user.id]);
        await execute('DELETE FROM account WHERE "userId"=?', [user.id]);
        await execute('DELETE FROM "user" WHERE id=?', [user.id]);
      }
      throw error;
    }
    console.log(
      `${users.length} acesso(s) privado(s) criado(s). Cadastro público desativado.`,
    );
  } finally {
    await closeDatabase();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
