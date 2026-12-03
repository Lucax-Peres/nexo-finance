"use client";
import {
  useEffect,
  type CSSProperties,
  Fragment,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type FormEvent,
  type TouchEvent,
} from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Ellipsis,
  Plus,
  Repeat,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import MoveSheet from "./move-sheet";
import { moveEntry, whyNotMovable, whyTransactionFixed } from "@/lib/move";
import { Button } from "./ui/button";
import {
  isEconomic,
  summarize,
  type State,
  type Transaction,
} from "@/lib/domain";
import { isPlannedLaunch, realized } from "@/lib/planned";
import {
  emptyPersonalSchedule,
  emptyPlanning,
  type PersonalSchedule,
  type Planning,
} from "@/lib/planning";
import {
  calendarEntries,
  launchedOfMonth,
  paymentStatus,
  warrantiesOfMonth,
  type CalendarEntry,
  type CalendarStatus,
} from "@/lib/calendar";
import CalendarFeed from "./calendar-feed";
import { parseAmount } from "@/lib/import";
import { brl } from "@/lib/money";

// Hidden as "R$ •••" in discreet mode.
const money = (n: number) => brl(n || 0);
const longDate = (date: string) =>
  new Date(date + "T12:00:00Z").toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
const statusLabel: Record<CalendarStatus, string> = {
  paid: "Pago",
  overdue: "Vencido",
  today: "Vence hoje",
  upcoming: "A vencer",
};
// Money coming in reads differently: "received", not "paid".
const inflowStatusLabel: Record<CalendarStatus, string> = {
  paid: "Recebido",
  overdue: "Ainda não recebido",
  today: "Entra hoje",
  upcoming: "A receber",
};
const statusText = (e: CalendarEntry) =>
  (e.kind === "inflow" ? inflowStatusLabel : statusLabel)[e.status];
const kindLabel: Record<CalendarEntry["kind"], string> = {
  payment: "Pagamento agendado",
  bill: "Conta recorrente",
  card: "Fatura do cartão",
  inflow: "Entrada prevista",
};
const signed = (e: CalendarEntry) =>
  e.kind === "inflow" ? `+${money(e.amount)}` : money(e.amount);
const launchedAmount = (t: Transaction) =>
  t.amount > 0 ? `+${money(t.amount)}` : money(-t.amount);
const launchedCount = (count: number) =>
  `${count} ${count === 1 ? "lançamento" : "lançamentos"}`;
const itemsLabel = (count: number) =>
  count ? `, ${count} ${count === 1 ? "item" : "itens"}` : "";
const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const weekdayOf = (date: string) =>
  weekdays[new Date(`${date}T12:00:00Z`).getUTCDay()];
const weekdayLong = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("pt-BR", {
    weekday: "long",
    timeZone: "UTC",
  });
const monthTitle = (month: string) =>
  new Date(`${month}-01T12:00:00Z`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
const kindIcon: Record<CalendarEntry["kind"] | "warranty", LucideIcon> = {
  payment: CalendarClock,
  bill: Repeat,
  card: CreditCard,
  inflow: ArrowDownLeft,
  warranty: ShieldCheck,
};

/** A rounded square tinted with the item's colour. */
function KindIcon({ kind }: { kind: CalendarEntry["kind"] | "warranty" }) {
  const Icon = kindIcon[kind];
  return (
    <span className={`cal-icon ${kind}`} aria-hidden="true">
      <Icon size={15} />
    </span>
  );
}
function StatusPill({ entry }: { entry: CalendarEntry }) {
  return (
    <span
      className={`cal-pill ${entry.status}${entry.kind === "inflow" ? " in" : ""}`}
    >
      {statusText(entry)}
    </span>
  );
}
/** Day number and weekday stacked, used as the lead of dated rows. */
function DateBadge({ date, today }: { date: string; today?: boolean }) {
  return (
    <span className={today ? "cal-date today" : "cal-date"} aria-hidden="true">
      <strong>{Number(date.slice(8))}</strong>
      <small>{weekdayOf(date)}</small>
    </span>
  );
}

export default function CalendarTools({
  state,
  month,
  today,
  privateMode,
  save,
  savePersonal,
  moveToSchedule,
  moveTransaction,
  markPaid,
}: {
  state: State;
  month: string;
  today: string;
  privateMode: boolean;
  save: (planning: Planning) => Promise<boolean>;
  savePersonal: (schedule: PersonalSchedule) => Promise<boolean>;
  /** Turns planned launches (dated after today) into items to pay or receive. */
  moveToSchedule: (ids: string[]) => Promise<boolean>;
  /** Changes a launched entry's date; the message to show, or null if it failed. */
  moveTransaction: (t: Transaction, date: string) => Promise<string | null>;
  markPaid: (
    entry: CalendarEntry,
    paid: boolean,
    record: boolean,
  ) => Promise<boolean>;
}) {
  const planning = state.planning ?? emptyPlanning(),
    entries = calendarEntries(state, month, today),
    [picked, setPicked] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [scheduleKind, setScheduleKind] = useState<"payment" | "inflow">("payment"),
    [showLaunched, setShowLaunched] = useState(true),
    // "Mapa de gastos": days tinted by how much went out (a per-device choice).
    [heatOn, setHeatOn] = useState(true),
    // "Mudar data" open for an item, the last move (to undo it) and dragging.
    [moving, setMoving] = useState<
      { entry: CalendarEntry } | { tx: Transaction } | null
    >(null),
    [undo, setUndo] = useState<(() => Promise<void>) | null>(null),
    [dragging, setDragging] = useState<string | null>(null),
    [dropDay, setDropDay] = useState<string | null>(null),
    [showForm, setShowForm] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem("nexo-cal-heat") === "0") setHeatOn(false);
    } catch {}
  }, []);
  const toggleHeat = (on: boolean) => {
    setHeatOn(on);
    try {
      localStorage.setItem("nexo-cal-heat", on ? "1" : "0");
    } catch {}
  };
  const personalSchedule = state.personalSchedule ?? emptyPersonalSchedule(),
    launched = showLaunched ? launchedOfMonth(state, month) : [],
    warranties = warrantiesOfMonth(state, month),
    categoryName = (id: string) =>
      state.categories.find((c) => c.id === id)?.name ?? "Sem categoria",
    launchedOn = (date: string) => launched.filter((t) => t.date === date),
    netOf = (rows: Transaction[]) => rows.reduce((sum, t) => sum + t.amount, 0),
    signedNet = (value: number) =>
      value > 0 ? `+${money(value)}` : money(-value);
  // What went out each day (already happened), for the heat map.
  const spentByDay = new Map<string, number>();
  for (const t of state.transactions)
    if (
      t.date.startsWith(month) &&
      t.date <= today &&
      isEconomic(t) &&
      t.amount < 0
    )
      spentByDay.set(t.date, (spentByDay.get(t.date) ?? 0) - t.amount);
  const heatMax = Math.max(0, ...spentByDay.values()),
    // Square root: one big day (the rent) does not wash out all the others.
    heatOf = (date: string) =>
      heatMax ? Math.sqrt((spentByDay.get(date) ?? 0) / heatMax) : 0,
    topDay = [...spentByDay].sort((a, b) => b[1] - a[1])[0];
  // Keep the selection inside the month being shown.
  const selected = picked?.startsWith(month)
    ? picked
    : today.startsWith(month)
      ? today
      : `${month}-01`;
  const year = Number(month.slice(0, 4)),
    monthIndex = Number(month.slice(5)) - 1,
    offset = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay(),
    length = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate(),
    days = Array.from(
      { length },
      (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
    ),
    outgoing = entries.filter((e) => e.kind !== "inflow"),
    incoming = entries.filter((e) => e.kind === "inflow"),
    open = outgoing.filter((e) => e.status !== "paid"),
    dayEntries = entries.filter((e) => e.date === selected),
    dayLaunched = launchedOn(selected),
    dayWarranties = warranties.filter((w) => w.date === selected);
  // Phones show the month as weeks (Sunday to Saturday) instead of a cramped grid.
  const weeks: string[][] = [];
  days.forEach((date, i) => {
    if (i === 0 || (offset + i) % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1].push(date);
  });
  const pickDay = (date: string, reveal = false) => {
    setPicked(date);
    if (reveal)
      requestAnimationFrame(() =>
        document
          .querySelector(".calendar-side")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
  };

  async function persist(next: Planning, done: string) {
    setBusy(true);
    setUndo(null);
    setMessage("");
    try {
      if (await save(next)) {
        setMessage(done);
        return true;
      }
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function persistPersonal(next: PersonalSchedule, done: string) {
    setBusy(true);
    setUndo(null);
    setMessage("");
    try {
      if (await savePersonal(next)) {
        setMessage(done);
        return true;
      }
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function schedule(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    let amount: number;
    try {
      amount = parseAmount(f.get("amount"));
      if (amount <= 0) throw Error();
    } catch {
      setMessage("Informe um valor positivo.");
      return;
    }
    const date = String(f.get("date")),
      name = String(f.get("name") ?? "").trim(),
      mine = f.get("visibility") === "me";
    const done =
      scheduleKind === "inflow"
        ? f.get("monthly")
          ? `Entrada mensal a partir de ${longDate(date)}.`
          : `Entrada prevista para ${longDate(date)}.`
        : `Pagamento agendado para ${longDate(date)}.`;
    if (mine) {
      const item = { id: crypto.randomUUID(), name, amount, date };
      if (
        await persistPersonal(
          scheduleKind === "inflow"
            ? {
                ...personalSchedule,
                inflows: [
                  ...personalSchedule.inflows,
                  {
                    ...item,
                    repeat: f.get("monthly") ? "monthly" : "once",
                    received: [],
                  },
                ],
              }
            : {
                ...personalSchedule,
                payments: [
                  ...personalSchedule.payments,
                  { ...item, paid: false },
                ],
              },
          `${done} Só você vê este item.`,
        )
      ) {
        form.reset();
        setPicked(date);
      }
      return;
    }
    const next: Planning =
      scheduleKind === "inflow"
        ? {
            ...planning,
            inflows: [
              ...(planning.inflows ?? []),
              {
                id: crypto.randomUUID(),
                name,
                amount,
                date,
                repeat: f.get("monthly") ? "monthly" : "once",
                received: [],
              },
            ],
          }
        : {
            ...planning,
            payments: [
              ...(planning.payments ?? []),
              { id: crypto.randomUUID(), name, amount, date, paid: false },
            ],
          };
    if (await persist(next, done)) {
      form.reset();
      setPicked(date);
    }
  }
  /**
   * Paying (or receiving) records the expense (or income) in Transações unless
   * `record` is off; unmarking removes what it recorded.
   */
  async function toggle(entry: CalendarEntry, record = true) {
    setUndo(null);
    const paying = entry.status !== "paid",
      inflow = entry.kind === "inflow";
    setBusy(true);
    setMessage("");
    try {
      if (await markPaid(entry, paying, record))
        setMessage(
          inflow
            ? !paying
              ? "Recebimento desmarcado. A receita que ele lançou foi removida de Transações."
              : record
                ? "Recebido e lançado em Transações: a receita já entrou no saldo do período."
                : "Marcado como recebido, sem lançar receita."
            : !paying
              ? "Pagamento desmarcado. A despesa que ele lançou foi removida de Transações."
              : record
                ? "Pago e lançado em Transações: o saldo do período já foi atualizado."
                : "Marcado como pago, sem lançar despesa.",
        );
    } finally {
      setBusy(false);
    }
  }
  /** Planned launches become calendar items; they leave Transações until paid. */
  async function movePlanned(ids: string[], ask: boolean) {
    setUndo(null);
    if (
      ask &&
      !window.confirm(
        ids.length === 1
          ? "Mover este lançamento para A pagar? Ele sai de Transações e volta como lançamento quando você marcar como pago."
          : `Mover ${ids.length} lançamentos para A pagar? Eles saem de Transações e voltam como lançamentos quando você marcar como pagos.`,
      )
    )
      return;
    setBusy(true);
    setMessage("");
    try {
      if (await moveToSchedule(ids))
        setMessage(
          ids.length === 1
            ? "Movido para A pagar. Use “Pagar e lançar” quando pagar."
            : `${ids.length} lançamentos movidos para A pagar. Use “Pagar e lançar” em cada um quando pagar.`,
        );
    } finally {
      setBusy(false);
    }
  }
  const moveAll = () =>
    movePlanned(
      plannedRows.map((t) => t.id),
      true,
    );
  function remove(entry: CalendarEntry) {
    const monthly =
      entry.kind === "inflow" &&
      (entry.personal
        ? personalSchedule.inflows
        : (planning.inflows ?? [])
      ).find((i) => i.id === entry.sourceId)?.repeat === "monthly";
    if (
      !window.confirm(
        monthly
          ? `Remover "${entry.name}" de todos os meses?`
          : `Remover "${entry.name}" do calendário?`,
      )
    )
      return;
    if (entry.personal)
      return persistPersonal(
        entry.kind === "inflow"
          ? {
              ...personalSchedule,
              inflows: personalSchedule.inflows.filter(
                (i) => i.id !== entry.sourceId,
              ),
            }
          : {
              ...personalSchedule,
              payments: personalSchedule.payments.filter(
                (p) => p.id !== entry.sourceId,
              ),
            },
        entry.kind === "inflow" ? "Entrada removida." : "Pagamento removido.",
      );
    return persist(
      entry.kind === "inflow"
        ? {
            ...planning,
            inflows: (planning.inflows ?? []).filter(
              (i) => i.id !== entry.sourceId,
            ),
          }
        : {
            ...planning,
            payments: (planning.payments ?? []).filter(
              (p) => p.id !== entry.sourceId,
            ),
          },
      entry.kind === "inflow" ? "Entrada removida." : "Pagamento removido.",
    );
  }

  /** Whether the item repeats every month (it then moves within its month only). */
  const isMonthly = (e: CalendarEntry) =>
    e.kind === "bill" ||
    (e.kind === "inflow" &&
      (e.personal ? personalSchedule.inflows : (planning.inflows ?? [])).find(
        (i) => i.id === e.sourceId,
      )?.repeat === "monthly");
  const dayMonth = (date: string) =>
    date.split("-").reverse().slice(0, 2).join("/");
  /** Moves a calendar item to another day, with "Desfazer". */
  async function moveEntryTo(e: CalendarEntry, to: string, canUndo = true) {
    setMoving(null);
    const result = moveEntry(state, e, to);
    if ("error" in result) {
      setUndo(null);
      setMessage(result.error);
      return false;
    }
    const done = `${e.name} agora em ${dayMonth(to)}.`;
    const saved = result.planning
      ? await persist(result.planning, done)
      : await persistPersonal(result.personalSchedule, done);
    if (saved) {
      setPicked(to);
      const back = {
        ...e,
        id: e.id,
        date: to,
        status: paymentStatus(to, false, today),
      };
      setUndo(
        canUndo
          ? () => async () => {
              setUndo(null);
              await moveEntryTo(back, e.date, false);
            }
          : null,
      );
    }
    return saved;
  }
  /** Changes a launched entry's date (in the future it goes to A pagar). */
  async function moveTxTo(t: Transaction, to: string, canUndo = true) {
    setMoving(null);
    const fixed = whyTransactionFixed(t);
    if (fixed || to === t.date) {
      setUndo(null);
      setMessage(fixed ?? "Já está nesse dia.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const done = await moveTransaction(t, to);
      if (!done) return;
      setMessage(done);
      setPicked(to);
      // Gone to the calendar as an item to pay: nothing simple to undo.
      const stays = !isPlannedLaunch({ ...t, date: to }, today);
      setUndo(
        canUndo && stays
          ? () => async () => {
              setUndo(null);
              await moveTxTo({ ...t, date: to }, t.date, false);
            }
          : null,
      );
    } finally {
      setBusy(false);
    }
  }
  /** Dragging (computer): items carry their key; days accept the drop. */
  const dragProps = (key: string, label: string) => ({
    draggable: true,
    onDragStart: (ev: ReactDragEvent) => {
      ev.stopPropagation();
      ev.dataTransfer.effectAllowed = "move";
      ev.dataTransfer.setData("application/x-oikonomos-move", key);
      ev.dataTransfer.setData("text/plain", label);
      setDragging(key);
    },
    onDragEnd: () => {
      setDragging(null);
      setDropDay(null);
    },
  });
  const dropProps = (date: string) => ({
    onDragOver: (ev: ReactDragEvent) => {
      if (!dragging) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = "move";
      if (dropDay !== date) setDropDay(date);
    },
    onDragLeave: (ev: ReactDragEvent) => {
      if (!ev.currentTarget.contains(ev.relatedTarget as Node | null))
        setDropDay((d) => (d === date ? null : d));
    },
    onDrop: (ev: ReactDragEvent) => {
      ev.preventDefault();
      const key =
        ev.dataTransfer.getData("application/x-oikonomos-move") || dragging;
      setDragging(null);
      setDropDay(null);
      if (key) void dropOn(key, date);
    },
  });
  async function dropOn(key: string, date: string) {
    if (key.startsWith("e:")) {
      const e = entries.find((x) => x.id === key.slice(2));
      if (e && e.date !== date) await moveEntryTo(e, date);
    } else if (key.startsWith("t:")) {
      const t = state.transactions.find((x) => x.id === key.slice(2));
      if (t && t.date !== date) await moveTxTo(t, date);
    }
  }
  const entryKey = (e: CalendarEntry) =>
    whyNotMovable(e) ? null : `e:${e.id}`;
  const txKey = (t: Transaction) => (whyTransactionFixed(t) ? null : `t:${t.id}`);

  // What already left or came in this month (same totals as the overview).
  // Entries dated after today have not happened yet: they join what is still
  // to pay or to receive.
  const monthRows = state.transactions.filter((t) => t.date.startsWith(month)),
    plannedRows = monthRows.filter(
      (t) => isPlannedLaunch(t, today) && isEconomic(t),
    ),
    plannedOut = plannedRows.filter((t) => t.amount < 0),
    plannedIn = plannedRows.filter((t) => t.amount > 0),
    plannedOutTotal = -plannedOut.reduce((s, t) => s + t.amount, 0),
    plannedInTotal = plannedIn.reduce((s, t) => s + t.amount, 0),
    monthTotals = summarize(realized(monthRows, today)),
    openTotal = open.reduce((s, e) => s + e.amount, 0) + plannedOutTotal,
    paidTotal = outgoing
      .filter((e) => e.status === "paid")
      .reduce((s, e) => s + e.amount, 0),
    incomingOpen = incoming.filter((e) => e.status !== "paid"),
    receivableTotal =
      incomingOpen.reduce((s, e) => s + e.amount, 0) + plannedInTotal,
    overdue = outgoing.filter((e) => e.status === "overdue"),
    paidShare =
      paidTotal + openTotal
        ? Math.round((paidTotal / (paidTotal + openTotal)) * 100)
        : 0,
    agenda = [...new Set(entries.map((e) => e.date))].map(
      (date) => [date, entries.filter((e) => e.date === date)] as const,
    ),
    dayOut = dayEntries
      .filter((e) => e.kind !== "inflow" && e.status !== "paid")
      .reduce((s, e) => s + e.amount, 0),
    dayIn = dayEntries
      .filter((e) => e.kind === "inflow" && e.status !== "paid")
      .reduce((s, e) => s + e.amount, 0);
  /** A scheduled item as a row that jumps to its day. */
  // Phone gesture: a row swiped to the right is paid (or received) and launched.
  const swipe = useRef<{
    el: HTMLElement;
    x: number;
    y: number;
    dx: number;
    sideways?: boolean;
  } | null>(null);
  const SWIPE_PAY = 96;
  // Holding a row still for a moment opens "Mudar data" (phones).
  const press = useRef<number | null>(null),
    pressedOpen = useRef(false);
  const stopPress = () => {
    if (press.current !== null) window.clearTimeout(press.current);
    press.current = null;
  };
  const swipeStart = (ev: TouchEvent<HTMLLIElement>, e?: CalendarEntry) => {
    if (busy || ev.touches.length !== 1) return;
    swipe.current = {
      el: ev.currentTarget,
      x: ev.touches[0].clientX,
      y: ev.touches[0].clientY,
      dx: 0,
    };
    stopPress();
    pressedOpen.current = false;
    if (e && !whyNotMovable(e))
      press.current = window.setTimeout(() => {
        press.current = null;
        swipe.current = null;
        pressedOpen.current = true;
        navigator.vibrate?.(12);
        setMoving({ entry: e });
      }, 550);
  };
  const swipeMove = (ev: TouchEvent<HTMLLIElement>) => {
    const s = swipe.current;
    if (!s) return;
    const dx = ev.touches[0].clientX - s.x,
      dy = ev.touches[0].clientY - s.y;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) stopPress();
    if (s.sideways === undefined) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.sideways = Math.abs(dx) > Math.abs(dy) && dx > 0;
      if (!s.sideways) {
        swipe.current = null;
        return;
      }
    }
    s.dx = Math.max(0, Math.min(dx, 160));
    s.el.classList.add("swiping");
    s.el.style.transform = `translateX(${s.dx}px)`;
    s.el.style.setProperty("--swipe", String(Math.min(1, s.dx / SWIPE_PAY)));
  };
  const swipeEnd = (e: CalendarEntry, commit = true) => {
    stopPress();
    const s = swipe.current;
    swipe.current = null;
    if (!s?.sideways) return;
    s.el.classList.remove("swiping");
    s.el.style.transform = "";
    s.el.style.removeProperty("--swipe");
    if (commit && s.dx >= SWIPE_PAY) void toggle(e);
  };
  const payable = (e: CalendarEntry) =>
    e.kind !== "card" && e.status !== "paid";
  /**
   * A scheduled item as one thin line: a dot with the item's colour, the name
   * and the amount. The status only shows when it matters (late, due today,
   * paid). Tapping opens the day; it can be dragged (computer), held to change
   * the date or swiped right to pay (phone).
   */
  const entryRow = (e: CalendarEntry, dated: boolean, reveal: boolean) => {
    const key = entryKey(e);
    return (
      <li
        key={e.id}
        className={[
          "cal-line",
          e.kind,
          e.status,
          dragging === key && "is-dragging",
        ]
          .filter(Boolean)
          .join(" ")}
        {...(key ? dragProps(key, e.name) : {})}
        {...(payable(e)
          ? {
              "data-swipe":
                e.kind === "inflow" ? "Receber e lançar" : "Pagar e lançar",
              onTouchStart: (ev: TouchEvent<HTMLLIElement>) => swipeStart(ev, e),
              onTouchMove: swipeMove,
              onTouchEnd: () => swipeEnd(e),
              onTouchCancel: () => swipeEnd(e, false),
            }
          : {})}
      >
        <button
          type="button"
          className="cal-line-main"
          onClick={() => {
            if (pressedOpen.current) {
              pressedOpen.current = false;
              return;
            }
            pickDay(e.date, reveal);
          }}
        >
          {dated && (
            <span className={e.date === today ? "cal-line-date today" : "cal-line-date"}>
              <strong>{Number(e.date.slice(8))}</strong>
              <small>{weekdayOf(e.date)}</small>
            </span>
          )}
          <i className="cal-line-dot" aria-hidden="true" />
          <span className="cal-line-name">
            {e.name}
            {e.personal && <em className="calendar-mine">Pessoal</em>}
          </span>
          {e.status !== "upcoming" && (
            <span
              className={`cal-line-status ${e.status}${e.kind === "inflow" ? " in" : ""}`}
            >
              {statusText(e)}
            </span>
          )}
          <span className="sr-only"> · {kindLabel[e.kind]}</span>
        </button>
        <span className={`cal-line-amount${e.kind === "inflow" ? " in" : ""}`}>
          {signed(e)}
        </span>
      </li>
    );
  };

  /** A day's launched transactions, summed into one line. */
  const launchedRow = (date: string) => {
    const rows = launchedOn(date),
      net = netOf(rows);
    return (
      <li key={`launched-${date}`} className="cal-line launched">
        <button
          type="button"
          className="cal-line-main"
          onClick={() => pickDay(date, true)}
        >
          <span className={date === today ? "cal-line-date today" : "cal-line-date"}>
            <strong>{Number(date.slice(8))}</strong>
            <small>{weekdayOf(date)}</small>
          </span>
          <i className="cal-line-dot" aria-hidden="true" />
          <span className="cal-line-name">
            {rows.length === 1 ? rows[0].description : launchedCount(rows.length)}
          </span>
          <span className="cal-line-status launched">Lançado</span>
        </button>
        <span className={`cal-line-amount ${net > 0 ? "in" : ""}`}>
          {signedNet(net)}
        </span>
      </li>
    );
  };
  /** What the day still has to pay and to receive. */
  const dayTotals = (items: readonly CalendarEntry[]) => {
    const open = items.filter((e) => e.status !== "paid");
    return {
      out: open.filter((e) => e.kind !== "inflow").reduce((s, e) => s + e.amount, 0),
      in: open.filter((e) => e.kind === "inflow").reduce((s, e) => s + e.amount, 0),
    };
  };

  // "Exibir": launched entries, the heat map and the legend, in one place.
  const displayMenu = (
        <details className="cal-display">
            <summary>
              <SlidersHorizontal size={14} aria-hidden="true" /> Exibir
            </summary>
            <div className="cal-display-menu">
          <label className="calendar-toggle">
            <input
              type="checkbox"
              role="switch"
              checked={showLaunched}
              onChange={(e) => setShowLaunched(e.target.checked)}
            />
            <span className="cal-switch" aria-hidden="true" />
            Mostrar lançamentos do mês
            {showLaunched && launched.length > 0 && (
              <small>
                {launchedCount(launched.length)} · {signedNet(netOf(launched))}
              </small>
            )}
          </label>
          <label className="calendar-toggle">
            <input
              type="checkbox"
              role="switch"
              checked={heatOn}
              onChange={(e) => toggleHeat(e.target.checked)}
            />
            <span className="cal-switch" aria-hidden="true" />
            Mapa de gastos
            {heatOn && heatMax > 0 && (
              <span className="heat-scale" aria-hidden="true">
                <small>menos</small>
                {[0.15, 0.4, 0.7, 1].map((v) => (
                  <i key={v} style={{ "--heat": v } as CSSProperties} />
                ))}
                <small>mais</small>
              </span>
            )}
          </label>
          <p className="calendar-legend">
            <span className="payment">Agendado</span>
            <span className="bill">Conta recorrente</span>
            <span className="card">Fatura</span>
            <span className="inflow">Entrada</span>
            {showLaunched && <span className="launched">Lançado</span>}
            <span className="warranty">Garantia</span>
          </p>
            </div>
          </details>
  );

  return (
    <div className={dragging ? "calendar-page dragging" : "calendar-page"}>
      {message && (
        <p role="status" className="inline-note">
          {message}
          {undo && (
            <button
              type="button"
              className="inline-undo"
              disabled={busy}
              onClick={() => void undo()}
            >
              Desfazer
            </button>
          )}
        </p>
      )}
      {moving && (
        <MoveSheet
          name={"entry" in moving ? moving.entry.name : moving.tx.description}
          date={"entry" in moving ? moving.entry.date : moving.tx.date}
          today={today}
          monthly={"entry" in moving && isMonthly(moving.entry)}
          busy={busy}
          onClose={() => setMoving(null)}
          onMove={(to) =>
            "entry" in moving
              ? void moveEntryTo(moving.entry, to)
              : void moveTxTo(moving.tx, to)
          }
        />
      )}
      <section className="calendar-summary" aria-label="Resumo do mês">
        <div className="cal-stat out">
          <span className="cal-stat-icon" aria-hidden="true">
            <ArrowUpRight size={17} />
          </span>
          <small>Saiu no mês</small>
          <strong>{money(monthTotals.expenses)}</strong>
          <span className="cal-stat-note">
            {monthTotals.expenses ? "Pago até hoje" : "Nada pago ainda"}
          </span>
        </div>
        <div className="cal-stat in">
          <span className="cal-stat-icon" aria-hidden="true">
            <ArrowDownLeft size={17} />
          </span>
          <small>Entrou no mês</small>
          <strong className="received">{money(monthTotals.income)}</strong>
          <span className="cal-stat-note">
            Saldo do mês{" "}
            <b className={monthTotals.balance < 0 ? "neg" : "pos"}>
              {monthTotals.balance < 0 ? "−" : "+"}
              {money(Math.abs(monthTotals.balance))}
            </b>
          </span>
        </div>
        <div className={overdue.length ? "cal-stat late" : "cal-stat due"}>
          <span className="cal-stat-icon" aria-hidden="true">
            {overdue.length ? (
              <AlertTriangle size={17} />
            ) : (
              <CalendarClock size={17} />
            )}
          </span>
          <small>A pagar no mês</small>
          <strong>{money(openTotal)}</strong>
          <span
            className="cal-progress"
            role="img"
            aria-label={`${paidShare}% das contas do mês pagas`}
          >
            <i style={{ width: `${paidShare}%` }} />
          </span>
          <span className="cal-stat-note">
            {overdue.length
              ? `${overdue.length} ${overdue.length === 1 ? "vencida" : "vencidas"} · ${money(overdue.reduce((s, e) => s + e.amount, 0))}`
              : open.length + plannedOut.length
                ? `${open.length + plannedOut.length} em aberto · ${paidShare}% pago`
                : paidTotal
                  ? "Todas as contas do mês pagas"
                  : "Nada a pagar"}
          </span>
        </div>
        <div className="cal-stat expected">
          <span className="cal-stat-icon" aria-hidden="true">
            <CheckCircle2 size={17} />
          </span>
          <small>A receber no mês</small>
          <strong className="inflow">{money(receivableTotal)}</strong>
          <span className="cal-stat-note">
            {incomingOpen.length + plannedIn.length
              ? `${incomingOpen.length + plannedIn.length} ${incomingOpen.length + plannedIn.length === 1 ? "entrada prevista" : "entradas previstas"}`
              : "Nenhuma entrada prevista"}
          </span>
        </div>
      </section>
      {plannedRows.length > 0 && (
        <div className="cal-planned" role="note">
          <span className="cal-planned-icon" aria-hidden="true">
            <CalendarClock size={18} />
          </span>
          <div>
            <strong>
              {plannedRows.length === 1
                ? "1 lançamento com data futura ainda não foi pago"
                : `${plannedRows.length} lançamentos com data futura ainda não foram pagos`}
            </strong>
            <small>
              Eles já contam em “A pagar” e “A receber”. Mova para o calendário
              para receber lembrete e marcar quando pagar; só entram no saldo
              nessa hora.
            </small>
          </div>
          <Button size="sm" disabled={busy} onClick={() => moveAll()}>
            Mover para A pagar
          </Button>
        </div>
      )}
      {/* Phones: the month as one small grid to pick a day, tinted by spending. */}
      {(
        <section className="panel cal-heat" aria-labelledby="cal-heat-title">
          <header>
            <h2 id="cal-heat-title">
              {heatOn && heatMax > 0 ? "Mapa de gastos" : monthTitle(month)}
            </h2>
            {heatOn && topDay && (
              <span>
                Dia que mais saiu: <b>{topDay[0].slice(8)}/{topDay[0].slice(5, 7)}</b> ·{" "}
                {money(topDay[1])}
              </span>
            )}
          </header>
          <div className="cal-heat-grid">
            {weekdays.map((d, i) => (
              <span key={`w-${i}`} className="cal-heat-weekday" aria-hidden="true">
                {d.slice(0, 1)}
              </span>
            ))}
            {Array.from({ length: offset }, (_, i) => (
              <span key={`b-${i}`} aria-hidden="true" />
            ))}
            {days.map((date) => (
              <button
                key={date}
                type="button"
                className={[
                  "cal-heat-day",
                  date === today && "today",
                  date === selected && "selected",
                  date > today && "future",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{ "--heat": heatOn ? heatOf(date) : 0 } as CSSProperties}
                aria-pressed={date === selected}
                aria-label={`${longDate(date)}${itemsLabel(entries.filter((e) => e.date === date).length)}${heatOn ? `: ${spentByDay.get(date) ? `saiu ${money(spentByDay.get(date)!)}` : "nada saiu"}` : ""}`}
                onClick={() => pickDay(date, true)}
              >
                {Number(date.slice(8))}
                {entries.some((e) => e.date === date) && (
                  <i className="cal-heat-dot" aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="panel calendar-weeks" aria-label="Semanas do mês">
        <div className="cal-weeks-tools">{displayMenu}</div>
        {weeks.map((week) => {
          const items = entries.filter((e) => week.includes(e.date)),
            weekLaunched = week.filter((date) => launchedOn(date).length),
            weekWarranties = warranties.filter((w) => week.includes(w.date)),
            current = week.includes(today),
            first = week[0].slice(8).replace(/^0/, ""),
            last = longDate(week[week.length - 1]);
          // Weeks with nothing scheduled or launched are left out.
          if (!items.length && !weekLaunched.length && !weekWarranties.length)
            return null;
          return (
            <div
              key={week[0]}
              className={current ? "calendar-week current" : "calendar-week"}
            >
              <h3>
                {first === last.split(" ")[0] ? last : `${first} a ${last}`}
                {current && <span>Esta semana</span>}
              </h3>
              {(items.length > 0 ||
                weekLaunched.length > 0 ||
                weekWarranties.length > 0) && (
                <ul className="cal-lines">
                  {week.map((date) => (
                    <Fragment key={date}>
                      {entries
                        .filter((e) => e.date === date)
                        .map((e) => entryRow(e, true, true))}
                      {weekWarranties
                        .filter((w) => w.date === date)
                        .map((w) => (
                          <li key={w.id} className="cal-line warranty">
                            <button
                              type="button"
                              className="cal-line-main"
                              onClick={() => pickDay(w.date, true)}
                            >
                              <span className="cal-line-date">
                                <strong>{Number(w.date.slice(8))}</strong>
                                <small>{weekdayOf(w.date)}</small>
                              </span>
                              <i className="cal-line-dot" aria-hidden="true" />
                              <span className="cal-line-name">
                                Garantia: {w.name}
                              </span>
                              <span className="cal-line-status">Termina</span>
                            </button>
                          </li>
                        ))}
                      {weekLaunched.includes(date) && launchedRow(date)}
                    </Fragment>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </section>
      <div className="calendar-layout">
        <div className="cal-main">
          <section className="panel calendar-panel">
            <header className="cal-panel-head">
              <h2>{monthTitle(month)}</h2>
              <span>
                {[
                  entries.length
                    ? `${entries.length} ${entries.length === 1 ? "item na agenda" : "itens na agenda"}`
                    : "Agenda livre",
                  launched.length ? launchedCount(launched.length) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              {displayMenu}
            </header>
            <div className="calendar-weekdays" aria-hidden="true">
              {weekdays.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="calendar-grid">
              {Array.from({ length: offset }, (_, i) => (
                <span key={`empty-${i}`} className="calendar-blank" />
              ))}
              {days.map((date) => {
                const items = entries.filter((e) => e.date === date),
                  dayRows = launchedOn(date),
                  dayWarranty = warranties.filter((w) => w.date === date),
                  weekday = new Date(`${date}T12:00:00Z`).getUTCDay(),
                  net = netOf(dayRows),
                  // Scheduled first, then warranties, then what was launched.
                  chips = [
                    ...items.map((e) => ({
                      key: e.id,
                      tone: `${e.kind} ${e.status}`,
                      name: e.name,
                      drag: entryKey(e),
                    })),
                    ...dayWarranty.map((w) => ({
                      key: w.id,
                      tone: "warranty",
                      name: w.name,
                      drag: null,
                    })),
                    ...dayRows.map((r) => ({
                      key: r.id,
                      tone: `launched${r.amount > 0 ? " in" : ""}${isPlannedLaunch(r, today) ? " planned" : ""}`,
                      name: r.description,
                      drag: txKey(r),
                    })),
                  ];
                // A div acting as a button: the chips inside can be dragged.
                return (
                  <div
                    key={date}
                    role="button"
                    tabIndex={0}
                    {...dropProps(date)}
                    className={[
                      "calendar-day",
                      dropDay === date && "drop-target",
                      date === selected && "selected",
                      date === today && "today",
                      date < today && "past",
                      (weekday === 0 || weekday === 6) && "weekend",
                      heatOn && heatOf(date) > 0 && "heat",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    style={
                      heatOn && heatOf(date) > 0
                        ? ({ "--heat": heatOf(date) } as CSSProperties)
                        : undefined
                    }
                    aria-pressed={date === selected}
                    aria-label={`${longDate(date)}${itemsLabel(
                      items.length + dayRows.length + dayWarranty.length,
                    )}${heatOn && spentByDay.get(date) ? `, saiu ${money(spentByDay.get(date)!)}` : ""}`}
                    onClick={() => setPicked(date)}
                    onKeyDown={(ev) => {
                      if (ev.key === "Enter" || ev.key === " ") {
                        ev.preventDefault();
                        setPicked(date);
                      }
                    }}
                  >
                    <span className="calendar-number">
                      {Number(date.slice(8))}
                    </span>
                    {chips.slice(0, 3).map((c) => (
                      <span
                        key={c.key}
                        className={[
                          "calendar-chip",
                          c.tone,
                          c.drag && "draggable",
                          dragging === c.drag && "is-dragging",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        title={c.drag ? `${c.name}: arraste para outro dia` : c.name}
                        {...(c.drag ? dragProps(c.drag, c.name) : {})}
                      >
                        {c.name}
                      </span>
                    ))}
                    {chips.length > 3 && (
                      <span className="calendar-more">
                        +{chips.length - 3}{" "}
                        {chips.length - 3 === 1 ? "item" : "itens"}
                      </span>
                    )}
                    {dayRows.length > 0 && (
                      <span
                        className={`calendar-launched ${net > 0 ? "in" : "out"}`}
                      >
                        {signedNet(net)}
                        {dayRows.length > 1 && <small>{dayRows.length}</small>}
                      </span>
                    )}
                    {items.length > 0 && (
                      <span className="calendar-dots" aria-hidden="true">
                        {items.slice(0, 3).map((e) => (
                          <i key={e.id} className={`${e.kind} ${e.status}`} />
                        ))}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="cal-drag-hint">
              Arraste um item para outro dia para mudar a data.
            </p>
          </section>
        </div>
        <div className="cal-aside">
        <section className="panel calendar-side">
          <header className="cal-day-head">
            <DateBadge date={selected} today={selected === today} />
            <div>
              <h2>{longDate(selected)}</h2>
              <p>
                {weekdayLong(selected)}
                {selected === today && " · hoje"}
              </p>
            </div>
          </header>
          {(dayOut > 0 || dayIn > 0 || dayLaunched.length > 0) && (
            <div className="cal-day-totals">
              {dayOut > 0 && (
                <span className="out">
                  A pagar <strong>{money(dayOut)}</strong>
                </span>
              )}
              {dayIn > 0 && (
                <span className="in">
                  A receber <strong>+{money(dayIn)}</strong>
                </span>
              )}
              {dayLaunched.length > 0 && (
                <span>
                  Lançado <strong>{signedNet(netOf(dayLaunched))}</strong>
                </span>
              )}
            </div>
          )}
          {dayEntries.length ? (
            <ul className="calendar-list">
              {dayEntries.map((e) => (
                <li
                  key={e.id}
                  className={`calendar-entry ${e.kind} ${e.status}`}
                >
                  <KindIcon kind={e.kind} />
                  <div className="calendar-entry-main">
                    <strong>
                      {e.name}
                      {e.personal && <em className="calendar-mine">Pessoal</em>}
                    </strong>
                    <small
                      className={`cal-status ${e.status}${e.kind === "inflow" ? " in" : ""}`}
                    >
                      {e.kind === "inflow" &&
                      (e.personal
                        ? personalSchedule.inflows
                        : (planning.inflows ?? [])
                      ).find((i) => i.id === e.sourceId)?.repeat === "monthly"
                        ? "Entrada mensal"
                        : kindLabel[e.kind]}{" "}
                      · {statusText(e)}
                    </small>
                  </div>
                  <span className="calendar-amount">{signed(e)}</span>
                  {e.kind === "card" ? (
                    <small className="calendar-hint">
                      Quitada ao registrar o pagamento da fatura.
                    </small>
                  ) : (
                    <div className="calendar-actions">
                      <Button
                        size="sm"
                        variant={e.status === "paid" ? "outline" : "default"}
                        disabled={busy}
                        onClick={() => toggle(e)}
                      >
                        {e.status === "paid"
                          ? "Desmarcar"
                          : e.kind === "inflow"
                            ? "Receber e lançar"
                            : "Pagar e lançar"}
                      </Button>
                      <details className="cal-more">
                        <summary aria-label={`Mais ações: ${e.name}`}>
                          <Ellipsis size={16} aria-hidden="true" />
                        </summary>
                        <div className="cal-more-menu">
                          {e.status !== "paid" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={(ev) => {
                                ev.currentTarget.closest("details")?.removeAttribute("open");
                                setMoving({ entry: e });
                              }}
                            >
                              <CalendarClock size={14} aria-hidden="true" /> Mudar data
                            </button>
                          )}
                          {e.status !== "paid" && (
                            <button
                              type="button"
                              disabled={busy}
                              title={
                                e.kind === "inflow"
                                  ? "Use se essa receita já está em Transações"
                                  : "Use se você já lançou essa despesa em Transações"
                              }
                              onClick={(ev) => {
                                ev.currentTarget.closest("details")?.removeAttribute("open");
                                void toggle(e, false);
                              }}
                            >
                              <CheckCircle2 size={14} aria-hidden="true" />
                              {e.kind === "inflow"
                                ? "Só marcar como recebido"
                                : "Só marcar como pago"}
                            </button>
                          )}
                          {(e.kind === "payment" || e.kind === "inflow") && (
                            <button
                              type="button"
                              className="danger"
                              disabled={busy}
                              aria-label={`Remover ${e.name}`}
                              onClick={(ev) => {
                                ev.currentTarget.closest("details")?.removeAttribute("open");
                                void remove(e);
                              }}
                            >
                              <Trash2 size={14} aria-hidden="true" /> Remover
                            </button>
                          )}
                        </div>
                      </details>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="cal-empty">
              <CalendarCheck2 size={20} aria-hidden="true" />
              <p>Nada agendado neste dia.</p>
            </div>
          )}
          {dayWarranties.length > 0 && (
            <ul className="calendar-list">
              {dayWarranties.map((w) => (
                <li key={w.id} className="calendar-entry warranty">
                  <KindIcon kind="warranty" />
                  <div className="calendar-entry-main">
                    <strong>Garantia: {w.name}</strong>
                    <small>Termina neste dia · veja em Compras do casal</small>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {dayLaunched.length > 0 && (
            <div className="calendar-launched-day">
              <h3>
                Lançados neste dia
                <span>{signedNet(netOf(dayLaunched))}</span>
              </h3>
              <ul className="calendar-list">
                {dayLaunched.map((t) => (
                  <li key={t.id} className="calendar-entry launched">
                    <span
                      className={`cal-icon launched ${t.amount > 0 ? "in" : ""}`}
                      aria-hidden="true"
                    >
                      {t.amount > 0 ? (
                        <ArrowDownLeft size={14} />
                      ) : (
                        <ArrowUpRight size={14} />
                      )}
                    </span>
                    <div className="calendar-entry-main">
                      <strong>
                        {t.description}
                        {t.owner !== "shared" && (
                          <em className="calendar-mine">Pessoal</em>
                        )}
                      </strong>
                      <small>
                        {categoryName(t.category)}
                        {t.installments && t.installments > 1
                          ? ` · parcela ${t.installment}/${t.installments}`
                          : ""}
                      </small>
                    </div>
                    <span
                      className={`calendar-amount ${t.amount > 0 ? "in" : ""}`}
                    >
                      {launchedAmount(t)}
                    </span>
                    {!whyTransactionFixed(t) && (
                      <button
                        type="button"
                        className="cal-move-link"
                        disabled={busy}
                        onClick={() => setMoving({ tx: t })}
                      >
                        Mudar data
                      </button>
                    )}
                    {isPlannedLaunch(t, today) && (
                      <div className="calendar-planned-row">
                        <span className="cal-pill today">
                          {t.amount > 0
                            ? "Ainda não recebido"
                            : "Ainda não pago"}
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => movePlanned([t.id], false)}
                        >
                          {t.amount > 0
                            ? "Mover para A receber"
                            : "Mover para A pagar"}
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!showForm ? (
            <Button
              variant="outline"
              className="cal-add"
              onClick={() => setShowForm(true)}
            >
              <Plus size={15} aria-hidden="true" /> Agendar pagamento ou
              entrada
            </Button>
          ) : (
          <form
            className="tool-form calendar-form"
            key={selected}
            onSubmit={schedule}
          >
            <h3>
              Agendar
              <button
                type="button"
                className="cal-form-close"
                aria-label="Fechar o formulário"
                onClick={() => setShowForm(false)}
              >
                ×
              </button>
            </h3>
            <div
              className="calendar-kind"
              role="radiogroup"
              aria-label="O que agendar"
            >
              <button
                type="button"
                role="radio"
                aria-checked={scheduleKind === "payment"}
                onClick={() => setScheduleKind("payment")}
              >
                Pagamento
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={scheduleKind === "inflow"}
                onClick={() => setScheduleKind("inflow")}
              >
                Entrada
              </button>
            </div>
            <label>
              Descrição
              <input
                name="name"
                required
                maxLength={80}
                placeholder={
                  scheduleKind === "inflow"
                    ? "Ex.: Salário, freela, 13º"
                    : "Ex.: IPVA, consulta"
                }
              />
            </label>
            <label>
              Valor (R$)
              <input
                name="amount"
                inputMode="decimal"
                required
                placeholder="0,00"
              />
            </label>
            <label>
              Data
              <input name="date" type="date" required defaultValue={selected} />
            </label>
            <label>
              Visibilidade
              <select name="visibility" defaultValue="shared">
                <option value="shared">Da casa (os dois veem)</option>
                <option value="me">Pessoal (só você vê)</option>
              </select>
            </label>
            {scheduleKind === "inflow" && (
              <label className="calendar-repeat">
                <input type="checkbox" name="monthly" />
                Repete todo mês neste dia (ex.: salário)
              </label>
            )}
            <Button disabled={busy}>
              {scheduleKind === "inflow"
                ? "Agendar entrada"
                : "Agendar pagamento"}
            </Button>
            <p className="muted calendar-note">
              Da casa: os dois veem. Pessoal: só você. Ao pagar, use
              &ldquo;Pagar e lançar&rdquo; para registrar em Transações.
            </p>
          </form>
          )}
        </section>
          <section className="panel calendar-month-list">
            <header className="cal-panel-head">
              <h2>Agenda do mês</h2>
            </header>
            {agenda.length ? (
              <ol className="cal-agenda">
                {agenda.map(([date, items]) => {
                  const sum = dayTotals(items);
                  return (
                    <li
                      key={date}
                      className={[
                        "cal-agenda-day",
                        date === today && "today",
                        date < today && "past",
                        dropDay === date && "drop-target",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      {...dropProps(date)}
                    >
                      <button
                        type="button"
                        className="cal-agenda-head"
                        aria-label={`Ver ${longDate(date)}`}
                        onClick={() => pickDay(date)}
                      >
                        <span className="cal-agenda-when">
                          <strong>{Number(date.slice(8))}</strong>
                          {weekdayLong(date)}
                          {date === today && <em>hoje</em>}
                        </span>
                        {items.length > 1 && (
                        <span className="cal-agenda-sum">
                          {sum.out > 0 && (
                            <span className="out">{money(sum.out)}</span>
                          )}
                          {sum.in > 0 && (
                            <span className="in">+{money(sum.in)}</span>
                          )}
                          {!sum.out && !sum.in && <span>Tudo em dia</span>}
                        </span>
                        )}
                      </button>
                      <ul className="cal-lines">
                        {items.map((e) => entryRow(e, false, false))}
                      </ul>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <div className="cal-empty">
                <CalendarCheck2 size={20} aria-hidden="true" />
                <p>
                  Nada marcado neste mês. Escolha um dia no calendário para
                  agendar.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
      {privateMode && <CalendarFeed />}
    </div>
  );
}
