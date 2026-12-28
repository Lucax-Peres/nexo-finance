"use client";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  Ellipsis,
  Hash,
  Mic,
  Sparkles,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Button, cn } from "./ui/button";
import { AmountInput } from "./amount-input";
import { categoryIcon } from "./category-icons";
import { normalize, type State, type Transaction } from "@/lib/domain";
import { categoryLabel, orderedCategories } from "@/lib/categories";
import {
  categoriesByUse,
  suggestCategory,
  unusualAmount,
  type Side,
} from "@/lib/entry-suggest";
import { parseSentence, type Sentence } from "@/lib/quick-capture";
import { typedCents, typedFor } from "@/lib/amount-input";
import { memberLabel, type Slot } from "@/lib/couple";
import { ownerLabel } from "@/lib/glossary";
import { brl } from "@/lib/money";
import { useInk } from "@/lib/theme";

/** What the form opens with, already resolved by whoever opens it. */
export type EntryInitial = {
  type: string;
  /** Positive, in cents; 0 leaves the field empty. */
  amount: number;
  description: string;
  date: string;
  /** Left out, it comes from the description (history, then rules). */
  category?: string;
  owner: "me" | "shared";
  /** Editing: the saved payer, or null. A new entry starts with the viewer. */
  paidBy?: Slot | null;
  tags?: string[];
  note?: string;
};

// The rarer types, in plain words, under "Mais opções".
const otherTypes = [
  {
    id: "transfer_out",
    label: "Transferência de saída",
    hint: "Pix ou TED para outra pessoa. Entra no que saiu do mês.",
  },
  {
    id: "transfer",
    label: "Transferência entre minhas contas",
    hint: "Dinheiro que só mudou de conta, como guardar na poupança. Não entra no saldo.",
  },
  {
    id: "card_payment",
    label: "Pagamento de fatura",
    hint: "A fatura do cartão. As compras já contaram quando foram feitas, então não entra de novo.",
  },
];
const cardPurchase = {
  id: "card_purchase",
  label: "Compra no cartão",
  hint: "Uma compra feita no cartão, que entra na fatura.",
};
// Chips shown before "Mais categorias": the most used ones.
const CHIPS = 6;

const sideOf = (type: string): Side => (type === "income" ? "income" : "expense");
const dated = (type: string) => type === "expense" || type === "income";

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
/** Speech to text where the browser has it (Chrome, Safari, Edge). */
function speechRecognition() {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Two or three options side by side, as radio buttons with a visible group name. */
function Choice({
  name,
  legend,
  value,
  options,
  onChange,
  disabled,
  className,
}: {
  name: string;
  legend: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <fieldset className={cn("entry-choice", className)} disabled={disabled}>
      <legend>{legend}</legend>
      <div className="entry-segment">
        {options.map((o) => (
          <label key={o.value}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * "Novo lançamento" and "Editar lançamento", in the same order: Saiu or
 * Entrou, the amount, what it was, the category, then date and who sees it.
 * A new entry can also start from a sentence, typed or spoken, that fills the
 * form as it goes. The fields keep their names, so the form submits as before.
 */
export default function EntryForm({
  state,
  today,
  initial,
  editing,
  busy,
  onSubmit,
  onError,
  onDelete,
  helpers,
  children,
}: {
  state: State;
  today: string;
  initial: EntryInitial;
  /** The saved entry being changed ("Editar lançamento"). */
  editing?: Transaction;
  busy: boolean;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onError: (message: string) => void;
  onDelete?: () => void;
  /** Shortcuts under the amount: frequent entries, receipt QR and photo. */
  helpers?: ReactNode;
  /** Editing: account, "Lançar de novo hoje" and the receipt. */
  children?: ReactNode;
}) {
  const ink = useInk(),
    id = useId(),
    locked = Boolean(editing?.reconciliationId),
    categories = state.categories;
  // The entry being edited does not teach its own category or amount.
  const history = useMemo(
    () =>
      editing
        ? state.transactions.filter((t) => t.id !== editing.id)
        : state.transactions,
    [state.transactions, editing],
  );
  const suggest = (description: string, type: string) =>
    suggestCategory(history, description, sideOf(type), state.rules, categories) ??
    (type === "income" && categories.some((c) => c.id === "income")
      ? "income"
      : "other");

  const [type, setType] = useState(initial.type),
    [keys, setKeys] = useState(() => typedFor(initial.amount)),
    [description, setDescription] = useState(initial.description),
    [date, setDate] = useState(initial.date),
    [category, setCategory] = useState(
      () => initial.category ?? suggest(initial.description, initial.type),
    ),
    [owner, setOwner] = useState<string>(initial.owner),
    viewer = (state.viewerSlot === 2 ? 2 : 1) as Slot,
    [payer, setPayer] = useState(
      initial.paidBy === undefined ? String(viewer) : String(initial.paidBy ?? ""),
    ),
    [unpaid, setUnpaid] = useState(false),
    [sentence, setSentence] = useState(""),
    [moreTypes, setMoreTypes] = useState(false),
    [amountFocus, setAmountFocus] = useState(false);
  // A category picked by hand (or opened with) is not replaced by suggestions.
  const categoryTouched = useRef(initial.category !== undefined);
  // The fields apart from the sentence: opened with or changed by hand.
  const manual = useRef({
    keys: typedFor(initial.amount),
    description: initial.description,
    date: initial.date,
    type: initial.type,
  });
  const lastSentence = useRef<Sentence>({}),
    amountVisited = useRef(false);
  const latest = useRef({ description, type });
  latest.current = { description, type };

  function recategorize(nextDescription: string, nextType: string) {
    if (!categoryTouched.current) setCategory(suggest(nextDescription, nextType));
  }
  function pickType(next: string) {
    const before = type;
    setType(next);
    manual.current.type = next;
    if (sideOf(next) !== sideOf(before)) recategorize(description, next);
  }
  /**
   * Fills the form from the sentence. Only what the sentence changed moves,
   * so an amount fixed by hand stays until the sentence says another one.
   */
  function applySentence(text: string) {
    setSentence(text);
    const next = parseSentence(text, today),
      before = lastSentence.current,
      base = manual.current;
    lastSentence.current = next;
    let { description: nextDescription, type: nextType } = latest.current;
    if (next.amount !== before.amount)
      setKeys(next.amount ? typedFor(next.amount) : base.keys);
    if (next.date !== before.date) setDate(next.date ?? base.date);
    if (next.description !== before.description)
      setDescription((nextDescription = next.description ?? base.description));
    if (next.type !== before.type) setType((nextType = next.type ?? base.type));
    if (next.description !== before.description || next.type !== before.type)
      recategorize(nextDescription, nextType);
  }

  // Voice: the spoken sentence goes into the sentence field.
  const [canListen, setCanListen] = useState(false),
    [listening, setListening] = useState(false),
    recognition = useRef<Recognition | null>(null);
  useEffect(() => {
    setCanListen(Boolean(speechRecognition()));
    return () => recognition.current?.abort();
  }, []);
  function listen() {
    if (recognition.current) return recognition.current.stop();
    const Speech = speechRecognition();
    if (!Speech) return;
    const r = new Speech();
    r.lang = "pt-BR";
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    r.onresult = (e) =>
      applySentence(
        Array.from(e.results, (result) => result[0]?.transcript ?? "")
          .join(" ")
          .trim(),
      );
    r.onerror = (e) => {
      if (e.error === "aborted") return;
      onError(
        e.error === "not-allowed" || e.error === "service-not-allowed"
          ? "Permita o uso do microfone para falar o lançamento."
          : e.error === "no-speech"
            ? "Não ouvi nada. Toque no microfone e fale de novo."
            : "Não consegui ouvir agora. Tente de novo ou escreva a frase.",
      );
    };
    r.onend = () => {
      recognition.current = null;
      setListening(false);
    };
    recognition.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      recognition.current = null;
      setListening(false);
    }
  }

  const side = sideOf(type),
    cents = typedCents(keys);
  // An identical entry already recorded: usually a save that seemed to fail
  // on another screen. Said next to the button, without blocking a repeat.
  const twin =
    editing || !cents || !description?.trim()
      ? undefined
      : state.transactions.find(
          (t) =>
            t.date === date &&
            Math.abs(t.amount) === cents &&
            normalize(t.description) === normalize(description),
        );
  const ranked = useMemo(
    () => categoriesByUse(history, side, categories, today),
    [history, side, categories, today],
  );
  const chips = ranked.slice(0, CHIPS);
  // The chosen category stays in sight, even when it is not among the usual ones.
  if (!chips.includes(category) && categories.some((c) => c.id === category))
    chips.push(category);
  const unusual = useMemo(
    () =>
      dated(type) && cents > 0
        ? unusualAmount(
            history,
            { description, category, side, amount: cents },
            categories,
            today,
          )
        : null,
    [history, description, category, side, cents, categories, today, type],
  );
  const knownTags = useMemo(
    () => [...new Set(state.transactions.flatMap((t) => t.tags ?? []))].sort(),
    [state.transactions],
  );
  const future = dated(type) && Boolean(date) && date > today,
    pending = !future && unpaid && dated(type),
    payerApplies =
      state.viewerSlot !== 0 &&
      owner === "shared" &&
      !["income", "transfer", "card_payment"].includes(type),
    typesOpen = moreTypes || !dated(type),
    typeOptions =
      editing?.kind === "card_purchase" ? [cardPurchase, ...otherTypes] : otherTypes,
    // Opened filled in (a shortcut, a repeat, a receipt): start on the amount.
    startOnAmount = editing ? !locked : Boolean(initial.amount || initial.description);

  return (
    <form
      className={cn("entry-form", editing && "entry-edit")}
      onSubmit={onSubmit}
    >
      {locked && (
        <p className="modal-description">
          Este lançamento faz parte de uma transferência conciliada: só a
          descrição e a categoria podem mudar.
        </p>
      )}
      {!editing && (
        <div className="entry-sentence">
          <label htmlFor={`${id}-sentence`}>
            <Sparkles size={14} aria-hidden="true" /> Escrever em uma frase
          </label>
          <div className={cn("entry-sentence-field", listening && "listening")}>
            <input
              id={`${id}-sentence`}
              value={sentence}
              maxLength={200}
              autoComplete="off"
              placeholder="gastei 32,50 no mercado ontem"
              data-initial-focus={startOnAmount ? undefined : ""}
              onChange={(e) => applySentence(e.target.value)}
            />
            {canListen && (
              <button
                type="button"
                className="entry-mic"
                aria-pressed={listening}
                aria-label={listening ? "Parar de ouvir" : "Falar o lançamento"}
                title={listening ? "Parar de ouvir" : "Falar o lançamento"}
                onClick={listen}
              >
                <Mic size={18} aria-hidden="true" />
              </button>
            )}
          </div>
          {listening && (
            <p className="entry-listening" role="status">
              Ouvindo… diga o valor e onde foi, como “mercado 45 reais”.
            </p>
          )}
        </div>
      )}
      <div className="entry-type-row">
        <div className="entry-type" role="radiogroup" aria-label="Tipo">
          {[
            { id: "expense", label: "Saiu", Icon: ArrowUpRight },
            { id: "income", label: "Entrou", Icon: ArrowDownLeft },
          ].map(({ id: value, label, Icon }) => (
            <label key={value} className={value === "income" ? "in" : "out"}>
              <input
                type="radio"
                name="type"
                value={value}
                checked={type === value}
                disabled={locked}
                onChange={() => pickType(value)}
              />
              <span>
                <Icon size={16} aria-hidden="true" /> {label}
              </span>
            </label>
          ))}
        </div>
        <button
          type="button"
          className="entry-more-types"
          aria-expanded={typesOpen}
          aria-controls={`${id}-types`}
          disabled={locked || !dated(type)}
          onClick={() => setMoreTypes((open) => !open)}
        >
          Mais opções <ChevronDown size={15} aria-hidden="true" />
        </button>
      </div>
      {typesOpen && (
        <div
          className="entry-types"
          id={`${id}-types`}
          role="group"
          aria-label="Outros tipos"
        >
          {typeOptions.map((t) => (
            <label key={t.id}>
              <input
                type="radio"
                name="type"
                value={t.id}
                checked={type === t.id}
                disabled={locked}
                onChange={() => pickType(t.id)}
              />
              <span>
                <strong>{t.label}</strong>
                <small>{t.hint}</small>
              </span>
            </label>
          ))}
        </div>
      )}
      <label className="entry-amount">
        <span>Valor (R$)</span>
        <span className="entry-amount-field">
          <em aria-hidden="true">R$</em>
          <AmountInput
            name="amount"
            required
            typed={keys}
            disabled={locked}
            aria-describedby={`${id}-amount-note`}
            data-initial-focus={startOnAmount ? "" : undefined}
            onFocus={(e) => {
              setAmountFocus(true);
              const input = e.currentTarget,
                first = !amountVisited.current,
                before = input.value;
              amountVisited.current = true;
              // Opened filled in, typing replaces the amount; after that the
              // caret goes to the end, where the digits come in. After the
              // click has placed its caret, unless typing already started.
              requestAnimationFrame(() => {
                if (document.activeElement !== input || input.value !== before)
                  return;
                if (first && input.value) input.select();
                else input.setSelectionRange(input.value.length, input.value.length);
              });
            }}
            onBlur={() => setAmountFocus(false)}
            onTyped={(next) => {
              setKeys(next);
              manual.current.keys = next;
            }}
          />
        </span>
      </label>
      <div id={`${id}-amount-note`} className="entry-amount-note">
        {unusual ? (
          <p className="warn">
            <TriangleAlert size={14} aria-hidden="true" />
            <span>
              {unusual.times}× o normal para {unusual.label}. Costuma ser{" "}
              {brl(unusual.usual)}.
            </span>
          </p>
        ) : amountFocus && !locked ? (
          <p>
            <kbd>4590</kbd> vira 45,90 · com vírgula, <kbd>4590,</kbd> vira
            4.590,00
          </p>
        ) : null}
      </div>
      {helpers}
      <label className="entry-description">
        Descrição
        <input
          name="description"
          maxLength={200}
          placeholder="Ex.: Mercado da semana"
          required
          value={description}
          data-initial-focus={locked ? "" : undefined}
          onChange={(e) => {
            setDescription(e.target.value);
            manual.current.description = e.target.value;
            recategorize(e.target.value, type);
          }}
        />
      </label>
      <fieldset className="entry-categories">
        <legend>Categoria</legend>
        <input type="hidden" name="category" value={category} />
        <div className="entry-category-chips">
          {chips.map((cid) => {
            const c = categories.find((x) => x.id === cid);
            if (!c) return null;
            const Icon = categoryIcon(c.id, categories);
            return (
              <button
                type="button"
                key={c.id}
                aria-pressed={category === c.id}
                title={categoryLabel(c, categories)}
                style={{ ["--chip-ink" as string]: ink(c.color) }}
                onClick={() => {
                  categoryTouched.current = true;
                  setCategory(c.id);
                }}
              >
                <Icon size={15} aria-hidden="true" />
                {c.name}
              </button>
            );
          })}
          {/* A chip over the native list: the phone opens its own picker. */}
          <label className="entry-category-more">
            <Ellipsis size={15} aria-hidden="true" />
            <span aria-hidden="true">Mais categorias</span>
            <ChevronDown size={14} aria-hidden="true" />
            <select
              aria-label="Mais categorias"
              value=""
              onChange={(e) => {
                if (!e.target.value) return;
                categoryTouched.current = true;
                setCategory(e.target.value);
              }}
            >
              <option value="" disabled hidden>
                Mais categorias
              </option>
              {orderedCategories(categories).map((c) => (
                <option key={c.id} value={c.id}>
                  {categoryLabel(c, categories)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </fieldset>
      <div className="entry-grid">
        <label>
          Data
          <input
            type="date"
            name="date"
            required
            value={date}
            disabled={locked}
            onChange={(e) => {
              setDate(e.target.value);
              manual.current.date = e.target.value;
            }}
          />
        </label>
        <Choice
          name="owner"
          legend="Visibilidade"
          value={owner}
          disabled={locked}
          onChange={setOwner}
          options={[
            { value: "shared", label: ownerLabel.shared },
            { value: "me", label: ownerLabel.me },
          ]}
        />
      </div>
      {payerApplies && (
        <Choice
          name="paidBy"
          legend="Quem pagou"
          className="entry-payer"
          value={payer}
          onChange={setPayer}
          options={[
            ...(initial.paidBy !== undefined
              ? [{ value: "", label: "Não informado" }]
              : []),
            ...[viewer, (viewer === 1 ? 2 : 1) as Slot].map((slot) => ({
              value: String(slot),
              label: memberLabel(state, slot),
            })),
          ]}
        />
      )}
      {!editing && dated(type) && !future && (
        <label className="entry-unpaid">
          <input
            type="checkbox"
            role="switch"
            name="unpaid"
            checked={unpaid}
            onChange={(e) => setUnpaid(e.target.checked)}
          />
          <span className="cal-switch" aria-hidden="true" />
          <span>
            <strong>{type === "income" ? "Ainda não recebi" : "Ainda não paguei"}</strong>
            <small>
              Vai para {type === "income" ? "A receber" : "A pagar"} no
              Calendário e só entra no saldo quando você marcar.
            </small>
          </span>
        </label>
      )}
      {!editing && future && (
        <p className="future-launch-note" role="status">
          <CalendarDays size={15} />
          <span>
            Data futura: vai para o <strong>Calendário</strong> como{" "}
            {type === "income" ? "entrada prevista" : "pagamento agendado"}
            {owner === "me" ? " só seu" : " da casa"} e só entra no saldo
            quando for marcado como {type === "income" ? "recebido" : "pago"}.
          </span>
        </p>
      )}
      <details
        className="entry-more"
        open={Boolean(initial.tags?.length || initial.note)}
        onToggle={(e) => {
          // Opened near the bottom: bring it above the sticky button.
          if (e.currentTarget.open)
            e.currentTarget.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }}
      >
        <summary>
          <Hash size={14} aria-hidden="true" /> Etiquetas e observação
          <small>opcional</small>
        </summary>
        <label>
          Etiquetas
          <input
            name="tags"
            list={`${id}-tags`}
            maxLength={200}
            autoComplete="off"
            placeholder="Ex.: viagem-floripa, reforma"
            defaultValue={initial.tags?.join(", ")}
          />
          <small>
            Separe com vírgula. Juntam gastos de categorias e meses diferentes
            em Relatórios.
          </small>
        </label>
        <datalist id={`${id}-tags`}>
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
            defaultValue={initial.note}
          />
        </label>
      </details>
      {children}
      <div className={cn("entry-submit", editing && "edit-actions")}>
        {twin && (
          <p className="entry-twin" role="status">
            Já existe “{twin.description}” de {brl(cents)} em{" "}
            {twin.date.split("-").reverse().join("/")}. Salvar lança outro igual.
          </p>
        )}
        {editing ? (
          <>
            <Button
              type="button"
              variant="outline"
              className="danger-button"
              disabled={busy}
              onClick={onDelete}
            >
              <Trash2 size={15} /> Excluir
            </Button>
            <Button disabled={busy}>
              Salvar alterações <Check size={16} />
            </Button>
          </>
        ) : (
          <Button className="form-submit" disabled={busy}>
            {future
              ? "Agendar no calendário"
              : pending
                ? type === "income"
                  ? "Salvar em A receber"
                  : "Salvar em A pagar"
                : "Salvar lançamento"}{" "}
            <Check size={16} />
          </Button>
        )}
      </div>
    </form>
  );
}
