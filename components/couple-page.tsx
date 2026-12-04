"use client";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  Check,
  HeartHandshake,
  History,
  KeyRound,
  ListChecks,
  QrCode,
  Scale,
  Send,
  Trash2,
  UserRound,
} from "lucide-react";
import { Button, cn } from "./ui/button";
import PixPaySheet from "./pix-pay";
import type { State } from "@/lib/domain";
import { addMonths, emptyPlanning } from "@/lib/planning";
import {
  coupleMonthSummary,
  coupleSettlement,
  memberFullName,
  memberLabel,
  memberOneShare,
  settlementDirection,
  settlementHistory,
  type Slot,
  type SplitMode,
} from "@/lib/couple";
import {
  formatPixKey,
  parsePixKey,
  pixKeyOf,
  pixTypeLabel,
  type PixKeyEntry,
} from "@/lib/pix";
import { parseReais } from "@/lib/transaction-filters";
import { brl } from "@/lib/money";

// Hidden as "R$ •••" in discreet mode.
const money = (n: number) => brl(n || 0);
const dayMonth = (date: string) =>
  date.split("-").reverse().slice(0, 2).join("/");
const monthName = (m: string) => {
  const label = new Date(`${m}-15T12:00:00`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
};
const monthOnly = (m: string) => monthName(m).split(" de ")[0].toLowerCase();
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

/** One collapsible row of the details list: title, a short status and the content. */
function Section({
  icon,
  title,
  status,
  open,
  onToggle,
  children,
}: {
  icon: ReactNode;
  title: string;
  status: string;
  open?: boolean;
  onToggle?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <details
      className="couple-section"
      open={open}
      onToggle={(e) => onToggle?.((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        <span className="couple-section-icon" aria-hidden="true">
          {icon}
        </span>
        <span className="couple-section-title">{title}</span>
        <small>{status}</small>
      </summary>
      <div className="couple-section-body">{children}</div>
    </details>
  );
}

/**
 * Acerto do casal: one card says who owes whom and how much, with the way to
 * settle it (Pix or just noting it down); below, what still needs a payer
 * and, folded, the month's expenses, the split rule, the Pix keys and the
 * settlements already registered.
 */
export default function CouplePage({
  state,
  month,
  today,
  busy,
  privateMode = false,
  mutate,
  notify,
}: {
  state: State;
  month: string;
  today: string;
  busy: boolean;
  /** Private space: names and Pix keys come from each person's account. */
  privateMode?: boolean;
  mutate: Mutate;
  /** With `undo`, the toast also offers "Desfazer". */
  notify: (text: string, undo?: () => Promise<unknown>) => void;
}) {
  const planning = state.planning ?? emptyPlanning();
  const result = coupleSettlement(state, month),
    direction = settlementDirection(result.memberOneOwes),
    closing = coupleMonthSummary(state, month, today),
    name = (slot: Slot) => memberLabel(state, slot),
    // "você" in the middle of a sentence, the name otherwise.
    who = (slot: Slot, start = false) =>
      name(slot) === "Você" && !start ? "você" : name(slot),
    // "Sua parte" for the viewer, "Parte de Ana" for the other person.
    of = (slot: Slot, what: string) =>
      name(slot) === "Você"
        ? `Sua ${what}`
        : `${what[0].toUpperCase()}${what.slice(1)} de ${name(slot)}`,
    share = memberOneShare(result.rule, planning.incomes),
    // A guest (slot 0) follows the settlement but has no side in it.
    viewer: Slot | null =
      state.viewerSlot === 0 ? null : state.viewerSlot === 2 ? 2 : 1;
  const [confirming, setConfirming] = useState(false),
    [paying, setPaying] = useState(false),
    [mode, setMode] = useState<SplitMode>(result.rule.mode),
    [custom, setCustom] = useState(result.rule.share),
    [showAll, setShowAll] = useState(false),
    [pixOpen, setPixOpen] = useState(false),
    [namesLater, setNamesLater] = useState(false),
    pixSection = useRef<HTMLDivElement>(null);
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
  const receiverPix = direction ? pixKeyOf(state.pixKeys, direction.to) : null,
    viewerPays = Boolean(direction && viewer === direction.from),
    viewerReceives = Boolean(direction && viewer === direction.to),
    pixReady = Boolean(receiverPix && (viewerPays || viewerReceives));
  const paidTotal = result.paid[0] + result.paid[1],
    hasMonth = result.total > 0 || result.settlements.length > 0,
    running = today.startsWith(month),
    previous = monthOnly(addMonths(`${month}-01`, -1).slice(0, 7));
  const askNames = !privateMode && !state.coupleNames && !namesLater;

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
    mutate({ action: "splitShare", id, splitShare }, (s) => ({
      ...s,
      transactions: s.transactions.map((t) =>
        t.id === id ? { ...t, splitShare } : t,
      ),
    }));

  async function settle(date: string, note: string) {
    if (!direction) return false;
    const settlement = {
      id: crypto.randomUUID(),
      date,
      amount: direction.amount,
      from: direction.from,
      note,
    };
    const ok = await mutate({ action: "settlement", settlement }, (s) => ({
      ...s,
      settlements: [...(s.settlements ?? []), settlement],
    }));
    if (ok)
      notify("Acerto registrado.", async () => {
        if (
          await mutate({ action: "deleteSettlement", id: settlement.id }, (s) => ({
            ...s,
            settlements: (s.settlements ?? []).filter(
              (x) => x.id !== settlement.id,
            ),
          }))
        )
          notify("Acerto desfeito.");
      });
    return ok;
  }

  async function registerSettlement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (
      await settle(
        String(f.get("date") || settleDate),
        String(f.get("note") ?? "").trim(),
      )
    )
      setConfirming(false);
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

  async function saveNames(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const names: [string, string] = [
      String(f.get("name1") ?? "")
        .trim()
        .slice(0, 40),
      String(f.get("name2") ?? "")
        .trim()
        .slice(0, 40),
    ];
    if (!names[1]) return;
    // Local space only: the names stay in this browser with the rest of the data.
    if (
      await mutate({ action: "coupleNames", names }, (s) => ({
        ...s,
        coupleNames: names,
      }))
    )
      notify(`Pronto: ${names[1]} aparece pelo nome no app.`);
  }

  /** Saves (or removes, with null) the Pix key of `slot`. */
  async function savePix(slot: Slot, pix: Omit<PixKeyEntry, "slot"> | null) {
    const ok = await mutate({ action: "pixKey", pix }, (s) => {
      const keys = [
        ...(s.pixKeys ?? []).filter((k) => k.slot !== slot),
        ...(pix ? [{ slot, ...pix }] : []),
      ].sort((a, b) => a.slot - b.slot);
      return { ...s, pixKeys: keys.length ? keys : undefined };
    });
    if (ok) notify(pix ? "Chave Pix salva." : "Chave Pix removida.");
    return ok;
  }

  /** The month's summary through the phone's share sheet, or copied when there is none. */
  async function sendSummary() {
    if (typeof navigator.share === "function")
      try {
        await navigator.share({
          title: `Acerto do casal · ${monthName(month)}`,
          text: closing.text,
        });
        return;
      } catch (e) {
        if ((e as DOMException).name === "AbortError") return;
      }
    try {
      await navigator.clipboard.writeText(closing.text);
      notify("Resumo copiado. É só colar na conversa.");
    } catch {
      notify("Não foi possível enviar nem copiar o resumo.");
    }
  }

  const openPixKeys = () => {
    setPixOpen(true);
    requestAnimationFrame(() =>
      pixSection.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      }),
    );
  };

  const pct = (slot: Slot) => (slot === 1 ? share : 100 - share);
  const preview =
    mode === "custom"
      ? custom
      : mode === "equal"
        ? 50
        : memberOneShare({ mode: "income", share: 50 }, planning.incomes);
  const ruleStatus =
    result.rule.mode === "equal"
      ? "Meio a meio"
      : `${result.rule.mode === "income" ? "Pela renda" : "Personalizado"} · ${pct(1)}% e ${pct(2)}%`;
  const withKey = ([1, 2] as Slot[]).filter((slot) =>
    pixKeyOf(state.pixKeys, slot),
  );
  const pixStatus =
    withKey.length === 2
      ? "Os dois cadastraram"
      : withKey.length === 1
        ? `${name(withKey[0])} cadastrou`
        : "Nenhuma cadastrada";
  const change = closing.change,
    compared = closing.previousTotal > 0 && change !== 0;

  return (
    <div className="couple-page">
      {askNames && (
        <form className="panel couple-names" onSubmit={saveNames}>
          <div className="couple-names-intro">
            <h2>
              <UserRound size={17} aria-hidden="true" /> Como vocês se chamam?
            </h2>
            <p>
              Os nomes aparecem no acerto e no resumo, no lugar de
              “Parceiro(a)”. Ficam só neste navegador.
            </p>
          </div>
          <label>
            Seu nome
            <input
              name="name1"
              maxLength={40}
              autoComplete="given-name"
              placeholder="Ex.: Lucas"
            />
          </label>
          <label>
            Quem divide com você
            <input
              name="name2"
              maxLength={40}
              required
              placeholder="Ex.: Ana"
            />
          </label>
          <div className="couple-names-actions">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setNamesLater(true)}
            >
              Agora não
            </Button>
            <Button disabled={busy}>Salvar nomes</Button>
          </div>
        </form>
      )}

      <section
        className={cn("panel couple-main", direction ? "owes" : "even")}
        aria-labelledby="couple-main-title"
      >
        <div className="couple-main-text">
          <span className="couple-eyebrow">
            <HeartHandshake size={15} aria-hidden="true" /> Acerto de{" "}
            {monthOnly(month)}
            {running && " · parcial"}
          </span>
          <h2 id="couple-main-title">
            {!hasMonth ? (
              "Nenhuma despesa compartilhada neste mês."
            ) : direction ? (
              <>
                <strong>{who(direction.from, true)}</strong> deve{" "}
                <span className="couple-amount">{money(direction.amount)}</span>{" "}
                para <strong>{who(direction.to)}</strong>
              </>
            ) : result.unassigned > 0 ? (
              "Falta indicar quem pagou algumas despesas."
            ) : (
              <>
                <Check size={22} aria-hidden="true" /> Tudo certo entre vocês
                neste mês.
              </>
            )}
          </h2>
          <p className="couple-note">
            {!hasMonth
              ? "Lançamentos marcados como “Compartilhado” aparecem aqui para vocês dividirem."
              : direction
                ? result.unassigned > 0
                  ? "Valor provisório: ainda há despesas sem pagador."
                  : "Conta feita com as despesas compartilhadas e os acertos do mês."
                : result.unassigned > 0
                  ? "Escolha quem pagou logo abaixo para fechar o acerto."
                  : result.settled > 0
                    ? "O acerto do mês já foi registrado."
                    : "Cada um já pagou a sua parte."}
          </p>

          {hasMonth && (
            <div className="couple-actions">
              {direction && pixReady && (
                <Button onClick={() => setPaying(true)} disabled={busy}>
                  <QrCode size={16} aria-hidden="true" />
                  {viewerPays ? "Pagar com Pix" : "Receber com Pix"}
                </Button>
              )}
              {direction && !confirming && (
                <Button
                  variant={pixReady ? "outline" : "default"}
                  disabled={busy}
                  onClick={() => setConfirming(true)}
                >
                  Registrar acerto <ArrowRight size={15} aria-hidden="true" />
                </Button>
              )}
              <Button variant="outline" onClick={sendSummary}>
                <Send size={15} aria-hidden="true" /> Enviar resumo
              </Button>
            </div>
          )}
          {direction && !receiverPix && viewer !== null && (
            <p className="couple-pix-hint">
              <KeyRound size={14} aria-hidden="true" />
              <span>
                {viewer === direction.to
                  ? "Cadastre sua chave Pix para receber pelo QR Code."
                  : privateMode
                    ? `Quando ${name(direction.to)} cadastrar a chave Pix, dá para pagar pelo QR Code.`
                    : `Cadastre a chave Pix de ${name(direction.to)} para pagar pelo QR Code.`}{" "}
                <button
                  type="button"
                  className="text-button"
                  onClick={openPixKeys}
                >
                  Chaves Pix
                </button>
              </span>
            </p>
          )}
          {direction && confirming && (
            <form className="couple-confirm" onSubmit={registerSettlement}>
              <p>
                Anota que {who(direction.from)} já transferiu para{" "}
                {who(direction.to)}. Não movimenta dinheiro nem cria lançamento.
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
                  onClick={() => setConfirming(false)}
                >
                  Cancelar
                </Button>
                <Button disabled={busy}>
                  <Check size={15} aria-hidden="true" /> Confirmar acerto
                </Button>
              </div>
            </form>
          )}
        </div>

        {hasMonth && (
          <div className="couple-main-numbers">
            <table className="couple-table">
              <caption className="sr-only">
                Parte, pagamentos e acertos de cada um
              </caption>
              <thead>
                <tr>
                  <td />
                  {([1, 2] as Slot[]).map((slot) => (
                    <th key={slot} scope="col">
                      <span className="couple-initial" aria-hidden="true">
                        {name(slot)[0]}
                      </span>
                      {name(slot)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">
                    Parte justa
                    <small>
                      {pct(1)}% e {pct(2)}%
                    </small>
                  </th>
                  <td>{money(result.shares[0])}</td>
                  <td>{money(result.shares[1])}</td>
                </tr>
                <tr>
                  <th scope="row">Pagou</th>
                  <td>{money(result.paid[0])}</td>
                  <td>{money(result.paid[1])}</td>
                </tr>
                {result.settled > 0 && (
                  <tr className="couple-settled-row">
                    <th scope="row">Acertou</th>
                    {result.settledBy.map((value, i) => (
                      <td key={i}>{value ? money(value) : "—"}</td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
            {paidTotal > 0 && (
              <div className="couple-paidbar">
                <span>Quem pagou</span>
                <div
                  className="couple-paidbar-track"
                  role="img"
                  aria-label={`Quem pagou: ${name(1)} ${Math.round((result.paid[0] / paidTotal) * 100)}%, ${name(2)} ${Math.round((result.paid[1] / paidTotal) * 100)}%`}
                >
                  <i
                    style={{ width: `${(result.paid[0] / paidTotal) * 100}%` }}
                  />
                </div>
              </div>
            )}
            <p className="couple-foot">
              <span>
                Despesas compartilhadas <b>{money(result.total)}</b>
              </span>
              {compared && (
                <span className={change > 0 ? "worse" : "better"}>
                  {change > 0 ? "↑" : "↓"} {money(Math.abs(change))} a{" "}
                  {change > 0 ? "mais" : "menos"} que em {previous}
                  {closing.comparedUpTo
                    ? `, até o dia ${closing.comparedUpTo}`
                    : ""}
                </span>
              )}
            </p>
          </div>
        )}
      </section>

      {unassignedRows.length > 0 && (
        <section
          className="panel couple-pending-card"
          aria-labelledby="couple-pending-title"
        >
          <div className="couple-pending-head">
            <div>
              <h2 id="couple-pending-title">Quem pagou?</h2>
              <p>
                {unassignedRows.length}{" "}
                {unassignedRows.length === 1 ? "despesa" : "despesas"} sem
                pagador · {money(result.unassigned)}
              </p>
            </div>
            <div className="couple-pending-bulk">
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
          <ul className="couple-list">
            {unassignedRows.slice(0, 5).map((t) => (
              <li key={t.id} className="missing">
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
                      aria-pressed={false}
                      onClick={() => void setPayer([t.id], slot)}
                    >
                      {name(slot)}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {unassignedRows.length > 5 && (
            <p className="couple-hint couple-pending-more">
              E mais {unassignedRows.length - 5} em “Despesas do mês”.
            </p>
          )}
        </section>
      )}

      <section
        className="panel couple-settings"
        aria-label="Detalhes do acerto"
      >
        <Section
          icon={<ListChecks size={16} />}
          title="Despesas do mês"
          status={`${result.rows.length} ${result.rows.length === 1 ? "despesa" : "despesas"}`}
        >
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
                  <label className="couple-share">
                    {of(1, "parte")} (%)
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
              Sem despesas compartilhadas em {monthOnly(month)}.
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
        </Section>

        <Section
          icon={<Scale size={16} />}
          title="Como vocês dividem"
          status={ruleStatus}
        >
          <form className="couple-rule-form" onSubmit={saveRule}>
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
              {modes.find((m) => m.id === mode)?.hint} Vale para todos os meses.
            </p>
            {mode === "income" && (
              <div className="couple-incomes">
                {([1, 2] as Slot[]).map((slot) => (
                  <label key={slot}>
                    {of(slot, "renda")} (R$)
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
                {of(1, "parte")}: <strong>{custom}%</strong>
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
            <Button variant="outline" disabled={busy}>
              Salvar divisão
            </Button>
          </form>
        </Section>

        {viewer !== null && (
          <div ref={pixSection}>
            <Section
              icon={<KeyRound size={16} />}
              title="Chaves Pix"
              status={pixStatus}
              open={pixOpen}
              onToggle={setPixOpen}
            >
              <p className="couple-hint">
                Com a chave de quem recebe, o acerto vira um Pix com o valor
                certinho.
                {privateMode
                  ? " Cada um cadastra a própria chave; os dois veem."
                  : ""}
              </p>
              {([1, 2] as Slot[]).map((slot) => (
                <PixKeyRow
                  key={slot}
                  slot={slot}
                  label={name(slot)}
                  entry={pixKeyOf(state.pixKeys, slot)}
                  editable={!privateMode || slot === viewer}
                  busy={busy}
                  onSave={(pix) => savePix(slot, pix)}
                />
              ))}
            </Section>
          </div>
        )}

        <Section
          icon={<History size={16} />}
          title="Acertos registrados"
          status={
            result.settlements.length
              ? `${result.settlements.length} em ${monthOnly(month)}`
              : `Nenhum em ${monthOnly(month)}`
          }
        >
          <p className="couple-hint">Só anotações: não movimentam dinheiro.</p>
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
                          <Check size={13} aria-hidden="true" /> Em dia
                        </b>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Section>

        {!privateMode && state.coupleNames && (
          <Section
            icon={<UserRound size={16} />}
            title="Nomes"
            status={`${state.coupleNames[0] || "Você"} e ${state.coupleNames[1]}`}
          >
            <form className="couple-names-edit" onSubmit={saveNames}>
              <label>
                Seu nome
                <input
                  name="name1"
                  maxLength={40}
                  defaultValue={state.coupleNames[0]}
                />
              </label>
              <label>
                Quem divide com você
                <input
                  name="name2"
                  maxLength={40}
                  required
                  defaultValue={state.coupleNames[1]}
                />
              </label>
              <Button variant="outline" disabled={busy}>
                Salvar nomes
              </Button>
            </form>
          </Section>
        )}
      </section>

      {paying && direction && receiverPix && (
        <PixPaySheet
          amount={direction.amount}
          receiver={{
            label: name(direction.to),
            fullName: memberFullName(state, direction.to) || name(direction.to),
          }}
          payer={name(direction.from)}
          viewerPays={viewerPays}
          pix={receiverPix}
          busy={busy}
          notify={notify}
          onClose={() => setPaying(false)}
          onDone={async () => {
            if (await settle(settleDate, "Pix")) setPaying(false);
          }}
        />
      )}
    </div>
  );
}

/** A member's Pix key: shown to both, editable by its owner (anyone in the local space). */
function PixKeyRow({
  slot,
  label,
  entry,
  editable,
  busy,
  onSave,
}: {
  slot: Slot;
  label: string;
  entry: ReturnType<typeof pixKeyOf>;
  editable: boolean;
  busy: boolean;
  onSave: (pix: Omit<PixKeyEntry, "slot"> | null) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false),
    [error, setError] = useState("");
  const whose = label === "Você" ? "Sua chave Pix" : `Chave Pix de ${label}`;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      parsed = parsePixKey(String(f.get("key") ?? "")),
      city = String(f.get("city") ?? "")
        .trim()
        .slice(0, 40);
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }
    setError("");
    if (await onSave({ key: parsed.key, ...(city ? { city } : {}) }))
      setEditing(false);
  }
  return (
    <div className="pix-key-row">
      <div className="pix-key-current">
        <strong>{whose}</strong>
        {entry ? (
          <span>
            {pixTypeLabel[entry.type]} · {formatPixKey(entry)}
            {entry.city ? ` · ${entry.city}` : ""}
          </span>
        ) : (
          <span className="muted">
            {editable
              ? "Ainda não cadastrada."
              : `${label} ainda não cadastrou.`}
          </span>
        )}
      </div>
      {editable && !editing && (
        <div className="pix-key-actions">
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            {entry ? "Alterar" : "Cadastrar"}
            <span className="sr-only"> {whose.toLowerCase()}</span>
          </Button>
          {entry && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void onSave(null)}
            >
              Remover<span className="sr-only"> {whose.toLowerCase()}</span>
            </Button>
          )}
        </div>
      )}
      {editing && (
        <form className="pix-key-form" onSubmit={submit} noValidate>
          <label>
            {whose}
            <input
              name="key"
              autoFocus
              maxLength={90}
              autoComplete="off"
              defaultValue={entry ? formatPixKey(entry) : ""}
              placeholder="CPF, celular com +55, e-mail ou aleatória"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `pix-error-${slot}` : undefined}
            />
          </label>
          <label>
            Cidade <small>(vai no QR Code, opcional)</small>
            <input
              name="city"
              maxLength={40}
              defaultValue={entry?.city}
              placeholder="Ex.: Cuiabá"
            />
          </label>
          {error && (
            <p className="error-message" role="alert" id={`pix-error-${slot}`}>
              {error}
            </p>
          )}
          <div className="pix-key-actions">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditing(false);
                setError("");
              }}
            >
              Cancelar
            </Button>
            <Button size="sm" disabled={busy}>
              Salvar chave
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
