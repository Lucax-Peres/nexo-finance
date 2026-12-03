import { timingSafeEqual } from "node:crypto";
import { query, execute } from "@/lib/db";
import { createSnapshot, listSnapshots, readSnapshot } from "@/lib/snapshots";
import { readStateWithIds, type Membership } from "@/lib/store";
import { privateJson } from "@/lib/access";
import { dueReminders, reminderMessage } from "@/lib/reminders";
import { dueNotifications } from "@/lib/notifications";
import { notifyMember } from "@/lib/push";
import { weeklySummary } from "@/lib/weekly";
import { closingReport } from "@/lib/analysis";
import { addMonths } from "@/lib/planning";
import { sendDigest, mailReady } from "@/lib/mail";
import { logEvent } from "@/lib/observability";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
async function job(id: string, run: () => Promise<unknown>) {
  const claim = await query<{ id: string }>(
    "INSERT INTO finance_jobs(id,completed_at) VALUES (?,?) ON CONFLICT(id) DO NOTHING RETURNING id",
    [id, 0],
  );
  if (!claim.length) return false;
  try {
    await run();
    await execute("UPDATE finance_jobs SET completed_at=? WHERE id=?", [
      Date.now(),
      id,
    ]);
    return true;
  } catch (error) {
    await execute("DELETE FROM finance_jobs WHERE id=? AND completed_at=0", [
      id,
    ]);
    throw error;
  }
}
export async function GET(request: Request) {
  const supplied = request.headers.get("authorization") ?? "",
    expected = `Bearer ${process.env.CRON_SECRET ?? ""}`;
  if (
    !process.env.CRON_SECRET ||
    Buffer.byteLength(supplied) !== Buffer.byteLength(expected) ||
    !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
  )
    return privateJson({ error: "Não autorizado." }, 401);
  logEvent("info", "maintenance_started", {
    membersRequested: 0,
  });
  const day = new Date().toLocaleDateString("sv-SE", {
      timeZone: "America/Cuiaba",
    }),
    members = await query<Membership>(
      "SELECT user_id,household_id,slot FROM member UNION ALL SELECT user_id,household_id,0 AS slot FROM household_guest",
    );
  logEvent("info", "maintenance_members_loaded", {
    memberCount: members.length,
  });
  let created = 0,
    verified = 0,
    emails = 0,
    pushes = 0,
    failed = 0;
  for (const member of members) {
    try {
      if (
        await job(`backup:${day}:${member.user_id}`, () =>
          createSnapshot(member, "automatic"),
        )
      )
        created++;
      const latest = (await listSnapshots(member))[0];
      if (latest) {
        await readSnapshot(member, latest.id);
        verified++;
      }
    } catch {
      failed++;
    }
    try {
      // The member's own view: household items plus only their personal ones.
      const state = await readStateWithIds(member);
      // Due today or tomorrow: once a day, one notification per bill (with
      // "Marcar como paga" where it applies), on every device they enabled.
      const reminders = dueReminders(state, day);
      if (reminders.length)
        await job(`push:${day}:${member.user_id}`, async () => {
          for (const message of dueNotifications(reminders, day))
            pushes += await notifyMember(member.user_id, message);
        });
      // Sunday morning: the week's totals and what is due next, if asked for.
      if (
        state.notificationSettings?.weeklySummary &&
        new Date(`${day}T12:00:00Z`).getUTCDay() === 0
      )
        await job(`weekly:${day}:${member.user_id}`, async () => {
          pushes += await notifyMember(member.user_id, {
            ...weeklySummary(state, day),
            tag: `nexo-week-${day}`,
            url: "/?private=1",
          });
        });
      if (!state.notificationSettings || !(await mailReady())) continue;
      const [user] = await query<{ email: string }>(
        'SELECT email FROM "user" WHERE id=?',
        [member.user_id],
      );
      if (!user) continue;
      if (state.notificationSettings.emailAlerts && reminders.length) {
        const message = reminderMessage(reminders);
        if (
          await job(`alerts:${day}:${member.user_id}`, () =>
            sendDigest(
              user.email,
              message.title,
              message.body +
                "\n\nAbra o Oika para revisar. Estes avisos não realizam pagamentos.",
            ),
          )
        )
          emails++;
      }
      if (state.notificationSettings.monthlySummary) {
        const month = addMonths(day.slice(0, 7) + "-01", -1).slice(0, 7),
          report = closingReport(state, month),
          money = (n: number) =>
            (n / 100).toLocaleString("pt-BR", {
              style: "currency",
              currency: "BRL",
            });
        if (
          await job(`closing:${month}:${member.user_id}`, () =>
            sendDigest(
              user.email,
              `Oika · Fechamento ${month}`,
              `Resumo dos seus lançamentos visíveis.\nReceitas: ${money(report.current.income)}\nDespesas: ${money(report.current.expenses)}\nResultado: ${money(report.current.balance)}\nLançamentos em Outros para revisar: ${report.unclassified}\n\nAbra o Oika para comparar categorias e acompanhar metas.`,
            ),
          )
        )
          emails++;
      }
    } catch {
      failed++;
    }
  }
  return privateJson(
    { created, verified, emails, pushes, failed },
    failed ? 503 : 200,
  );
}
