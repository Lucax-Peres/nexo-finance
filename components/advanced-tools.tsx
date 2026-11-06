"use client";
import { useEffect, useState, type FormEvent } from "react";
import MailSetup from "./mail-setup";
import { Button } from "./ui/button";
import type { State, Transaction } from "@/lib/domain";
import {
  recurringBreakdown,
  closingReport,
  forecast,
  householdSettlement,
  monthComparison,
  transferCandidates,
} from "@/lib/analysis";
import { emptyPlanning } from "@/lib/planning";
import { parseAmount } from "@/lib/import";
const money = (value: number) =>
  ((value || 0) / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
const date = (value: number) =>
  new Date(value).toLocaleString("pt-BR", { timeZone: "America/Cuiaba" });
const sections = [
  ["analysis", "Comparar e prever"],
  ["reconcile", "Conciliação"],
  ["household", "Acertos do casal"],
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
export default function AdvancedTools({
  state,
  month,
  privateMode,
  mutate,
}: {
  state: State;
  month: string;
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
    split = householdSettlement(state, month);
  const shared = state.transactions.filter(
    (t) =>
      t.owner === "shared" &&
      t.amount < 0 &&
      t.date.startsWith(month) &&
      t.kind !== "transfer" &&
      t.kind !== "card_payment",
  );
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
      `NEXO · Fechamento ${month}`,
      "Valores baseados apenas nos lançamentos visíveis.",
      `Receitas: ${money(report.current.income)}`,
      `Despesas: ${money(report.current.expenses)}`,
      `Resultado: ${money(report.current.balance)}`,
      `Resultado anterior (${report.previous}): ${money(report.before.balance)}`,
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
    link.download = `nexo-fechamento-${month}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="advanced-tools">
      <nav className="advanced-tabs" aria-label="Ferramentas da central">
        {sections.map(([id, label]) => (
          <button
            key={id}
            aria-pressed={tab === id}
            onClick={() => {
              setTab(id);
              setMessage("");
              setPending(null);
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      <p className="muted">
        Período: {month} · somente dados que seu acesso pode visualizar.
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
              <Button variant="outline" onClick={downloadReport}>
                Baixar fechamento
              </Button>
            </div>
            <div className="advanced-stats">
              <article>
                <span>Receitas</span>
                <strong>{money(comparison.current.income)}</strong>
              </article>
              <article>
                <span>Despesas</span>
                <strong>{money(comparison.current.expenses)}</strong>
              </article>
              <article>
                <span>Resultado</span>
                <strong>{money(comparison.current.balance)}</strong>
              </article>
              <article>
                <span>Variação das despesas</span>
                <strong>
                  {money(
                    comparison.current.expenses - comparison.before.expenses,
                  )}
                </strong>
                <small>Em relação a {comparison.previous}</small>
              </article>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Categoria</th>
                    <th>{comparison.previous}</th>
                    <th>{month}</th>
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
            <div className="advanced-stats">
              <article>
                <span>Descrições recorrentes observadas</span>
                <strong>{money(recurring.total)}</strong>
                <small>Presentes em três meses ou mais</small>
              </article>
              <article>
                <span>Demais despesas do mês</span>
                <strong>{money(recurring.occasional)}</strong>
                <small>Inclui compras parceladas</small>
              </article>
            </div>
            {recurring.items.map((item) => (
              <p key={item.description}>
                {item.description} · {money(item.amount)} · aparece em{" "}
                {item.months} meses
              </p>
            ))}
            {!comparison.categories.length && (
              <p className="muted">
                Importe movimentos para comparar os meses.
              </p>
            )}
            <p>
              {report.unclassified} lançamentos em Outros para revisar ·{" "}
              {money(report.upcomingInstallments)} em parcelas futuras
              registradas.
            </p>
            <div className="report-goals">
              {report.goals.map((g) => (
                <p key={g.id}>
                  {g.name}: {g.progress}% da meta · {money(g.saved)} reservados.
                </p>
              ))}
            </div>
          </section>
          <section className="panel settings-card">
            <h2>Previsão de compromissos</h2>
            <p>
              Cenário estimado: receitas previstas menos despesas registradas e
              contas recorrentes ainda em aberto. Não é saldo bancário.
              Pagamentos de fatura e transferências não duplicam despesas.
            </p>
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
                  defaultValue={((planning.expectedIncome ?? 0) / 100).toFixed(
                    2,
                  )}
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
                      <td>{p.month}</td>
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
      {tab === "household" && (
        <>
          <section className="panel settings-card">
            <h2>Quem pagou as despesas da casa?</h2>
            <p>
              A divisão usa as rendas de referência do planejamento. O membro 1{" "}
              {state.viewerSlot === 1 ? "é você" : ""}; o membro 2{" "}
              {state.viewerSlot === 2 ? "é você" : ""}.
            </p>
            <div className="advanced-stats">
              <article>
                <span>Total compartilhado</span>
                <strong>{money(split.total)}</strong>
              </article>
              <article>
                <span>Parte do membro 1</span>
                <strong>{money(split.shares[0])}</strong>
              </article>
              <article>
                <span>Parte do membro 2</span>
                <strong>{money(split.shares[1])}</strong>
              </article>
            </div>
            {split.unassigned > 0 ? (
              <p className="inline-note">
                Falta indicar quem pagou {money(split.unassigned)}. O acerto
                definitivo será mostrado depois de atribuir todas as despesas.
              </p>
            ) : (
              <p className="inline-note">
                {split.memberOneOwes === 0
                  ? "Contribuições equilibradas."
                  : split.memberOneOwes > 0
                    ? `Membro 1 deve acertar ${money(split.memberOneOwes)} com membro 2.`
                    : `Membro 2 deve acertar ${money(-split.memberOneOwes)} com membro 1.`}
              </p>
            )}
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Despesa</th>
                    <th>Valor</th>
                    <th>Quem pagou</th>
                  </tr>
                </thead>
                <tbody>
                  {shared.map((t) => (
                    <tr key={t.id}>
                      <td>{t.description}</td>
                      <td>{money(-t.amount)}</td>
                      <td>
                        <select
                          aria-label={`Quem pagou ${t.description}`}
                          disabled={busy}
                          value={t.paidBy ?? ""}
                          onChange={(e) => {
                            const paidBy = Number(e.target.value) as 1 | 2;
                            if (paidBy)
                              void change(
                                { action: "payer", id: t.id, paidBy },
                                (s) => ({
                                  ...s,
                                  transactions: s.transactions.map((x) =>
                                    x.id === t.id ? { ...x, paidBy } : x,
                                  ),
                                }),
                              );
                          }}
                        >
                          <option value="">Não informado</option>
                          <option value="1">Membro 1</option>
                          <option value="2">Membro 2</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel settings-card">
            <h2>Registrar acerto já realizado</h2>
            <p>
              Este registro apenas documenta o acerto entre vocês. Não movimenta
              dinheiro nem cria receita ou despesa.
            </p>
            <form
              className="tool-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget,
                  f = new FormData(form);
                try {
                  const amount = parseAmount(f.get("amount"));
                  if (amount <= 0) throw Error();
                  const settlement = {
                    id: crypto.randomUUID(),
                    date: String(f.get("date")),
                    amount,
                    from: Number(f.get("from")) as 1 | 2,
                    note: String(f.get("note") ?? ""),
                  };
                  if (
                    await change({ action: "settlement", settlement }, (s) => ({
                      ...s,
                      settlements: [...(s.settlements ?? []), settlement],
                    }))
                  )
                    form.reset();
                } catch {
                  setMessage("Revise o valor e a data do acerto.");
                }
              }}
            >
              <label>
                Quem transferiu
                <select name="from">
                  <option value="1">Membro 1 → membro 2</option>
                  <option value="2">Membro 2 → membro 1</option>
                </select>
              </label>
              <label>
                Valor (R$)
                <input name="amount" required inputMode="decimal" />
              </label>
              <label>
                Data
                <input
                  name="date"
                  required
                  type="date"
                  defaultValue={month + "-01"}
                />
              </label>
              <label>
                Observação
                <input name="note" maxLength={160} />
              </label>
              <Button disabled={busy}>Registrar acerto</Button>
            </form>
            {(state.settlements ?? [])
              .filter((s) => s.date.startsWith(month))
              .map((s) => (
                <p key={s.id}>
                  {s.date} · membro {s.from} → membro {s.from === 1 ? 2 : 1} ·{" "}
                  {money(s.amount)} {s.note}
                </p>
              ))}
          </section>
        </>
      )}
      {tab === "history" && (
        <section className="panel settings-card">
          <h2>Histórico de alterações</h2>
          <p>
            Registros a partir desta versão. Alterações pessoais aparecem apenas
            ao autor; alterações compartilhadas aparecem para ambos. Uma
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
                    configurações compartilhadas pelos desta cópia, incluindo
                    despesas compartilhadas. Categorias, cartões e recorrências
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
