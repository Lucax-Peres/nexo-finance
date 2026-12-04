import { dateSchema, type State } from "./domain";
import { calendarEntries, type CalendarEntry } from "./calendar";
import { reminderMessage, type DueItem } from "./reminders";
import type { PushMessage } from "./push";

/**
 * Due-date notifications and the links they open.
 *
 * Each bill due today or tomorrow gets its own notification. Tapping it opens
 * the Calendário on that day (the only thing iPhones do: they show no action
 * buttons). Where the system shows actions, "Marcar como paga" opens the app
 * on a confirmation of that item: it is marked and recorded by the app itself,
 * with the session and checks of any other change. The service worker never
 * writes anything, so a stray tap on the lock screen records nothing.
 */
export type PayRef = {
  kind: "payment" | "bill";
  sourceId: string;
  date: string;
  personal?: boolean;
};
export type NotificationLink =
  { type: "calendar"; date: string } | { type: "pay"; ref: PayRef };

/** Query parameters the links use; removed from the address once handled. */
export const notificationParams = [
  "calendario",
  "pagar",
  "item",
  "dia",
  "pessoal",
];

const prefix = (privateMode: boolean) => (privateMode ? "/?private=1&" : "/?");

/** The Calendário on `date`. */
export const calendarLink = (date: string, privateMode = true) =>
  `${prefix(privateMode)}calendario=${date}`;

/** "Marcar como paga": the app asks to confirm, then marks and records it. */
export function payLink(ref: PayRef, privateMode = true) {
  const params = new URLSearchParams({
    pagar: ref.kind,
    item: ref.sourceId,
    dia: ref.date,
  });
  if (ref.personal) params.set("pessoal", "1");
  return `${prefix(privateMode)}${params}`;
}

/** Reads a link opened from a notification; null for anything else or malformed. */
export function parseNotificationLink(search: string): NotificationLink | null {
  const params = new URLSearchParams(search),
    kind = params.get("pagar"),
    date = params.get(kind ? "dia" : "calendario") ?? "";
  if (!dateSchema.safeParse(date).success) return null;
  if (!kind)
    return params.has("calendario") ? { type: "calendar", date } : null;
  const sourceId = params.get("item") ?? "";
  if (
    (kind !== "payment" && kind !== "bill") ||
    !sourceId ||
    sourceId.length > 100
  )
    return null;
  // Personal bills do not exist: only one-off payments can be personal.
  const personal = params.get("pessoal") === "1" && kind === "payment";
  return {
    type: "pay",
    ref: { kind, sourceId, date, ...(personal ? { personal } : {}) },
  };
}

/**
 * The item a "Marcar como paga" link points to, as the viewer sees it now:
 * a one-off payment wherever its date is today, a recurring bill in the
 * link's month. Null when it is gone or belongs to someone else (personal
 * items only exist in their owner's state).
 */
export function findPayItem(
  state: State,
  ref: PayRef,
  today: string,
): CalendarEntry | null {
  let month = ref.date.slice(0, 7);
  if (ref.kind === "payment") {
    const list = ref.personal
      ? state.personalSchedule?.payments
      : state.planning?.payments;
    const payment = list?.find((p) => p.id === ref.sourceId);
    if (!payment) return null;
    month = payment.date.slice(0, 7);
  }
  return (
    calendarEntries(state, month, today).find(
      (e) =>
        e.kind === ref.kind &&
        e.sourceId === ref.sourceId &&
        Boolean(e.personal) === Boolean(ref.personal),
    ) ?? null
  );
}

const kindLabel: Record<DueItem["kind"], string> = {
  payment: "Pagamento agendado",
  bill: "Conta recorrente",
  card: "Fatura do cartão",
  inflow: "Entrada prevista",
};
const money = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const shortDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** At most this many notifications per morning; the rest go in one summary. */
const MAX_SINGLE = 3;

/**
 * The morning's notifications for what is due today or tomorrow (`items`
 * come from the recipient's own state, so a personal item only ever reaches
 * its owner). Card invoices are paid by matching the bill payment, so they
 * open the calendar but have no "Marcar como paga".
 */
export function dueNotifications(
  items: DueItem[],
  day: string,
  privateMode = true,
): PushMessage[] {
  const due = items.filter((i) => i.daysLeft === 0 || i.daysLeft === 1),
    single = due.length > MAX_SINGLE + 1 ? due.slice(0, MAX_SINGLE) : due,
    rest = due.slice(single.length);
  const messages: PushMessage[] = single.map((item) => ({
    title: `Oika · ${item.name} ${item.daysLeft === 0 ? "vence hoje" : "vence amanhã"}`,
    body: `${money(item.amount)} · ${kindLabel[item.kind]}${item.personal ? " pessoal" : ""} · ${shortDate(item.date)}`,
    tag: `nexo-due-${day}-${item.id}`,
    url: calendarLink(item.date, privateMode),
    ...(item.kind === "payment" || item.kind === "bill"
      ? {
          actions: [
            {
              action: "paid",
              title: "Marcar como paga",
              url: payLink(
                {
                  kind: item.kind,
                  sourceId: item.sourceId,
                  date: item.date,
                  personal: item.personal,
                },
                privateMode,
              ),
            },
          ],
        }
      : {}),
  }));
  if (rest.length) {
    const summary = reminderMessage(rest);
    messages.push({
      title: `Oika · e mais ${rest.length} ${rest.length === 1 ? "conta" : "contas"} até amanhã`,
      body: summary.body,
      tag: `nexo-due-${day}-mais`,
      url: `${prefix(privateMode)}avisos=1`,
    });
  }
  return messages;
}
