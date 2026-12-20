"use client";
import {
  useEffect,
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
  type Icon,
} from "@/components/icons";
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
import EmptyState from "./empty-state";
import SummaryLine from "./summary-line";
import { Stat, StatStrip } from "./stat";
import { heatmapDays } from "@/lib/chart-data";
import { calendarHeatAlphas, heatLevels } from "@/lib/heatmap-levels";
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
/**
 * An amount inside a grid cell, as one flex item (the cell's gap would split
 * sign, "R$" and number apart). "R$" sits in its own span, which a narrow
 * cell hides (container query in layout.css), so the figures stay whole at
 * 11px.
 */
const cellMoney = (text: string) => {
  const m = text.match(/^([+−-]?)(R\$\s?)(.*)$/);
  return (
    <span className="cal-money">
      {m ? (
        <>
          {m[1]}
          <span className="cal-cur">{m[2]}</span>
          {m[3]}
        </>
      ) : (
        text
      )}
    </span>
  );
};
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
const kindIcon: Record<CalendarEntry["kind"] | "warranty", Icon> = {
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
/** Status as a dot plus text (`.cal-status`): ochre to pay, green to receive. */
const statusClass = (e: CalendarEntry) =>
  `cal-status ${e.status}${e.kind === "inflow" ? " in" : ""}`;
/** Day number and weekday stacked, used as the lead of dated rows. */
export function DateBadge({ date, today }: { date: string; today?: boolean }) {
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
  onOpenRecurring,
  initialDay,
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
  /** Opens Contas e assinaturas, from the empty month. */
  onOpenRecurring?: () => void;
  /** Day to open selected, as a notification asks. */
  initialDay?: string;
}) {
  const planning = state.planning ?? emptyPlanning(),
    entries = calendarEntries(state, month, today),
    [picked, setPicked] = useState<string | null>(initialDay ?? null),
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
  // Five levels by quartile of the days with spending, as in Relatórios
  // ("Gastos por dia"), so the key under the grid means the same thing.
  const heatMax = Math.max(0, ...spentByDay.values()),
    levels = new Map(
      heatmapDays(
        month,
        [...spentByDay].map(([date, cents]) => ({ date, cents })),
      ).map((d) => [d.date, d.level]),
    ),
    heatLevel = (date: string) => (heatOn ? (levels.get(date) ?? 0) : 0),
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
  const openForm = () => {
    setShowForm(true);
    requestAnimationFrame(() =>
      document
        .querySelector(".calendar-form")
        ?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
  };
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
      ev.dataTransfer.setData("application/x-oika-move", key);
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
        ev.dataTransfer.getData("application/x-oika-move") || dragging;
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
    happened = realized(monthRows, today).filter(isEconomic),
    monthTotals = summarize(happened),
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
    // Nothing scheduled, launched or under warranty: a short explanation instead of zeros.
    empty = !entries.length && !monthRows.length && !warranties.length,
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
   * A scheduled item as a card that jumps to its day. It can be dragged to
   * another day (computer), held to change the date or swiped right to pay
   * (phone).
   */
  const entryRow = (e: CalendarEntry, dated: boolean, reveal: boolean) => {
    const key = entryKey(e);
    return (
      <li
        key={e.id}
        className={[
          "calendar-entry",
          e.kind,
          e.status,
          key && "movable",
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
          className="calendar-jump"
          onClick={() => {
            if (pressedOpen.current) {
              pressedOpen.current = false;
              return;
            }
            pickDay(e.date, reveal);
          }}
        >
          {dated ? (
            <DateBadge date={e.date} today={e.date === today} />
          ) : (
            <KindIcon kind={e.kind} />
          )}
          <span className="calendar-jump-text">
            <strong>
              {e.name}
              {e.personal && <em className="calendar-mine">Só meu</em>}
            </strong>
            {/* The type drops out when the line is too short (globals.css). */}
            <small className={statusClass(e)}>
              {statusText(e)}
              <span className="cal-kind"> · {kindLabel[e.kind]}</span>
            </small>
          </span>
        </button>
        <span className="calendar-amount">{signed(e)}</span>
      </li>
    );
  };

  /** A day's launched transactions, summed into one row. */
  const launchedRow = (date: string) => {
    const rows = launchedOn(date),
      net = netOf(rows);
    return (
      <li key={`launched-${date}`} className="calendar-entry launched">
        <button
          type="button"
          className="calendar-jump"
          onClick={() => pickDay(date, true)}
        >
          <DateBadge date={date} today={date === today} />
          <span className="calendar-jump-text">
            <strong>
              {rows.length === 1
                ? rows[0].description
                : launchedCount(rows.length)}
            </strong>
          </span>
        </button>
        <span className={`calendar-amount ${net > 0 ? "in" : ""}`}>
          {signedNet(net)}
        </span>
      </li>
    );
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
          </label>
          <p className="calendar-legend">
            <span className="cal-status upcoming">A pagar</span>
            <span className="cal-status overdue">Vencido</span>
            <span className="cal-status in upcoming">A receber</span>
            <span className="cal-status in overdue">Não recebido</span>
            <span className="cal-status paid">Pago ou recebido</span>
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
      {empty ? (
        <EmptyState
          icon={CalendarCheck2}
          title={`Nada agendado em ${monthTitle(month).split(" de ")[0]}`}
          actions={
            <>
              <Button onClick={openForm}>
                <Plus size={16} aria-hidden="true" /> Agendar agora
              </Button>
              {onOpenRecurring && (
                <Button variant="outline" onClick={onOpenRecurring}>
                  <Repeat size={15} aria-hidden="true" /> Cadastrar contas fixas
                </Button>
              )}
            </>
          }
        >
          Coloque aqui as contas, o salário e outras entradas: o Oika avisa
          antes de vencer e já conta tudo na previsão do mês.
        </EmptyState>
      ) : (
        happened.length > 0 && (
          <SummaryLine totals={monthTotals} className="cal-summary-line" />
        )
      )}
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
      {/* Computer: the month grid on the left; the day and the month's
          agenda on the right, following the scroll. Up to 1180px (phones,
          tablets and the computer with the menu open): the small heat map,
          the day under it, the agenda by week. */}
      <div className="calendar-layout">
        <div className="cal-main">
          {!empty && (
            <StatStrip label="Resumo do mês" className="calendar-summary">
              <Stat
                className={overdue.length ? "cal-stat late" : "cal-stat due"}
                tone={overdue.length ? "expense" : undefined}
                icon={
                  overdue.length ? (
                    <AlertTriangle size={14} />
                  ) : (
                    <CalendarClock size={14} />
                  )
                }
                label="A pagar no mês"
                value={money(openTotal)}
                meta={
                  overdue.length
                    ? `${overdue.length} ${overdue.length === 1 ? "vencida" : "vencidas"} · ${money(overdue.reduce((s, e) => s + e.amount, 0))}`
                    : open.length + plannedOut.length
                      ? `${open.length + plannedOut.length} em aberto · ${paidShare}% pago`
                      : paidTotal
                        ? "Todas as contas do mês pagas"
                        : "Nada a pagar"
                }
              />
              <Stat
                className="cal-stat expected"
                tone="income"
                icon={<CheckCircle2 size={14} />}
                label="A receber no mês"
                value={money(receivableTotal)}
                valueClassName="inflow"
                meta={
                  incomingOpen.length + plannedIn.length
                    ? `${incomingOpen.length + plannedIn.length} ${incomingOpen.length + plannedIn.length === 1 ? "entrada prevista" : "entradas previstas"}`
                    : "Nenhuma entrada prevista"
                }
              />
            </StatStrip>
          )}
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
                  data-level={date > today ? undefined : heatLevel(date)}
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
            {heatOn && heatMax > 0 && (
              <div className="heat-scale" aria-hidden="true">
                <span>Menos</span>
                {heatLevels.map((_, level) => (
                  <i key={level} data-level={level} />
                ))}
                <span>Mais</span>
              </div>
            )}
          </section>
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
                  level = heatLevel(date),
                  // What is still to happen: the amount and a status dot; the
                  // name is in the day panel (and in the title, on hover).
                  marks = [
                    ...items.map((e) => ({
                      key: e.id,
                      tone: `${e.status}${e.kind === "inflow" ? " in" : ""}`,
                      label: signed(e),
                      name: `${e.name} · ${statusText(e)}`,
                      drag: entryKey(e),
                    })),
                    ...dayWarranty.map((w) => ({
                      key: w.id,
                      tone: "warranty",
                      label: "Garantia",
                      name: `Garantia: ${w.name}`,
                      drag: null,
                    })),
                  ];
                // A div acting as a button: the marks inside can be dragged.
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
                      (weekday === 0 || weekday === 6) && "weekend",
                      level > 0 && "heat",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    data-level={level || undefined}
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
                    {marks.slice(0, 3).map((m) => (
                      <span
                        key={m.key}
                        className={[
                          "calendar-mark",
                          m.tone,
                          m.drag && "draggable",
                          dragging === m.drag && "is-dragging",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        title={m.drag ? `${m.name}: arraste para outro dia` : m.name}
                        {...(m.drag ? dragProps(m.drag, m.name) : {})}
                      >
                        {cellMoney(m.label)}
                      </span>
                    ))}
                    {marks.length > 3 && (
                      <span className="calendar-more">
                        +{marks.length - 3}{" "}
                        {marks.length - 3 === 1 ? "item" : "itens"}
                      </span>
                    )}
                    {dayRows.length > 0 && (
                      <span
                        className={[
                          "calendar-launched",
                          net > 0 && "in",
                          dayRows.some((r) => isPlannedLaunch(r, today)) &&
                            "planned",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {cellMoney(signedNet(net))}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <footer className="cal-grid-foot">
              <p className="cal-drag-hint">
                Arraste um item para outro dia para mudar a data.
              </p>
              {heatOn && heatMax > 0 && (
                <div className="cal-heat-key" aria-hidden="true">
                  <span>Menos</span>
                  {calendarHeatAlphas.map((_, level) => (
                    <i key={level} data-level={level} />
                  ))}
                  <span>Mais</span>
                </div>
              )}
            </footer>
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
                      {e.personal && <em className="calendar-mine">Só meu</em>}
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
                    <small>Termina neste dia · veja em Planos de compra</small>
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
                {dayLaunched.map((t) => {
                  // Launched entries are dragged from here to another day
                  // (the grid shows only the day's net, not each entry).
                  const key = txKey(t);
                  return (
                  <li
                    key={t.id}
                    className={[
                      "calendar-entry launched",
                      key && "movable",
                      dragging === key && "is-dragging",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    {...(key ? dragProps(key, t.description) : {})}
                  >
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
                          <em className="calendar-mine">Só meu</em>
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
                        <span className="cal-status today">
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
                  );
                })}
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
                <option value="shared">Da casa</option>
                <option value="me">Só meu</option>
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
              Da casa: os dois veem. Só meu: só você vê. Ao pagar, use
              &ldquo;Pagar e lançar&rdquo; para registrar em Transações.
            </p>
          </form>
          )}
        </section>
          <section className="panel calendar-month-list">
            <header className="cal-panel-head">
              <h2>Agenda do mês</h2>
              <span>{monthTitle(month)}</span>
            </header>
            {agenda.length ? (
              <ol className="cal-agenda">
                {agenda.map(([date, items]) => (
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
                      className="cal-agenda-date"
                      aria-label={`Ver ${longDate(date)}`}
                      onClick={() => pickDay(date)}
                    >
                      <DateBadge date={date} today={date === today} />
                    </button>
                    <ul className="calendar-list">
                      {items.map((e) => entryRow(e, false, false))}
                    </ul>
                  </li>
                ))}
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
          <section className="panel calendar-weeks" aria-label="Semanas do mês">
            <div className="cal-weeks-tools">
              <h2>Agenda do mês</h2>
              {displayMenu}
            </div>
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
                    <ul className="calendar-list">
                      {week.map((date) => (
                        <Fragment key={date}>
                          {entries
                            .filter((e) => e.date === date)
                            .map((e) => entryRow(e, true, true))}
                          {weekWarranties
                            .filter((w) => w.date === date)
                            .map((w) => (
                              <li key={w.id} className="calendar-entry warranty">
                                <button
                                  type="button"
                                  className="calendar-jump"
                                  onClick={() => pickDay(w.date, true)}
                                >
                                  <DateBadge
                                    date={w.date}
                                    today={w.date === today}
                                  />
                                  <span className="calendar-jump-text">
                                    <strong>Garantia: {w.name}</strong>
                                    <small>Termina neste dia</small>
                                  </span>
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
        </div>
      </div>
      {privateMode && <CalendarFeed />}
    </div>
  );
}
