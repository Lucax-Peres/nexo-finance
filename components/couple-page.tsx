"use client";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  ClipboardList,
  Copy,
  HeartHandshake,
  Scale,
  Trash2,
} from "lucide-react";
import { Button, cn } from "./ui/button";
import type { State } from "@/lib/domain";
import { emptyPlanning } from "@/lib/planning";
import {
  coupleMonthSummary,
  coupleSettlement,
  memberLabel,
  memberOneShare,
  settlementDirection,
  settlementHistory,
  type Slot,
  type SplitMode,
} from "@/lib/couple";
import { parseReais } from "@/lib/transaction-filters";

const money = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    (n || 0) / 100,
  );
const dayMonth = (date: string) =>
  date.split("-").reverse().slice(0, 2).join("/");
const monthName = (m: string) => {
  const label = new Date(`${m}-15T12:00:00`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
};
const reais = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 });

type Mutate = (
  action: Record<string, unknown>,
  update: (state: State) => State,
) => Promise<boolean>;

const modes: { id: SplitMode; label: string; hint: string }[] = [
  { id: "equal", label: "Meio a meio", hint: "Cada um paga metade." },
  {
    id: "income",
    label: "Pela renda",
    hint: "Quem ganha mais paga uma parte maior.",
  },
  {
    id: "custom",
    label: "Personalizado",
    hint: "Vocês escolhem a porcentagem.",
  },
];

export default function CouplePage({
  state,
  month,
  today,
  busy,
  mutate,
  notify,
}: {
  state: State;
  month: string;
  today: string;
  busy: boolean;
  mutate: Mutate;
  notify: (text: string) => void;
}) {
  const planning = state.planning ?? emptyPlanning();
  const result = coupleSettlement(state, month),
    direction = settlementDirection(result.memberOneOwes),
    name = (slot: Slot) => memberLabel(state, slot),
    // "você" in the middle of a sentence, the name otherwise.
    who = (slot: Slot, start = false) =>
      name(slot) === "Você" && !start ? "você" : name(slot),
    share = memberOneShare(result.rule, planning.incomes);
  const [confirming, setConfirming] = useState(false),
    [mode, setMode] = useState<SplitMode>(result.rule.mode),
    [custom, setCustom] = useState(result.rule.share),
    [showAll, setShowAll] = useState(false);
  const unassignedRows = result.rows.filter((t) => !t.paidBy);
  const rows = [...result.rows].sort(
    (a, b) =>
      Number(Boolean(a.paidBy)) - Number(Boolean(b.paidBy)) ||
      b.date.localeCompare(a.date),
  );
  const visibleRows = showAll ? rows : rows.slice(0, 12);
  const history = settlementHistory(state, month).filter(
    (m) => m.month !== month,
  );
  // Settlements are dated inside the month they settle.
  const settleDate = today.startsWith(month)
    ? today
    : month < today
      ? `${month}-28`
      : `${month}-01`;

  const setPayer = (ids: string[], paidBy: Slot) =>
    mutate(
      ids.length === 1
        ? { action: "payer", id: ids[0], paidBy }
        : { action: "payers", ids, paidBy },
      (s) => ({
        ...s,
        transactions: s.transactions.map((t) =>
          ids.includes(t.id) ? { ...t, paidBy } : t,
        ),
      }),
    );

  const setSplitShare = (id: string, splitShare: number) =>
    mutate(
      { action: "splitShare", id, splitShare },
      (s) => ({
        ...s,
        transactions: s.transactions.map((t) =>
          t.id === id ? { ...t, splitShare } : t,
        ),
      }),
    );

  async function registerSettlement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!direction) return;
    const f = new FormData(e.currentTarget);
    const settlement = {
      id: crypto.randomUUID(),
      date: String(f.get("date") || settleDate),
      amount: direction.amount,
      from: direction.from,
      note: String(f.get("note") ?? "").trim(),
    };
    if (
      await mutate({ action: "settlement", settlement }, (s) => ({
        ...s,
        settlements: [...(s.settlements ?? []), settlement],
      }))
    ) {
      setConfirming(false);
      notify("Acerto registrado.");
    }
  }

  async function saveRule(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const incomes: [number, number] =
      mode === "income"
        ? [
            parseReais(String(f.get("income1") ?? "")) ?? 0,
            parseReais(String(f.get("income2") ?? "")) ?? 0,
          ]
        : planning.incomes;
    const next = {
      ...planning,
      incomes,
      split: { mode, share: mode === "custom" ? custom : 50 },
    };
    if (
      await mutate({ action: "planning", planning: next }, (s) => ({
        ...s,
        planning: next,
      }))
    )
      notify("Divisão atualizada.");
  }

  const pct = (slot: Slot) => (slot === 1 ? share : 100 - share);
  const preview =
    mode === "custom"
      ? custom
      : mode === "equal"
        ? 50
        : memberOneShare({ mode: "income", share: 50 }, planning.incomes);

  const closing = coupleMonthSummary(state, month, today),
    paidTotal = closing.paid[0] + closing.paid[1];
  async function copyClosing() {
    try {
      await navigator.clipboard.writeText(closing.text);
      notify("Resumo do mês copiado. É só colar na conversa.");
    } catch {
      notify("Não foi possível copiar automaticamente.");
    }
  }

  return (
    <div className="couple-page">
      <section
        className="panel couple-closing"
        aria-labelledby="couple-closing-title"
      >
        <header>
          <div>
            <span className="couple-eyebrow">
              <ClipboardList size={15} /> Fechamento do mês do casal
            </span>
            <h2 id="couple-closing-title">
              {monthName(month)}
              {!closing.closed && <small> · parcial, o mês ainda não acabou</small>}
            </h2>
          </div>
          <Button variant="outline" size="sm" onClick={copyClosing}>
            <Copy size={15} /> Copiar resumo
          </Button>
        </header>
        <div className="couple-closing-grid">
          <article>
            <small>Despesas compartilhadas</small>
            <strong>{money(closing.total)}</strong>
            {closing.previousTotal > 0 ? (
              <span className={closing.change > 0 ? "up" : "down"}>
                {closing.change > 0 ? "+" : "−"}
                {money(Math.abs(closing.change))} vs. mês anterior
              </span>
            ) : (
              <span>Sem comparação com o mês anterior</span>
            )}
          </article>
          <article>
            <small>Quem pagou</small>
            <div
              className="couple-closing-split"
              aria-hidden
              style={{
                ["--first" as string]: `${paidTotal ? (closing.paid[0] / paidTotal) * 100 : 50}%`,
              }}
            >
              <i />
            </div>
            <span>
              {name(1)} {money(closing.paid[0])} · {name(2)}{" "}
              {money(closing.paid[1])}
            </span>
            {closing.unassigned > 0 && (
              <span className="warn">
                {money(closing.unassigned)} sem pagador definido
              </span>
            )}
          </article>
          <article>
            <small>Acerto</small>
            <strong>
              {closing.direction ? money(closing.direction.amount) : "Em dia"}
            </strong>
            <span>
              {closing.direction
                ? `${who(closing.direction.from, true)} → ${who(closing.direction.to)}`
                : "Ninguém deve nada neste mês"}
            </span>
          </article>
        </div>
        <div className="couple-closing-extra">
          <div>
            <small>Maiores gastos da casa</small>
            {closing.categories.length ? (
              <ol>
                {closing.categories.map((c) => (
                  <li key={c.id}>
                    <span>{c.name}</span>
                    <strong>{money(c.amount)}</strong>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">Sem despesas compartilhadas.</p>
            )}
          </div>
          <div>
            <small>Meta mais próxima</small>
            {closing.goal ? (
              <>
                <strong>{closing.goal.name}</strong>
                <span className="purchase-bar" aria-hidden>
                  <i style={{ width: `${Math.min(100, closing.goal.progress)}%` }} />
                </span>
                <span className="muted">
                  {closing.goal.progress}% · {money(closing.goal.saved)} de{" "}
                  {money(closing.goal.target)}
                </span>
              </>
            ) : (
              <p className="muted">Nenhuma meta em andamento.</p>
            )}
          </div>
          <div>
            <small>Próxima compra</small>
            {closing.purchase ? (
              <>
                <strong>{closing.purchase.name}</strong>
                <span className="purchase-bar" aria-hidden>
                  <i
                    style={{
                      width: `${Math.min(100, closing.purchase.progress)}%`,
                    }}
                  />
                </span>
                <span className="muted">
                  {money(closing.purchase.saved)} de{" "}
                  {money(closing.purchase.price)} guardados
                </span>
              </>
            ) : (
              <p className="muted">Nada na lista de compras.</p>
            )}
          </div>
        </div>
      </section>
      <section className={cn("panel couple-hero", !direction && "even")}>
        <div className="couple-hero-main">
          <span className="couple-eyebrow">
            <HeartHandshake size={15} /> Acerto de {monthName(month)}
          </span>
          {result.total === 0 ? (
            <>
              <h2>Nenhuma despesa compartilhada neste mês.</h2>
              <p>
                Lançamentos marcados como “Compartilhado” aparecem aqui para
                vocês dividirem.
              </p>
            </>
          ) : direction ? (
            <>
              <h2>
                <strong>{who(direction.from, true)}</strong> deve{" "}
                <span className="couple-amount">{money(direction.amount)}</span>{" "}
                para <strong>{who(direction.to)}</strong>
              </h2>
              <p>
                {result.unassigned > 0
                  ? `Valor provisório: ${money(result.unassigned)} ainda estão sem pagador.`
                  : "Com todas as despesas compartilhadas do mês e os acertos já registrados."}
              </p>
            </>
          ) : (
            <>
              <h2>
                <Check size={22} /> Tudo certo entre vocês neste mês.
              </h2>
              <p>
                {result.unassigned > 0
                  ? `Falta indicar quem pagou ${money(result.unassigned)}.`
                  : "Cada um já contribuiu com a sua parte."}
              </p>
            </>
          )}
          {direction && !confirming && (
            <Button disabled={busy} onClick={() => setConfirming(true)}>
              Registrar acerto de {money(direction.amount)}
              <ArrowRight size={15} />
            </Button>
          )}
          {direction && confirming && (
            <form className="couple-confirm" onSubmit={registerSettlement}>
              <p>
                Anota que {who(direction.from)} transferiu{" "}
                {money(direction.amount)} para {who(direction.to)}. Não
                movimenta dinheiro nem cria lançamento.
              </p>
              <div className="couple-confirm-fields">
                <label>
                  Data
                  <input
                    type="date"
                    name="date"
                    defaultValue={settleDate}
                    min={`${month}-01`}
                    max={`${month}-31`}
                    required
                  />
                </label>
                <label>
                  Observação
                  <input
                    name="note"
                    maxLength={160}
                    placeholder="Opcional: Pix"
                  />
                </label>
              </div>
              <div className="couple-confirm-actions">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirming(false)}
                >
                  Cancelar
                </Button>
                <Button size="sm" disabled={busy}>
                  <Check size={15} /> Confirmar acerto
                </Button>
              </div>
            </form>
          )}
        </div>
        <div className="couple-members">
          {([1, 2] as Slot[]).map((slot) => {
            const part = result.shares[slot - 1],
              paid = result.paid[slot - 1],
              ratio = part ? Math.min(100, Math.round((paid / part) * 100)) : 0;
            return (
              <article key={slot} className="couple-member">
                <header>
                  <span className="couple-initial" aria-hidden="true">
                    {name(slot)[0]}
                  </span>
                  <strong>{name(slot)}</strong>
                  <small>{pct(slot)}% da divisão</small>
                </header>
                <dl>
                  <div>
                    <dt>Pagou</dt>
                    <dd>{money(paid)}</dd>
                  </div>
                  <div>
                    <dt>Parte justa</dt>
                    <dd>{money(part)}</dd>
                  </div>
                </dl>
                <div
                  className="couple-bar"
                  role="img"
                  aria-label={`${name(slot)} pagou ${ratio}% da sua parte`}
                >
                  <i style={{ width: `${ratio}%` }} />
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <div className="couple-grid">
        <section className="panel couple-expenses">
          <div className="panel-heading">
            <div>
              <h2>
                Quem pagou cada despesa
                <span className="count-badge">{result.rows.length}</span>
              </h2>
              <p>Total compartilhado do mês: {money(result.total)}</p>
            </div>
          </div>
          {unassignedRows.length > 0 && (
            <div className="couple-pending">
              <p>
                <strong>
                  {unassignedRows.length}{" "}
                  {unassignedRows.length === 1 ? "despesa" : "despesas"} sem
                  pagador
                </strong>{" "}
                · {money(result.unassigned)}
              </p>
              <div>
                {([1, 2] as Slot[]).map((slot) => (
                  <Button
                    key={slot}
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={async () => {
                      if (
                        await setPayer(
                          unassignedRows.map((t) => t.id),
                          slot,
                        )
                      )
                        notify("Pagador definido.");
                    }}
                  >
                    Todas por {name(slot) === "Você" ? "mim" : name(slot)}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {result.rows.length ? (
            <ul className="couple-list">
              {visibleRows.map((t) => (
                <li key={t.id} className={cn(!t.paidBy && "missing")}>
                  <div className="couple-list-name">
                    <strong>{t.description}</strong>
                    <small>
                      {dayMonth(t.date)} · {money(-t.amount)}
                    </small>
                  </div>
                  <div
                    className="couple-payer"
                    role="group"
                    aria-label={`Quem pagou ${t.description}`}
                  >
                    {([1, 2] as Slot[]).map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        disabled={busy}
                        aria-pressed={t.paidBy === slot}
                        onClick={() => {
                          if (t.paidBy !== slot) void setPayer([t.id], slot);
                        }}
                      >
                        {name(slot)}
                      </button>
                    ))}
                  </div>
                  <label className="couple-payer">
                    Parte de {who(1)}
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={5}
                      value={t.splitShare ?? share}
                      disabled={busy}
                      aria-label={`Porcentagem de ${who(1)} em ${t.description}`}
                      onChange={(e) => {
                        const value = Math.max(
                          0,
                          Math.min(100, Number(e.target.value) || 0),
                        );
                        void setSplitShare(t.id, value);
                      }}
                    />
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="couple-empty">
              Sem despesas compartilhadas em {monthName(month).toLowerCase()}.
            </p>
          )}
          {rows.length > visibleRows.length && (
            <button
              type="button"
              className="text-button couple-more"
              onClick={() => setShowAll(true)}
            >
              Mostrar todas as {rows.length} despesas
            </button>
          )}
        </section>

        <div className="couple-side">
          <section className="panel couple-rule">
            <div className="panel-heading">
              <div>
                <h2>
                  <Scale size={16} /> Como vocês dividem
                </h2>
                <p>Vale para todos os meses.</p>
              </div>
            </div>
            <form onSubmit={saveRule}>
              <div
                className="couple-modes"
                role="radiogroup"
                aria-label="Regra de divisão"
              >
                {modes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={mode === m.id}
                    onClick={() => setMode(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="couple-hint">
                {modes.find((m) => m.id === mode)?.hint}
              </p>
              {mode === "income" && (
                <div className="couple-incomes">
                  {([1, 2] as Slot[]).map((slot) => (
                    <label key={slot}>
                      Renda de {who(slot)} (R$)
                      <input
                        name={`income${slot}`}
                        inputMode="decimal"
                        placeholder="0,00"
                        defaultValue={
                          planning.incomes[slot - 1]
                            ? reais(planning.incomes[slot - 1])
                            : ""
                        }
                      />
                    </label>
                  ))}
                </div>
              )}
              {mode === "custom" && (
                <label className="couple-range">
                  Parte de {who(1)}: <strong>{custom}%</strong>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={custom}
                    onChange={(e) => setCustom(Number(e.target.value))}
                  />
                </label>
              )}
              <div className="couple-split-preview" aria-hidden="true">
                <i style={{ width: `${preview}%` }} />
              </div>
              <p className="couple-split-legend">
                <span>
                  {name(1)} {preview}%
                </span>
                <span>
                  {name(2)} {100 - preview}%
                </span>
              </p>
              <Button variant="outline" size="sm" disabled={busy}>
                Salvar divisão
              </Button>
            </form>
          </section>

          <section className="panel couple-history">
            <div className="panel-heading">
              <div>
                <h2>Acertos registrados</h2>
                <p>Só anotações: não movimentam dinheiro.</p>
              </div>
            </div>
            {result.settlements.length ? (
              <ul className="couple-settlements">
                {result.settlements.map((s) => (
                  <li key={s.id}>
                    <span>
                      <strong>
                        {name(s.from)} → {name(s.from === 1 ? 2 : 1)}
                      </strong>
                      <small>
                        {dayMonth(s.date)}
                        {s.note ? ` · ${s.note}` : ""}
                      </small>
                    </span>
                    <b>{money(s.amount)}</b>
                    <button
                      type="button"
                      className="delete-button"
                      aria-label={`Desfazer acerto de ${money(s.amount)}`}
                      disabled={busy}
                      onClick={async () => {
                        if (
                          await mutate(
                            { action: "deleteSettlement", id: s.id },
                            (st) => ({
                              ...st,
                              settlements: (st.settlements ?? []).filter(
                                (x) => x.id !== s.id,
                              ),
                            }),
                          )
                        )
                          notify("Acerto desfeito.");
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="couple-empty">Nenhum acerto neste mês.</p>
            )}
            {history.length > 0 && (
              <>
                <h3>Meses anteriores</h3>
                <ul className="couple-months">
                  {history.map((m) => {
                    const d = settlementDirection(m.memberOneOwes);
                    return (
                      <li key={m.month}>
                        <span>{monthName(m.month)}</span>
                        {d ? (
                          <b className="pending">
                            {name(d.from)} → {name(d.to)} {money(d.amount)}
                          </b>
                        ) : (
                          <b className="done">
                            <Check size={13} /> Em dia
                          </b>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
