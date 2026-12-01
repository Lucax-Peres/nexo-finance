import { createHash, randomBytes } from "node:crypto";
import {
  calendarEntries,
  launchedOfMonth,
  warrantiesOfMonth,
  type CalendarEntry,
} from "./calendar";
import { execute, query } from "./db";
import type { State, Transaction } from "./domain";
import { addMonths } from "./planning";
import { membership, type Membership } from "./store";

/**
 * A private calendar address per person (Google Calendar, iPhone): whoever has
 * the link reads that person's due dates, so only a hash of the token is kept
 * and a new link revokes the old one.
 */
const hash = (token: string) =>
  createHash("sha256").update(token).digest("base64url");

export async function createFeedToken(member: Membership) {
  const token = randomBytes(32).toString("base64url");
  await execute(
    "INSERT INTO calendar_feed(user_id,token_hash,created_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET token_hash=excluded.token_hash,created_at=excluded.created_at",
    [member.user_id, hash(token), Date.now()],
  );
  return token;
}

export async function revokeFeed(member: Membership) {
  await execute("DELETE FROM calendar_feed WHERE user_id=?", [member.user_id]);
}

export async function feedStatus(member: Membership) {
  const [row] = await query<{ created_at: number | string }>(
    "SELECT created_at FROM calendar_feed WHERE user_id=?",
    [member.user_id],
  );
  return row ? { active: true, createdAt: Number(row.created_at) } : { active: false };
}

export async function memberByFeedToken(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return undefined;
  const [row] = await query<{ user_id: string }>(
    "SELECT user_id FROM calendar_feed WHERE token_hash=?",
    [hash(token)],
  );
  return row ? membership(row.user_id) : undefined;
}

const money = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** RFC 5545 text: backslash, semicolon, comma and line breaks are escaped. */
const text = (value: string) =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
/** Lines longer than 75 octets continue on the next line after a space. */
function fold(line: string) {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  for (const char of line) {
    const limit = parts.length ? 74 : 75;
    if (Buffer.byteLength(current + char, "utf8") > limit) {
      parts.push(current);
      current = char;
    } else current += char;
  }
  parts.push(current);
  return parts.join("\r\n ");
}
const day = (date: string) => date.replace(/-/g, "");
const nextDay = (date: string) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + 86400000)
    .toISOString()
    .slice(0, 10);

function summary(e: CalendarEntry) {
  if (e.kind === "inflow") return `Receber: ${e.name} (${money(e.amount)})`;
  if (e.kind === "card") return `${e.name} (${money(e.amount)})`;
  return `Pagar: ${e.name} (${money(e.amount)})`;
}
/** Something already launched: spending reads as a cost, income as money in. */
function launchedSummary(t: Transaction) {
  return t.amount > 0
    ? `Recebido: ${t.description} (+${money(t.amount)})`
    : `Gasto: ${t.description} (${money(-t.amount)})`;
}
const statusText: Record<CalendarEntry["status"], string> = {
  paid: "Pago",
  overdue: "Vencido",
  today: "Vence hoje",
  upcoming: "A vencer",
};

/**
 * The viewer's calendar as an iCalendar file: scheduled payments, bills, card
 * invoices and expected income from last month to a year ahead, plus the end
 * of the household goods' warranties and the entries already launched (no
 * reminder: they have happened). Unpaid payments get a reminder the day before
 * at 9h.
 */
export function buildCalendarFeed(state: State, today: string, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
    first = addMonths(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  const months = Array.from({ length: 14 }, (_, i) =>
    addMonths(`${first}-01`, i).slice(0, 7),
  );
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NEXO Finance//Calendario//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:NEXO Finance",
    "X-WR-CALDESC:Vencimentos\, entradas previstas e lançamentos da casa",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  const event = (
    uid: string,
    date: string,
    title: string,
    description: string,
    remind: boolean,
  ) => {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid}@nexo-finance`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(date)}`,
      `DTEND;VALUE=DATE:${day(nextDay(date))}`,
      `SUMMARY:${text(title)}`,
      `DESCRIPTION:${text(description)}`,
      "TRANSP:TRANSPARENT",
    );
    if (remind)
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${text(title)}`,
        "TRIGGER:-PT15H",
        "END:VALARM",
      );
    lines.push("END:VEVENT");
  };
  for (const month of months) {
    for (const e of calendarEntries(state, month, today))
      event(
        `${e.id}-${e.date}`,
        e.date,
        summary(e),
        `${e.kind === "inflow" ? (e.status === "paid" ? "Recebido" : "A receber") : statusText[e.status]}${e.personal ? " · pessoal" : ""} · NEXO Finance`,
        e.kind !== "inflow" && e.status !== "paid",
      );
    for (const t of launchedOfMonth(state, month)) {
      const category =
        state.categories.find((c) => c.id === t.category)?.name ?? "Sem categoria";
      event(
        `launched-${t.id}`,
        t.date,
        launchedSummary(t),
        [
          `Lançado · ${category}`,
          t.installments && t.installments > 1
            ? `parcela ${t.installment}/${t.installments}`
            : "",
          t.owner === "shared" ? "" : "pessoal",
          "NEXO Finance",
        ]
          .filter(Boolean)
          .join(" · "),
        false,
      );
    }
    for (const w of warrantiesOfMonth(state, month))
      event(
        `${w.id}-${w.date}`,
        w.date,
        `Fim da garantia: ${w.name}`,
        "A garantia deste bem termina hoje · NEXO Finance",
        true,
      );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
