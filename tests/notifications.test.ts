import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { emptyState, type State } from "../lib/domain";
import { emptyPlanning } from "../lib/planning";
import { dueReminders } from "../lib/reminders";
import {
  calendarLink,
  dueNotifications,
  findPayItem,
  parseNotificationLink,
  payLink,
} from "../lib/notifications";
import type { PushMessage } from "../lib/push";

const today = "2026-12-10";
function household(): State {
  const s = emptyState();
  s.planning = {
    ...emptyPlanning(),
    bills: [
      {
        id: "b1",
        name: "Internet",
        amount: 12990,
        day: 10,
        paidMonths: [],
        type: "bill",
      },
    ],
    payments: [
      {
        id: "p1",
        name: "IPVA",
        amount: 152000,
        date: "2026-12-11",
        paid: false,
      },
    ],
    cards: [
      { id: "c1", name: "Nubank", closingDay: 1, dueDay: 11, limit: 500000 },
    ],
  };
  // Last month's card purchases make an invoice due on the 11th.
  s.transactions = [
    {
      id: "cp",
      date: "2026-11-20",
      description: "Loja",
      amount: -30000,
      category: "shopping",
      owner: "shared",
      account: "Nubank",
      kind: "card_purchase",
      cardId: "c1",
      statementMonth: "2026-11",
    },
  ];
  s.personalSchedule = {
    payments: [
      {
        id: "m1",
        name: "Presente",
        amount: 8000,
        date: "2026-12-10",
        paid: false,
      },
    ],
    inflows: [],
  };
  return s;
}

test("avisos: um por conta, com “Marcar como paga” só onde dá para marcar", () => {
  const messages = dueNotifications(dueReminders(household(), today), today);
  assert.deepEqual(
    messages.map((m) => m.title),
    [
      "Oika · Internet vence hoje",
      "Oika · Presente vence hoje",
      "Oika · Fatura Nubank vence amanhã",
      "Oika · IPVA vence amanhã",
    ],
  );
  const [bill, personal, card, payment] = messages;
  assert.match(bill.body, /^R\$\s129,90 · Conta recorrente · 10\/12$/);
  assert.equal(bill.tag, "nexo-due-2026-12-10-bill-b1");
  // Tapping the notification (or no buttons, as on the iPhone) opens the day in the calendar.
  assert.equal(bill.url, "/?private=1&calendario=2026-12-10");
  assert.deepEqual(bill.actions, [
    {
      action: "paid",
      title: "Marcar como paga",
      url: "/?private=1&pagar=bill&item=b1&dia=2026-12-10",
    },
  ]);
  // A personal item is in its owner's state only, and keeps that in the link.
  assert.match(personal.body, /Pagamento agendado pessoal/);
  assert.equal(
    personal.actions?.[0].url,
    "/?private=1&pagar=payment&item=m1&dia=2026-12-10&pessoal=1",
  );
  assert.equal(
    payment.actions?.[0].url,
    "/?private=1&pagar=payment&item=p1&dia=2026-12-11",
  );
  // Card invoices are settled by the bill payment: no button, only the calendar.
  assert.equal(card.actions, undefined);
  assert.equal(card.url, "/?private=1&calendario=2026-12-11");
  // The partner's state has no personal schedule of the viewer: nothing about it.
  const partner = household();
  delete partner.personalSchedule;
  assert.ok(
    !JSON.stringify(
      dueNotifications(dueReminders(partner, today), today),
    ).includes("Presente"),
  );
});

test("avisos: muitos vencimentos viram três avisos e um resumo", () => {
  const s = household();
  s.planning!.payments = Array.from({ length: 5 }, (_, i) => ({
    id: `x${i}`,
    name: `Conta ${i}`,
    amount: 1000,
    date: today,
    paid: false,
  }));
  const messages = dueNotifications(dueReminders(s, today), today);
  assert.equal(messages.length, 4);
  assert.ok(messages.slice(0, 3).every((m) => m.actions?.length === 1));
  assert.match(messages[3].title, /^Oika · e mais \d+ contas até amanhã$/);
  assert.equal(messages[3].actions, undefined);
  assert.equal(messages[3].url, "/?private=1&avisos=1");
  // In the local space (no account) links open the local app.
  assert.equal(
    dueNotifications(dueReminders(household(), today), today, false)[0].url,
    "/?calendario=2026-12-10",
  );
});

test("links dos avisos: ida e volta; endereços malformados são ignorados", () => {
  assert.deepEqual(parseNotificationLink(calendarLink("2026-12-10")), {
    type: "calendar",
    date: "2026-12-10",
  });
  const ref = {
    kind: "payment" as const,
    sourceId: "a b&c",
    date: "2026-12-11",
    personal: true,
  };
  assert.deepEqual(parseNotificationLink(payLink(ref).slice(1)), {
    type: "pay",
    ref,
  });
  assert.deepEqual(
    parseNotificationLink("?pagar=bill&item=b1&dia=2026-12-10&pessoal=1"),
    {
      type: "pay",
      ref: { kind: "bill", sourceId: "b1", date: "2026-12-10" },
    },
  );
  for (const bad of [
    "?calendario=2026-02-30",
    "?calendario=amanha",
    "?pagar=card&item=c1&dia=2026-12-11",
    "?pagar=bill&dia=2026-12-10",
    `?pagar=bill&item=${"x".repeat(101)}&dia=2026-12-10`,
    "?avisos=1",
    "",
  ])
    assert.equal(parseNotificationLink(bad), null, bad);
});

test("links dos avisos: encontram o item como a pessoa o vê agora", () => {
  const s = household();
  const bill = findPayItem(
    s,
    { kind: "bill", sourceId: "b1", date: "2026-12-10" },
    today,
  );
  assert.equal(bill?.status, "today");
  // A payment moved to another day is still found by its id.
  s.planning!.payments![0].date = "2026-12-20";
  assert.equal(
    findPayItem(
      s,
      { kind: "payment", sourceId: "p1", date: "2026-12-11" },
      today,
    )?.date,
    "2026-12-20",
  );
  // Personal items only in the owner's own schedule, never in the household one.
  assert.equal(
    findPayItem(s, { kind: "payment", sourceId: "m1", date: today }, today),
    null,
  );
  assert.equal(
    findPayItem(
      s,
      { kind: "payment", sourceId: "m1", date: today, personal: true },
      today,
    )?.name,
    "Presente",
  );
  delete s.personalSchedule;
  assert.equal(
    findPayItem(
      s,
      { kind: "payment", sourceId: "m1", date: today, personal: true },
      today,
    ),
    null,
  );
  s.planning!.bills[0].paidMonths = ["2026-12"];
  assert.equal(
    findPayItem(s, { kind: "bill", sourceId: "b1", date: "2026-12-10" }, today)
      ?.status,
    "paid",
  );
  assert.equal(
    findPayItem(
      s,
      { kind: "bill", sourceId: "gone", date: "2026-12-10" },
      today,
    ),
    null,
  );
});

/** Runs public/sw.js against a fake worker scope. */
function worker(openClient = false) {
  const listeners: Record<string, ((event: unknown) => void)[]> = {},
    shown: { title: string; options: Record<string, unknown> }[] = [],
    opened: string[] = [],
    navigated: string[] = [];
  const client = {
    url: "https://oika.test/",
    focus: async () => client,
    navigate: async (url: string) => {
      navigated.push(url);
      return client;
    },
  };
  const self = {
    location: { origin: "https://oika.test" },
    addEventListener: (type: string, fn: (event: unknown) => void) =>
      (listeners[type] ??= []).push(fn),
    registration: {
      showNotification: async (
        title: string,
        options: Record<string, unknown>,
      ) => {
        shown.push({ title, options: JSON.parse(JSON.stringify(options)) });
      },
    },
    clients: {
      matchAll: async () => (openClient ? [client] : []),
      openWindow: async (url: string) => {
        opened.push(url);
      },
      claim: async () => undefined,
    },
    skipWaiting: () => undefined,
  };
  vm.runInContext(
    readFileSync("public/sw.js", "utf8"),
    vm.createContext({ self, URL, caches: {} }),
  );
  const fire = async (type: string, event: Record<string, unknown>) => {
    let wait: unknown;
    for (const fn of listeners[type] ?? [])
      fn({ ...event, waitUntil: (p: unknown) => (wait = p) });
    await wait;
  };
  const push = (message: unknown) =>
    fire("push", { data: { json: () => message, text: () => "" } });
  const click = (action: string, data: unknown) =>
    fire("notificationclick", {
      action,
      notification: { data, close: () => undefined },
    });
  return { push, click, shown, opened, navigated };
}

test("service worker: mostra o botão e cada toque só abre o próprio link", async () => {
  const [message] = dueNotifications(dueReminders(household(), today), today);
  const sw = worker();
  await sw.push(message);
  const { title, options } = sw.shown[0];
  assert.equal(title, "Oika · Internet vence hoje");
  assert.deepEqual(options.actions, [
    { action: "paid", title: "Marcar como paga" },
  ]);
  assert.deepEqual(options.data, {
    url: "/?private=1&calendario=2026-12-10",
    actions: { paid: "/?private=1&pagar=bill&item=b1&dia=2026-12-10" },
  });
  // "Marcar como paga" opens the app on the confirmation; it does not call the API.
  await sw.click("paid", options.data);
  assert.deepEqual(sw.opened, [
    "https://oika.test/?private=1&pagar=bill&item=b1&dia=2026-12-10",
  ]);
  // Without buttons (iPhone), the tap opens the calendar on that day.
  await sw.click("", options.data);
  assert.equal(
    sw.opened[1],
    "https://oika.test/?private=1&calendario=2026-12-10",
  );
  // An app already open is focused and taken there.
  const open = worker(true);
  await open.click("paid", options.data);
  assert.deepEqual(open.navigated, [
    "https://oika.test/?private=1&pagar=bill&item=b1&dia=2026-12-10",
  ]);
  assert.deepEqual(open.opened, []);
});

test("service worker: links de outro endereço são descartados", async () => {
  const sw = worker();
  const message: PushMessage = {
    title: "Oika",
    body: "Teste",
    tag: "t",
    url: "https://evil.example/",
    actions: [
      {
        action: "paid",
        title: "Marcar como paga",
        url: "https://evil.example/pagar",
      },
      { action: "ok", title: "Ver", url: "/?avisos=1" },
    ],
  };
  await sw.push(message);
  assert.deepEqual(sw.shown[0].options.actions, [
    { action: "ok", title: "Ver" },
  ]);
  await sw.click("paid", sw.shown[0].options.data);
  await sw.click("", sw.shown[0].options.data);
  assert.deepEqual(sw.opened, []);
  // Older pushes without actions keep working.
  await sw.push({
    title: "Oika · 1 conta vence hoje",
    body: "Hoje: Luz",
    tag: "x",
    url: "/?private=1&avisos=1",
  });
  await sw.click("", sw.shown[1].options.data);
  assert.deepEqual(sw.opened, ["https://oika.test/?private=1&avisos=1"]);
});
