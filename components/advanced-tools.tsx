"use client";
import { useEffect, useState, type FormEvent } from "react";
import MailSetup from "./mail-setup";
import { Button } from "./ui/button";
import type { State, Transaction } from "@/lib/domain";
import {
  recurringBreakdown,
  closingReport,
  forecast,
  monthComparison,
  transferCandidates,
  duplicateCandidates,
  annualReport,
} from "@/lib/analysis";
import { goalProjection } from "@/lib/planning";
import ReceiptCapture from "./receipt-capture";
import { emptyPlanning } from "@/lib/planning";
import { parseAmount } from "@/lib/import";
import { brl } from "@/lib/money";
import { palette } from "@/lib/palette";
import { resultText } from "@/lib/glossary";
import SummaryLine from "./summary-line";
import { Stat, StatStrip } from "./stat";
// Hidden as "R$ •••" in discreet mode.
const money = (n: number) => brl(n || 0);
const monthNames = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "2026-11" → "nov/2026". */
const monthShort = (month: string) =>
  `${monthNames[Number(month.slice(5, 7)) - 1] ?? month.slice(5, 7)}/${month.slice(0, 4)}`;
const reais = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = (value: number) =>
  new Date(value).toLocaleString("pt-BR", { timeZone: "America/Cuiaba" });
// [id, label, shorter label for phones (the full one stays the accessible name)]
const sections: [string, string, string?][] = [
  ["analysis", "Comparar e prever", "Comparar"],
  ["reconcile", "Conciliação"],
  ["receipt", "Comprovantes"],
  ["history", "Histórico"],
  ["backups", "Backups"],
  ["services", "Integrações"],
];
type EventRow = {
  id: string;
  action: string;
  date: number;
  actor: string;
  description: string;
  type: string;
};
type Snapshot = { id: string; date: number; kind: string };
type Mutate = (
  action: Record<string, unknown>,
  update: (state: State) => State,
) => Promise<boolean>;
/** Printed pages use the light palette: ink on paper. */
const ink = { text: palette.light.text, muted: palette.light["text-2"], rule: palette.light.border };

export default function AdvancedTools({
  state,
  month,
  today,
  privateMode,
  mutate,
}: {
  state: State;
  month: string;
  today: string;
  privateMode: boolean;
  mutate: Mutate;
}) {
  const [tab, setTab] = useState("analysis"),
    [events, setEvents] = useState<EventRow[]>([]),
    [snapshots, setSnapshots] = useState<Snapshot[]>([]),
    [services, setServices] = useState<{
      email: boolean;
      backups: boolean;
    } | null>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [pending, setPending] = useState<{ id: string; state: State } | null>(null),
    [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!privateMode) return;
    const abort = new AbortController();
    async function load() {
      try {
        const target =
          tab === "history"
            ? "/api/history"
            : tab === "backups"
              ? "/api/snapshots"
              : tab === "services"
                ? "/api/integrations"
                : null;
        if (!target) return;
        const response = await fetch(target, {
            signal: abort.signal,
            cache: "no-store",
          }),
          data = await response.json();
        if (!response.ok)
          throw Error(data.error ?? "Não foi possível carregar.");
        if (tab === "history") setEvents(data.events);
        if (tab === "backups") {
          setSnapshots(data.snapshots);
          setServices((s) => ({
            email: s?.email ?? false,
            backups: data.configured,
          }));
        }
        if (tab === "services") setServices(data);
      } catch (e) {
        if (!abort.signal.aborted)
          setMessage(e instanceof Error ? e.message : "Erro ao carregar.");
      }
    }
    void load();
    return () => abort.abort();
  }, [privateMode, tab, state, refresh]);
  const recurring = recurringBreakdown(state, month);
  const comparison = monthComparison(state, month),
    report = closingReport(state, month),
    planning = state.planning ?? emptyPlanning(),
    projection = forecast(state, month, planning.expectedIncome ?? 0),
    pairs = transferCandidates(state.transactions),
    duplicates = duplicateCandidates(state.transactions);
  async function change(
    action: Record<string, unknown>,
    update: (state: State) => State,
  ) {
    setBusy(true);
    setMessage("");
    try {
      if (await mutate(action, update)) {
        setMessage("Alteração salva.");
        return true;
      }
      return false;
    } finally {
      setBusy(false);
    }
  }
  function downloadReport() {
    const lines = [
      `Oika · Fechamento ${month}`,
      "Valores baseados apenas nos lançamentos visíveis.",
      `Entrou: ${money(report.current.income)}`,
      `Saiu: ${money(report.current.expenses)}`,
      resultText(report.current.balance).replace(" ", ": "),
      `No mês anterior (${report.previous}): ${report.before.balance < 0 ? "faltou" : "sobrou"} ${money(Math.abs(report.before.balance))}`,
      "",
      ...report.categories.map(
        (c) =>
          `${c.name}: ${money(c.current)} · variação ${money(c.difference)}`,
      ),
      "",
      `Lançamentos para revisar: ${report.unclassified}`,
      `Parcelas futuras registradas: ${money(report.upcomingInstallments)}`,
      ...report.goals.map(
        (g) =>
          `Meta ${g.name}: ${g.progress}% · ${money(g.saved)} de ${money(g.target)}`,
      ),
    ];
    const url = URL.createObjectURL(
        new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }),
      ),
      link = document.createElement("a");
    link.href = url;
    link.download = `oika-fechamento-${month}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function printReport() {
    const printable = window.open("", "_blank", "noopener,noreferrer");
    if (!printable) {
      setMessage("Permita pop-ups para gerar o PDF.");
      return;
    }
    printable.document.write(`<!doctype html><html lang="pt-BR"><head>
      <meta charset="utf-8"><title>Oika - Fechamento ${month}</title>
      <style>
        body{font-family:Arial,sans-serif;color:${ink.text};padding:32px}h1{margin-bottom:4px}
        .muted{color:${ink.muted}}.stats{display:flex;gap:16px;margin:24px 0}
        .stat{border:1px solid ${ink.rule};border-radius:10px;padding:16px;min-width:160px}
        table{width:100%;border-collapse:collapse}th,td{text-align:left;border-bottom:1px solid ${ink.rule};padding:10px}
        @media print{body{padding:0}.stat{break-inside:avoid}}
      </style></head><body>
      <h1>Fechamento Oika · ${month}</h1>
      <p class="muted">Valores baseados somente nos lançamentos visíveis.</p>
      <div class="stats">
        <div class="stat"><strong>Entrou</strong><br>${money(report.current.income)}</div>
        <div class="stat"><strong>Saiu</strong><br>${money(report.current.expenses)}</div>
        <div class="stat"><strong>Sobrou</strong><br>${money(report.current.balance)}</div>
      </div>
      <table><thead><tr><th>Categoria</th><th>Mês anterior</th><th>Atual</th><th>Variação</th></tr></thead>
      <tbody>${report.categories
        .map(
          (c) =>
            `<tr><td>${c.name}</td><td>${money(c.previous)}</td><td>${money(c.current)}</td><td>${money(c.difference)}</td></tr>`,
        )
        .join("")}</tbody></table>
      <p><strong>Movimentos sem categoria:</strong> ${report.unclassified}</p>
      </body></html>`);
    printable.document.close();
    printable.focus();
    setTimeout(() => printable.print(), 300);
  }
  function printAnnualReport() {
    const year = Number(month.slice(0, 4));
    const annual = annualReport(state, year);
    const printable = window.open("", "_blank", "noopener,noreferrer");
    if (!printable) {
      setMessage("Permita pop-ups para gerar o PDF.");
      return;
    }
    printable.document.write(`<!doctype html><html lang="pt-BR"><head>
      <meta charset="utf-8"><title>Oika - Relatório ${year}</title>
      <style>
        body{font-family:Arial,sans-serif;color:${ink.text};padding:32px}table{width:100%;border-collapse:collapse}
        th,td{text-align:left;border-bottom:1px solid ${ink.rule};padding:8px}
        .stats{display:flex;gap:16px;margin:20px 0}.stat{border:1px solid ${ink.rule};border-radius:10px;padding:14px}
        @media print{body{padding:0}.stat{break-inside:avoid}}
      </style></head><body>
      <h1>Relatório anual Oika · ${year}</h1>
      <p>Somente lançamentos visíveis ao usuário atual.</p>
      <div class="stats">
        <div class="stat"><strong>Entrou</strong><br>${money(annual.income)}</div>
        <div class="stat"><strong>Saiu</strong><br>${money(annual.expenses)}</div>
        <div class="stat"><strong>Sobrou</strong><br>${money(annual.balance)}</div>
      </div>
      <table><thead><tr><th>Mês</th><th>Entrou</th><th>Saiu</th><th>Sobrou</th></tr></thead>
      <tbody>${annual.monthly
        .map(
          (m) =>
            `<tr><td>${m.month}</td><td>${money(m.income)}</td><td>${money(m.expenses)}</td><td>${money(m.balance)}</td></tr>`,
        )
        .join("")}</tbody></table>
      <h2>Saiu por categoria</h2>
      <table><thead><tr><th>Categoria</th><th>Total</th></tr></thead>
      <tbody>${annual.categories
        .map(
          (category) =>
            `<tr><td>${category.name}</td><td>${money(category.amount)}</td></tr>`,
        )
        .join("")}</tbody></table>
      </body></html>`);
    printable.document.close();
    printable.focus();
    setTimeout(() => printable.print(), 300);
  }
  return (
    <div className="advanced-tools">
      <nav className="advanced-tabs" aria-label="Ferramentas da central">
        {sections.map(([id, label, short]) => (
          <button
            key={id}
            aria-pressed={tab === id}
            onClick={() => {
              setTab(id);
              setMessage("");
              setPending(null);
            }}
          >
            {short ? (
              <>
                <span className="label-long">{label}</span>
                <span className="label-short" aria-hidden="true">
                  {short}
                </span>
              </>
            ) : (
              label
            )}
          </button>
        ))}
      </nav>
      <p className="muted">
        {monthShort(month)} · somente os dados que seu acesso pode ver.
      </p>
      {message && (
        <p role="status" className="inline-note">
          {message}
        </p>
      )}
      {tab === "analysis" && (
        <>
          <section className="panel settings-card">
            <div className="panel-heading">
              <div>
                <h2>Fechamento mensal</h2>
                <p>Resumo calculado automaticamente quando os dados mudam.</p>
              </div>
              <div className="heading-actions">
                <Button variant="outline" onClick={downloadReport}>
                  Baixar fechamento
                </Button>
                <Button variant="outline" onClick={printReport}>
                  Gerar PDF
                </Button>
              </div>
            </div>
            <SummaryLine
              totals={comparison.current}
              extra={
                comparison.current.expenses === comparison.before.expenses
                  ? `Saiu o mesmo que em ${monthShort(comparison.previous)}`
                  : `Saiu ${money(Math.abs(comparison.current.expenses - comparison.before.expenses))} ${comparison.current.expenses > comparison.before.expenses ? "a mais" : "a menos"} que em ${monthShort(comparison.previous)}`
              }
            />
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Categoria</th>
                    <th>{monthShort(comparison.previous)}</th>
                    <th>{monthShort(month)}</th>
                    <th>Variação</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.categories.map((c) => (
                    <tr key={c.id}>
                      <td>{c.name}</td>
                      <td>{money(c.previous)}</td>
                      <td>{money(c.current)}</td>
                      <td>
                        {money(c.difference)} ·{" "}
                        {c.percent === null
                          ? "sem base anterior"
                          : `${c.percent}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <StatStrip as="div" label="Recorrentes e demais despesas" className="advanced-stats">
              <Stat
                as="article"
                label="Descrições recorrentes observadas"
                value={money(recurring.total)}
                meta="Presentes em três meses ou mais"
              />
              <Stat
                as="article"
                label="Demais despesas do mês"
                value={money(recurring.occasional)}
                meta="Inclui compras parceladas"
              />
            </StatStrip>
            {recurring.items.length > 0 && (
              <div className="table-scroll">
                <table className="recurring-observed">
                  <thead>
                    <tr>
                      <th>Descrição que se repete</th>
                      <th>Valor no mês</th>
                      <th>Meses</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recurring.items.map((item) => (
                      <tr key={item.description}>
                        <td>{item.description}</td>
                        <td>{money(item.amount)}</td>
                        <td>
                          <span className="months-pill">{item.months} meses</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!comparison.categories.length && (
              <p className="muted">
                Importe movimentos para comparar os meses.
              </p>
            )}
            <p className="report-note">
              {report.unclassified === 1
                ? "1 lançamento em Outros para revisar"
                : `${report.unclassified} lançamentos em Outros para revisar`}{" "}
              · {money(report.upcomingInstallments)} em parcelas futuras
              registradas.
            </p>
            {report.goals.length > 0 && (
              <ul className="report-goals">
                {report.goals.map((g) => (
                  <li key={g.id}>
                    <span>
                      <strong>{g.name}</strong>
                      <small>{money(g.saved)} reservados</small>
                    </span>
                    <span className="report-goal-bar" aria-hidden="true">
                      <i style={{ width: `${Math.min(100, g.progress)}%` }} />
                    </span>
                    <b>{g.progress}%</b>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="panel settings-card">
            <div className="panel-heading">
              <div>
                <h2>Relatório anual</h2>
                <p>Resumo dos últimos 12 meses do ano selecionado.</p>
              </div>
              <Button variant="outline" onClick={printAnnualReport}>
                Gerar relatório anual
              </Button>
            </div>
            {planning.goals.length > 0 && (
              <ul className="report-plan">
                {planning.goals.map((goal) => {
                  const projection = goalProjection(goal, today);
                  return (
                    <li key={goal.id}>
                      <strong>{goal.name}</strong>
                      <span>
                        Faltam {money(projection.remaining)} · guardar{" "}
                        <b>{money(projection.monthly)}</b> por mês durante{" "}
                        {projection.months}{" "}
                        {projection.months === 1 ? "mês" : "meses"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {!planning.goals.length && (
              <p className="muted">
                Cadastre metas no planejamento para calcular aportes mensais.
              </p>
            )}
          </section>
          <section className="panel settings-card">
            <div className="panel-heading">
              <div>
                <h2>Previsão de compromissos</h2>
                <p>
                  O que deve entrar menos o que já saiu e as contas
                  recorrentes em aberto. É um cenário, não o saldo do banco.
                </p>
              </div>
            </div>
            <form
              className="forecast-form"
              onSubmit={async (e: FormEvent<HTMLFormElement>) => {
                e.preventDefault();
                try {
                  const expectedIncome = parseAmount(
                    new FormData(e.currentTarget).get("income"),
                  );
                  if (expectedIncome < 0)
                    throw Error("Informe um valor positivo.");
                  await change(
                    {
                      action: "planning",
                      planning: { ...planning, expectedIncome },
                    },
                    (s) => ({
                      ...s,
                      planning: { ...planning, expectedIncome },
                    }),
                  );
                } catch {
                  setMessage("Revise a receita prevista.");
                }
              }}
            >
              <label>
                Receita mensal prevista (R$)
                <input
                  key={planning.expectedIncome}
                  name="income"
                  defaultValue={reais(planning.expectedIncome ?? 0)}
                  inputMode="decimal"
                  required
                />
              </label>
              <Button disabled={busy} variant="outline">
                Atualizar cenário
              </Button>
            </form>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Mês</th>
                    <th>Despesas registradas</th>
                    <th>Recorrências pendentes</th>
                    <th>Resultado projetado</th>
                  </tr>
                </thead>
                <tbody>
                  {projection.map((p) => (
                    <tr key={p.month}>
                      <td>{monthShort(p.month)}</td>
                      <td>{money(p.registered)}</td>
                      <td>{money(p.recurring)}</td>
                      <td className={p.projected < 0 ? "negative" : "positive"}>
                        {money(p.projected)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted">
              A receita prevista é um total mensal: se já houver receita
              registrada, usa o maior valor entre ambas. Marque contas pagas ou
              vincule lançamentos às recorrências para evitar contagem dupla.
            </p>
          </section>
        </>
      )}
      {tab === "receipt" && (
        <ReceiptCapture
          state={state}
          today={today}
          mutate={mutate}
        />
      )}
      {tab === "reconcile" && (
        <>
          <section className="panel settings-card">
            <h2>Transferências sugeridas</h2>
            <p>
              Mesmo valor, sinais opostos, contas diferentes, mesma visibilidade
              e até três dias de diferença. Confira as duas pontas antes de
              confirmar.
            </p>
            {pairs.slice(0, 50).map((pair) => (
              <article key={pair.outgoing.id} className="reconciliation-row">
                <div>
                  <strong>
                    {pair.outgoing.account} → {pair.incoming.account}
                  </strong>
                  <p>
                    {money(-pair.outgoing.amount)} · {pair.outgoing.date} /{" "}
                    {pair.incoming.date}
                  </p>
                  <small>
                    {pair.outgoing.description} → {pair.incoming.description} ·
                    Confiança: {pair.confidence}
                  </small>
                </div>
                <Button
                  disabled={busy}
                  variant="outline"
                  onClick={() =>
                    change(
                      {
                        action: "reconcile",
                        outgoing: pair.outgoing.id,
                        incoming: pair.incoming.id,
                      },
                      (s) => {
                        const reconciliationId = crypto.randomUUID();
                        return {
                          ...s,
                          transactions: s.transactions.map((t) =>
                            [pair.outgoing.id, pair.incoming.id].includes(t.id)
                              ? { ...t, kind: "transfer", reconciliationId }
                              : t,
                          ),
                        };
                      },
                    )
                  }
                >
                  Confirmar transferência
                </Button>
              </article>
            ))}
            {!pairs.length && (
              <p className="muted">
                Nenhum par inequívoco disponível. Movimentos ambíguos continuam
                para revisão manual nas transações.
              </p>
            )}
          </section>
          <section className="panel settings-card">
            <h2>Possíveis duplicidades</h2>
            <p>
              Lançamentos iguais na mesma conta e visibilidade, com até dois dias
              de diferença.
            </p>
            {duplicates.slice(0, 50).map(({ first, second, dateGap }) => (
              <article key={`${first.id}-${second.id}`} className="reconciliation-row">
                <div>
                  <strong>{first.description}</strong>
                  <p>
                    {money(Math.abs(first.amount))} · {first.date} / {second.date}
                  </p>
                  <small>
                    Diferença de {dateGap === 1 ? "1 dia" : `${dateGap} dias`} ·
                    compare antes de excluir
                  </small>
                </div>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    change(
                      { action: "delete", id: second.id },
                      (s) => ({
                        ...s,
                        transactions: s.transactions.filter(
                          (t) => t.id !== second.id,
                        ),
                      }),
                    )
                  }
                >
                  Excluir duplicado
                </Button>
              </article>
            ))}
            {!duplicates.length && (
              <p className="muted">
                Nenhuma duplicidade provável foi encontrada.
              </p>
            )}
          </section>
          <section className="panel settings-card">
            <h2>Vincular pagamento de fatura</h2>
            <p>
              Associe uma saída já importada a um cartão e ciclo. Isso atualiza
              o lançamento existente e o retira das despesas; não cria outro
              pagamento.
            </p>
            <form
              className="tool-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  id = String(f.get("transaction")),
                  cardId = String(f.get("card")),
                  cycle = String(f.get("cycle"));
                await change(
                  { action: "matchInvoice", id, cardId, month: cycle },
                  (s) => ({
                    ...s,
                    transactions: s.transactions.map((t) =>
                      t.id === id
                        ? {
                            ...t,
                            kind: "card_payment",
                            cardId,
                            statementMonth: cycle,
                          }
                        : t,
                    ),
                  }),
                );
              }}
            >
              <label>
                Lançamento
                <select required name="transaction">
                  {state.transactions
                    .filter(
                      (t) =>
                        t.amount < 0 &&
                        t.kind !== "card_purchase" &&
                        t.kind !== "transfer",
                    )
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.date} · {t.description} · {money(-t.amount)}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Cartão
                <select required name="card">
                  {planning.cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Ciclo
                <input
                  type="month"
                  name="cycle"
                  defaultValue={month}
                  required
                />
              </label>
              <Button
                disabled={
                  busy ||
                  !planning.cards.length ||
                  !state.transactions.some(
                    (t) =>
                      t.amount < 0 &&
                      t.kind !== "card_purchase" &&
                      t.kind !== "transfer",
                  )
                }
                variant="outline"
              >
                Vincular pagamento
              </Button>
            </form>
          </section>
          <section className="panel settings-card">
            <h2>Vincular despesa recorrente</h2>
            <p>
              Relacione uma despesa importada à conta recorrente correspondente.
              A previsão reconhece que ela já está registrada naquele mês.
            </p>
            <form
              className="tool-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  id = String(f.get("transaction")),
                  billId = String(f.get("bill"));
                await change({ action: "matchBill", id, billId }, (s) => ({
                  ...s,
                  transactions: s.transactions.map((t) =>
                    t.id === id ? { ...t, recurringBillId: billId } : t,
                  ),
                }));
              }}
            >
              <label>
                Despesa
                <select required name="transaction">
                  {state.transactions
                    .filter(
                      (t) =>
                        t.amount < 0 &&
                        t.kind !== "transfer" &&
                        t.kind !== "card_payment",
                    )
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.date} · {t.description} · {money(-t.amount)}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Conta recorrente
                <select required name="bill">
                  {planning.bills.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                disabled={
                  busy ||
                  !planning.bills.length ||
                  !state.transactions.some(
                    (t) =>
                      t.amount < 0 &&
                      t.kind !== "transfer" &&
                      t.kind !== "card_payment",
                  )
                }
                variant="outline"
              >
                Vincular recorrência
              </Button>
            </form>
          </section>
        </>
      )}
      {tab === "history" && (
        <section className="panel settings-card">
          <h2>Histórico de alterações</h2>
          <p>
            Registros a partir desta versão. Alterações “Só meu” aparecem apenas
            ao autor; alterações da casa aparecem para os dois. Uma
            reversão só é aceita se o registro não tiver mudado depois.
          </p>
          {!privateMode ? (
            <p>O histórico persistente está disponível no espaço privado.</p>
          ) : (
            <>
              {!events.length && (
                <p className="muted">Nenhuma alteração registrada ainda.</p>
              )}
              {events.map((event) => (
                <article className="reconciliation-row" key={event.id}>
                  <div>
                    <strong>{event.description}</strong>
                    <p>
                      {event.actor} · {date(event.date)}
                    </p>
                    <small>
                      {(
                        {
                          transactions: "Importação ou cadastro",
                          bulk: "Edição em lote",
                          delete: "Exclusão",
                          visibility: "Visibilidade alterada",
                          restore: "Restaurado",
                          planning: "Planejamento",
                          payer: "Pagador atribuído",
                          payers: "Pagadores atribuídos",
                          deleteSettlement: "Acerto desfeito",
                          removeBill: "Conta recorrente removida",
                          reconcile: "Transferência conciliada",
                          undoHistory: "Reversão",
                          backup: "Restauração",
                          restoreSnapshot: "Backup automático restaurado",
                          budget: "Orçamento",
                          resetBudgets: "Orçamentos zerados",
                          category: "Categoria",
                          rule: "Regra",
                          settlement: "Acerto do casal",
                          matchInvoice: "Fatura vinculada",
                          matchBill: "Recorrência vinculada",
                        } as Record<string, string>
                      )[event.action] ?? "Configuração"}
                    </small>
                  </div>
                  <Button
                    disabled={busy}
                    variant="outline"
                    onClick={() =>
                      change({ action: "undoHistory", id: event.id }, (s) => s)
                    }
                  >
                    Reverter alteração
                  </Button>
                </article>
              ))}
            </>
          )}
        </section>
      )}
      {tab === "backups" && (
        <section className="panel settings-card">
          <h2>Backups automáticos privados</h2>
          <p>
            Cópias criptografadas em armazenamento separado do banco, com até 30
            versões por membro. Cada cópia contém somente os lançamentos
            visíveis àquele acesso. O agendamento é diário; a execução pode
            variar dentro da hora programada.
          </p>
          {!privateMode ? (
            <p>
              Disponível na conta privada. O backup com senha continua em
              Configurações.
            </p>
          ) : (
            <>
              <p>
                {services?.backups
                  ? "Armazenamento configurado."
                  : "Verificando configuração do armazenamento…"}
              </p>
              <Button
                disabled={busy || !services?.backups}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const response = await fetch("/api/snapshots", {
                        method: "POST",
                      }),
                      data = await response.json();
                    if (!response.ok) throw Error(data.error);
                    setRefresh((v) => v + 1);
                    setMessage("Cópia privada criada.");
                  } catch (e) {
                    setMessage(
                      e instanceof Error
                        ? e.message
                        : "Não foi possível criar.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Criar cópia agora
              </Button>
              {snapshots.map((snapshot) => (
                <article className="reconciliation-row" key={snapshot.id}>
                  <div>
                    <strong>{date(snapshot.date)}</strong>
                    <p>
                      {snapshot.kind === "automatic" ? "Automático" : "Manual"}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const response = await fetch(
                            "/api/snapshots?id=" +
                              encodeURIComponent(snapshot.id),
                          ),
                          data = await response.json();
                        if (!response.ok) throw Error(data.error);
                        setPending({ id: snapshot.id, state: data.state });
                      } catch {
                        setMessage("Não foi possível conferir essa cópia.");
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Conferir restauração
                  </Button>
                </article>
              ))}
              {pending && (
                <div className="restore-preview">
                  <h3>Confirme a versão a restaurar</h3>
                  <p>
                    {pending.state.transactions.length} lançamentos. A
                    restauração substitui seus lançamentos visíveis e
                    configurações da casa pelos desta cópia, incluindo
                    despesas da casa. Categorias, cartões e recorrências
                    adicionais são preservados para manter as referências dos
                    lançamentos. Um novo registro será criado no histórico.
                  </p>
                  <Button
                    disabled={busy}
                    onClick={async () => {
                      if (
                        await change(
                          { action: "restoreSnapshot", id: pending.id },
                          (s) => s,
                        )
                      ) {
                        setPending(null);
                        setMessage("Versão restaurada.");
                      }
                    }}
                  >
                    Restaurar esta versão
                  </Button>
                  <Button variant="ghost" onClick={() => setPending(null)}>
                    Cancelar
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      )}
      {tab === "services" && (
        <div className="planning-grid">
          <section className="panel settings-card">
            <h2>Recuperação por e-mail</h2>
            <p>
              {services?.email
                ? "Envio de e-mails configurado. A recuperação está disponível no login."
                : "Aguardando serviço de envio. O fluxo de recuperação está preparado, mas ainda não envia mensagens."}
            </p>
            <p>
              Para ativar, configure um remetente verificado e as credenciais
              SMTP no ambiente privado da hospedagem. Não informe senhas pelo
              chat. Também é possível usar SMTP de um serviço que você já
              possua.
            </p>
            <MailSetup
              state={state}
              privateMode={privateMode}
              mutate={mutate}
              onConfigured={() =>
                setServices((current) => ({
                  email: true,
                  backups: current?.backups ?? false,
                }))
              }
            />
            <a
              className="text-button"
              href="https://vercel.com/marketplace/category/messaging"
              target="_blank"
              rel="noreferrer"
            >
              Ver serviços de envio
            </a>
          </section>
          <section className="panel settings-card">
            <h2>Open Finance</h2>
            <strong>Nenhum banco conectado</strong>
            <p>
              A sincronização exige uma conta de provedor, habilitação para uso
              real e consentimento de cada titular. Esses serviços podem ter
              custos próprios, que precisam ser verificados antes da
              contratação.
            </p>
            <p>
              As importações CSV, Excel e OFX continuam disponíveis. A ativação
              de um provedor será uma etapa separada após sua escolha e
              autorização.
            </p>
            <a
              className="text-button"
              href="https://docs.pluggy.ai/en/docs/quickstart"
              target="_blank"
              rel="noreferrer"
            >
              Conhecer os requisitos de integração
            </a>
          </section>
        </div>
      )}
    </div>
  );
}
