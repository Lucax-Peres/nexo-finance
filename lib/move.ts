import type { CalendarEntry } from "./calendar";
import type { State, Transaction } from "./domain";
import {
  emptyPersonalSchedule,
  emptyPlanning,
  type PersonalSchedule,
  type Planning,
} from "./planning";

/**
 * Changing the date of a calendar item (dragging it to another day, or "Mudar
 * data"). One-off items simply take the new date. Monthly ones (recurring
 * bills, monthly income) move only in that month: the usual day stays for the
 * others. Card invoices follow the card, and what is already paid stays where
 * it was paid.
 */
export type MoveResult =
  | { planning: Planning; personalSchedule?: undefined }
  | { personalSchedule: PersonalSchedule; planning?: undefined }
  | { error: string };

export function whyNotMovable(e: CalendarEntry) {
  if (e.kind === "card") return "A fatura vence no dia do cartão.";
  if (e.status === "paid")
    return e.kind === "inflow"
      ? "Já recebido: desmarque para mudar a data."
      : "Já pago: desmarque para mudar a data.";
  return null;
}

/** The day of `date` in a monthly item's overrides; the usual day is not stored. */
function withDay(
  moved: Record<string, number> | undefined,
  month: string,
  day: number,
  usual: number,
) {
  const next = { ...(moved ?? {}) };
  if (day === usual) delete next[month];
  else next[month] = day;
  return Object.keys(next).length ? next : undefined;
}

export function moveEntry(state: State, e: CalendarEntry, to: string): MoveResult {
  const problem = whyNotMovable(e);
  if (problem) return { error: problem };
  if (to === e.date) return { error: "Já está nesse dia." };
  const month = e.date.slice(0, 7),
    day = Number(to.slice(8, 10)),
    sameMonth = to.slice(0, 7) === month;
  const planning = state.planning ?? emptyPlanning(),
    personal = state.personalSchedule ?? emptyPersonalSchedule();
  const monthlyOnly = {
    error: "Item mensal: ele muda de dia só dentro do mesmo mês.",
  };

  if (e.kind === "payment") {
    if (e.personal) {
      if (!personal.payments.some((p) => p.id === e.sourceId))
        return { error: "Pagamento não encontrado." };
      return {
        personalSchedule: {
          ...personal,
          payments: personal.payments.map((p) =>
            p.id === e.sourceId ? { ...p, date: to } : p,
          ),
        },
      };
    }
    if (!(planning.payments ?? []).some((p) => p.id === e.sourceId))
      return { error: "Pagamento não encontrado." };
    return {
      planning: {
        ...planning,
        payments: (planning.payments ?? []).map((p) =>
          p.id === e.sourceId ? { ...p, date: to } : p,
        ),
      },
    };
  }

  if (e.kind === "bill") {
    const bill = planning.bills.find((b) => b.id === e.sourceId);
    if (!bill) return { error: "Conta não encontrada." };
    if (!sameMonth) return monthlyOnly;
    return {
      planning: {
        ...planning,
        bills: planning.bills.map((b) => {
          if (b.id !== bill.id) return b;
          const moved = withDay(b.moved, month, day, b.day);
          const { moved: _old, ...rest } = b;
          return moved ? { ...rest, moved } : rest;
        }),
      },
    };
  }

  // Expected income, in the household's calendar or the viewer's own.
  const inflows = e.personal ? personal.inflows : (planning.inflows ?? []),
    inflow = inflows.find((i) => i.id === e.sourceId);
  if (!inflow) return { error: "Entrada não encontrada." };
  if (inflow.repeat === "monthly" && !sameMonth) return monthlyOnly;
  const next = inflows.map((i) => {
    if (i.id !== inflow.id) return i;
    if (i.repeat === "once") return { ...i, date: to };
    const moved = withDay(i.moved, month, day, Number(i.date.slice(8, 10)));
    const { moved: _old, ...rest } = i;
    return moved ? { ...rest, moved } : rest;
  });
  return e.personal
    ? { personalSchedule: { ...personal, inflows: next } }
    : { planning: { ...planning, inflows: next } };
}

/** Why a launched entry cannot change its date by dragging, or null. */
export function whyTransactionFixed(t: Transaction) {
  if (t.reconciliationId)
    return "Faz parte de uma transferência conciliada: a data fica.";
  if (t.cardId || t.kind === "card_purchase")
    return "Compra no cartão: a data define a fatura. Edite em Transações.";
  return null;
}
