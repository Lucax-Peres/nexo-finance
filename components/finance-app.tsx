"use client";

import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
  type ReactNode,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  LayoutDashboard,
  ArrowLeftRight,
  Upload,
  ChartNoAxesCombined,
  Wallet,
  Tags,
  Sparkles,
  Settings,
  LogOut,
  Plus,
  Search,
  Download,
  Bell,
  Eye,
  EyeOff,
  ShieldCheck,
  Users,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  X,
  Repeat2,
  RefreshCw,
  Paperclip,
  Menu,
  LockKeyhole,
  TrendingUp,
  House,
  Utensils,
  Car,
  ShoppingBag,
  Heart,
  Ellipsis,
  CalendarDays,
  Info,
  RotateCcw,
  LoaderCircle,
  PiggyBank,
  BellRing,
  Trash2,
  Zap,
  SlidersHorizontal,
  Repeat,
  HeartHandshake,
  Landmark,
  ArrowUpDown,
  ChevronUp,
  BookOpen,
  BarChart3,
  Bookmark,
  Hash,
  StickyNote,
} from "lucide-react";
import { flushSync } from "react-dom";
import { Button, cn } from "./ui/button";
import {
  classify,
  demoState,
  emptyState,
  deduplicate,
  fingerprint,
  summarize,
  normalize,
  transactionSchema,
  parseTags,
  type Transaction,
  type State,
} from "@/lib/domain";
import {
  parseOFX,
  parseAmount,
  parseRows,
  readCSVRows,
  findHeaderRow,
  parseMappedRows,
  detectColumns,
} from "@/lib/import";
import { authClient } from "@/lib/auth-client";
import { financialAlerts } from "@/lib/alerts";
import { upcomingDues } from "@/lib/reminders";
import {
  calendarMonthHorizon,
  scheduleFutureEntry,
  setScheduledPaid,
  type MarkableKind,
} from "@/lib/calendar";
import {
  defaultSort,
  emptyFilters,
  entryType,
  extraFilterCount,
  filterEntries,
  groupByDay,
  hasAnyFilter,
  parseReais,
  sortEntries,
  sortOptions,
  typeLabels,
  type SavedFilter,
  type TxFilters,
  type Sort,
  type SortKey,
  type TypeFilter,
} from "@/lib/transaction-filters";
import AlertsCenter, {
  unsubscribeDevice,
  useDueNotifications,
} from "./alerts-center";
import { bucketLabels, personalBudgetSummary } from "@/lib/personal-budget";
import AdvancedTools from "./advanced-tools";
import CouplePage from "./couple-page";
import MonthForecast from "./month-forecast";
import InvestPage from "./invest-page";
import { memberLabel, withPayer, type Slot } from "@/lib/couple";
import { emptyPlanning } from "@/lib/planning";
import MobileTools from "./mobile-tools";
import { categorySuggestion } from "@/lib/analysis";
import { profileHeader, type ImportProfile } from "@/lib/preferences";
import RecurringPage from "./recurring-page";
import CalendarTools from "./calendar-tools";
import PersonalBudgetView from "./personal-budget";
import UserPanel, { Avatar } from "./user-panel";
import PurchasesPage from "./purchases-page";
import HouseholdPanel, {
  householdSummary,
  useHousehold,
} from "./household-panel";
import SecurityTools from "./security-tools";
import { isEconomic, withDefaultCategories } from "@/lib/domain";
import { toCSV } from "@/lib/export";
import { apiRequest } from "@/lib/api-client";
import HelpCenter from "./help-center";
import { parseQuickCapture } from "@/lib/quick-capture";
import {
  queueOfflineMutation,
  readOfflineMutations,
  clearOfflineMutation,
} from "@/lib/offline-sync";
import { brl, setMoneyHidden } from "@/lib/money";
import {
  devicePrefs,
  useDevicePref,
  writeDevicePref,
} from "@/lib/device-prefs";
import AppGuard from "./app-guard";
import SpendingRing, { BalanceTrend } from "./spending-ring";
import DeviceSettings from "./device-settings";
import EntryHelpers, { ReceiptButton } from "./entry-helpers";
import { frequentEntries } from "@/lib/quick-entry";
import { isPlannedLaunch, moveToSchedule, realized } from "@/lib/planned";
import { monthEndForecast } from "@/lib/month-end";
import { useMonthSwipe } from "@/lib/month-swipe";
import { usePullToRefresh } from "@/lib/pull-refresh";
import {
  categoryLabel,
  childrenOf,
  groupOf,
  orderedCategories,
  parentProblem,
} from "@/lib/categories";
import { CategoryAverage, TagReport, YearPortrait } from "./reports";

// Hidden as "R$ •••" in discreet mode.
const money = (n: number) => brl(n || 0);
const monthLabel = (m: string) => {
  const label = new Date(`${m}-15T12:00:00`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
};
// The menu in groups, in the order of a normal month: the day to day first.
const nav = [
  { id: "overview", label: "Visão geral", icon: LayoutDashboard, group: "Dia a dia" },
  { id: "transactions", label: "Transações", icon: ArrowLeftRight, group: "Dia a dia" },
  { id: "calendar", label: "Calendário", icon: CalendarDays, group: "Dia a dia" },
  { id: "planning", label: "Contas e assinaturas", icon: Repeat, group: "Planejamento" },
  { id: "budgets", label: "Orçamento pessoal", icon: PiggyBank, group: "Planejamento" },
  { id: "invest", label: "Investimentos", icon: Landmark, group: "Planejamento" },
  { id: "couple", label: "Acerto do casal", icon: HeartHandshake, group: "Casal" },
  { id: "purchases", label: "Compras do casal", icon: ShoppingBag, group: "Casal" },
  { id: "reports", label: "Relatórios", icon: BarChart3, group: "Relatórios" },
  { id: "insights", label: "Insights", icon: Sparkles, group: "Relatórios" },
  { id: "workspace", label: "Central NEXO", icon: ChartNoAxesCombined, group: "Relatórios" },
  { id: "categories", label: "Categorias e regras", icon: Tags, group: "Ajustes" },
  { id: "import", label: "Importar extrato", icon: Upload, group: "Ajustes" },
  { id: "help", label: "Ajuda e documentação", icon: BookOpen, group: "Ajustes" },
];
const navGroups = [...new Set(nav.map((n) => n.group))];
// Phone bottom bar: the most used tabs; everything else stays in the menu.
// Everything "Limpar filtros" resets besides the search box and the category.
const { query: _query, category: _category, ...emptyExtra } = emptyFilters;
const bottomNav = [
  { id: "overview", label: "Início", icon: LayoutDashboard },
  { id: "transactions", label: "Transações", icon: ArrowLeftRight },
  { id: "budgets", label: "Orçamento", icon: PiggyBank },
  { id: "calendar", label: "Calendário", icon: CalendarDays },
];
const categoryIcons: Record<string, typeof House> = {
  home: House,
  food: Utensils,
  transport: Car,
  shopping: ShoppingBag,
  health: Heart,
  leisure: Sparkles,
  sporadic: Zap,
};
const storageKey = "nexo-local-v1";
const currentDate = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
const currentMonth = () => currentDate().slice(0, 7);
type Preview = {
  rows: Transaction[];
  name: string;
  profile?: { headers: string[]; columns: ImportProfile["columns"] };
};

function Dialog({
  title,
  children,
  onClose,
  variant,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  variant?: "side";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const drag = useRef<{ y: number; dy: number } | null>(null);
  // On phones the dialog is a bottom sheet: dragging its top edge down closes it.
  const startDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (
      e.pointerType === "mouse" ||
      !window.matchMedia("(max-width: 760px)").matches ||
      (e.target as HTMLElement).closest("button")
    )
      return;
    drag.current = { y: e.clientY, dy: 0 };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };
  const moveDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current,
      node = ref.current;
    if (!d || !node) return;
    d.dy = Math.max(0, e.clientY - d.y);
    node.style.transition = "none";
    node.style.transform = `translateY(${d.dy}px)`;
  };
  const endDrag = () => {
    const d = drag.current,
      node = ref.current;
    drag.current = null;
    if (!d || !node) return;
    node.style.transition = "transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1)";
    if (d.dy > 110) {
      node.style.transform = "translateY(100%)";
      setTimeout(() => {
        onClose();
        if (ref.current) ref.current.style.transform = "";
      }, 180);
    } else node.style.transform = "";
  };
  const dragProps = {
    onPointerDown: startDrag,
    onPointerMove: moveDrag,
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
  };
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const node = ref.current;
    // A panel can ask to start on itself, so phones don't open the keyboard.
    const focusTarget =
      node?.querySelector<HTMLElement>("[data-initial-focus]") ??
      node?.querySelector<HTMLElement>("[autofocus]") ??
      node?.querySelector<HTMLElement>('input:not([type="hidden"])') ??
      node?.querySelector<HTMLElement>("button:not(:disabled),select");
    focusTarget?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
      if (e.key === "Tab") {
        const els = node?.querySelectorAll<HTMLElement>(
          "button:not(:disabled),input,select,a[href]",
        );
        if (!els?.length) return;
        const first = els[0],
          last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      previous?.focus();
    };
  }, [title]);
  return (
    <div
      className={cn("modal-backdrop", variant)}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        className={cn("modal", variant)}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
      >
        <div className="sheet-handle" aria-hidden="true" {...dragProps} />
        <header {...dragProps}>
          <h2 id="dialog-title">{title}</h2>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Fechar"
            onClick={onClose}
          >
            <X size={20} />
          </Button>
        </header>
        {children}
      </div>
    </div>
  );
}

type EntryPrefill = {
  key: string;
  description?: string;
  /** Positive, in cents. */
  amount?: number;
  type?: string;
  category?: string;
  owner?: "me" | "shared";
  date?: string;
  receiptId?: string;
};
export default function FinanceApp({
  initialState,
  initialUser,
  initialEmail,
  initialAvatar,
  privateOnly = false,
}: {
  initialState?: State;
  initialUser?: string;
  initialEmail?: string;
  initialAvatar?: string | null;
  privateOnly?: boolean;
} = {}) {
  const [state, setState] = useState<State>(initialState ?? emptyState);
  // Discreet mode (this device): every amount below renders as "R$ •••".
  const discreet = useDevicePref(devicePrefs.discreet) === "1";
  setMoneyHidden(discreet);
  const [ready, setReady] = useState(privateOnly);
  const [mode, setMode] = useState<"local" | "private">(
    privateOnly ? "private" : "local",
  );
  const [page, setPage] = useState("overview");
  const [month, setMonth] = useState(currentMonth);
  const [owner, setOwner] = useState("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  // "Para onde vai seu dinheiro": subcategories added to their group, or apart.
  const [ringDetail, setRingDetail] = useState(false);
  // Naming the current filters to keep them ("Salvar filtro").
  const [filterName, setFilterName] = useState<string | null>(null);
  // Filters beyond the search box and category, opened from "Filtros".
  const [extra, setExtra] = useState({ ...emptyExtra });
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort] = useState<Sort>(defaultSort);
  const [sidebar, setSidebar] = useState(false);
  // Browser-only values start as the server renders them and are read after hydration.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [modal, setModal] = useState<
    | "transaction"
    | "command"
    | "login"
    | "category"
    | "rule"
    | "reset"
    | "alerts"
    | "edit"
    | "profile"
    | "household"
    | null
  >(null);
  const [paletteQuery, setPaletteQuery] = useState("");
  // Node also defines `navigator` (without onLine), so reading it while rendering
  // made the server show "Offline" and broke hydration.
  const [offline, setOffline] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  // Visibility and type chosen in the open form: "Quem pagou" only applies to shared spending.
  const [draft, setDraft] = useState({
    owner: "shared",
    type: "expense",
    date: "",
    // "Ainda não paguei": a bill launched today (or earlier) still to pay.
    unpaid: false,
  });
  const [quickText, setQuickText] = useState("");
  // What "Nova transação" opens with: empty, a frequent entry, a repeated one
  // or a scanned receipt. A new key remounts the form with these defaults.
  const [entry, setEntry] = useState<EntryPrefill>({ key: "new" });
  const categoryTouched = useRef(false);
  const categoryField = useRef<HTMLSelectElement>(null);
  const [hiddenBanner, setHiddenBanner] = useState<string | null>(null);
  const swipe = useRef<{
    t: Transaction;
    el: HTMLElement;
    x: number;
    y: number;
    dx: number;
    horizontal?: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const [toast, setToast] = useState("");
  const [undo, setUndo] = useState<Transaction | null>(null);
  // id or externalId of the entry just added or edited, so its row can glow once in the list.
  const [fresh, setFresh] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pendingSheet, setPendingSheet] = useState<{
    name: string;
    rows: unknown[][];
    header: number;
  } | null>(null);
  const [importOwner, setImportOwner] = useState<"me" | "shared">("shared");
  const [account, setAccount] = useState("Conta principal");
  const [importProfile, setImportProfile] = useState("");
  const [currentUser, setCurrentUser] = useState(initialUser ?? "Você");
  const [email, setEmail] = useState(initialEmail ?? "");
  const [avatar, setAvatar] = useState<string | null>(initialAvatar ?? null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { data: session } = authClient.useSession();
  const household = useHousehold(mode === "private");
  const houseName =
    (mode === "private" && household.info?.name) || "Nossa casa";
  // The couple's initials in the sidebar card: the real members once loaded.
  const coupleInitials = [1, 2].map(
    (slot, i) =>
      household.info?.people
        .find((p) => p.slot === slot)
        ?.name.trim()[0]
        ?.toUpperCase() ?? ["V", "C"][i],
  );
  useEffect(() => {
    if (privateOnly) return;
    try {
      localStorage.removeItem("nexo-demo-v1");
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          Array.isArray(parsed.transactions) &&
          Array.isArray(parsed.categories) &&
          parsed.budgets &&
          Array.isArray(parsed.rules)
        )
          setState({
            ...parsed,
            categories: withDefaultCategories(parsed.categories),
          });
      }
    } catch {
      /* A disabled browser store does not block local use. */
    }
    setReady(true);
  }, [privateOnly]);
  useEffect(() => {
    if (ready && mode === "local") {
      try {
        localStorage.setItem(storageKey, JSON.stringify(state));
      } catch {
        /* UI remains usable without storage. */
      }
    }
  }, [state, ready, mode]);
  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((collapsed) => {
      const next = !collapsed;
      try {
        window.localStorage.setItem("nexo-sidebar-collapsed", next ? "1" : "0");
      } catch {
        /* The preference is optional when browser storage is unavailable. */
      }
      return next;
    });
  };
  const toastTimed =
    Boolean(toast) && !(undo && toast === "Lançamento excluído.");
  useEffect(() => {
    if (toastTimed) {
      const timer = setTimeout(() => setToast(""), 5000);
      return () => clearTimeout(timer);
    }
  }, [toast, toastTimed]);
  useEffect(() => {
    if (!fresh) return;
    const timer = setTimeout(() => setFresh(""), 2600);
    return () => clearTimeout(timer);
  }, [fresh]);
  // Desktop shortcuts when nothing is being typed: "N" opens a new entry, "/" jumps to the search.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null,
        key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === "b") {
        e.preventDefault();
        if (window.matchMedia("(min-width: 761px)").matches)
          toggleSidebarCollapsed();
        else setSidebar(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === "k") {
        e.preventDefault();
        setPaletteQuery("");
        setModal("command");
        return;
      }
      if (
        (key !== "n" && key !== "/") ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        modal ||
        target?.closest("input, textarea, select, [contenteditable]")
      )
        return;
      e.preventDefault();
      setError("");
      if (key === "n") {
        setModal("transaction");
        return;
      }
      if (page !== "transactions") go("transactions");
      const focus = () =>
        document
          .querySelector<HTMLInputElement>(
            'input[aria-label="Buscar transações"]',
          )
          ?.focus();
      requestAnimationFrame(() => requestAnimationFrame(focus));
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });
  // A notification tap opens the app with ?avisos=1: show the alerts right away.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("avisos")) return;
    params.delete("avisos");
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${params.size ? `?${params}` : ""}`,
    );
    setModal("alerts");
  }, []);
  useEffect(() => {
    if (mode !== "private") return;
    const params = new URLSearchParams(window.location.search);
    if (params.has("nova-despesa")) {
      params.delete("nova-despesa");
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${params.size ? `?${params}` : ""}`,
      );
      setDraft({
        owner: owner === "me" ? "me" : "shared",
        type: "expense",
        date: "",
        unpaid: false,
      });
      setModal("transaction");
    }
    if (params.has("importar")) {
      const shared = params.has("compartilhado");
      params.delete("importar");
      params.delete("private");
      params.delete("compartilhado");
      // A statement shared from another app (Android) waits in a cache.
      if (shared && "caches" in window)
        void (async () => {
          const cache = await caches.open("nexo-shared-file");
          const response = await cache.match("/shared-file");
          await caches.delete("nexo-shared-file");
          if (!response) return;
          const name = decodeURIComponent(
            response.headers.get("X-File-Name") ?? "extrato",
          );
          await readFile(
            new File([await response.blob()], name, {
              type: response.headers.get("Content-Type") ?? "",
            }),
          );
        })().catch(() =>
          setError("Não foi possível abrir o arquivo compartilhado."),
        );
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${params.size ? `?${params}` : ""}`,
      );
      go("import");
    }
  }, [mode]);
  useEffect(() => {
    if (mode !== "private") return;
    const replay = async () => {
      const pending = readOfflineMutations();
      if (!pending.length) return;
      let synced = 0;
      for (const item of pending) {
        try {
          const result = await apiRequest<{ state: State }>("/api/finance", {
            method: "POST",
            body: JSON.stringify(item.action),
          });
          clearOfflineMutation(item.id);
          setState(result.state);
          synced++;
        } catch {
          break;
        }
      }
      if (synced)
        setToast(
          `${synced} ${synced === 1 ? "alteração sincronizada" : "alterações sincronizadas"}.`,
        );
    };
    if (navigator.onLine) void replay();
    window.addEventListener("online", replay);
    return () => window.removeEventListener("online", replay);
  }, [mode]);
  useEffect(() => {
    const online = () => setOffline(false);
    const disconnected = () => setOffline(true);
    if (!navigator.onLine) disconnected();
    try {
      if (window.localStorage.getItem("nexo-sidebar-collapsed") === "1")
        setSidebarCollapsed(true);
    } catch {
      /* The preference is optional when browser storage is unavailable. */
    }
    window.addEventListener("online", online);
    window.addEventListener("offline", disconnected);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", disconnected);
    };
  }, []);
  const months = useMemo(
    () =>
      [
        ...new Set([
          ...state.transactions.map((t) => t.date.slice(0, 7)),
          ...calendarMonthHorizon(currentMonth()),
          month,
          // Always reachable, even before anything is recorded in it.
          currentMonth(),
        ]),
      ]
        .sort()
        .reverse(),
    [state.transactions, month],
  );
  /**
   * Moving to another month slides the page's content in from the side of the
   * month chosen (View Transitions, where the browser has them).
   */
  function changeMonth(next: string) {
    if (next === month) return;
    const root = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!("startViewTransition" in document) || reduced) {
      setMonth(next);
      return;
    }
    root.dataset.monthStep = next > month ? "next" : "prev";
    const transition = (
      document as Document & {
        startViewTransition: (update: () => void) => { finished: Promise<void> };
      }
    ).startViewTransition(() => flushSync(() => setMonth(next)));
    void transition.finished.finally(() => delete root.dataset.monthStep);
  }
  // Swiping sideways on the phone moves between months (newest first in `months`).
  const mainArea = useRef<HTMLElement>(null);
  const stepMonth = useCallback(
    (direction: 1 | -1) => {
      const index = months.indexOf(month),
        next = months[index - direction];
      if (index >= 0 && next) changeMonth(next);
    },
    [months, month],
  );
  const pullIndicator = useRef<HTMLDivElement>(null);
  // Points to the latest refreshState (declared further down).
  const refreshStateRef = useRef<(announce?: boolean) => Promise<void>>(
    async () => {},
  );
  const pullRefresh = useCallback(
    () => refreshStateRef.current(true),
    [],
  );
  usePullToRefresh(pullIndicator, mode === "private" && !modal, pullRefresh);
  useMonthSwipe(
    mainArea,
    !modal && ["overview", "transactions", "calendar", "couple"].includes(page),
    stepMonth,
  );
  const visible = useMemo(
    () =>
      state.transactions.filter(
        (t) =>
          t.date.startsWith(month) && (owner === "all" || t.owner === owner),
      ),
    [state.transactions, month, owner],
  );
  // Every month, with the visibility filter (Relatórios and the comparison).
  const ownerRows = useMemo(
    () =>
      state.transactions.filter((t) => owner === "all" || t.owner === owner),
    [state.transactions, owner],
  );
  const filters = useMemo(
    () => ({ query, category, ...extra }),
    [query, category, extra],
  );
  const filtered = useMemo(
    () =>
      sortEntries(
        filterEntries(visible, filters, state.categories),
        sort,
        state.categories,
      ),
    [visible, filters, sort, state.categories],
  );
  // How many entries each "Tipo" would show with the other filters applied.
  const typeCounts = useMemo(() => {
    const counts: Record<TypeFilter, number> = {
      all: 0,
      expense: 0,
      income: 0,
      transfer_out: 0,
      internal: 0,
    };
    for (const t of filterEntries(
      visible,
      { ...filters, type: "all" },
      state.categories,
    )) {
      counts.all++;
      counts[entryType(t)]++;
    }
    return counts;
  }, [visible, filters, state.categories]);
  const accounts = useMemo(
    () => [...new Set(visible.map((t) => t.account))].sort(),
    [visible],
  );
  const filteringActive = hasAnyFilter(filters),
    extraCount = extraFilterCount(filters);
  const clearFilters = () => {
    setQuery("");
    setCategory("all");
    setExtra({ ...emptyExtra });
  };
  // The chosen order is a per-browser convenience.
  useEffect(() => {
    try {
      const saved = sortOptions.find(
        (o) => o.value === localStorage.getItem("nexo-tx-sort"),
      );
      if (saved) setSort(saved.sort);
    } catch {}
  }, []);
  const changeSort = (next: Sort) => {
    setSort(next);
    try {
      localStorage.setItem("nexo-tx-sort", `${next.key}-${next.dir}`);
    } catch {}
  };
  const sortBy = (key: SortKey) =>
    changeSort(
      sort.key === key
        ? { key, dir: sort.dir === "asc" ? "desc" : "asc" }
        : {
            key,
            dir: key === "description" || key === "category" ? "asc" : "desc",
          },
    );
  const highlight = (text: string) => {
    const q = query.trim();
    const at = q
      ? text.toLocaleLowerCase("pt-BR").indexOf(q.toLocaleLowerCase("pt-BR"))
      : -1;
    if (at < 0) return text;
    return (
      <>
        {text.slice(0, at)}
        <mark>{text.slice(at, at + q.length)}</mark>
        {text.slice(at + q.length)}
      </>
    );
  };
  const selectedCount = selected.filter((id) =>
    filtered.some((t) => t.id === id),
  ).length;
  const today = currentDate(),
    dueSoon = upcomingDues(state, today, 1),
    dueToday = dueSoon.filter((d) => d.daysLeft === 0),
    dueTomorrow = dueSoon.filter((d) => d.daysLeft === 1),
    overdue = dueSoon.filter((d) => d.daysLeft < 0),
    hasAlerts = financialAlerts(state, today).length > 0,
    bannerKey = `${today}:${dueSoon.map((d) => d.id).join(",")}`;
  useDueNotifications(state, today);
  useEffect(() => {
    try {
      setHiddenBanner(localStorage.getItem("nexo-due-banner"));
    } catch {}
  }, []);
  const dismissBanner = () => {
    setHiddenBanner(bannerKey);
    try {
      localStorage.setItem("nexo-due-banner", bannerKey);
    } catch {}
  };
  const names = (items: typeof dueSoon) =>
    items.length === 1
      ? `${items[0].name} (${money(items[0].amount)})`
      : `${items[0].name} e mais ${items.length - 1}`;
  const bannerText = [
    dueToday.length &&
      `${dueToday.length === 1 ? "Vence hoje" : "Vencem hoje"}: ${names(dueToday)}`,
    dueTomorrow.length && `Amanhã: ${names(dueTomorrow)}`,
    overdue.length &&
      `${overdue.length} ${overdue.length === 1 ? "conta vencida" : "contas vencidas"}`,
  ]
    .filter(Boolean)
    .join(" · ");
  // What already happened in the month: entries dated after today are planned
  // ("a pagar" / "a receber") and show up in the forecast instead.
  const happened = useMemo(
    () => realized(visible, currentDate()),
    [visible],
  );
  const totals = summarize(happened);
  const plannedRows = visible.filter((t) => isPlannedLaunch(t, currentDate())),
    plannedOut = -plannedRows
      .filter((t) => t.amount < 0)
      .reduce((s, t) => s + t.amount, 0),
    plannedIn = plannedRows
      .filter((t) => t.amount > 0)
      .reduce((s, t) => s + t.amount, 0),
    // Where the month ends if what is still planned happens: the same forecast
    // as "Previsão para o fim do mês" (launches ahead, calendar items, income).
    projectedBalance =
      month >= currentMonth()
        ? monthEndForecast(state, state.transactions, month, currentDate())
            .projected
        : totals.balance;
  // Balance accumulated day by day in the month, for the line under "Saldo".
  const balanceTrend = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const t of happened)
      if (isEconomic(t)) byDay.set(t.date, (byDay.get(t.date) ?? 0) + t.amount);
    let running = 0;
    return [
      0,
      ...[...byDay.keys()].sort().map((d) => (running += byDay.get(d)!)),
    ];
  }, [happened]);
  const hasSubcategories = state.categories.some((c) => c.parent);
  const expenses = state.categories
    .filter((c) => ringDetail || groupOf(c.id, state.categories) === c.id)
    .map((c) => ({
      ...c,
      name: ringDetail ? categoryLabel(c, state.categories) : c.name,
      value: -happened
        .filter(
          (t) =>
            (ringDetail
              ? t.category === c.id
              : groupOf(t.category, state.categories) === c.id) &&
            t.amount < 0 &&
            isEconomic(t),
        )
        .reduce((a, t) => a + t.amount, 0),
    }))
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);
  const chart = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(`${month}-15T12:00:00`);
    d.setMonth(d.getMonth() - 5 + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const s = summarize(
      realized(
        state.transactions.filter(
          (t) => t.date.startsWith(key) && (owner === "all" || t.owner === owner),
        ),
        currentDate(),
      ),
    );
    return {
      name: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
      Receitas: s.income / 100,
      Despesas: s.expenses / 100,
    };
  });
  const personalSummary = state.personalBudget?.income
    ? personalBudgetSummary(state, state.personalBudget, month)
    : null;
  const duplicatePreview = preview
    ? deduplicate(preview.rows, state.transactions)
    : null;
  const previewTotals = duplicatePreview
    ? summarize(duplicatePreview.fresh)
    : null;
  const showModal = (value: typeof modal) => {
    if (value === "transaction") return openEntry();
    setError("");
    setModal(value);
  };
  /** Opens "Nova transação", optionally filled in. */
  function openEntry(prefill: Omit<EntryPrefill, "key"> = {}) {
    setError("");
    setDraft({
      owner: prefill.owner ?? (owner === "me" ? "me" : "shared"),
      type: prefill.type ?? "expense",
      date: prefill.date ?? "",
      unpaid: false,
    });
    categoryTouched.current = Boolean(prefill.category);
    setEntry({ key: crypto.randomUUID(), ...prefill });
    setModal("transaction");
  }
  const frequent = useMemo(
    () => frequentEntries(state.transactions, currentDate()),
    [state.transactions],
  );
  // Keeps the payer field in sync with the visibility and type picked in a form.
  const trackDraft = (e: FormEvent<HTMLFormElement>) => {
    const field = e.target as HTMLSelectElement;
    if (
      field.name === "owner" ||
      field.name === "type" ||
      field.name === "date"
    )
      setDraft((d) => ({ ...d, [field.name]: field.value }));
    if (field.name === "unpaid")
      setDraft((d) => ({
        ...d,
        unpaid: (field as unknown as HTMLInputElement).checked,
      }));
  };
  const futureLaunch =
    (draft.type === "expense" || draft.type === "income") &&
    Boolean(draft.date) &&
    draft.date > currentDate();
  // Not paid yet (today or earlier): it goes to the calendar, like a future one.
  const unpaidLaunch =
    !futureLaunch &&
    draft.unpaid &&
    (draft.type === "expense" || draft.type === "income");
  const viewer = (state.viewerSlot === 2 ? 2 : 1) as Slot;
  // New entries default to the viewer; an edited one keeps its payer, or none.
  // Tags already used, offered while typing.
  const knownTags = useMemo(
    () =>
      [...new Set(state.transactions.flatMap((t) => t.tags ?? []))].sort(),
    [state.transactions],
  );
  /** "Etiquetas e observação": closed unless the entry already has them. */
  const extrasField = (t?: Transaction) => (
    <details className="entry-more" open={Boolean(t?.tags?.length || t?.note)}>
      <summary>
        <Hash size={14} aria-hidden="true" /> Etiquetas e observação
        <small>opcional</small>
      </summary>
      <label>
        Etiquetas
        <input
          name="tags"
          list="known-tags"
          maxLength={200}
          autoComplete="off"
          placeholder="Ex.: viagem-floripa, reforma"
          defaultValue={t?.tags?.join(", ")}
        />
        <small>
          Separe com vírgula. Juntam gastos de categorias e meses diferentes
          em Relatórios.
        </small>
      </label>
      <datalist id="known-tags">
        {knownTags.map((tag) => (
          <option key={tag} value={tag} />
        ))}
      </datalist>
      <label>
        Observação
        <textarea
          name="note"
          maxLength={500}
          rows={2}
          placeholder="Ex.: dividido em 3x, presente da Ana"
          defaultValue={t?.note}
        />
      </label>
    </details>
  );
  const payerField = (editingPayer?: Slot | null) =>
    state.viewerSlot !== 0 &&
    draft.owner === "shared" &&
    !["income", "transfer", "card_payment"].includes(draft.type) && (
      <label>
        Quem pagou
        <select
          name="paidBy"
          defaultValue={
            editingPayer === undefined ? viewer : (editingPayer ?? "")
          }
        >
          {editingPayer !== undefined && (
            <option value="">Não informado</option>
          )}
          {[viewer, (viewer === 1 ? 2 : 1) as Slot].map((slot) => (
            <option key={slot} value={slot}>
              {memberLabel(state, slot)}
            </option>
          ))}
        </select>
      </label>
    );
  const go = (id: string) => {
    setPage(id);
    setSidebar(false);
    setQuery("");
    setCategory("all");
    setExtra({ ...emptyExtra });
    setError("");
    window.scrollTo(0, 0);
  };
  /** Opens Transações showing one category (and its subcategories) of the month. */
  const pickCategory = (id: string) => {
    go("transactions");
    setCategory(id);
    setExtra({ ...emptyExtra, type: "expense" });
  };
  const savedFilters = state.savedFilters ?? [];
  const sameFilters = (a: TxFilters, b: TxFilters) =>
    (Object.keys(emptyFilters) as (keyof TxFilters)[]).every(
      (k) => a[k].trim() === b[k].trim(),
    );
  async function storeFilters(list: SavedFilter[], message: string) {
    if (
      await mutate({ action: "savedFilters", filters: list }, (s) => ({
        ...s,
        savedFilters: list,
      }))
    )
      setToast(message);
  }
  /** Opens Transações with a saved or given set of filters. */
  const applyFilters = (f: TxFilters) => {
    const { query: q, category: c, ...rest } = f;
    setQuery(q);
    setCategory(
      c === "all" || state.categories.some((x) => x.id === c) ? c : "all",
    );
    setExtra({ ...emptyExtra, ...rest });
  };
  async function mutate(
    action: Record<string, unknown>,
    update: (s: State) => State,
    onResult?: (result: { inserted?: number }) => void,
  ) {
    setBusy(true);
    setError("");
    try {
      if (mode === "local") setState((s) => update(s));
      else {
        const result = await apiRequest<{
          state: State;
          inserted?: number;
        }>("/api/finance", {
          method: "POST",
          body: JSON.stringify(action),
        });
        setState(result.state);
        onResult?.(result);
      }
      return true;
    } catch (e) {
      if (
        mode === "private" &&
        typeof navigator !== "undefined" &&
        !navigator.onLine
      ) {
        queueOfflineMutation(action);
        setState((s) => update(s));
        setToast("Alteração guardada offline. Será enviada ao reconectar.");
        return true;
      }
      setError(e instanceof Error ? e.message : "Erro ao salvar.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function deleteTransaction(t: Transaction) {
    if (
      await mutate({ action: "delete", id: t.id }, (s) => ({
        ...s,
        transactions: s.transactions.filter((x) => x.id !== t.id),
      }))
    ) {
      setUndo(t);
      setToast("Lançamento excluído.");
      return true;
    }
    return false;
  }
  const typeOf = (t: Transaction) =>
    t.kind === "transfer" ||
    t.kind === "transfer_out" ||
    t.kind === "card_payment" ||
    t.kind === "card_purchase"
      ? t.kind
      : t.amount > 0
        ? "income"
        : "expense";
  /** "Pagar e lançar" (or "Receber e lançar") from the calendar or the recurring list. */
  const markCalendarPaid = (
    entry: { kind: string; sourceId: string; date: string; personal?: boolean },
    paid: boolean,
    record: boolean,
  ) => {
    const options = {
      record,
      today: currentDate(),
      id: crypto.randomUUID(),
      uuid: crypto.randomUUID(),
    };
    return mutate(
      {
        action: "calendarPaid",
        kind: entry.kind,
        id: entry.sourceId,
        date: entry.date,
        paid,
        record,
        ...(entry.personal ? { personal: true } : {}),
      },
      (s) => {
        const result = setScheduledPaid(
          s,
          {
            kind: entry.kind as MarkableKind,
            sourceId: entry.sourceId,
            date: entry.date,
            personal: entry.personal,
          },
          paid,
          options,
        );
        if (!result) return s;
        return {
          ...s,
          ...(result.planning ? { planning: result.planning } : {}),
          ...(result.personalSchedule
            ? { personalSchedule: result.personalSchedule }
            : {}),
          transactions: [
            ...s.transactions.filter((t) => !result.remove.includes(t.id)),
            ...(result.add ? [result.add] : []),
          ],
        };
      },
    );
  };
  const openEdit = (t: Transaction) => {
    if (suppressClick.current) return;
    setEditing(t);
    setDraft({
      owner: t.owner === "shared" ? "shared" : "me",
      type: typeOf(t),
      date: t.date,
      unpaid: false,
    });
    showModal("edit");
  };
  /**
   * Launches dated after today that were not paid yet become calendar items
   * (to pay or to receive), in the household or the owner's own calendar.
   */
  function moveLaunchedToSchedule(ids: string[]) {
    return mutate({ action: "moveToSchedule", ids }, (s) => {
      const result = moveToSchedule(s, ids, currentDate(), () =>
        crypto.randomUUID(),
      );
      const moved = new Set(result.moved.map((t) => t.id));
      return {
        ...s,
        ...(result.planning ? { planning: result.planning } : {}),
        ...(result.personalSchedule
          ? { personalSchedule: result.personalSchedule }
          : {}),
        transactions: s.transactions.filter((t) => !moved.has(t.id)),
      };
    });
  }
  /** Attaches (or detaches, with null) a receipt photo to a saved entry. */
  async function setReceipt(tx: Transaction, receiptId: string | null) {
    const changes = {
      description: tx.description,
      amount: tx.amount,
      date: tx.date,
      category: tx.category,
      owner: (tx.owner === "shared" ? "shared" : "me") as "me" | "shared",
      ...(tx.kind ? { kind: tx.kind } : {}),
      receiptId,
    };
    const update = (t: Transaction): Transaction => {
      const next = { ...t };
      if (receiptId) next.receiptId = receiptId;
      else delete next.receiptId;
      return next;
    };
    if (
      await mutate({ action: "edit", id: tx.id, changes }, (s) => ({
        ...s,
        transactions: s.transactions.map((t) =>
          t.id === tx.id ? update(t) : t,
        ),
      }))
    ) {
      setEditing(update(tx));
      if (!receiptId && tx.receiptId)
        void fetch(`/api/receipts/${tx.receiptId}`, { method: "DELETE" });
      setToast(receiptId ? "Comprovante anexado." : "Comprovante retirado.");
    }
  }
  async function saveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const f = new FormData(e.currentTarget),
      tx = editing,
      locked = Boolean(tx.reconciliationId);
    try {
      const type = locked ? typeOf(tx) : String(f.get("type")),
        cents = locked ? Math.abs(tx.amount) : parseAmount(f.get("amount"));
      if (cents <= 0) throw Error();
      // Keep an incoming transfer positive; every other non-income type is money going out.
      const sign =
          type === "income"
            ? 1
            : type === "transfer" && tx.kind === "transfer"
              ? Math.sign(tx.amount) || -1
              : -1,
        kind =
          (type === "expense" || type === "income") && !tx.kind
            ? undefined
            : (type as Transaction["kind"]),
        changes = {
          description: String(f.get("description") ?? "").trim(),
          amount: sign * cents,
          date: locked ? tx.date : String(f.get("date")),
          category: String(f.get("category")),
          owner: (locked
            ? tx.owner === "shared"
              ? "shared"
              : "me"
            : String(f.get("owner"))) as "me" | "shared",
          ...(kind ? { kind } : {}),
          tags: parseTags(String(f.get("tags") ?? "")),
          note: String(f.get("note") ?? "").trim() || null,
          // Present only when the form shows "Quem pagou"; empty clears it.
          ...(f.has("paidBy")
            ? {
                paidBy: f.get("paidBy")
                  ? (Number(f.get("paidBy")) as Slot)
                  : null,
              }
            : {}),
        };
      if (!changes.description || !/^\d{4}-\d{2}-\d{2}$/.test(changes.date))
        throw Error();
      const saved = await mutate(
        { action: "edit", id: tx.id, changes },
        (s) => ({
          ...s,
          transactions: s.transactions.map((t) => {
            if (t.id !== tx.id) return t;
            const { paidBy, tags, note, ...rest } = changes;
            const next: Transaction = { ...t, ...rest };
            if (!kind) delete next.kind;
            if (tags.length) next.tags = tags;
            else delete next.tags;
            if (note) next.note = note;
            else delete next.note;
            return withPayer(next, paidBy === undefined ? t.paidBy : paidBy);
          }),
        }),
      );
      if (saved) {
        setModal(null);
        setEditing(null);
        setFresh(tx.id);
        setMonth(changes.date.slice(0, 7));
        if (owner !== "all" && owner !== changes.owner) setOwner("all");
        // Moved to a date ahead: it has not been paid yet, so it becomes an
        // item to pay (or receive) in the calendar.
        const planned = isPlannedLaunch(
          { ...tx, ...changes, kind: kind ?? tx.kind } as Transaction,
          currentDate(),
        );
        if (planned && (await moveLaunchedToSchedule([tx.id])))
          setToast(
            `Data futura: foi para ${changes.amount > 0 ? "A receber" : "A pagar"} no Calendário. Entra no saldo quando você marcar como ${changes.amount > 0 ? "recebido" : "pago"}.`,
          );
        else setToast("Lançamento atualizado.");
      }
    } catch {
      setError("Revise o valor, a descrição e a data.");
    }
  }
  // Phones: swipe a transaction card to the left to delete it (with undo).
  const SWIPE = 110;
  function startSwipe(e: ReactPointerEvent<HTMLElement>, t: Transaction) {
    if (
      e.pointerType !== "touch" ||
      busy ||
      !window.matchMedia("(max-width: 760px)").matches ||
      (e.target as HTMLElement).closest("input, select")
    )
      return;
    swipe.current = {
      t,
      el: e.currentTarget,
      x: e.clientX,
      y: e.clientY,
      dx: 0,
    };
  }
  function moveSwipe(e: ReactPointerEvent<HTMLElement>) {
    const s = swipe.current;
    if (!s) return;
    const dx = e.clientX - s.x,
      dy = e.clientY - s.y;
    if (!s.horizontal) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        s.horizontal = true;
        try {
          s.el.setPointerCapture(e.pointerId);
        } catch {}
        s.el.classList.add("swiping");
      } else {
        if (Math.abs(dy) > 12) swipe.current = null;
        return;
      }
    }
    s.dx = Math.min(0, dx);
    s.el.style.transform = `translateX(${s.dx}px)`;
    s.el.style.setProperty("--swipe", String(Math.min(1, -s.dx / SWIPE)));
  }
  function endSwipe() {
    const s = swipe.current;
    swipe.current = null;
    if (!s?.horizontal) return;
    suppressClick.current = true;
    setTimeout(() => (suppressClick.current = false), 80);
    const el = s.el,
      reset = () => {
        el.classList.remove("swiping", "swiped");
        el.style.transform = "";
        el.style.removeProperty("--swipe");
      };
    if (-s.dx >= SWIPE) {
      el.classList.add("swiped");
      setTimeout(() => {
        reset();
        void deleteTransaction(s.t);
      }, 200);
    } else reset();
  }
  async function changeVisibility(t: Transaction) {
    const owner = t.owner === "shared" ? "me" : "shared";
    if (t.reconciliationId) {
      setError(
        "Este lançamento faz parte de uma transferência conciliada e precisa manter a mesma visibilidade do par.",
      );
      return;
    }
    if (
      mode === "local" &&
      state.transactions.some(
        (x) => x.id !== t.id && fingerprint(x) === fingerprint({ ...t, owner }),
      )
    ) {
      setError(
        "Já existe um lançamento igual com essa visibilidade. Exclua um deles antes de continuar.",
      );
      return;
    }
    if (
      mode !== "local" &&
      !window.confirm(
        owner === "shared"
          ? `Compartilhar "${t.description}"? O outro membro da casa passará a ver este lançamento.`
          : `Tornar "${t.description}" pessoal? O outro membro da casa deixará de ver este lançamento.`,
      )
    )
      return;
    if (
      await mutate({ action: "visibility", id: t.id, owner }, (s) => ({
        ...s,
        transactions: s.transactions.map((x) =>
          x.id === t.id ? { ...x, owner } : x,
        ),
      }))
    )
      setToast(
        owner === "shared"
          ? "Lançamento agora é compartilhado."
          : "Lançamento agora é pessoal.",
      );
  }
  async function enterPrivate() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/finance", { cache: "no-store" });
      const result = await res.json();
      if (!res.ok) throw Error(result.error);
      setState(result);
      setMode("private");
      // The hook's session can still be the logged-out one right after signing in.
      const fresh = await authClient
        .getSession()
        .then((r) => r.data?.user)
        .catch(() => undefined);
      const user = fresh ?? session?.user;
      setCurrentUser(user?.name || "Você");
      setEmail(user?.email ?? "");
      setAvatar(user?.image ?? null);
      fetch("/api/profile")
        .then((r) => (r.ok ? r.json() : null))
        .then((profile) => profile && setAvatar(profile.url))
        .catch(() => undefined);
      setMonth(
        new Date()
          .toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" })
          .slice(0, 7),
      );
      setPreview(null);
      setPendingSheet(null);
      setOwner("all");
      setModal(null);
      setToast("Você entrou no espaço privado.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível entrar.");
    } finally {
      setBusy(false);
    }
  }
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signIn.email({
        email: String(form.get("email")),
        password: String(form.get("password")),
      });
      if (result.error)
        throw Error(
          "E-mail ou senha inválidos. Verifique se os dois acessos já foram configurados.",
        );
      if (
        result.data &&
        "twoFactorRedirect" in result.data &&
        result.data.twoFactorRedirect
      ) {
        window.location.assign("/?private=1&challenge=1");
        return;
      }
      await enterPrivate();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível entrar.");
    } finally {
      setBusy(false);
    }
  }
  /**
   * Back in the app after a while: reload what is saved, since the partner may
   * have changed something. Skipped while editing or with changes still queued.
   */
  async function refreshState(announce = false) {
    if (mode !== "private" || busy || modal || !navigator.onLine) return;
    if (readOfflineMutations().length) return;
    try {
      setState(await apiRequest<State>("/api/finance"));
      if (announce) setToast("Tudo atualizado.");
    } catch {
      /* The data on screen stays; the next return tries again. */
      if (announce) setError("Não foi possível atualizar agora.");
    }
  }
  refreshStateRef.current = refreshState;
  async function logout() {
    setBusy(true);
    try {
      await unsubscribeDevice().catch(() => undefined);
      await authClient.signOut();
      if (privateOnly) {
        window.location.reload();
        return;
      }
      setMode("local");
      try {
        const saved = localStorage.getItem(storageKey);
        setState(saved ? JSON.parse(saved) : emptyState());
      } catch {
        setState(emptyState());
      }
      setMonth(currentMonth());
      setPreview(null);
      setPendingSheet(null);
      setPage("overview");
      setToast("Sessão encerrada. Você está no espaço local.");
    } finally {
      setBusy(false);
    }
  }
  async function readFile(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    setPreview(null);
    setPendingSheet(null);
    try {
      if (file.size > 2 * 1024 * 1024)
        throw Error("O arquivo deve ter até 2 MB. Divida extratos maiores.");
      if (!account.trim())
        throw Error("Informe um nome para identificar a conta.");
      const options = {
        owner: importOwner,
        account: account.trim(),
        rules: state.rules,
      };
      let rows: Transaction[];
      let profile: Preview["profile"];
      if (/\.ofx$/i.test(file.name))
        rows = parseOFX(await file.text(), options);
      else {
        let raw: unknown[][];
        if (/\.csv$/i.test(file.name)) raw = readCSVRows(await file.text());
        else if (/\.xlsx$/i.test(file.name)) {
          const { readXLSXRows } = await import("@/lib/xlsx");
          raw = await readXLSXRows(await file.arrayBuffer());
        } else throw Error("Escolha um arquivo OFX, CSV ou Excel (.xlsx).");
        if (raw.length < 2) throw Error("Arquivo vazio ou sem lançamentos.");
        const savedProfile = state.importProfiles?.find(
          (p) => p.id === importProfile,
        );
        const savedHeader = savedProfile
          ? profileHeader(raw, savedProfile)
          : -1;
        if (savedProfile && savedHeader < 0)
          throw Error(
            "O cabeçalho não corresponde ao padrão salvo. Escolha Detecção automática para revisar o arquivo.",
          );
        if (findHeaderRow(raw) < 0 && savedHeader < 0) {
          setPendingSheet({ name: file.name, rows: raw, header: 0 });
          setToast("Indique as colunas do arquivo para gerar a prévia.");
          return;
        }
        const header = savedHeader >= 0 ? savedHeader : findHeaderRow(raw);
        const columns = savedProfile?.columns ?? detectColumns(raw[header]);
        rows =
          savedHeader >= 0
            ? parseMappedRows(
                raw.slice(savedHeader),
                options,
                savedProfile!.columns,
              )
            : parseRows(raw, options);
        if (columns)
          profile = {
            headers: raw[header].map((v) => String(v ?? "")),
            columns,
          };
      }
      if (!rows.length) throw Error("Nenhum lançamento válido encontrado.");
      rows = rows.map((t) => {
        const suggestion = categorySuggestion(t.description, state);
        return t.category === "other"
          ? { ...t, category: suggestion.category }
          : t;
      });
      setPreview({ rows, name: file.name, profile });
      setToast("Arquivo analisado. Revise antes de confirmar.");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Não foi possível ler este arquivo.",
      );
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }
  function mapColumns(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingSheet) return;
    const form = new FormData(event.currentTarget);
    try {
      const id = String(form.get("id") ?? "");
      const columns = {
        date: Number(form.get("date")),
        description: Number(form.get("description")),
        amount: Number(form.get("amount")),
        id: id === "" ? undefined : Number(id),
      };
      const rows = parseMappedRows(
        pendingSheet.rows.slice(pendingSheet.header),
        { owner: importOwner, account: account.trim(), rules: state.rules },
        {
          date: Number(form.get("date")),
          description: Number(form.get("description")),
          amount: Number(form.get("amount")),
          id: id === "" ? undefined : Number(id),
        },
      );
      if (!rows.length) throw Error("Nenhum lançamento encontrado.");
      setPreview({
        rows: rows.map((t) => {
          const suggestion = categorySuggestion(t.description, state);
          return t.category === "other"
            ? { ...t, category: suggestion.category }
            : t;
        }),
        name: pendingSheet.name,
        profile: {
          headers: pendingSheet.rows[pendingSheet.header].map((v) =>
            String(v ?? ""),
          ),
          columns,
        },
      });
      setPendingSheet(null);
      setError("");
      setToast("Colunas reconhecidas. Revise os lançamentos.");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Revise as colunas selecionadas.",
      );
    }
  }
  async function confirmImport() {
    if (!duplicatePreview?.fresh.length) return;
    const rows = duplicatePreview.fresh;
    let confirmed = rows.length;
    const count = preview!.rows.length;
    const ok = await mutate(
      { action: "transactions", transactions: rows },
      (s) => ({
        ...s,
        transactions: [
          ...s.transactions,
          ...deduplicate(rows, s.transactions).fresh,
        ],
      }),
      (result) => {
        confirmed = result.inserted ?? confirmed;
      },
    );
    if (ok) {
      setMonth(rows[0].date.slice(0, 7));
      setPreview(null);
      setPendingSheet(null);
      setToast(
        `Importação concluída: ${confirmed} salvos, ${count - confirmed} ignorados por duplicação ou exclusão anterior.`,
      );
      go("transactions");
    }
  }
  function downloadFile(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportCSV() {
    if (!filtered.length) return;
    downloadFile(
      new Blob([toCSV(filtered, state.categories)], {
        type: "text/csv;charset=utf-8",
      }),
      `nexo-${mode}-${month}.csv`,
    );
    setToast(
      `CSV exportado com ${filtered.length} ${filtered.length === 1 ? "lançamento" : "lançamentos"}.`,
    );
  }
  async function exportExcel(template = false) {
    if (!template && !filtered.length) return;
    setExporting(true);
    setError("");
    try {
      const { createXLSX } = await import("@/lib/xlsx");
      const demo = template ? demoState() : null;
      const buffer = await createXLSX(
        demo ? demo.transactions.slice(0, 4) : filtered,
        demo ? demo.categories : state.categories,
      );
      downloadFile(
        new Blob([new Uint8Array(buffer)], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        template ? "modelo-nexo.xlsx" : `nexo-${mode}-${month}.xlsx`,
      );
      setToast(
        template
          ? "Modelo Excel baixado. Substitua os exemplos pelos seus lançamentos."
          : `Excel exportado com ${filtered.length} ${filtered.length === 1 ? "lançamento" : "lançamentos"}.`,
      );
    } catch {
      setError("Não foi possível gerar o Excel. Tente novamente.");
    } finally {
      setExporting(false);
    }
  }
  function chooseFile(extension: string) {
    if (inputRef.current) {
      inputRef.current.accept = extension;
      inputRef.current.click();
    }
  }
  /** Tags and note typed in "Etiquetas e observação", only when filled. */
  function extrasFrom(f: FormData) {
    const tags = parseTags(String(f.get("tags") ?? "")),
      note = String(f.get("note") ?? "").trim();
    return {
      ...(tags.length ? { tags } : {}),
      ...(note ? { note } : {}),
    };
  }
  async function addTransaction(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const cents = parseAmount(f.get("amount"));
      if (cents <= 0) throw Error("Informe um valor positivo.");
      const tx = withPayer(
        transactionSchema.parse({
          id: crypto.randomUUID(),
          date: f.get("date"),
          description: f.get("description"),
          amount: f.get("type") === "income" ? cents : -cents,
          kind: f.get("type"),
          category: f.get("category"),
          owner: f.get("owner"),
          account: "Conta principal",
          // Typed on purpose: identical or previously deleted entries must not make the save a no-op.
          externalId: `manual:${crypto.randomUUID()}`,
          ...(entry.receiptId ? { receiptId: entry.receiptId } : {}),
          ...extrasFrom(f),
        }),
        f.get("paidBy") ? (Number(f.get("paidBy")) as Slot) : null,
      );
      // A future expense or income waits in the calendar until it is paid or received.
      if (
        (tx.kind === "expense" || tx.kind === "income") &&
        (tx.date > currentDate() || f.get("unpaid") === "on")
      ) {
        const plan = scheduleFutureEntry(
          state,
          {
            description: tx.description,
            amount: tx.amount,
            date: tx.date,
            category: tx.category,
            account: tx.account,
            owner: tx.owner === "me" ? "me" : "shared",
            paidBy: tx.paidBy,
          },
          crypto.randomUUID(),
        );
        const scheduled =
          plan.target === "household"
            ? await mutate(
                { action: "planning", planning: plan.planning },
                (s) => ({ ...s, planning: plan.planning }),
              )
            : await mutate(
                {
                  action: "personalSchedule",
                  schedule: plan.personalSchedule,
                },
                (s) => ({ ...s, personalSchedule: plan.personalSchedule }),
              );
        if (scheduled) {
          setModal(null);
          setToast(
            tx.date > currentDate()
              ? `${tx.amount > 0 ? "Entrada prevista" : "Pagamento agendado"} para ${tx.date.split("-").reverse().join("/")} no Calendário. Entra no saldo quando for marcado como ${tx.amount > 0 ? "recebido" : "pago"}.`
              : `Anotado em ${tx.amount > 0 ? "A receber" : "A pagar"} no Calendário. Entra no saldo quando você marcar como ${tx.amount > 0 ? "recebido" : "pago"}.`,
          );
        }
        return;
      }
      let inserted: number | undefined;
      const saved = await mutate(
        { action: "transactions", transactions: [tx] },
        (s) => ({
          ...s,
          transactions: [...s.transactions, tx],
        }),
        (result) => {
          inserted = result.inserted;
        },
      );
      if (saved && inserted === 0) {
        setError("O lançamento não foi salvo. Tente novamente.");
        return;
      }
      if (saved) {
        const hidden = owner !== "all" && owner !== tx.owner;
        setModal(null);
        setMonth(tx.date.slice(0, 7));
        // A filtered view must not hide the entry just added from the period balance.
        if (hidden) setOwner("all");
        setToast(
          hidden
            ? "Lançamento adicionado. O filtro voltou para “Todos visíveis” para ele entrar no saldo."
            : "Lançamento adicionado.",
        );
        setFresh(tx.externalId ?? "");
      }
    } catch {
      setError("Revise o valor, a descrição e a data.");
    }
  }
  async function saveCategory(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parent = String(f.get("parent") ?? "");
    const category = {
      id: crypto.randomUUID(),
      name: String(f.get("name")).trim(),
      color: String(f.get("color")),
      ...(parent ? { parent } : {}),
    };
    if (
      state.categories.some(
        (c) => c.name.toLowerCase() === category.name.toLowerCase(),
      )
    ) {
      setError("Esta categoria já existe.");
      return;
    }
    if (
      await mutate({ action: "category", category }, (s) => ({
        ...s,
        categories: [...s.categories, category],
      }))
    ) {
      setModal(null);
      setToast("Categoria criada.");
    }
  }
  /** Puts a category inside a group, or back at the top level. */
  async function moveCategory(id: string, parent: string | null) {
    const problem = parentProblem(id, parent, state.categories);
    if (problem) {
      setError(problem);
      return;
    }
    const update = (s: State) => ({
      ...s,
      categories: s.categories.map((c) => {
        if (c.id !== id) return c;
        const { parent: _old, ...rest } = c;
        return parent ? { ...rest, parent } : rest;
      }),
    });
    if (await mutate({ action: "categoryParent", id, parent }, update))
      setToast(
        parent
          ? `Agora é subcategoria de ${state.categories.find((c) => c.id === parent)?.name}.`
          : "Agora é uma categoria principal.",
      );
  }
  async function saveRule(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const rule = {
      id: crypto.randomUUID(),
      keyword: String(f.get("keyword")).trim(),
      category: String(f.get("category")),
    };
    if (
      await mutate({ action: "rule", rule }, (s) => ({
        ...s,
        rules: [rule, ...s.rules],
      }))
    ) {
      setModal(null);
      setToast("Regra criada. Será aplicada nas próximas importações.");
    }
  }
  const categorySelect = (name = "category", value?: string) => (
    <label>
      Categoria
      <select name={name} required defaultValue={value}>
        {orderedCategories(state.categories).map((c) => (
          <option value={c.id} key={c.id}>
            {categoryLabel(c, state.categories)}
          </option>
        ))}
      </select>
    </label>
  );
  function sortHeader(key: SortKey, label: string, className?: string) {
    const active = sort.key === key;
    return (
      <th
        className={className}
        aria-sort={
          active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"
        }
      >
        <button
          type="button"
          className={cn("th-sort", active && "active")}
          onClick={() => sortBy(key)}
        >
          {label}
          {active ? (
            sort.dir === "asc" ? (
              <ChevronUp size={13} />
            ) : (
              <ChevronDown size={13} />
            )
          ) : (
            <ArrowUpDown size={12} className="th-idle" />
          )}
        </button>
      </th>
    );
  }
  const dayLabel = (date: string) => {
    if (date === currentDate()) return "Hoje";
    const yesterday = new Date(`${currentDate()}T12:00:00Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    if (date === yesterday.toISOString().slice(0, 10)) return "Ontem";
    const label = new Date(`${date}T12:00:00Z`).toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };
  function transactionsTable(txs: Transaction[], limit?: number) {
    // The full list is split by day whenever it is ordered by date.
    const grouped = !limit && sort.key === "date";
    // The account only tells something when the list mixes accounts.
    const manyAccounts = new Set(txs.map((t) => t.account)).size > 1;
    const items: (Transaction | ReturnType<typeof groupByDay>[number])[] =
      grouped
        ? groupByDay(txs).flatMap((g) => [g, ...g.rows])
        : txs.slice(0, limit);
    return (
      <div className="table-scroll">
        <table className={limit ? undefined : "tx-table"}>
          <thead>
            <tr>
              {!limit && (
                <th>
                  <input
                    type="checkbox"
                    aria-label="Selecionar lançamentos visíveis"
                    checked={
                      txs.length > 0 &&
                      txs.every((t) => selected.includes(t.id))
                    }
                    onChange={(e) =>
                      setSelected(e.target.checked ? txs.map((t) => t.id) : [])
                    }
                  />
                </th>
              )}
              {limit ? (
                <>
                  <th>Descrição</th>
                  <th>Categoria</th>
                  <th>Visibilidade</th>
                  <th>Data</th>
                  <th className="align-right">Valor</th>
                </>
              ) : (
                <>
                  {sortHeader("description", "Descrição")}
                  {sortHeader("category", "Categoria")}
                  <th>Visibilidade</th>
                  {sortHeader("date", "Data")}
                  {sortHeader("amount", "Valor", "align-right")}
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {items.map((t) => {
              if ("rows" in t)
                return (
                  <tr key={`day-${t.date}`} className="tx-day">
                    <td colSpan={7}>
                      <div>
                        <strong>{dayLabel(t.date)}</strong>
                        <span>
                          {t.rows.length}{" "}
                          {t.rows.length === 1 ? "lançamento" : "lançamentos"}
                          {t.expenses > 0 && (
                            <b className="neg"> · −{money(t.expenses)}</b>
                          )}
                          {t.income > 0 && (
                            <b className="pos"> · +{money(t.income)}</b>
                          )}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              const c = state.categories.find((c) => c.id === t.category);
              const Icon =
                categoryIcons[t.category] ??
                categoryIcons[groupOf(t.category, state.categories)] ??
                Tags;
              return (
                <tr
                  key={t.id}
                  className={cn(
                    fresh &&
                      (t.id === fresh || t.externalId === fresh) &&
                      "row-new",
                    !limit && selected.includes(t.id) && "row-selected",
                  )}
                  onClick={(e) => {
                    if (
                      !(e.target as HTMLElement).closest(
                        "button, input, a, select, label",
                      )
                    )
                      openEdit(t);
                  }}
                  {...(!limit && {
                    onPointerDown: (e: ReactPointerEvent<HTMLElement>) =>
                      startSwipe(e, t),
                    onPointerMove: moveSwipe,
                    onPointerUp: endSwipe,
                    onPointerCancel: endSwipe,
                  })}
                >
                  {!limit && (
                    <td className="cell-check">
                      <input
                        type="checkbox"
                        aria-label={`Selecionar ${t.description}`}
                        checked={selected.includes(t.id)}
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? [...selected, t.id]
                              : selected.filter((id) => id !== t.id),
                          )
                        }
                      />
                    </td>
                  )}
                  <td className="cell-name">
                    <button
                      type="button"
                      className="transaction-name tx-open"
                      title="Ver e editar"
                      onClick={() => openEdit(t)}
                    >
                      <span className="sr-only">Editar </span>
                      <span
                        className="transaction-icon"
                        style={{
                          color: c?.color,
                          background: `${c?.color ?? "#8899aa"}12`,
                        }}
                      >
                        <Icon size={17} />
                      </span>
                      <div>
                        <strong>
                          {limit ? t.description : highlight(t.description)}
                        </strong>
                        {(manyAccounts ||
                          !isEconomic(t) ||
                          isPlannedLaunch(t, today) ||
                          t.tags?.length ||
                          t.note) && (
                          <small>
                            {isPlannedLaunch(t, today) && (
                              <span className="planned-tag">
                                {t.amount > 0 ? "A receber" : "A pagar"}
                              </span>
                            )}
                            {t.tags?.map((tag) => (
                              <span key={tag} className="tx-tag">
                                #{tag}
                              </span>
                            ))}
                            {t.note && (
                              <span className="tx-note" title={t.note}>
                                <StickyNote size={11} aria-hidden="true" />
                                <span className="sr-only">Observação: </span>
                                {t.note}
                              </span>
                            )}
                            {[
                              manyAccounts && t.account,
                              !isEconomic(t) && "Fora de receitas e despesas",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </small>
                        )}
                      </div>
                    </button>
                  </td>
                  <td className="cell-category">
                    <span className="category-pill">
                      <i style={{ background: c?.color }} />
                      {c?.name ?? "Outros"}
                    </span>
                  </td>
                  <td className="cell-owner">
                    {limit ? (
                      <span
                        className={cn(
                          "owner-pill",
                          t.owner === "shared" && "shared",
                        )}
                      >
                        {t.owner === "shared" ? (
                          <Users size={12} />
                        ) : (
                          <span className="tiny-avatar">V</span>
                        )}
                        {t.owner === "shared" ? "Compartilhado" : "Pessoal"}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className={cn(
                          "owner-pill owner-toggle",
                          t.owner === "shared" && "shared",
                        )}
                        title={
                          t.owner === "shared"
                            ? "Tornar pessoal"
                            : "Tornar compartilhado"
                        }
                        aria-label={`${t.description}: ${t.owner === "shared" ? "compartilhado. Tornar pessoal" : "pessoal. Tornar compartilhado"}`}
                        disabled={busy}
                        onClick={() => changeVisibility(t)}
                      >
                        {t.owner === "shared" ? (
                          <Users size={12} />
                        ) : (
                          <span className="tiny-avatar">V</span>
                        )}
                        {t.owner === "shared" ? "Compartilhado" : "Pessoal"}
                        <ArrowLeftRight size={10} aria-hidden="true" />
                      </button>
                    )}
                  </td>
                  <td className="muted cell-date">
                    {t.date.slice(8, 10)}/{t.date.slice(5, 7)}
                  </td>
                  <td
                    className={cn(
                      "align-right amount cell-amount",
                      t.amount > 0 && "positive",
                    )}
                  >
                    {t.amount > 0 ? "+" : ""}
                    {money(t.amount)}
                  </td>
                  {!limit && (
                    <td className="cell-actions">
                      <button
                        className="delete-button"
                        title="Excluir lançamento"
                        aria-label={`Excluir ${t.description}`}
                        disabled={busy}
                        onClick={() => deleteTransaction(t)}
                      >
                        <X size={14} />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!txs.length &&
          (!limit && filteringActive ? (
            <div className="empty">
              <SlidersHorizontal size={28} />
              <h3>Nenhum lançamento com esses filtros</h3>
              <p>Ajuste a busca ou os filtros para ver mais resultados.</p>
              <Button variant="outline" onClick={clearFilters}>
                <X size={15} />
                Limpar filtros
              </Button>
            </div>
          ) : (
            <div className="empty">
              <Search size={28} />
              <h3>Nenhum lançamento por aqui</h3>
              <p>Experimente outro período ou adicione uma transação.</p>
              <Button
                variant="outline"
                onClick={() => showModal("transaction")}
              >
                <Plus size={15} />
                Adicionar lançamento
              </Button>
            </div>
          ))}
      </div>
    );
  }
  const insightCards = [
    {
      label: "SEU RITMO",
      title:
        totals.balance >= 0
          ? "Há espaço para o próximo passo."
          : "Hora de ajustar a rota.",
      text: totals.income
        ? `Você reservou ${totals.savings}% das receitas neste período. ${totals.balance > 0 ? `Separar ${money(Math.round(totals.balance * 0.2))} deixaria 20% desse saldo para uma meta.` : "Revise despesas e limites para recuperar o equilíbrio."}`
        : "Importe suas receitas e despesas para começar a entender seu ritmo.",
      icon: TrendingUp,
      color: "cyan",
    },
    {
      label: "MAIOR CATEGORIA",
      title: expenses[0]
        ? `${expenses[0].name} em primeiro lugar.`
        : "Cada gasto conta uma história.",
      text: expenses[0]
        ? `${money(expenses[0].value)} em ${expenses[0].name.toLowerCase()}: ${Math.round((expenses[0].value / Math.max(totals.expenses, 1)) * 100)}% das despesas visíveis. Reduzir 10% liberaria ${money(Math.round(expenses[0].value * 0.1))} no período.`
        : "As sugestões aparecem depois dos primeiros lançamentos.",
      icon: ChartNoAxesCombined,
      color: "purple",
    },
    {
      label: "SEU ORÇAMENTO",
      title: personalSummary
        ? personalSummary.left >= personalSummary.planned.savings
          ? "A meta de guardar está no caminho."
          : "Hora de rever a divisão do mês."
        : "Divida sua renda do seu jeito.",
      text: personalSummary
        ? `${bucketLabels.needs}: ${money(personalSummary.spent.needs)} de ${money(personalSummary.planned.needs)}. ${bucketLabels.wants}: ${money(personalSummary.spent.wants)} de ${money(personalSummary.planned.wants)}. Sobram ${money(Math.max(0, personalSummary.left))} para metas e poupança.`
        : "Informe quanto ganha e acompanhe necessidades, desejos e metas com a regra 50/30/20, ajustável.",
      icon: PiggyBank,
      color: "amber",
    },
  ];
  return (
    <div className="app-shell">
      {sidebar && (
        <div className="sidebar-overlay" onClick={() => setSidebar(false)} />
      )}
      <aside
        className={cn(
          "sidebar",
          sidebar && "open",
          sidebarCollapsed && "collapsed",
        )}
      >
        <button
          type="button"
          className="sidebar-toggle"
          onClick={toggleSidebarCollapsed}
          aria-label={
            sidebarCollapsed ? "Expandir menu lateral" : "Recolher menu lateral"
          }
          aria-pressed={sidebarCollapsed}
          title="Recolher menu (Ctrl/Cmd+B)"
        >
          {sidebarCollapsed ? (
            <ChevronRight size={16} />
          ) : (
            <ArrowLeft size={16} />
          )}
        </button>
        <a
          href="#"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            go("overview");
          }}
          aria-label="NEXO Finance início"
        >
          <span className="brand-mark">
            n<span>↗</span>
          </span>
          <span>
            NEXO<span className="brand-finance">FINANCE</span>
          </span>
        </a>
        <button
          type="button"
          className="household-card"
          aria-label={`Abrir ${houseName}: pessoas e convites`}
          title={houseName}
          onClick={() => {
            setSidebar(false);
            showModal("household");
          }}
        >
          <div className="household-icon">
            <House size={18} />
          </div>
          <div>
            <strong>{houseName}</strong>
            <span>
              {mode === "local"
                ? "Dados neste navegador"
                : householdSummary(household.info)}
            </span>
          </div>
          <ChevronRight size={14} />
        </button>
        <nav aria-label="Navegação principal" className="nav-groups">
          {navGroups.map((group) => (
            <div className="nav-group" key={group} role="group" aria-label={group}>
              <span className="nav-heading" aria-hidden="true">
                {group.toUpperCase()}
              </span>
              {nav
                .filter((n) => n.group === group)
                .map((n) => (
                  <button
                    key={n.id}
                    onClick={() => go(n.id)}
                    className={cn("nav-item", page === n.id && "active")}
                    title={n.label}
                    aria-label={n.label}
                    aria-current={page === n.id ? "page" : undefined}
                  >
                    <n.icon size={18} />
                    <span>{n.label}</span>
                    {n.id === "reports" && <span className="new-dot" />}
                  </button>
                ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className={cn("nav-item", page === "settings" && "active")}
            onClick={() => go("settings")}
            title="Configurações"
            aria-label="Configurações"
          >
            <Settings size={18} />
            Configurações
          </button>
          <button
            className="profile"
            aria-label="Abrir perfil"
            onClick={() => showModal("profile")}
          >
            <Avatar
              name={mode === "local" ? "Você" : currentUser}
              image={mode === "private" ? avatar : null}
              size={34}
            />
            <span>
              <strong>{mode === "local" ? "Você" : currentUser}</strong>
              <small>
                {mode === "local" ? "Dados neste navegador" : "Espaço privado"}
              </small>
            </span>
            <ChevronRight size={16} />
          </button>
        </div>
      </aside>
      <div className={cn("workspace", sidebarCollapsed && "sidebar-collapsed")}>
        <header className="topbar">
          <div className="breadcrumb">
            <Button
              className="mobile-menu"
              variant="ghost"
              size="icon"
              onClick={() => setSidebar(true)}
              aria-label="Abrir menu"
            >
              <Menu size={21} />
            </Button>
            <House size={15} />
            <span>{houseName}</span>
            <ChevronRight size={12} />
            <strong
              aria-label={page === "help" ? "Ajuda e documentação" : undefined}
            >
              {page === "help"
                ? "Ajuda"
                : (nav.find((n) => n.id === page)?.label ?? "Configurações")}
            </strong>
          </div>
          <div className="topbar-right">
            <span className="private-badge">
              <ShieldCheck size={13} />
              {mode === "local" ? "Armazenamento local" : "Espaço privado"}
            </span>
            {offline && (
              <span className="offline-badge" role="status">
                Offline
              </span>
            )}
            <button
              className="command-trigger"
              aria-label="Busca rápida"
              aria-keyshortcuts="Control+K Meta+K"
              onClick={() => {
                setPaletteQuery("");
                setModal("command");
              }}
            >
              <Search size={15} />
              <span>Buscar</span>
              <kbd>⌘K</kbd>
            </button>
            <button
              className="discreet-toggle"
              aria-pressed={discreet}
              aria-label={discreet ? "Mostrar valores" : "Esconder valores"}
              title={discreet ? "Mostrar valores" : "Esconder valores"}
              onClick={() =>
                writeDevicePref(devicePrefs.discreet, discreet ? "0" : "1")
              }
            >
              {discreet ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
            <button
              className="notification"
              aria-label={
                dueSoon.length
                  ? `Avisos: ${dueSoon.length} ${dueSoon.length === 1 ? "conta vence" : "contas vencem"} até amanhã`
                  : "Avisos e vencimentos"
              }
              onClick={() => showModal("alerts")}
            >
              <Bell size={18} />
              {dueSoon.length > 0 ? (
                <b className="notification-count">{dueSoon.length}</b>
              ) : (
                hasAlerts && <i />
              )}
            </button>
            <button
              className="avatar-button"
              aria-label="Abrir perfil"
              onClick={() => showModal("profile")}
            >
              <Avatar
                name={mode === "local" ? "Você" : currentUser}
                image={mode === "private" ? avatar : null}
                size={32}
              />
            </button>
          </div>
        </header>
        <main ref={mainArea}>
          {mode === "private" && (
            <div className="pull-indicator" ref={pullIndicator} aria-hidden="true">
              <RefreshCw size={18} />
            </div>
          )}
          {mode === "local" && (
            <div className="demo-banner">
              <span>
                <span className="status-dot" />
                <strong>Espaço local</strong>
                <span className="banner-detail">
                  {" "}
                  · Seus dados ficam neste navegador. Acesse sua conta para usar
                  o espaço privado.
                </span>
              </span>
              <button onClick={() => showModal("login")}>
                Acessar minha conta <ArrowRight size={14} />
              </button>
            </div>
          )}
          {dueSoon.length > 0 && hiddenBanner !== bannerKey && (
            <div className="due-banner">
              <span className="due-banner-icon">
                <BellRing size={17} />
              </span>
              <p>{bannerText}</p>
              <button
                className="due-banner-open"
                onClick={() => showModal("alerts")}
              >
                Ver avisos <ChevronRight size={14} />
              </button>
              <button
                className="due-banner-close"
                aria-label="Dispensar este aviso"
                onClick={dismissBanner}
              >
                <X size={15} />
              </button>
            </div>
          )}
          <div key={page} className="page-view">
            <div className="page-heading">
              <div>
                <h1>
                  {page === "overview" ? (
                    <>
                      Uma visão clara.
                      <span className="heading-light"> Um futuro juntos.</span>
                    </>
                  ) : page === "transactions" ? (
                    "Cada movimento, no seu lugar."
                  ) : page === "import" ? (
                    "Do extrato à clareza."
                  ) : page === "budgets" ? (
                    "Seu dinheiro, do seu jeito."
                  ) : page === "categories" ? (
                    "Organize do seu jeito."
                  ) : page === "planning" ? (
                    "O que se repete, sob controle."
                  ) : page === "calendar" ? (
                    "Cada vencimento no seu tempo."
                  ) : page === "workspace" ? (
                    "Sua próxima etapa, em um só lugar."
                  ) : page === "help" ? (
                    "Entenda o NEXO, passo a passo."
                  ) : page === "insights" ? (
                    "Pequenas escolhas. Novas possibilidades."
                  ) : page === "reports" ? (
                    "O mês, o ano e o que se repete."
                  ) : page === "couple" ? (
                    "Cada um com a sua parte."
                  ) : page === "purchases" ? (
                    "Planejem juntos, comprem sem susto."
                  ) : page === "invest" ? (
                    "Seu dinheiro trabalhando por vocês."
                  ) : (
                    "Um espaço só de vocês."
                  )}
                </h1>
                <p>
                  {page === "overview"
                    ? "Acompanhe a saúde financeira da casa e dê o próximo passo com confiança."
                    : page === "transactions"
                      ? "Receitas e despesas organizadas para entender o que realmente importa."
                      : page === "import"
                        ? "Importe, revise e organize seus lançamentos. Você está no controle."
                        : page === "budgets"
                          ? "Informe quanto ganha e divida entre necessidades, desejos e metas."
                          : page === "categories"
                            ? "Menos trabalho manual, mais tempo para o que importa."
                            : page === "insights"
                              ? "Sugestões calculadas a partir dos lançamentos visíveis no período."
                              : page === "reports"
                                ? "Compare cada categoria com o normal, veja o ano inteiro e quanto custou cada etiqueta."
                              : page === "calendar"
                                ? "Marque pagamentos e entradas futuras e acompanhe as contas e faturas da casa."
                                : page === "couple"
                                  ? "Veja quem pagou cada despesa compartilhada e quanto falta acertar entre vocês."
                                  : page === "purchases"
                                    ? "A lista do que vocês querem comprar, quanto já guardaram e os bens da casa com as garantias."
                                    : page === "invest"
                                      ? "Indicadores do Banco Central e simuladores para comparar aplicações de renda fixa."
                                      : page === "planning"
                                        ? "Assinaturas e contas fixas da casa, com o total do mês e do ano."
                                        : page === "help"
                                          ? "Guias rápidos para cada funcionalidade."
                                          : page === "workspace"
                                            ? "Fechamento do mês, conciliação, comprovantes, histórico e backups."
                                            : "Privacidade, segurança e clareza em cada detalhe."}
                </p>
              </div>
              <div
                className={cn(
                  "heading-actions",
                  ["overview", "transactions"].includes(page) &&
                    "primary-actions",
                )}
              >
                {["overview", "transactions"].includes(page) && (
                  <>
                    <Button variant="outline" onClick={() => go("import")}>
                      <Upload size={15} />
                      Importar extrato
                    </Button>
                    <Button onClick={() => showModal("transaction")}>
                      <Plus size={17} />
                      Nova transação
                    </Button>
                  </>
                )}
                {page === "categories" && (
                  <Button onClick={() => showModal("category")}>
                    <Plus size={16} />
                    Nova categoria
                  </Button>
                )}
              </div>
            </div>
            {[
              "overview",
              "transactions",
              "budgets",
              "insights",
              "reports",
              "planning",
              "calendar",
              "workspace",
              "couple",
            ].includes(page) && (
              <div className="filter-bar">
                {page !== "budgets" &&
                page !== "planning" &&
                page !== "calendar" &&
                page !== "workspace" &&
                page !== "couple" ? (
                  <div className="segmented" aria-label="Visibilidade">
                    {[
                      { id: "all", name: "Todos visíveis", icon: Users },
                      { id: "shared", name: "Compartilhados", icon: Users },
                      { id: "me", name: "Pessoais", icon: LockKeyhole },
                    ].map((o) => (
                      <button
                        className={owner === o.id ? "selected" : ""}
                        key={o.id}
                        onClick={() => setOwner(o.id)}
                      >
                        <o.icon size={14} />
                        {o.name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="muted">
                    {page === "planning"
                      ? "Contas e assinaturas da casa"
                      : page === "calendar"
                        ? "Pagamentos e entradas da casa"
                        : page === "workspace"
                          ? "Análises dos lançamentos visíveis"
                          : page === "couple"
                            ? "Despesas compartilhadas da casa"
                            : "Mês de referência"}
                  </span>
                )}
                <label className="month-select">
                  <CalendarDays size={14} />
                  <span className="sr-only">Período</span>
                  <select
                    aria-label="Período"
                    value={month}
                    onChange={(e) => changeMonth(e.target.value)}
                  >
                    {months.map((m) => (
                      <option key={m} value={m}>
                        {monthLabel(m)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} />
                </label>
              </div>
            )}
            {error && (
              <div className="error-message" role="alert">
                <Info size={16} />
                {error}
              </div>
            )}
            {page === "overview" && (
              <>
                <section
                  className="dashboard-command"
                  aria-label="Ações recomendadas"
                >
                  <div className="dashboard-command-copy">
                    <span className="dashboard-eyebrow">
                      {state.transactions.length
                        ? "SUA CLAREZA MENSAL"
                        : "COMECE EM UM MINUTO"}
                    </span>
                    <h2>
                      {state.transactions.length
                        ? totals.balance >= 0
                          ? "Seu mês está equilibrado."
                          : projectedBalance >= 0
                            ? "Seu mês fecha no azul."
                            : "Hora de ajustar o ritmo do mês."
                        : "Organize o dinheiro da casa."}
                    </h2>
                    <p>
                      {state.transactions.length
                        ? totals.balance >= 0
                          ? `${money(totals.balance)} de resultado no período. Use a previsão abaixo para planejar os próximos dias.`
                          : projectedBalance >= 0
                            ? `Até agora saiu ${money(Math.abs(totals.balance))} a mais do que entrou, mas com o que ainda vai entrar e sair, sobram ${money(projectedBalance)}.`
                            : `Contando o que ainda vai entrar e sair, faltam ${money(Math.abs(projectedBalance))} no mês. Revise vencimentos e despesas.`
                        : "Importe um extrato ou registre o primeiro movimento para receber uma visão completa."}
                    </p>
                  </div>
                  <div className="dashboard-command-actions">
                    <button type="button" onClick={() => go("import")}>
                      <span className="quick-action-icon">
                        <Upload size={17} />
                      </span>
                      <span>
                        <strong>Importar extrato</strong>
                        <small>CSV, Excel ou OFX</small>
                      </span>
                      <ChevronRight size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => showModal("transaction")}
                    >
                      <span className="quick-action-icon add">
                        <Plus size={17} />
                      </span>
                      <span>
                        <strong>Novo lançamento</strong>
                        <small>Despesa ou receita</small>
                      </span>
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </section>
                <section className="stats-grid" aria-label="Resumo financeiro">
                  <Stat
                    label="Saldo do período"
                    value={totals.balance}
                    format={money}
                    loading={!ready}
                    hint="Receitas menos despesas"
                    icon={<Wallet size={18} />}
                    accent
                    trend={balanceTrend}
                  />
                  <Stat
                    label="Receitas"
                    value={totals.income}
                    format={money}
                    loading={!ready}
                    hint={
                      plannedIn
                        ? `${happened.filter((t) => t.amount > 0).length} entradas · ${money(plannedIn)} a receber`
                        : `${happened.filter((t) => t.amount > 0).length} entradas no período`
                    }
                    icon={<ArrowDownLeft size={18} />}
                    tone="green"
                  />
                  <Stat
                    label="Despesas"
                    value={totals.expenses}
                    format={money}
                    loading={!ready}
                    hint={
                      plannedOut
                        ? `${happened.filter((t) => t.amount < 0).length} saídas · ${money(plannedOut)} a pagar`
                        : `${happened.filter((t) => t.amount < 0).length} saídas no período`
                    }
                    icon={<ArrowUpRight size={18} />}
                    tone="rose"
                  />
                  <Stat
                    label="Taxa de economia"
                    value={totals.savings}
                    format={(n) => `${n}%`}
                    loading={!ready}
                    hint={
                      totals.income
                        ? "Das receitas do período"
                        : "Adicione receitas para calcular"
                    }
                    icon={<TrendingUp size={18} />}
                    tone="purple"
                  />
                </section>
                {ready && (
                  <MonthForecast
                    state={state}
                    rows={state.transactions}
                    month={month}
                    today={currentDate()}
                    busy={busy}
                    onOpenCalendar={() => go("calendar")}
                    onSaveIncome={async (expectedIncome) => {
                      const planning = {
                        ...(state.planning ?? emptyPlanning()),
                        expectedIncome,
                      };
                      const saved = await mutate(
                        { action: "planning", planning },
                        (s) => ({ ...s, planning }),
                      );
                      if (saved) setToast("Renda prevista salva.");
                      return saved;
                    }}
                  />
                )}
                <div className="chart-grid">
                  <section className="panel evolution">
                    <div className="panel-heading">
                      <div>
                        <h2>Evolução financeira</h2>
                        <p>Um olhar sobre os últimos seis meses</p>
                      </div>
                      <span className="subtle-chip">
                        Mensal <ChevronDown size={12} />
                      </span>
                    </div>
                    <div className="chart-legend">
                      <span>
                        <i className="cyan-dot" />
                        Receitas
                      </span>
                      <span>
                        <i className="purple-dot" />
                        Despesas
                      </span>
                    </div>
                    <div className="area-chart">
                      {!ready && <div className="skeleton skeleton-fill" />}
                      {ready && (
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={chart}
                            margin={{ top: 10, right: 12, left: 2, bottom: 0 }}
                          >
                            <defs>
                              <linearGradient
                                id="income-fill"
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                              >
                                <stop
                                  offset="0%"
                                  stopColor="#25d5cb"
                                  stopOpacity={0.19}
                                />
                                <stop
                                  offset="95%"
                                  stopColor="#25d5cb"
                                  stopOpacity={0}
                                />
                              </linearGradient>
                              <linearGradient
                                id="expense-fill"
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                              >
                                <stop
                                  offset="0%"
                                  stopColor="#8f8ae8"
                                  stopOpacity={0.11}
                                />
                                <stop
                                  offset="95%"
                                  stopColor="#8f8ae8"
                                  stopOpacity={0}
                                />
                              </linearGradient>
                            </defs>
                            <CartesianGrid
                              stroke="#233044"
                              strokeDasharray="3 5"
                              vertical={false}
                            />
                            <XAxis
                              dataKey="name"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: "#7b8ba3", fontSize: 12 }}
                              dy={10}
                            />
                            <Tooltip
                              contentStyle={{
                                background: "#131f31",
                                border: "1px solid #2a3b52",
                                borderRadius: 10,
                                color: "#eaf2ff",
                              }}
                              formatter={(v) => money(Number(v) * 100)}
                            />
                            <Area
                              type="monotone"
                              dataKey="Receitas"
                              stroke="#28d8ca"
                              strokeWidth={2.5}
                              fill="url(#income-fill)"
                            />
                            <Area
                              type="monotone"
                              dataKey="Despesas"
                              stroke="#9790ef"
                              strokeWidth={2.5}
                              fill="url(#expense-fill)"
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                    <div className="chart-footer">
                      <span>
                        <span className="status-dot" />
                        Receitas e despesas por mês
                      </span>
                      <span>BRL · R$</span>
                    </div>
                  </section>
                  <section className="panel spending">
                    <div className="panel-heading">
                      <div>
                        <h2>Para onde vai seu dinheiro</h2>
                        <p>Toque numa categoria para ver os lançamentos</p>
                      </div>
                      {hasSubcategories ? (
                        <button
                          type="button"
                          className="subtle-chip ring-detail"
                          aria-pressed={ringDetail}
                          onClick={() => setRingDetail((v) => !v)}
                        >
                          {ringDetail ? "Agrupar" : "Detalhar subcategorias"}
                        </button>
                      ) : (
                        <button
                          className="icon-plain"
                          aria-label="Ver categorias"
                          onClick={() => go("categories")}
                        >
                          <Ellipsis size={20} />
                        </button>
                      )}
                    </div>
                    {ready ? (
                      <SpendingRing
                        slices={expenses}
                        total={totals.expenses}
                        caption={monthLabel(month).split(" de ")[0]}
                        onPick={pickCategory}
                      />
                    ) : (
                      <div className="spend-ring-block">
                        <div className="skeleton skeleton-ring" />
                      </div>
                    )}
                    <button
                      className="panel-link"
                      onClick={() => go("transactions")}
                    >
                      Explorar todas as despesas <ArrowRight size={14} />
                    </button>
                  </section>
                </div>
                {ready && state.transactions.length > 0 && (
                  <CategoryAverage
                    rows={ownerRows}
                    categories={state.categories}
                    month={month}
                    today={currentDate()}
                    limit={5}
                    onPick={pickCategory}
                    onMore={() => go("reports")}
                  />
                )}
                <div className="bottom-grid">
                  <section className="panel recent">
                    <div className="panel-heading">
                      <div>
                        <h2>Últimas transações</h2>
                        <p>Os movimentos mais recentes da casa</p>
                      </div>
                      <button
                        className="text-button"
                        onClick={() => go("transactions")}
                      >
                        Ver todas <ArrowRight size={14} />
                      </button>
                    </div>
                    {transactionsTable(
                      [...happened].sort((a, b) => b.date.localeCompare(a.date)),
                      5,
                    )}
                  </section>
                  <section className="panel insight-panel">
                    <div className="panel-heading">
                      <h2>
                        <Sparkles size={17} /> Um novo olhar
                      </h2>
                      <span className="insight-label">INSIGHT NEXO</span>
                    </div>
                    <span className="insight-orb">
                      <Sparkles size={25} />
                    </span>
                    <h3>{insightCards[0].title}</h3>
                    <p>{insightCards[0].text}</p>
                    <button
                      className="text-button"
                      onClick={() => go("insights")}
                    >
                      Descobrir meus insights <ArrowRight size={15} />
                    </button>
                    <div className="insight-note">
                      <ShieldCheck size={13} />
                      Clareza para decidir. O controle é seu.
                    </div>
                  </section>
                </div>
              </>
            )}
            {page === "couple" && (
              <CouplePage
                state={state}
                month={month}
                today={currentDate()}
                busy={busy}
                mutate={mutate}
                notify={setToast}
              />
            )}
            {page === "purchases" && (
              <PurchasesPage
                state={state}
                today={currentDate()}
                busy={busy}
                mutate={mutate}
                notify={setToast}
              />
            )}
            {page === "invest" && <InvestPage />}
            {page === "transactions" && (
              <section className="panel tx-panel">
                <div className="tx-head">
                  <h2>
                    <span>
                      Lançamentos
                      <span className="tx-head-period"> do período</span>
                    </span>
                    <span className="count-badge">{filtered.length}</span>
                  </h2>
                  <div className="tx-export-wrap">
                    <div
                      className="tx-export"
                      role="group"
                      aria-label={`Exportar ${filtered.length} ${filtered.length === 1 ? "lançamento" : "lançamentos"} selecionados`}
                    >
                      <span className="tx-export-label" aria-hidden="true">
                        <Download size={14} />
                        Exportar
                      </span>
                      <button
                        type="button"
                        aria-label={`Exportar ${filtered.length} ${filtered.length === 1 ? "lançamento" : "lançamentos"} em CSV`}
                        disabled={!filtered.length || exporting}
                        onClick={exportCSV}
                      >
                        CSV
                      </button>
                      <button
                        type="button"
                        aria-label={`Exportar ${filtered.length} ${filtered.length === 1 ? "lançamento" : "lançamentos"} em Excel`}
                        disabled={!filtered.length || exporting}
                        onClick={() => void exportExcel()}
                      >
                        <FileSpreadsheet size={14} aria-hidden="true" />
                        {exporting ? "Gerando…" : "Excel"}
                      </button>
                    </div>
                    <p
                      className="tx-export-scope"
                      title="O arquivo segue os filtros da lista e é gerado neste aparelho."
                    >
                      {filtered.length
                        ? `${filtered.length} ${filtered.length === 1 ? "lançamento" : "lançamentos"} com os filtros atuais`
                        : "Nada para exportar com esses filtros"}
                    </p>
                  </div>
                </div>
                {(() => {
                  const totals = summarize(filtered),
                    outside = filtered
                      .filter((t) => entryType(t) === "internal")
                      .reduce((sum, t) => sum + Math.abs(t.amount), 0);
                  const tiles = [
                    {
                      id: "expense",
                      label: "Despesas",
                      icon: ArrowUpRight,
                      value: money(totals.expenses),
                    },
                    {
                      id: "income",
                      label: "Receitas",
                      icon: ArrowDownLeft,
                      value: money(totals.income),
                    },
                    {
                      id: totals.balance < 0 ? "result neg" : "result",
                      label: "Resultado",
                      icon: Wallet,
                      value: money(totals.balance),
                    },
                    {
                      id: "outside",
                      label: "Fora do saldo",
                      icon: ArrowLeftRight,
                      value: money(outside),
                      title:
                        "Transferências entre suas contas e pagamentos de fatura: não contam como receita nem despesa.",
                    },
                  ];
                  return (
                    <dl className="tx-stats">
                      {tiles.map((tile) => (
                        <div
                          key={tile.label}
                          className={cn("tx-stat", tile.id)}
                          title={tile.title}
                        >
                          <dt>
                            <tile.icon size={13} aria-hidden="true" />
                            {tile.label}
                          </dt>
                          <dd>{tile.value}</dd>
                        </div>
                      ))}
                    </dl>
                  );
                })()}
                {savedFilters.length > 0 && (
                  <div className="saved-filters" aria-label="Filtros salvos">
                    <span>
                      <Bookmark size={13} aria-hidden="true" /> Salvos
                    </span>
                    {savedFilters.map((sf) => {
                      const on = sameFilters(sf.filters, filters);
                      return (
                        <span
                          key={sf.id}
                          className={cn("saved-filter", on && "on")}
                        >
                          <button
                            type="button"
                            aria-pressed={on}
                            onClick={() =>
                              on ? clearFilters() : applyFilters(sf.filters)
                            }
                          >
                            {sf.name}
                          </button>
                          <button
                            type="button"
                            className="saved-filter-remove"
                            aria-label={`Apagar o filtro salvo ${sf.name}`}
                            disabled={busy}
                            onClick={() => {
                              if (window.confirm(`Apagar o filtro “${sf.name}”?`))
                                void storeFilters(
                                  savedFilters.filter((x) => x.id !== sf.id),
                                  "Filtro apagado.",
                                );
                            }}
                          >
                            <X size={11} />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
                <div className="table-filters tx-toolbar">
                  <label className="search-box">
                    <Search size={16} />
                    <input
                      aria-label="Buscar transações"
                      placeholder="Buscar por nome, categoria, conta ou valor"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                    {query && (
                      <button
                        type="button"
                        className="search-clear"
                        aria-label="Limpar busca"
                        onClick={() => setQuery("")}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </label>
                  <label
                    className={cn(
                      "toolbar-select category-select",
                      category !== "all" && "active",
                    )}
                  >
                    <Tags size={15} aria-hidden="true" />
                    <select
                      aria-label="Filtrar categoria"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      <option value="all">Todas as categorias</option>
                      {orderedCategories(state.categories).map((c) => (
                        <option key={c.id} value={c.id}>
                          {categoryLabel(c, state.categories)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={15}
                      className="toolbar-chevron"
                      aria-hidden="true"
                    />
                  </label>
                  <button
                    type="button"
                    className={cn(
                      "filter-toggle",
                      showFilters && "open",
                      extraCount > 0 && "active",
                    )}
                    aria-expanded={showFilters}
                    aria-controls="tx-filters"
                    onClick={() => setShowFilters((open) => !open)}
                  >
                    <SlidersHorizontal size={15} />
                    Filtros
                    {extraCount > 0 && <b>{extraCount}</b>}
                  </button>
                  <label className="toolbar-select sort-select">
                    <ArrowUpDown size={15} aria-hidden="true" />
                    <select
                      aria-label="Ordenar lançamentos"
                      value={`${sort.key}-${sort.dir}`}
                      onChange={(e) =>
                        changeSort(
                          sortOptions.find((o) => o.value === e.target.value)
                            ?.sort ?? defaultSort,
                        )
                      }
                    >
                      {sortOptions.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={15}
                      className="toolbar-chevron"
                      aria-hidden="true"
                    />
                  </label>
                </div>
                {showFilters && (
                  <div id="tx-filters" className="tx-filter-panel">
                    <div className="filter-group">
                      <span className="filter-label">Tipo</span>
                      <div
                        className="type-chips"
                        role="group"
                        aria-label="Tipo de lançamento"
                      >
                        {(
                          [
                            "all",
                            "expense",
                            "income",
                            "transfer_out",
                            "internal",
                          ] as TypeFilter[]
                        ).map((type) => (
                          <button
                            key={type}
                            type="button"
                            className={cn(
                              "type-chip",
                              type,
                              extra.type === type && "selected",
                            )}
                            aria-pressed={extra.type === type}
                            onClick={() => setExtra((x) => ({ ...x, type }))}
                          >
                            {typeLabels[type]}
                            <small>{typeCounts[type]}</small>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="filter-fields">
                      <div className="filter-range">
                        <span className="filter-label">Valor (R$)</span>
                        <div>
                          <input
                            aria-label="Valor mínimo"
                            inputMode="decimal"
                            placeholder="Mínimo"
                            value={extra.min}
                            onChange={(e) =>
                              setExtra((x) => ({ ...x, min: e.target.value }))
                            }
                          />
                          <span>até</span>
                          <input
                            aria-label="Valor máximo"
                            inputMode="decimal"
                            placeholder="Máximo"
                            value={extra.max}
                            onChange={(e) =>
                              setExtra((x) => ({ ...x, max: e.target.value }))
                            }
                          />
                        </div>
                      </div>
                      <div className="filter-range">
                        <span className="filter-label">Dias do mês</span>
                        <div>
                          <input
                            type="date"
                            aria-label="A partir do dia"
                            min={`${month}-01`}
                            max={extra.to || `${month}-31`}
                            value={extra.from}
                            onChange={(e) =>
                              setExtra((x) => ({ ...x, from: e.target.value }))
                            }
                          />
                          <span>até</span>
                          <input
                            type="date"
                            aria-label="Até o dia"
                            min={extra.from || `${month}-01`}
                            max={`${month}-31`}
                            value={extra.to}
                            onChange={(e) =>
                              setExtra((x) => ({ ...x, to: e.target.value }))
                            }
                          />
                        </div>
                      </div>
                      {accounts.length > 1 && (
                        <label className="filter-account">
                          <span className="filter-label">Conta</span>
                          <select
                            aria-label="Filtrar conta"
                            value={extra.account}
                            onChange={(e) =>
                              setExtra((x) => ({
                                ...x,
                                account: e.target.value,
                              }))
                            }
                          >
                            <option value="all">Todas as contas</option>
                            {accounts.map((a) => (
                              <option key={a} value={a}>
                                {a}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                  </div>
                )}
                {filteringActive && (
                  <div className="filter-chips" aria-label="Filtros ativos">
                    {(() => {
                      const chips: { label: string; clear: () => void }[] = [],
                        min = parseReais(extra.min),
                        max = parseReais(extra.max),
                        day = (d: string) =>
                          d.split("-").reverse().slice(0, 2).join("/");
                      if (query.trim())
                        chips.push({
                          label: `Busca: “${query.trim()}”`,
                          clear: () => setQuery(""),
                        });
                      if (category !== "all")
                        chips.push({
                          label: `Categoria: ${state.categories.find((c) => c.id === category)?.name ?? category}`,
                          clear: () => setCategory("all"),
                        });
                      if (extra.type !== "all")
                        chips.push({
                          label: `Tipo: ${typeLabels[extra.type]}`,
                          clear: () => setExtra((x) => ({ ...x, type: "all" })),
                        });
                      if (extra.account !== "all")
                        chips.push({
                          label: `Conta: ${extra.account}`,
                          clear: () =>
                            setExtra((x) => ({ ...x, account: "all" })),
                        });
                      if (min !== null || max !== null)
                        chips.push({
                          label:
                            min !== null && max !== null
                              ? `${money(min)} a ${money(max)}`
                              : min !== null
                                ? `A partir de ${money(min)}`
                                : `Até ${money(max!)}`,
                          clear: () =>
                            setExtra((x) => ({ ...x, min: "", max: "" })),
                        });
                      if (extra.from || extra.to)
                        chips.push({
                          label:
                            extra.from && extra.to
                              ? `Dias ${day(extra.from)} a ${day(extra.to)}`
                              : extra.from
                                ? `A partir de ${day(extra.from)}`
                                : `Até ${day(extra.to)}`,
                          clear: () =>
                            setExtra((x) => ({ ...x, from: "", to: "" })),
                        });
                      return chips.map((chip) => (
                        <span key={chip.label} className="filter-chip">
                          {chip.label}
                          <button
                            type="button"
                            aria-label={`Remover filtro ${chip.label}`}
                            onClick={chip.clear}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ));
                    })()}
                    <button
                      type="button"
                      className="text-button"
                      onClick={clearFilters}
                    >
                      Limpar filtros
                    </button>
                    {!savedFilters.some((sf) => sameFilters(sf.filters, filters)) &&
                      (filterName === null ? (
                        <button
                          type="button"
                          className="text-button save-filter"
                          disabled={savedFilters.length >= 12}
                          title={
                            savedFilters.length >= 12
                              ? "Apague um filtro salvo para guardar outro."
                              : undefined
                          }
                          onClick={() => setFilterName("")}
                        >
                          <Bookmark size={13} /> Salvar filtro
                        </button>
                      ) : (
                        <form
                          className="save-filter-form"
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const name = filterName.trim();
                            if (!name) return;
                            await storeFilters(
                              [
                                ...savedFilters,
                                {
                                  id: crypto.randomUUID(),
                                  name: name.slice(0, 40),
                                  filters: { ...filters, query: filters.query.trim() },
                                },
                              ],
                              `Filtro “${name}” salvo. Ele fica no topo de Transações.`,
                            );
                            setFilterName(null);
                          }}
                        >
                          <input
                            aria-label="Nome do filtro"
                            placeholder="Nome, ex.: Delivery"
                            maxLength={40}
                            autoFocus
                            value={filterName}
                            onChange={(e) => setFilterName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") setFilterName(null);
                            }}
                          />
                          <Button size="sm" disabled={busy || !filterName.trim()}>
                            Salvar
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setFilterName(null)}
                          >
                            Cancelar
                          </Button>
                        </form>
                      ))}
                  </div>
                )}
                {selectedCount > 0 && (
                  <form
                    className="bulk-tools"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget),
                        ids = selected.filter((id) =>
                          filtered.some((t) => t.id === id),
                        ),
                        category = String(f.get("bulkCategory")),
                        kind = String(f.get("bulkKind")),
                        keyword = String(f.get("keyword") || "").trim();
                      if (!ids.length) return;
                      const rule = {
                        id: crypto.randomUUID(),
                        keyword,
                        category,
                      };
                      if (
                        await mutate(
                          {
                            action: "bulk",
                            ids,
                            category,
                            ...(kind ? { kind } : {}),
                            ...(keyword ? { keyword } : {}),
                          },
                          (current) => ({
                            ...current,
                            transactions: current.transactions.map((t) =>
                              ids.includes(t.id)
                                ? {
                                    ...t,
                                    category,
                                    ...(kind
                                      ? { kind: kind as Transaction["kind"] }
                                      : {}),
                                  }
                                : t,
                            ),
                            rules: keyword
                              ? [rule, ...current.rules]
                              : current.rules,
                          }),
                        )
                      ) {
                        setSelected([]);
                        setToast("Lançamentos atualizados.");
                      }
                    }}
                  >
                    <div className="bulk-selection">
                      <strong>Edição em lote</strong>
                      <span>
                        {selectedCount}{" "}
                        {selectedCount === 1 ? "selecionado" : "selecionados"}
                      </span>
                      <button
                        type="button"
                        className="text-button bulk-clear"
                        onClick={() => setSelected([])}
                      >
                        Limpar seleção
                      </button>
                    </div>
                    <label>
                      Categoria
                      <select name="bulkCategory">
                        {orderedCategories(state.categories).map((c) => (
                          <option key={c.id} value={c.id}>
                            {categoryLabel(c, state.categories)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Tratamento
                      <select name="bulkKind">
                        <option value="">Manter tipo</option>
                        <option value="expense">Despesa/receita normal</option>
                        <option value="transfer_out">
                          Transferência de saída (entra no saldo)
                        </option>
                        <option value="transfer">
                          Transferência entre minhas contas
                        </option>
                        <option value="card_payment">
                          Pagamento de fatura
                        </option>
                      </select>
                    </label>
                    <label>
                      Aprender palavra-chave
                      <input
                        name="keyword"
                        maxLength={80}
                        placeholder="Opcional: ex. padaria"
                      />
                    </label>
                    <Button
                      disabled={busy || !selected.length}
                      variant="outline"
                      size="sm"
                    >
                      Aplicar aos selecionados
                    </Button>
                  </form>
                )}
                {transactionsTable(filtered)}
              </section>
            )}
            {page === "import" && (
              <div className="import-grid">
                <section className="panel import-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Importar um extrato</h2>
                      <p>OFX, CSV ou XLSX · até 2 MB e 5.000 linhas</p>
                    </div>
                    <ShieldCheck size={20} className="cyan" />
                  </div>
                  <div className="form-grid">
                    <label>
                      Padrão de importação
                      <select
                        value={importProfile}
                        onChange={(e) => {
                          setImportProfile(e.target.value);
                          const profile = state.importProfiles?.find(
                            (p) => p.id === e.target.value,
                          );
                          if (profile) setAccount(profile.account);
                          setPreview(null);
                          setPendingSheet(null);
                        }}
                      >
                        <option value="">Detecção automática</option>
                        {state.importProfiles?.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Conta de origem
                      <input
                        value={account}
                        maxLength={80}
                        onChange={(e) => {
                          setAccount(e.target.value);
                          setPreview(null);
                          setPendingSheet(null);
                        }}
                        placeholder="Ex.: Conta principal"
                      />
                    </label>
                    <label>
                      Visibilidade dos lançamentos
                      <select
                        value={importOwner}
                        onChange={(e) => {
                          setImportOwner(e.target.value as "me" | "shared");
                          setPreview(null);
                          setPendingSheet(null);
                        }}
                      >
                        <option value="shared">
                          Compartilhados · visíveis para o casal
                        </option>
                        <option value="me">
                          Pessoais · visíveis só para mim
                        </option>
                      </select>
                    </label>
                  </div>
                  <div
                    className={cn("dropzone", busy && "loading")}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (!busy) void readFile(e.dataTransfer.files[0]);
                    }}
                  >
                    <div className="upload-icon">
                      {busy ? (
                        <LoaderCircle className="spin" size={28} />
                      ) : (
                        <Upload size={28} />
                      )}
                    </div>
                    <h3>
                      {busy
                        ? "Analisando o extrato..."
                        : "Seu próximo passo começa aqui."}
                    </h3>
                    <p>Exporte seu extrato no banco e envie o arquivo aqui.</p>
                    <div className="file-actions upload-actions">
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => chooseFile(".csv")}
                      >
                        <Upload size={16} />
                        Enviar CSV
                      </Button>
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => chooseFile(".xlsx")}
                      >
                        <FileSpreadsheet size={16} />
                        Enviar Excel
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => chooseFile(".ofx")}
                      >
                        Enviar OFX
                      </Button>
                    </div>
                    <input
                      ref={inputRef}
                      aria-label="Arquivo de extrato"
                      type="file"
                      accept=".csv,.ofx,.xlsx"
                      hidden
                      onChange={(e) => void readFile(e.target.files?.[0])}
                    />
                    <small>
                      O arquivo é lido no seu navegador. Você confirma o que
                      será salvo.
                    </small>
                  </div>
                  <div className="import-help">
                    <Info size={17} />
                    <div>
                      <strong>Um formato simples, sem complicação.</strong>
                      <p>
                        CSV e XLSX: o NEXO localiza Data, Descrição e Valor,
                        mesmo após os dados da conta. Use valores negativos para
                        despesas. ID é opcional. Datas em DD/MM/AAAA ou
                        AAAA-MM-DD. A primeira aba do XLSX será usada.
                      </p>
                      <a href="/samples/extrato-exemplo.csv" download>
                        Baixar exemplo CSV <Download size={12} />
                      </a>
                      <button
                        className="template-download"
                        disabled={exporting}
                        onClick={() => void exportExcel(true)}
                      >
                        {exporting
                          ? "Gerando modelo..."
                          : "Baixar modelo Excel"}{" "}
                        <Download size={12} />
                      </button>
                      <a href="/samples/extrato-exemplo.ofx" download>
                        Baixar exemplo OFX <Download size={12} />
                      </a>
                    </div>
                  </div>
                </section>
                <aside className="panel import-side">
                  <span className="eyebrow">VOCÊ NO CONTROLE</span>
                  <h2>
                    Organização em
                    <br />
                    três passos.
                  </h2>
                  {[
                    {
                      n: "01",
                      title: "Escolha seu extrato",
                      text: "Exporte o arquivo no aplicativo do seu banco.",
                    },
                    {
                      n: "02",
                      title: "Revise com calma",
                      text: "Confira categorias e lançamentos. Duplicatas são identificadas.",
                    },
                    {
                      n: "03",
                      title: "Veja tudo fazer sentido",
                      text: "Confirme e acompanhe seus números no painel.",
                    },
                  ].map((s) => (
                    <div className="import-step" key={s.n}>
                      <span>{s.n}</span>
                      <div>
                        <strong>{s.title}</strong>
                        <p>{s.text}</p>
                      </div>
                    </div>
                  ))}
                  <div className="connection-note">
                    <LockKeyhole size={18} />
                    <strong>Nenhum banco conectado</strong>
                    <p>
                      Este MVP usa importação manual. Uma conexão Open Finance
                      dependerá de integração e autorização futuras.
                    </p>
                  </div>
                </aside>
                {pendingSheet && (
                  <section className="panel preview-panel">
                    <div className="panel-heading">
                      <div>
                        <h2>Quais são as colunas do seu arquivo?</h2>
                        <p>
                          {pendingSheet.name} · Indique os campos para o NEXO
                          ler os lançamentos.
                        </p>
                      </div>
                    </div>
                    <form className="column-mapping" onSubmit={mapColumns}>
                      <label>
                        Linha com os nomes das colunas
                        <select
                          aria-label="Linha de cabeçalho"
                          value={pendingSheet.header}
                          onChange={(e) =>
                            setPendingSheet({
                              ...pendingSheet,
                              header: Number(e.target.value),
                            })
                          }
                        >
                          {pendingSheet.rows.slice(0, 10).map((row, i) => (
                            <option key={i} value={i}>
                              Linha {i + 1}:{" "}
                              {row.map(String).join(" · ").slice(0, 120)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="form-grid" key={pendingSheet.header}>
                        {[
                          { name: "date", label: "Coluna de data" },
                          { name: "description", label: "Coluna de descrição" },
                          { name: "amount", label: "Coluna de valor" },
                          { name: "id", label: "Coluna de ID (opcional)" },
                        ].map((field) => (
                          <label key={field.name}>
                            {field.label}
                            <select
                              name={field.name}
                              defaultValue=""
                              required={field.name !== "id"}
                            >
                              <option value="">
                                {field.name === "id"
                                  ? "Sem ID"
                                  : "Selecione uma coluna"}
                              </option>
                              {Array.from(
                                {
                                  length:
                                    pendingSheet.rows[pendingSheet.header]
                                      .length,
                                },
                                (_, i) => (
                                  <option key={i} value={i}>
                                    Coluna {i + 1}:{" "}
                                    {String(
                                      pendingSheet.rows[pendingSheet.header][
                                        i
                                      ] ?? "(sem nome)",
                                    ).slice(0, 80)}
                                  </option>
                                ),
                              )}
                            </select>
                          </label>
                        ))}
                      </div>
                      <p className="muted">
                        Valores negativos são despesas e positivos são receitas.
                        As colunas Conta e Visibilidade do arquivo não alteram a
                        conta e a visibilidade escolhidas acima.
                      </p>
                      <Button type="submit">
                        <Search size={15} />
                        Gerar prévia dos lançamentos
                      </Button>
                    </form>
                  </section>
                )}
                {preview && duplicatePreview && (
                  <section className="panel preview-panel">
                    <div className="panel-heading">
                      <div>
                        <h2>Revise antes de importar</h2>
                        <p>
                          {preview.name} · {preview.rows.length} linhas ·{" "}
                          {duplicatePreview.duplicates} duplicatas ignoradas
                        </p>
                      </div>
                      <Button
                        disabled={busy || !duplicatePreview.fresh.length}
                        onClick={confirmImport}
                      >
                        <Check size={16} />
                        Confirmar {duplicatePreview.fresh.length} lançamentos
                      </Button>
                    </div>
                    <p className="preview-note">
                      O NEXO localiza a tabela automaticamente, mesmo após os
                      dados da conta. Saldo não é uma entrada ou despesa. A
                      prévia abaixo ainda não foi salva.
                    </p>
                    {preview.profile && (
                      <form
                        className="profile-save"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const name = String(
                              new FormData(e.currentTarget).get("profileName"),
                            ),
                            profile = {
                              id: importProfile || crypto.randomUUID(),
                              name,
                              account: account.trim(),
                              ...preview.profile!,
                            };
                          if (
                            await mutate(
                              { action: "importProfile", profile },
                              (s) => ({
                                ...s,
                                importProfiles: [
                                  ...(s.importProfiles ?? []).filter(
                                    (p) =>
                                      p.id !== profile.id && p.name !== name,
                                  ),
                                  profile,
                                ],
                              }),
                            )
                          )
                            setToast("Padrão salvo somente para seu acesso.");
                        }}
                      >
                        <label>
                          Salvar este padrão do banco
                          <input
                            name="profileName"
                            required
                            maxLength={80}
                            placeholder="Ex.: Extrato da minha conta"
                          />
                        </label>
                        <Button variant="outline" size="sm" disabled={busy}>
                          Salvar padrão
                        </Button>
                      </form>
                    )}
                    {previewTotals && (
                      <>
                        <div
                          className="import-summary"
                          aria-label="Resumo do arquivo"
                        >
                          <div>
                            <span>Entradas novas</span>
                            <strong>{money(previewTotals.income)}</strong>
                          </div>
                          <div>
                            <span>Saídas novas</span>
                            <strong>{money(previewTotals.expenses)}</strong>
                          </div>
                          <div>
                            <span>Variação dos novos movimentos</span>
                            <strong>{money(previewTotals.balance)}</strong>
                          </div>
                          <div>
                            <span>Novos lançamentos</span>
                            <strong>{duplicatePreview.fresh.length}</strong>
                          </div>
                        </div>
                        <p className="preview-note">
                          Resumo de todo o arquivo, após ignorar duplicatas.
                          Entradas e saídas incluem Pix e transferências; não
                          representam necessariamente renda e consumo. Revise as
                          categorias antes de confirmar.
                          {mode === "local"
                            ? " Você está no espaço local: os dados serão salvos apenas neste navegador."
                            : ""}
                        </p>
                      </>
                    )}
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Data</th>
                            <th>Descrição</th>
                            <th>Categoria</th>
                            <th className="align-right">Valor</th>
                            {preview.rows.some(
                              (t) => t.statementBalance !== undefined,
                            ) && (
                              <th className="align-right">Saldo informado</th>
                            )}
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {preview.rows.slice(0, 100).map((t) => (
                            <tr key={t.id}>
                              <td>{t.date}</td>
                              <td>{t.description}</td>
                              <td>
                                <select
                                  aria-label={`Categoria de ${t.description}`}
                                  value={t.category}
                                  onChange={(e) =>
                                    setPreview((p) =>
                                      p
                                        ? {
                                            ...p,
                                            rows: p.rows.map((r) =>
                                              r.id === t.id
                                                ? {
                                                    ...r,
                                                    category: e.target.value,
                                                  }
                                                : r,
                                            ),
                                          }
                                        : p,
                                    )
                                  }
                                >
                                  {orderedCategories(state.categories).map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {categoryLabel(c, state.categories)}
                                    </option>
                                  ))}
                                </select>
                                <small className="suggestion-label">
                                  {(() => {
                                    const suggestion = categorySuggestion(
                                      t.description,
                                      state,
                                    );
                                    return suggestion.category === t.category
                                      ? `${suggestion.confidence} · ${suggestion.reason}`
                                      : "Revisado manualmente";
                                  })()}
                                </small>
                              </td>
                              <td className="align-right amount">
                                {money(t.amount)}
                              </td>
                              {preview.rows.some(
                                (row) => row.statementBalance !== undefined,
                              ) && (
                                <td className="align-right muted">
                                  {t.statementBalance === undefined
                                    ? "—"
                                    : money(t.statementBalance)}
                                </td>
                              )}
                              <td>
                                <span
                                  className={
                                    duplicatePreview.fresh.some(
                                      (r) => r.id === t.id,
                                    )
                                      ? "positive"
                                      : "muted"
                                  }
                                >
                                  {duplicatePreview.fresh.some(
                                    (r) => r.id === t.id,
                                  )
                                    ? "Novo"
                                    : "Duplicata"}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {preview.rows.length > 100 && (
                      <p className="preview-note">
                        Exibindo as primeiras 100 linhas de{" "}
                        {preview.rows.length}. Todas as linhas válidas serão
                        processadas.
                      </p>
                    )}
                  </section>
                )}
              </div>
            )}
            {page === "budgets" && (
              <PersonalBudgetView
                key={month}
                state={state}
                month={month}
                save={(budget) =>
                  mutate({ action: "personalBudget", budget }, (s) => ({
                    ...s,
                    personalBudget: budget,
                  }))
                }
              />
            )}
            {page === "categories" && (
              <div className="category-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Suas categorias</h2>
                      <p>Uma organização que faz sentido para vocês</p>
                    </div>
                    <Tags size={19} />
                  </div>
                  <div className="category-list">
                    {orderedCategories(state.categories).map((c) => {
                      const Icon =
                        categoryIcons[c.id] ??
                        (c.parent ? categoryIcons[c.parent] : undefined) ??
                        Tags;
                      const count = state.transactions.filter(
                          (t) => t.category === c.id,
                        ).length,
                        hasChildren =
                          childrenOf(c.id, state.categories).length > 0;
                      return (
                        <div
                          key={c.id}
                          className={c.parent ? "subcategory" : undefined}
                        >
                          <span
                            className="transaction-icon"
                            style={{
                              color: c.color,
                              background: c.color + "15",
                            }}
                          >
                            <Icon size={18} />
                          </span>
                          <span className="category-name">
                            <strong>{c.name}</strong>
                            <small className="muted">
                              {count} {count === 1 ? "lançamento" : "lançamentos"}
                              {hasChildren &&
                                ` · ${childrenOf(c.id, state.categories).length} ${childrenOf(c.id, state.categories).length === 1 ? "subcategoria" : "subcategorias"}`}
                            </small>
                          </span>
                          {!hasChildren && c.id !== "income" && (
                            <select
                              className="category-parent"
                              aria-label={`Grupo de ${c.name}`}
                              value={c.parent ?? ""}
                              disabled={busy}
                              onChange={(e) =>
                                moveCategory(c.id, e.target.value || null)
                              }
                            >
                              <option value="">Categoria principal</option>
                              {state.categories
                                .filter(
                                  (p) =>
                                    p.id !== c.id &&
                                    !p.parent &&
                                    p.id !== "income",
                                )
                                .map((p) => (
                                  <option key={p.id} value={p.id}>
                                    Dentro de {p.name}
                                  </option>
                                ))}
                            </select>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Categorização automática</h2>
                      <p>Primeira regra correspondente, de cima para baixo</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => showModal("rule")}
                    >
                      <Plus size={14} />
                      Nova regra
                    </Button>
                  </div>
                  <div className="rules-list">
                    {state.rules.map((r) => (
                      <div key={r.id}>
                        <span className="rule-icon">
                          <Sparkles size={16} />
                        </span>
                        <div>
                          <small>Quando a descrição contém</small>
                          <strong>“{r.keyword}”</strong>
                        </div>
                        <ArrowRight size={16} />
                        <span className="category-pill">
                          {
                            state.categories.find((c) => c.id === r.category)
                              ?.name
                          }
                        </span>
                      </div>
                    ))}
                    {!state.rules.length && (
                      <p className="muted">Crie sua primeira regra.</p>
                    )}
                  </div>
                  <div className="inline-note">
                    <Info size={15} />
                    As regras se aplicam às próximas importações. Você pode
                    ajustar a categoria na prévia.
                  </div>
                </section>
              </div>
            )}
            {page === "reports" && (
              <div className="reports-page">
                <CategoryAverage
                  rows={ownerRows}
                  categories={state.categories}
                  month={month}
                  today={currentDate()}
                  onPick={pickCategory}
                />
                <YearPortrait
                  rows={ownerRows}
                  year={Number(month.slice(0, 4))}
                  today={currentDate()}
                  onPickMonth={(m) => {
                    setMonth(m);
                    go("overview");
                  }}
                />
                <TagReport
                  rows={ownerRows}
                  categories={state.categories}
                  today={currentDate()}
                  onOpen={openEdit}
                />
              </div>
            )}
            {page === "insights" && (
              <>
                <div className="insights-intro">
                  <span className="insight-orb">
                    <Sparkles size={28} />
                  </span>
                  <div>
                    <h2>Seus números têm algo a dizer.</h2>
                    <p>
                      Leituras simples dos seus dados para ajudar a planejar o
                      próximo mês.
                    </p>
                  </div>
                  <span className="subtle-chip">
                    Análise por regras · sem IA externa
                  </span>
                </div>
                <div className="insights-grid">
                  {insightCards.map((c) => (
                    <section
                      className={`panel full-insight ${c.color}`}
                      key={c.label}
                    >
                      <span className="insight-card-icon">
                        <c.icon size={23} />
                      </span>
                      <div className="eyebrow">{c.label}</div>
                      <h2>{c.title}</h2>
                      <p>{c.text}</p>
                      <Button
                        variant="outline"
                        onClick={() =>
                          go(c.color === "amber" ? "budgets" : "transactions")
                        }
                      >
                        {c.color === "amber"
                          ? "Revisar orçamento"
                          : "Explorar lançamentos"}
                        <ArrowRight size={14} />
                      </Button>
                    </section>
                  ))}
                </div>
                <div className="inline-note">
                  <Info size={16} />
                  As sugestões usam somente os lançamentos visíveis e não
                  consideram saldo bancário inicial, investimentos ou
                  compromissos futuros.
                </div>
              </>
            )}
            {page === "planning" && (
              <RecurringPage
                state={state}
                month={month}
                today={currentDate()}
                busy={busy}
                save={(planning) =>
                  mutate({ action: "planning", planning }, (s) => ({
                    ...s,
                    planning,
                  }))
                }
                removeBill={(id) =>
                  mutate({ action: "removeBill", id }, (s) => ({
                    ...s,
                    planning: s.planning && {
                      ...s.planning,
                      bills: s.planning.bills.filter((b) => b.id !== id),
                    },
                  }))
                }
                markPaid={markCalendarPaid}
                notify={setToast}
              />
            )}
            {page === "calendar" && (
              <CalendarTools
                state={state}
                month={month}
                today={currentDate()}
                privateMode={mode === "private"}
                save={(planning) =>
                  mutate({ action: "planning", planning }, (s) => ({
                    ...s,
                    planning,
                  }))
                }
                moveToSchedule={moveLaunchedToSchedule}
                savePersonal={(schedule) =>
                  mutate({ action: "personalSchedule", schedule }, (s) => ({
                    ...s,
                    personalSchedule: schedule,
                  }))
                }
                markPaid={markCalendarPaid}
              />
            )}
            {page === "workspace" && (
              <AdvancedTools
                state={state}
                month={month}
                today={today}
                privateMode={mode === "private"}
                mutate={mutate}
              />
            )}
            {page === "help" && <HelpCenter onNavigate={go} />}
            {page === "settings" && (
              <div className="settings-grid">
                <SecurityTools
                  state={state}
                  privateMode={mode === "private"}
                  restore={(backup) =>
                    mutate({ action: "backup", state: backup }, (current) => ({
                      ...current,
                      categories: [
                        ...current.categories,
                        ...backup.categories.filter(
                          (c) => !current.categories.some((e) => e.id === c.id),
                        ),
                      ],
                      rules: [
                        ...backup.rules,
                        ...current.rules.filter(
                          (r) => !backup.rules.some((i) => i.id === r.id),
                        ),
                      ],
                      budgets: { ...current.budgets, ...backup.budgets },
                      planning: backup.planning ?? current.planning,
                      transactions: [
                        ...current.transactions,
                        ...deduplicate(
                          backup.transactions,
                          current.transactions,
                        ).fresh,
                      ],
                    }))
                  }
                />
                <section className="panel settings-card">
                  <span className="settings-icon">
                    <Users size={24} />
                  </span>
                  <h2>Uma casa. Dois acessos.</h2>
                  <p>
                    Cada pessoa tem sua própria conta. Lançamentos pessoais são
                    visíveis apenas para quem os criou; os compartilhados
                    aparecem para os dois.
                  </p>
                  <div className="settings-row">
                    <span>Ambiente atual</span>
                    <strong>
                      {mode === "local" ? "Neste navegador" : "Conta privada"}
                    </strong>
                  </div>
                  <div className="settings-row">
                    <span>Participantes da casa</span>
                    <strong>Até 2 pessoas</strong>
                  </div>
                  <div className="settings-row">
                    <span>Cadastro público</span>
                    <strong>Desativado</strong>
                  </div>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      mode === "local" ? showModal("login") : logout()
                    }
                  >
                    {mode === "local" ? (
                      <LockKeyhole size={15} />
                    ) : (
                      <LogOut size={15} />
                    )}{" "}
                    {mode === "local"
                      ? "Acessar espaço privado"
                      : "Encerrar sessão"}
                  </Button>
                </section>
                <section className="panel settings-card">
                  <span className="settings-icon">
                    <ShieldCheck size={24} />
                  </span>
                  <h2>Clareza também na privacidade.</h2>
                  <p>
                    {mode === "local"
                      ? "Os dados importados no espaço local ficam somente neste navegador e não são sincronizados entre os dois acessos. Para sincronizar a casa, use o espaço privado."
                      : "Seus dados são armazenados no banco do servidor e protegidos por sessão e verificação de acesso."}
                  </p>
                  <div className="settings-row">
                    <span>Conexão com bancos</span>
                    <strong>Não configurada</strong>
                  </div>
                  <div className="settings-row">
                    <span>Open Finance</span>
                    <strong>Integração futura</strong>
                  </div>
                  <div className="settings-row">
                    <span>Exportação</span>
                    <strong>CSV disponível</strong>
                  </div>
                  {mode === "local" && (
                    <Button
                      variant="outline"
                      onClick={() => showModal("reset")}
                    >
                      <RotateCcw size={15} />
                      Limpar dados locais
                    </Button>
                  )}
                </section>
              </div>
            )}
          </div>
          <footer className="footer">
            <span>
              <span className="footer-logo">n↗</span> NEXO Finance
            </span>
            <MobileTools />
            <span>
              <ShieldCheck size={12} />
              {mode === "local"
                ? "Dados neste navegador · nenhum banco conectado"
                : "Espaço privado · nenhum banco conectado"}
            </span>
          </footer>
        </main>
      </div>
      <nav className="bottom-nav" aria-label="Atalhos">
        {bottomNav.map((n, i) => (
          <Fragment key={n.id}>
            {i === 2 && (
              <button
                className="bottom-nav-add"
                aria-label="Nova transação"
                onClick={() => showModal("transaction")}
              >
                <Plus size={24} />
              </button>
            )}
            <button
              className={cn("bottom-nav-item", page === n.id && "active")}
              aria-current={page === n.id ? "page" : undefined}
              onClick={() => go(n.id)}
            >
              <n.icon size={20} />
              <span>{n.label}</span>
            </button>
          </Fragment>
        ))}
      </nav>
      {mode === "private" && (
        <AppGuard
          userId={session?.user.id}
          onReturn={refreshState}
          onSignOut={async () => {
            await unsubscribeDevice().catch(() => undefined);
            await authClient.signOut();
          }}
        />
      )}
      {toast && (
        <div
          key={toast}
          role="status"
          className={cn("toast", toastTimed && "toast-timed")}
        >
          <CheckCircle2 size={18} />
          {toast}
          {undo && toast === "Lançamento excluído." && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={async () => {
                const tx = undo;
                if (
                  await mutate({ action: "restore", id: tx.id }, (s) => ({
                    ...s,
                    transactions: [...s.transactions, tx],
                  }))
                ) {
                  setUndo(null);
                  setToast("Exclusão desfeita.");
                }
              }}
            >
              Desfazer
            </Button>
          )}
          <button aria-label="Dispensar aviso" onClick={() => setToast("")}>
            <X size={15} />
          </button>
        </div>
      )}
      {modal && (
        <Dialog
          variant={
            modal === "alerts" ||
            modal === "edit" ||
            modal === "profile" ||
            modal === "household"
              ? "side"
              : undefined
          }
          title={
            modal === "command"
              ? "Busca rápida"
              : modal === "transaction"
                ? "Nova transação"
                : modal === "profile"
                  ? "Seu perfil"
                  : modal === "household"
                    ? houseName
                    : modal === "alerts"
                      ? "Avisos e vencimentos"
                      : modal === "edit"
                        ? "Editar lançamento"
                        : modal === "login"
                          ? "Bem-vindo ao seu espaço."
                          : modal === "category"
                            ? "Nova categoria"
                            : modal === "rule"
                              ? "Uma regra, menos trabalho."
                              : "Limpar dados locais"
          }
          onClose={() => {
            if (!busy) setModal(null);
          }}
        >
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
          {modal === "command" && (
            <div className="command-palette">
              <label>
                <Search size={17} />
                <input
                  autoFocus
                  value={paletteQuery}
                  onChange={(e) => setPaletteQuery(e.target.value)}
                  placeholder="Buscar páginas e ações"
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    const first = e.currentTarget
                      .closest(".command-palette")
                      ?.querySelector<HTMLButtonElement>(
                        ".command-results button",
                      );
                    first?.click();
                  }}
                />
              </label>
              <div className="command-results" role="listbox">
                {[
                  {
                    label: "Nova transação",
                    page: null,
                    action: "transaction",
                  },
                  {
                    label: "Visão geral",
                    page: "overview",
                    action: "navigate",
                  },
                  {
                    label: "Transações",
                    page: "transactions",
                    action: "navigate",
                  },
                  {
                    label: "Importar extrato",
                    page: "import",
                    action: "navigate",
                  },
                  { label: "Calendário", page: "calendar", action: "navigate" },
                  {
                    label: "Orçamento pessoal",
                    page: "budgets",
                    action: "navigate",
                  },
                  {
                    label: "Central NEXO",
                    page: "workspace",
                    action: "navigate",
                  },
                  {
                    label: "Ajuda e documentação",
                    page: "help",
                    action: "navigate",
                  },
                  {
                    label: "Avisos e vencimentos",
                    page: null,
                    action: "alerts",
                  },
                ]
                  .filter((item) =>
                    normalize(paletteQuery).length
                      ? normalize(item.label).includes(normalize(paletteQuery))
                      : true,
                  )
                  .map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      role="option"
                      onClick={() => {
                        setModal(
                          item.action === "transaction"
                            ? "transaction"
                            : item.action === "alerts"
                              ? "alerts"
                              : null,
                        );
                        if (item.action === "navigate" && item.page)
                          go(item.page);
                      }}
                    >
                      <span>{item.label}</span>
                      <ArrowRight size={15} />
                    </button>
                  ))}
              </div>
              <p className="command-shortcuts">
                <kbd>↑</kbd>
                <kbd>↓</kbd> navegar <kbd>Enter</kbd> abrir <kbd>Esc</kbd>{" "}
                fechar
              </p>
            </div>
          )}
          {modal === "transaction" && (
            <form
              key={entry.key}
              className="entry-form"
              onSubmit={addTransaction}
              onChange={trackDraft}
            >
              <label className="entry-amount">
                <span>Valor (R$)</span>
                <span className="entry-amount-field">
                  <em aria-hidden="true">R$</em>
                  <input
                    name="amount"
                    inputMode="decimal"
                    placeholder="0,00"
                    required
                    autoComplete="off"
                    autoFocus={!entry.amount}
                    defaultValue={
                      entry.amount
                        ? (entry.amount / 100).toFixed(2).replace(".", ",")
                        : undefined
                    }
                  />
                </span>
              </label>
              <EntryHelpers
                frequent={frequent}
                online={mode === "private"}
                receiptId={entry.receiptId}
                onPick={(f) =>
                  openEntry({
                    description: f.description,
                    amount: f.amount,
                    category: f.category,
                    owner: f.owner,
                    type: f.type,
                    receiptId: entry.receiptId,
                  })
                }
                onScan={(r) => {
                  const date =
                    r.date && r.date <= currentDate() ? r.date : undefined;
                  const description = r.store
                    ? r.store
                        .toLowerCase()
                        .replace(/(^|\s)\S/g, (c) => c.toUpperCase())
                    : undefined;
                  openEntry({
                    description,
                    amount: r.amount,
                    date,
                    category: description
                      ? classify(description, state.rules)
                      : undefined,
                    type: "expense",
                    receiptId: entry.receiptId,
                  });
                  setToast(
                    r.amount
                      ? "Nota lida. Confira os dados e salve."
                      : "Li o QR code, mas o site da Sefaz não mostrou o valor. Digite o valor e salve.",
                  );
                }}
                onReceipt={(id) => setEntry((e) => ({ ...e, receiptId: id }))}
                onError={setError}
              />
              <div className="form-grid">
                <label className="span-2">
                  Descrição
                  <input
                    name="description"
                    maxLength={200}
                    placeholder="Ex.: Mercado da semana"
                    required
                    defaultValue={entry.description}
                    onChange={(e) => {
                      // The rules suggest the category until one is picked by hand.
                      if (categoryTouched.current || !categoryField.current)
                        return;
                      const suggested = classify(e.target.value, state.rules);
                      if (state.categories.some((c) => c.id === suggested))
                        categoryField.current.value = suggested;
                    }}
                  />
                </label>
                <label>
                  Tipo
                  <select name="type" defaultValue={entry.type ?? "expense"}>
                    <option value="expense">Despesa</option>
                    <option value="income">Receita</option>
                    <option value="transfer_out">Transferência de saída</option>
                    <option value="transfer">
                      Transferência entre minhas contas
                    </option>
                    <option value="card_payment">Pagamento de fatura</option>
                  </select>
                </label>
                <label>
                  Data
                  <input
                    type="date"
                    name="date"
                    defaultValue={
                      entry.date ??
                      (month === currentMonth() ? currentDate() : `${month}-01`)
                    }
                    required
                  />
                </label>
                <label>
                  Categoria
                  <select
                    name="category"
                    required
                    ref={categoryField}
                    defaultValue={entry.category ?? "other"}
                    onChange={() => {
                      categoryTouched.current = true;
                    }}
                  >
                    {orderedCategories(state.categories).map((c) => (
                      <option value={c.id} key={c.id}>
                        {categoryLabel(c, state.categories)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Visibilidade
                  <select
                    name="owner"
                    defaultValue={
                      entry.owner ?? (owner === "me" ? "me" : "shared")
                    }
                  >
                    <option value="shared">Compartilhado</option>
                    <option value="me">Pessoal</option>
                  </select>
                </label>
                {payerField()}
              </div>
              {(draft.type === "expense" || draft.type === "income") &&
                !futureLaunch && (
                  <label className="entry-unpaid">
                    <input
                      type="checkbox"
                      role="switch"
                      name="unpaid"
                      checked={draft.unpaid}
                      onChange={() => {}}
                    />
                    <span className="cal-switch" aria-hidden="true" />
                    <span>
                      <strong>
                        {draft.type === "income"
                          ? "Ainda não recebi"
                          : "Ainda não paguei"}
                      </strong>
                      <small>
                        Vai para{" "}
                        {draft.type === "income" ? "A receber" : "A pagar"} no
                        Calendário e só entra no saldo quando você marcar.
                      </small>
                    </span>
                  </label>
                )}
              {futureLaunch && (
                <p className="future-launch-note" role="status">
                  <CalendarDays size={15} />
                  <span>
                    Data futura: vai para o <strong>Calendário</strong> como{" "}
                    {draft.type === "income"
                      ? "entrada prevista"
                      : "pagamento agendado"}
                    {draft.owner === "me" ? " pessoal" : " da casa"} e só entra
                    no saldo quando for marcado como{" "}
                    {draft.type === "income" ? "recebido" : "pago"}.
                  </span>
                </p>
              )}
              {extrasField()}
              <details className="entry-quick">
                <summary>Escrever em uma frase</summary>
                <div className="entry-quick-row">
                  <input
                    aria-label="Captura rápida"
                    value={quickText}
                    onChange={(e) => setQuickText(e.target.value)}
                    placeholder="Ex.: gastei 32,50 no mercado"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={async () => {
                      const capture = parseQuickCapture(
                        quickText,
                        currentDate(),
                        state.rules,
                      );
                      if (!capture) {
                        setError(
                          "Não encontrei valor e descrição. Ex.: gastei 32,50 no mercado.",
                        );
                        return;
                      }
                      const tx: Transaction = {
                        id: crypto.randomUUID(),
                        date: capture.date,
                        description: capture.description,
                        amount: capture.amount,
                        category: capture.category,
                        owner: draft.owner === "me" ? "me" : "shared",
                        account,
                      };
                      // A date ahead ("dia 20") is still to pay: it goes to the calendar.
                      if (capture.date > currentDate()) {
                        const plan = scheduleFutureEntry(
                          state,
                          {
                            description: tx.description,
                            amount: tx.amount,
                            date: tx.date,
                            category: tx.category,
                            account: tx.account,
                            owner: tx.owner === "me" ? "me" : "shared",
                          },
                          crypto.randomUUID(),
                        );
                        const scheduled =
                          plan.target === "household"
                            ? await mutate(
                                { action: "planning", planning: plan.planning },
                                (s) => ({ ...s, planning: plan.planning }),
                              )
                            : await mutate(
                                {
                                  action: "personalSchedule",
                                  schedule: plan.personalSchedule,
                                },
                                (s) => ({
                                  ...s,
                                  personalSchedule: plan.personalSchedule,
                                }),
                              );
                        if (scheduled) {
                          setQuickText("");
                          setModal(null);
                          setToast(
                            `${tx.amount > 0 ? "Entrada prevista" : "Pagamento agendado"} para ${tx.date.split("-").reverse().join("/")} no Calendário.`,
                          );
                        }
                        return;
                      }
                      if (
                        await mutate(
                          { action: "transactions", transactions: [tx] },
                          (s) => ({
                            ...s,
                            transactions: [tx, ...s.transactions],
                          }),
                        )
                      ) {
                        setQuickText("");
                        setModal(null);
                        setToast("Lançamento rápido registrado.");
                      }
                    }}
                  >
                    Registrar
                  </Button>
                </div>
              </details>
              <div className="entry-submit">
                <Button className="form-submit" disabled={busy}>
                  {futureLaunch
                    ? "Agendar no calendário"
                    : unpaidLaunch
                      ? draft.type === "income"
                        ? "Salvar em A receber"
                        : "Salvar em A pagar"
                      : "Salvar transação"}{" "}
                  <Check size={16} />
                </Button>
              </div>
            </form>
          )}
          {modal === "login" && (
            <>
              <p className="modal-description">
                Um lugar privado para você e seu cônjuge. Entre com um dos dois
                acessos configurados para a casa.
              </p>
              {session ? (
                <div className="session-card">
                  <ShieldCheck size={24} />
                  <p>
                    Sessão ativa como <strong>{session.user.email}</strong>.
                  </p>
                  <Button disabled={busy} onClick={enterPrivate}>
                    Entrar no espaço privado <ArrowRight size={15} />
                  </Button>
                </div>
              ) : (
                <form onSubmit={login}>
                  <label>
                    E-mail
                    <input
                      type="email"
                      name="email"
                      placeholder="seu@email.com"
                      autoComplete="email"
                      required
                    />
                  </label>
                  <label>
                    Senha
                    <input
                      type="password"
                      name="password"
                      minLength={12}
                      autoComplete="current-password"
                      required
                    />
                  </label>
                  <Button className="form-submit" disabled={busy}>
                    {busy ? (
                      <LoaderCircle size={16} className="spin" />
                    ) : (
                      <LockKeyhole size={16} />
                    )}
                    Entrar com segurança
                  </Button>
                </form>
              )}
              <div className="inline-note">
                <Info size={16} />
                Os acessos privados precisam ser criados na configuração local
                do projeto. Você já pode importar arquivos no espaço local.
              </div>
            </>
          )}
          {modal === "category" && (
            <form onSubmit={saveCategory}>
              <label>
                Nome da categoria
                <input
                  name="name"
                  maxLength={50}
                  required
                  placeholder="Ex.: Educação"
                />
              </label>
              <label>
                Fica dentro de
                <select name="parent" defaultValue="">
                  <option value="">Nenhuma: é uma categoria principal</option>
                  {state.categories
                    .filter((p) => !p.parent && p.id !== "income")
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>
              <p className="modal-description">
                Ex.: “Delivery” dentro de Alimentação. Nos gráficos, a
                subcategoria soma no grupo e pode ser vista em detalhe.
              </p>
              <label>
                Cor
                <input type="color" name="color" defaultValue="#22d3c5" />
              </label>
              <Button className="form-submit" disabled={busy}>
                Criar categoria <Plus size={16} />
              </Button>
            </form>
          )}
          {modal === "rule" && (
            <form onSubmit={saveRule}>
              <label>
                Se a descrição contém
                <input
                  name="keyword"
                  maxLength={80}
                  placeholder="Ex.: mercado"
                  required
                />
              </label>
              {categorySelect()}
              <p className="modal-description">
                A nova regra terá prioridade nas próximas importações.
                Maiúsculas e acentos não fazem diferença.
              </p>
              <Button className="form-submit" disabled={busy}>
                Criar regra <Sparkles size={16} />
              </Button>
            </form>
          )}
          {modal === "profile" && (
            <UserPanel
              mode={mode}
              name={mode === "local" ? "Você" : currentUser}
              email={mode === "private" ? email : undefined}
              image={mode === "private" ? avatar : null}
              slot={state.viewerSlot}
              onImage={setAvatar}
              onNavigate={(target) => {
                if (target === "alerts") setModal("alerts");
                else if (target === "household") setModal("household");
                else {
                  setModal(null);
                  go(target);
                }
              }}
              onLogin={() => showModal("login")}
              onLogout={async () => {
                setModal(null);
                await logout();
              }}
            >
              {mode === "private" && <DeviceSettings />}
            </UserPanel>
          )}
          {modal === "household" && (
            <HouseholdPanel
              mode={mode}
              household={household}
              onNavigate={(target) => {
                setModal(null);
                go(target);
              }}
              onLogin={() => showModal("login")}
              onMyName={(name) => {
                setCurrentUser(name);
                setState((s) => ({
                  ...s,
                  members: s.members?.map((m) =>
                    m.slot === s.viewerSlot ? { ...m, name } : m,
                  ),
                }));
              }}
            />
          )}
          {modal === "alerts" && (
            <AlertsCenter
              state={state}
              today={today}
              mode={mode}
              weekly={
                mode === "private"
                  ? {
                      on: Boolean(state.notificationSettings?.weeklySummary),
                      set: (on) => {
                        const settings = {
                          emailAlerts: false,
                          monthlySummary: false,
                          ...state.notificationSettings,
                          weeklySummary: on,
                        };
                        return mutate(
                          { action: "notificationSettings", settings },
                          (s) => ({ ...s, notificationSettings: settings }),
                        );
                      },
                    }
                  : undefined
              }
              onOpenPage={(target) => {
                setModal(null);
                go(target);
              }}
            />
          )}
          {modal === "edit" && editing && (
            <form onSubmit={saveEdit} onChange={trackDraft} key={editing.id}>
              {editing.reconciliationId && (
                <p className="modal-description">
                  Este lançamento faz parte de uma transferência conciliada: só
                  a descrição e a categoria podem mudar.
                </p>
              )}
              <div className="form-grid">
                <label>
                  Descrição
                  <input
                    name="description"
                    maxLength={200}
                    defaultValue={editing.description}
                    required
                  />
                </label>
                <label>
                  Valor (R$)
                  <input
                    name="amount"
                    inputMode="decimal"
                    defaultValue={(Math.abs(editing.amount) / 100)
                      .toFixed(2)
                      .replace(".", ",")}
                    disabled={Boolean(editing.reconciliationId)}
                    required
                  />
                </label>
                <label>
                  Tipo
                  <select
                    name="type"
                    defaultValue={typeOf(editing)}
                    disabled={Boolean(editing.reconciliationId)}
                  >
                    <option value="expense">Despesa</option>
                    <option value="income">Receita</option>
                    {editing.kind === "card_purchase" && (
                      <option value="card_purchase">Compra no cartão</option>
                    )}
                    <option value="transfer_out">Transferência de saída</option>
                    <option value="transfer">
                      Transferência entre minhas contas
                    </option>
                    <option value="card_payment">Pagamento de fatura</option>
                  </select>
                </label>
                <label>
                  Data
                  <input
                    type="date"
                    name="date"
                    defaultValue={editing.date}
                    disabled={Boolean(editing.reconciliationId)}
                    required
                  />
                </label>
                {categorySelect("category", editing.category)}
                <label>
                  Visibilidade
                  <select
                    name="owner"
                    defaultValue={editing.owner === "shared" ? "shared" : "me"}
                    disabled={Boolean(editing.reconciliationId)}
                  >
                    <option value="shared">Compartilhado</option>
                    <option value="me">Pessoal</option>
                  </select>
                </label>
                {payerField(editing.paidBy ?? null)}
              </div>
              {extrasField(editing)}
              <p className="muted edit-account">Conta: {editing.account}</p>
              <div className="edit-extras">
                {(editing.kind ?? "expense") === "expense" ||
                editing.kind === "income" ? (
                  <button
                    type="button"
                    onClick={() => {
                      const t = editing;
                      setEditing(null);
                      openEntry({
                        description: t.description,
                        amount: Math.abs(t.amount),
                        category: t.category,
                        owner: t.owner === "me" ? "me" : "shared",
                        type: t.amount > 0 ? "income" : "expense",
                      });
                    }}
                  >
                    <Repeat2 size={15} /> Lançar de novo hoje
                  </button>
                ) : null}
                {mode === "private" &&
                  (editing.receiptId ? (
                    <>
                      <a
                        href={`/api/receipts/${editing.receiptId}`}
                        target="_blank"
                        rel="noopener"
                      >
                        <Paperclip size={15} /> Ver comprovante
                      </a>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setReceipt(editing, null)}
                      >
                        <X size={15} /> Tirar comprovante
                      </button>
                    </>
                  ) : (
                    <ReceiptButton
                      onUploaded={(id) => setReceipt(editing, id)}
                      onError={setError}
                    />
                  ))}
              </div>
              <div className="edit-actions">
                <Button
                  type="button"
                  variant="outline"
                  className="danger-button"
                  disabled={busy}
                  onClick={async () => {
                    if (await deleteTransaction(editing)) {
                      setModal(null);
                      setEditing(null);
                    }
                  }}
                >
                  <Trash2 size={15} /> Excluir
                </Button>
                <Button disabled={busy}>
                  Salvar alterações <Check size={16} />
                </Button>
              </div>
            </form>
          )}
          {modal === "reset" && (
            <>
              <p className="modal-description">
                Isso remove os lançamentos e orçamentos deste navegador e volta
                às categorias básicas. Os dados e acessos do espaço privado são
                preservados.
              </p>
              <Button
                className="form-submit"
                onClick={() => {
                  setState(emptyState());
                  setMonth(currentMonth());
                  setPreview(null);
                  setPendingSheet(null);
                  setModal(null);
                  setToast(
                    "Dados locais removidos. Pronto para uma nova importação.",
                  );
                }}
              >
                Limpar e começar vazio <RotateCcw size={16} />
              </Button>
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}

/** Eases a number toward its new value so totals visibly "count" when the month or filter changes. */
function useCountUp(target: number, duration = 550) {
  const [shown, setShown] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const start = current.current;
    if (start === target) return;
    const instant = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const began = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = instant ? 1 : Math.min(1, (now - began) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      current.current = Math.round(start + (target - start) * eased);
      setShown(current.current);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return shown;
}

function Stat({
  label,
  value,
  format,
  hint,
  icon,
  accent = false,
  tone = "cyan",
  loading = false,
  trend,
}: {
  label: string;
  value: number;
  format: (value: number) => string;
  loading?: boolean;
  hint: string;
  icon: ReactNode;
  accent?: boolean;
  tone?: string;
  /** Running values drawn under the number (the month's balance by day). */
  trend?: number[];
}) {
  const shown = useCountUp(value);
  return (
    <section className={cn("panel stat-card", accent && "stat-accent")}>
      <div className="stat-top">
        <span>{label}</span>
        <span className={`stat-icon ${tone}`}>{icon}</span>
      </div>
      {loading ? (
        <span className="skeleton skeleton-value" aria-hidden="true" />
      ) : (
        <strong className="stat-value">{format(shown)}</strong>
      )}
      <span className="stat-hint">
        {accent ? (
          <span className="status-dot" />
        ) : (
          <span className={`stat-tiny-dot ${tone}`} />
        )}{" "}
        {hint}
      </span>
      {trend && <BalanceTrend points={trend} />}
    </section>
  );
}
