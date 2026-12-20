"use client";
import { useEffect, useState } from "react";
import {
  BellOff,
  BellRing,
  CalendarClock,
  CreditCard,
  PiggyBank,
  Repeat,
  ShieldCheck,
} from "@/components/icons";
import { Button } from "./ui/button";
import type { State } from "@/lib/domain";
import {
  budgetAlerts,
  financialAlerts,
  warrantyAlerts,
} from "@/lib/alerts";
import {
  dueLabel,
  dueReminders,
  upcomingDues,
  type DueItem,
} from "@/lib/reminders";
import { dueNotifications } from "@/lib/notifications";
import { brl } from "@/lib/money";

const DEVICE_KEY = "nexo-device-alerts";
const CHANGED = "nexo-alerts-changed";

// Hidden as "R$ •••" in discreet mode.
const money = (n: number) => brl(n || 0);
const shortDate = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
const kinds = {
  payment: { label: "Pagamento agendado", icon: CalendarClock },
  bill: { label: "Conta recorrente", icon: Repeat },
  card: { label: "Fatura do cartão", icon: CreditCard },
  // Never listed as a due item; here so every calendar kind has a label.
  inflow: { label: "Entrada prevista", icon: CalendarClock },
} as const;

const readFlag = () => {
  try {
    return localStorage.getItem(DEVICE_KEY) === "on";
  } catch {
    return false;
  }
};
const writeFlag = (on: boolean) => {
  try {
    localStorage.setItem(DEVICE_KEY, on ? "on" : "off");
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
};
const keyBytes = (base64: string) => {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
      .replace(/-/g, "+")
      .replace(/_/g, "/"),
    raw = atob(padded),
    bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
};
const pushSupported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;
/** iPhone/iPad only deliver web notifications to the app opened from the Home Screen. */
const needsHomeScreen = () =>
  /iP(hone|ad|od)/.test(navigator.userAgent) &&
  !window.matchMedia("(display-mode: standalone)").matches &&
  !(navigator as Navigator & { standalone?: boolean }).standalone;

/** Removes this device's push registration (used on logout and when turning notifications off). */
export async function unsubscribeDevice() {
  if (!pushSupported()) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await fetch("/api/push", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  }).catch(() => undefined);
  await subscription.unsubscribe().catch(() => undefined);
}

/**
 * While the app is open, shows a notification for each bill due today or
 * tomorrow, with "Marcar como paga" where the system has buttons. It reuses
 * the push tags, so a reminder the server already delivered this morning is
 * replaced instead of duplicated.
 */
export function useDueNotifications(
  state: State,
  today: string,
  privateMode = false,
) {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const changed = () => setVersion((v) => v + 1);
    window.addEventListener(CHANGED, changed);
    return () => window.removeEventListener(CHANGED, changed);
  }, []);
  useEffect(() => {
    if (
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      Notification.permission !== "granted" ||
      !readFlag()
    )
      return;
    const items = dueReminders(state, today);
    if (!items.length) return;
    const key = `nexo-due-sent-${today}-${state.viewerSlot ?? "local"}`;
    let sent: string[] = [];
    try {
      sent = JSON.parse(localStorage.getItem(key) || "[]");
    } catch {
      return;
    }
    if (items.every((i) => sent.includes(i.id))) return;
    const messages = dueNotifications(
      items.filter((i) => !sent.includes(i.id)),
      today,
      privateMode,
    );
    navigator.serviceWorker.ready
      .then((registration) =>
        Promise.all(
          messages.map((m) =>
            registration.showNotification(m.title, {
              body: m.body,
              tag: m.tag,
              icon: "/icons/icon-192.png",
              // Same shape the service worker gives pushed ones (see public/sw.js).
              data: {
                url: m.url,
                actions: Object.fromEntries(
                  (m.actions ?? []).map((a) => [a.action, a.url]),
                ),
              },
              actions: (m.actions ?? []).map(({ action, title }) => ({
                action,
                title,
              })),
            } as NotificationOptions),
          ),
        ),
      )
      .then(() => {
        try {
          localStorage.setItem(key, JSON.stringify(items.map((i) => i.id)));
        } catch {}
      })
      .catch(() => undefined);
  }, [state, today, version, privateMode]);
}

type DeviceStatus =
  | "checking"
  | "unsupported"
  | "home-screen"
  | "blocked"
  | "off"
  | "open-only"
  | "push";

function DeviceNotifications({
  mode,
  weekly,
}: {
  mode: "local" | "private";
  weekly?: WeeklyChoice;
}) {
  const [status, setStatus] = useState<DeviceStatus>("checking"),
    [server, setServer] = useState<{ enabled: boolean; publicKey: string }>(),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: DeviceStatus;
      if (!("Notification" in window) || !("serviceWorker" in navigator))
        next = needsHomeScreen() ? "home-screen" : "unsupported";
      else if (Notification.permission === "denied") next = "blocked";
      else {
        let info:
          | { enabled: boolean; publicKey: string; subscribed: boolean }
          | undefined;
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager
          ?.getSubscription()
          .catch(() => null);
        if (mode === "private")
          info = await fetch(
            `/api/push${subscription ? `?endpoint=${encodeURIComponent(subscription.endpoint)}` : ""}`,
          )
            .then((r) => (r.ok ? r.json() : undefined))
            .catch(() => undefined);
        if (!cancelled) setServer(info);
        const on = readFlag() && Notification.permission === "granted";
        next = !on ? "off" : info?.subscribed ? "push" : "open-only";
      }
      if (!cancelled) setStatus(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [mode]);

  async function enable() {
    setBusy(true);
    setNotice("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "blocked" : "off");
        setNotice("Permissão não concedida.");
        return;
      }
      writeFlag(true);
      if (mode === "private" && server?.enabled && pushSupported()) {
        const registration = await navigator.serviceWorker.ready;
        const subscription =
          (await registration.pushManager.getSubscription()) ??
          (await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: keyBytes(server.publicKey),
          }));
        const response = await fetch("/api/push", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ subscription: subscription.toJSON() }),
        });
        if (!response.ok) throw Error();
        setStatus("push");
        setNotice(
          "Pronto. Você será avisado no dia e um dia antes de cada vencimento.",
        );
      } else {
        setStatus("open-only");
        setNotice("Avisos ativados enquanto o app estiver aberto.");
      }
    } catch {
      setStatus(readFlag() ? "open-only" : "off");
      setNotice(
        "Não foi possível ativar as notificações com o app fechado. Os avisos continuam com o app aberto.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function disable() {
    setBusy(true);
    try {
      await unsubscribeDevice();
      writeFlag(false);
      setStatus("off");
      setNotice("Notificações desativadas neste aparelho.");
    } finally {
      setBusy(false);
    }
  }
  async function test() {
    setNotice("");
    if (status === "push") {
      const response = await fetch("/api/push", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ test: true }),
      }).catch(() => undefined);
      const result = await response?.json().catch(() => ({}));
      setNotice(
        response?.ok && result.sent
          ? "Teste enviado pelo servidor. Pode levar alguns segundos para aparecer."
          : (result?.error ??
              "O teste não chegou a este aparelho. Desative e ative as notificações de novo."),
      );
      return;
    }
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification("Oika · Teste de aviso", {
      body: "É assim que chegam os lembretes de vencimento.",
      tag: "nexo-test",
      icon: "/icons/icon-192.png",
    });
  }

  const on = status === "push" || status === "open-only";
  const text: Record<DeviceStatus, string> = {
    checking: "Verificando este aparelho…",
    unsupported: "Este navegador não permite notificações.",
    "home-screen":
      "No iPhone, toque em Compartilhar → Adicionar à Tela de Início e abra o Oika pelo ícone para ativar as notificações.",
    blocked:
      "As notificações estão bloqueadas nas configurações do navegador para este site.",
    off: "Desativadas neste aparelho.",
    "open-only":
      mode === "local"
        ? "Ativas enquanto o app estiver aberto. Entre na sua conta para receber também com o app fechado."
        : "Ativas enquanto o app estiver aberto.",
    push: "Ativas: aviso pela manhã no dia e um dia antes de cada vencimento, mesmo com o app fechado.",
  };
  return (
    <section className="alerts-device">
      <div className="alerts-device-head">
        <span className={on ? "alerts-device-icon on" : "alerts-device-icon"}>
          {on ? <BellRing size={18} /> : <BellOff size={18} />}
        </span>
        <div>
          <h3>Notificações neste aparelho</h3>
          <p>{text[status]}</p>
        </div>
      </div>
      {!["checking", "unsupported", "home-screen", "blocked"].includes(
        status,
      ) && (
        <div className="alerts-device-actions">
          {on ? (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={disable}
              >
                Desativar
              </Button>
              <Button variant="ghost" size="sm" onClick={test}>
                Enviar teste
              </Button>
            </>
          ) : (
            <Button size="sm" disabled={busy} onClick={enable}>
              Ativar notificações
            </Button>
          )}
        </div>
      )}
      {weekly && status === "push" && (
        <label className="alerts-weekly">
          <input
            type="checkbox"
            role="switch"
            checked={weekly.on}
            disabled={busy}
            onChange={async (e) => {
              const next = e.target.checked;
              setBusy(true);
              try {
                if (await weekly.set(next))
                  setNotice(
                    next
                      ? "Combinado: todo domingo de manhã chega o resumo da semana."
                      : "Resumo da semana desligado.",
                  );
              } finally {
                setBusy(false);
              }
            }}
          />
          <span className="cal-switch" aria-hidden="true" />
          <span>
            <strong>Resumo da semana aos domingos</strong>
            <small>
              Quanto entrou, saiu e sobrou nos últimos 7 dias e o que vence na
              próxima semana.
            </small>
          </span>
        </label>
      )}
      {notice && (
        <p className="alerts-notice" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}

type WeeklyChoice = { on: boolean; set: (on: boolean) => Promise<boolean> };

function DueCard({ item, onOpen }: { item: DueItem; onOpen: () => void }) {
  const kind = kinds[item.kind];
  return (
    <li>
      <button
        type="button"
        className={`due-card ${item.daysLeft < 0 ? "overdue" : item.daysLeft <= 1 ? "soon" : ""}`}
        onClick={onOpen}
      >
        <span className={`due-icon ${item.kind}`}>
          <kind.icon size={17} />
        </span>
        <span className="due-main">
          <strong>{item.name}</strong>
          <small>
            {kind.label} · {shortDate(item.date)}
          </small>
        </span>
        <span className="due-side">
          <strong>{money(item.amount)}</strong>
          <em>{dueLabel(item.daysLeft)}</em>
        </span>
      </button>
    </li>
  );
}

export default function AlertsCenter({
  state,
  today,
  mode,
  onOpenPage,
  weekly,
}: {
  state: State;
  today: string;
  mode: "local" | "private";
  /** The Sunday summary push (signed in only). */
  weekly?: WeeklyChoice;
  onOpenPage: (
    page: "calendar" | "budgets" | "transactions" | "purchases",
  ) => void;
}) {
  const dues = upcomingDues(state, today),
    budget = budgetAlerts(state, today),
    warranties = warrantyAlerts(state, today),
    unusual = financialAlerts(state, today).filter((a) => a.page === "transactions"),
    groups = [
      {
        id: "overdue",
        title: "Vencidos",
        items: dues.filter((d) => d.daysLeft < 0),
      },
      {
        id: "today",
        title: "Hoje",
        items: dues.filter((d) => d.daysLeft === 0),
      },
      {
        id: "tomorrow",
        title: "Amanhã",
        items: dues.filter((d) => d.daysLeft === 1),
      },
      {
        id: "week",
        title: "Próximos 7 dias",
        items: dues.filter((d) => d.daysLeft > 1),
      },
    ].filter((g) => g.items.length);
  return (
    <div className="alerts-center">
      {groups.length ? (
        groups.map((g) => (
          <section key={g.id} className={`alerts-group ${g.id}`}>
            <h3>
              {g.title} <span>{g.items.length}</span>
            </h3>
            <ul>
              {g.items.map((item) => (
                <DueCard
                  key={item.id}
                  item={item}
                  onOpen={() => onOpenPage("calendar")}
                />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <p className="alerts-empty">
          Nenhum vencimento nos próximos 7 dias. Marque pagamentos no Calendário
          para ser lembrado.
        </p>
      )}
      {budget.length > 0 && (
        <section className="alerts-group budget">
          <h3>Orçamento pessoal</h3>
          <ul>
            {budget.map((alert) => (
              <li key={alert.id}>
                <button
                  type="button"
                  className="due-card"
                  onClick={() => onOpenPage("budgets")}
                >
                  <span className="due-icon budget">
                    <PiggyBank size={17} />
                  </span>
                  <span className="due-main">
                    <strong>{alert.text}</strong>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {unusual.length > 0 && (
        <section className="alerts-group unusual">
          <h3>Gastos fora do padrão</h3>
          <ul>
            {unusual.map((alert) => (
              <li key={alert.id}>
                <button
                  type="button"
                  className="due-card"
                  onClick={() => onOpenPage("transactions")}
                >
                  <span className="due-icon budget">
                    <PiggyBank size={17} />
                  </span>
                  <span className="due-main">
                    <strong>{alert.text}</strong>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {warranties.length > 0 && (
        <section className="alerts-group warranty">
          <h3>Garantias</h3>
          <ul>
            {warranties.map((alert) => (
              <li key={alert.id}>
                <button
                  type="button"
                  className="due-card"
                  onClick={() => onOpenPage("purchases")}
                >
                  <span className="due-icon budget">
                    <ShieldCheck size={17} />
                  </span>
                  <span className="due-main">
                    <strong>{alert.text}</strong>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <DeviceNotifications mode={mode} weekly={weekly} />
    </div>
  );
}
