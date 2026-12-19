"use client";
import { useEffect, useRef, useState } from "react";
import { CalendarCheck } from "@/components/icons";
import { Button } from "./ui/button";
import Sheet from "./sheet";
import type { State } from "@/lib/domain";
import type { CalendarEntry } from "@/lib/calendar";
import {
  findPayItem,
  notificationParams,
  parseNotificationLink,
} from "@/lib/notifications";
import { dueLabel } from "@/lib/reminders";
import { brl } from "@/lib/money";

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) /
      86400000,
  );
const shortDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/**
 * Opens what a due-date notification points to: the Calendário on the day,
 * or, for "Marcar como paga", a confirmation of that very item. Marking goes
 * through the same path as paying from the calendar (the session, the API's
 * checks, the expense recorded), and only items in the viewer's own state
 * can be found, so a personal item is only ever reachable by its owner.
 */
export default function NotificationLinks({
  state,
  ready,
  today,
  busy,
  markPaid,
  openDay,
  notify,
}: {
  state: State;
  ready: boolean;
  today: string;
  busy: boolean;
  markPaid: (
    entry: CalendarEntry,
    paid: boolean,
    record: boolean,
  ) => Promise<boolean>;
  openDay: (date: string) => void;
  notify: (text: string) => void;
}) {
  const handled = useRef(false),
    [pending, setPending] = useState<CalendarEntry | null>(null);
  useEffect(() => {
    if (!ready || handled.current) return;
    handled.current = true;
    const link = parseNotificationLink(window.location.search);
    if (!link) return;
    // A reload must not ask again.
    const params = new URLSearchParams(window.location.search);
    for (const key of notificationParams) params.delete(key);
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${params.size ? `?${params}` : ""}`,
    );
    if (link.type === "calendar") {
      openDay(link.date);
      return;
    }
    const entry = findPayItem(state, link.ref, today);
    openDay(entry?.date ?? link.ref.date);
    if (!entry) notify("Essa conta não está mais no calendário.");
    else if (entry.status === "paid")
      notify(`${entry.name} já está marcada como paga.`);
    else setPending(entry);
    // Runs once, as soon as the state is loaded.
  }, [ready]);
  if (!pending) return null;
  const close = () => setPending(null);
  return (
    <Sheet title="Marcar como paga?" onClose={close} className="pay-confirm">
      <div className="pay-confirm-item">
        <span className="pay-confirm-icon" aria-hidden="true">
          <CalendarCheck size={20} />
        </span>
        <div>
          <strong>{pending.name}</strong>
          <small>
            {pending.kind === "bill"
              ? "Conta recorrente"
              : "Pagamento agendado"}
            {pending.personal ? " pessoal" : ""} ·{" "}
            {dueLabel(daysBetween(today, pending.date))} (
            {shortDate(pending.date)})
          </small>
        </div>
        <b>{brl(pending.amount)}</b>
      </div>
      <p className="pay-confirm-note">
        A despesa entra em Transações
        {pending.personal ? " como pessoal" : ""}, como ao pagar pelo
        Calendário. Dá para desmarcar depois no próprio Calendário.
      </p>
      <div className="pay-confirm-actions">
        <Button variant="outline" onClick={close}>
          Agora não
        </Button>
        <Button
          disabled={busy}
          data-initial-focus
          onClick={async () => {
            if (await markPaid(pending, true, true)) {
              close();
              notify(
                `${pending.name} marcada como paga. A despesa foi lançada.`,
              );
            }
          }}
        >
          Marcar como paga
        </Button>
      </div>
    </Sheet>
  );
}
