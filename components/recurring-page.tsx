"use client";
import { useInk } from "@/lib/theme";
import { useState, type FormEvent } from "react";
import { categoryLabel, orderedCategories } from "@/lib/categories";
import {
  CalendarClock,
  Check,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  Tv,
  X,
} from "@/components/icons";
import { Button, cn } from "./ui/button";
import type { State } from "@/lib/domain";
import { emptyPlanning, type Planning } from "@/lib/planning";
import type { CalendarStatus } from "@/lib/calendar";
import {
  presets,
  recurringItems,
  recurringSuggestions,
  recurringSummary,
  type Bill,
  type RecurringType,
} from "@/lib/recurring";
import { parseReais } from "@/lib/transaction-filters";
import { brl } from "@/lib/money";
import EmptyState from "./empty-state";
import { Stat, StatStrip } from "./stat";
import { categoryIcon } from "./category-icons";

// Hidden as "R$ •••" in discreet mode.
const money = (n: number) => brl(n || 0);
const reais = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
const statusText: Record<CalendarStatus, string> = {
  paid: "Paga",
  overdue: "Vencida",
  today: "Vence hoje",
  upcoming: "A vencer",
};
const typeText: Record<RecurringType, { title: string; empty: string }> = {
  subscription: {
    title: "Assinaturas",
    empty: "Streaming, música, nuvem, academia… o que é cobrado todo mês.",
  },
  bill: {
    title: "Contas fixas",
    empty: "Aluguel, condomínio, luz, água, internet…",
  },
};

type Draft = {
  type: RecurringType;
  name: string;
  amount: string;
  day: string;
  category: string;
};
const blank = (type: RecurringType): Draft => ({
  type,
  name: "",
  amount: "",
  day: "",
  category: type === "subscription" ? "leisure" : "home",
});

export default function RecurringPage({
  state,
  month,
  today,
  busy,
  save,
  removeBill,
  markPaid,
  notify,
}: {
  state: State;
  month: string;
  today: string;
  busy: boolean;
  save: (planning: Planning) => Promise<boolean>;
  removeBill: (id: string) => Promise<boolean>;
  markPaid: (
    item: { kind: "bill"; sourceId: string; date: string },
    paid: boolean,
    record: boolean,
  ) => Promise<boolean>;
  /** With `undo`, the toast also offers "Desfazer". */
  notify: (text: string, undo?: () => Promise<unknown>) => void;
}) {
  const ink = useInk();
  const planning = state.planning ?? emptyPlanning();
  const items = recurringItems(planning, month, today),
    summary = recurringSummary(planning, month, today),
    suggestions = recurringSuggestions(state);
  const categories = orderedCategories(state.categories)
    .filter((c) => c.id !== "income")
    .map((c) => ({ ...c, name: categoryLabel(c, state.categories) }));
  const [draft, setDraft] = useState<Draft>(blank("subscription")),
    [editing, setEditing] = useState<string | null>(null),
    [error, setError] = useState(""),
    // The add form stays closed until asked for (or a suggestion is used).
    [adding, setAdding] = useState(false);

  /** A valid bill from the form fields, or an error message. */
  function read(form: Draft): Omit<Bill, "id" | "paidMonths"> | string {
    const name = form.name.trim(),
      amount = parseReais(form.amount),
      day = Number(form.day);
    if (!name) return "Informe o nome.";
    if (!amount) return "Informe o valor mensal.";
    if (!Number.isInteger(day) || day < 1 || day > 31)
      return "Informe o dia da cobrança (1 a 31).";
    return {
      name,
      amount,
      day,
      type: form.type,
      ...(categories.some((c) => c.id === form.category)
        ? { category: form.category }
        : {}),
    };
  }

  /** Opens the add form and puts the cursor in its first field. */
  function startAdding() {
    setAdding(true);
    requestAnimationFrame(() => {
      const name = document.querySelector<HTMLInputElement>(
        ".recurring-add input",
      );
      name?.scrollIntoView({ behavior: "smooth", block: "center" });
      name?.focus({ preventScroll: true });
    });
  }

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const bill = read(draft);
    if (typeof bill === "string") {
      setError(bill);
      return;
    }
    setError("");
    const id = crypto.randomUUID();
    if (
      await save({
        ...planning,
        bills: [...planning.bills, { id, paidMonths: [], ...bill }],
      })
    ) {
      notify(`Recorrente adicionada: ${bill.name}.`, async () => {
        if (await removeBill(id)) notify(`Recorrente desfeita: ${bill.name}.`);
      });
      setDraft(blank(draft.type));
    }
  }

  return (
    <div className="recurring-page">
      {summary.count === 0 ? (
        <EmptyState
          icon={Repeat}
          title="Nenhuma conta fixa ainda"
          actions={
            !adding && (
              <Button onClick={startAdding}>
                <Plus size={16} aria-hidden="true" /> Cadastrar a primeira
              </Button>
            )
          }
        >
          Cadastre aluguel, luz, internet e assinaturas uma vez: elas aparecem
          todo mês no Calendário, entram na previsão e avisam antes de vencer.
        </EmptyState>
      ) : (
      <StatStrip label="Resumo das recorrentes" className="recurring-stats">
        <Stat
          as="article"
          className="recurring-stat main"
          label="Por mês"
          value={money(summary.monthly)}
          meta={`${summary.count} ${summary.count === 1 ? "item recorrente" : "itens recorrentes"}`}
        />
        <Stat
          as="article"
          className="recurring-stat"
          label="Por ano"
          value={money(summary.yearly)}
          meta="Se nada mudar em 12 meses"
        />
        <Stat
          as="article"
          className="recurring-stat"
          label="Assinaturas"
          value={money(summary.subscriptions.total)}
          meta={`${summary.subscriptions.count} ${summary.subscriptions.count === 1 ? "assinatura" : "assinaturas"}`}
        />
        <Stat
          as="article"
          className="recurring-stat"
          label="Pagas neste mês"
          value={`${summary.paid.count} de ${summary.count}`}
          meta={`${money(summary.paid.total)} já pagos`}
        />
      </StatStrip>
      )}

      <div className="recurring-grid">
        <div className="recurring-lists">
          {(summary.count
            ? (["subscription", "bill"] as RecurringType[])
            : []
          ).map((type) => {
            const list = items.filter((b) => b.type === type);
            return (
              <section
                key={type}
                className="panel recurring-list"
                aria-labelledby={`recurring-${type}`}
              >
                <div className="panel-heading">
                  <div>
                    <h2 id={`recurring-${type}`}>
                      {type === "subscription" ? (
                        <Tv size={16} />
                      ) : (
                        <Repeat size={16} />
                      )}
                      {typeText[type].title}
                      <span className="count-badge">{list.length}</span>
                    </h2>
                    <p>
                      {list.length
                        ? `${money(list.reduce((s, b) => s + b.amount, 0))} por mês`
                        : typeText[type].empty}
                    </p>
                  </div>
                </div>
                {list.length > 0 && (
                  <ul>
                    {list.map((b) => {
                      const category = state.categories.find(
                        (c) => c.id === b.category,
                      );
                      if (editing === b.id)
                        return (
                          <li key={b.id} className="recurring-item editing">
                            <EditForm
                              bill={b}
                              categories={categories}
                              busy={busy}
                              read={read}
                              onCancel={() => setEditing(null)}
                              onSave={async (next) => {
                                if (
                                  await save({
                                    ...planning,
                                    bills: planning.bills.map((x) =>
                                      x.id === b.id ? { ...x, ...next } : x,
                                    ),
                                  })
                                ) {
                                  setEditing(null);
                                  notify("Recorrente atualizada.");
                                }
                              }}
                              onRemove={async () => {
                                if (
                                  !window.confirm(
                                    `Remover "${b.name}" das recorrentes? Os lançamentos já feitos continuam em Transações.`,
                                  )
                                )
                                  return;
                                if (await removeBill(b.id)) {
                                  setEditing(null);
                                  notify(`Recorrente removida: ${b.name}.`);
                                }
                              }}
                            />
                          </li>
                        );
                      return (
                        <li
                          key={b.id}
                          className={cn("recurring-item", b.status)}
                        >
                          {(() => {
                            const Icon = categoryIcon(b.category ?? "other", state.categories);
                            return (
                              <span
                                className="recurring-icon"
                                style={{ color: ink(category) }}
                                aria-hidden="true"
                              >
                                <Icon size={18} />
                              </span>
                            );
                          })()}
                          <div className="recurring-name">
                            <strong>{b.name}</strong>
                            <small>
                              Todo dia {b.day}
                              {category ? ` · ${category.name}` : ""}
                            </small>
                          </div>
                          <div className="recurring-amount">
                            <strong>{money(b.amount)}</strong>
                            <small className={cn("recurring-status", b.status)}>
                              {b.status === "paid" && <Check size={12} />}
                              {statusText[b.status]}
                            </small>
                          </div>
                          <div className="recurring-actions">
                            {b.status === "paid" ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={async () => {
                                  if (
                                    await markPaid(
                                      {
                                        kind: "bill",
                                        sourceId: b.id,
                                        date: b.date,
                                      },
                                      false,
                                      true,
                                    )
                                  )
                                    notify(
                                      "Pagamento desmarcado. A despesa que ele lançou foi removida.",
                                    );
                                }}
                              >
                                Desmarcar
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                title="Marca como paga neste mês e lança a despesa em Transações"
                                onClick={async () => {
                                  if (
                                    await markPaid(
                                      {
                                        kind: "bill",
                                        sourceId: b.id,
                                        date: b.date,
                                      },
                                      true,
                                      true,
                                    )
                                  )
                                    notify(
                                      `Pagamento lançado em Transações: ${b.name}.`,
                                    );
                                }}
                              >
                                Pagar e lançar
                              </Button>
                            )}
                            <button
                              type="button"
                              className="recurring-edit"
                              aria-label={`Editar ${b.name}`}
                              disabled={busy}
                              onClick={() => setEditing(b.id)}
                            >
                              <Pencil size={14} />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>

        <div className="recurring-side">
          <section className="panel recurring-add">
            {!adding ? (
              <Button
                variant="outline"
                className="recurring-open"
                onClick={() => setAdding(true)}
              >
                <Plus size={15} /> Adicionar conta ou assinatura
              </Button>
            ) : (
            <>
            <div className="panel-heading">
              <div>
                <h2>
                  <Plus size={16} /> Adicionar recorrente
                </h2>
                <p>Aparece no Calendário todo mês, no dia da cobrança.</p>
              </div>
              <button
                type="button"
                className="cal-form-close"
                aria-label="Fechar o formulário"
                onClick={() => setAdding(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={add}>
              <div
                className="recurring-type"
                role="radiogroup"
                aria-label="Tipo de recorrente"
              >
                {(["subscription", "bill"] as RecurringType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    role="radio"
                    aria-checked={draft.type === type}
                    onClick={() =>
                      setDraft((d) =>
                        d.type === type
                          ? d
                          : { ...blank(type), amount: d.amount },
                      )
                    }
                  >
                    {type === "subscription" ? "Assinatura" : "Conta fixa"}
                  </button>
                ))}
              </div>
              <div
                className="recurring-presets"
                role="group"
                aria-label="Sugestões rápidas"
              >
                {presets[draft.type]
                  .filter(
                    (p) =>
                      !planning.bills.some(
                        (b) => b.name.toLowerCase() === p.name.toLowerCase(),
                      ),
                  )
                  .map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      className={cn(draft.name === p.name && "selected")}
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          name: p.name,
                          category: p.category,
                        }))
                      }
                    >
                      {p.name}
                    </button>
                  ))}
              </div>
              <label>
                Nome
                <input
                  value={draft.name}
                  maxLength={80}
                  placeholder={
                    draft.type === "subscription"
                      ? "Ex.: Netflix"
                      : "Ex.: Aluguel"
                  }
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, name: e.target.value }))
                  }
                />
              </label>
              <div className="recurring-fields">
                <label>
                  Valor por mês (R$)
                  <input
                    value={draft.amount}
                    inputMode="decimal"
                    placeholder="0,00"
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, amount: e.target.value }))
                    }
                  />
                </label>
                <label>
                  Dia da cobrança
                  <input
                    value={draft.day}
                    inputMode="numeric"
                    placeholder="1 a 31"
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, day: e.target.value }))
                    }
                  />
                </label>
              </div>
              <label>
                Categoria
                <select
                  value={draft.category}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, category: e.target.value }))
                  }
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              {error && (
                <p className="recurring-error" role="alert">
                  {error}
                </p>
              )}
              <Button disabled={busy}>
                <Plus size={15} />
                Adicionar{" "}
                {draft.type === "subscription" ? "assinatura" : "conta"}
              </Button>
            </form>
            </>
            )}
          </section>

          {suggestions.length > 0 && (
            <section className="panel recurring-suggest">
              <div className="panel-heading">
                <div>
                  <h2>
                    <Repeat size={16} /> Encontradas nos lançamentos
                  </h2>
                  <p>Gastos que se repetem há 3 meses ou mais.</p>
                </div>
              </div>
              <ul>
                {suggestions.map((s) => (
                  <li key={s.name}>
                    <div>
                      <strong>{s.name}</strong>
                      <small>
                        {money(s.amount)} · dia {s.day} · {s.months} meses
                      </small>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        setDraft({
                          type: "subscription",
                          name: s.name,
                          amount: reais(s.amount),
                          day: String(s.day),
                          category: categories.some((c) => c.id === s.category)
                            ? s.category
                            : "leisure",
                        });
                        setError("");
                        setAdding(true);
                        document
                          .querySelector(".recurring-add")
                          ?.scrollIntoView({
                            behavior: "smooth",
                            block: "start",
                          });
                      }}
                    >
                      Usar
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="recurring-note">
            <CalendarClock size={14} />
            &ldquo;Pagar e lançar&rdquo; marca como paga no mês e registra a
            despesa da casa em Transações, como no Calendário.
          </p>
        </div>
      </div>
    </div>
  );
}

function EditForm({
  bill,
  categories,
  busy,
  read,
  onSave,
  onCancel,
  onRemove,
}: {
  bill: Bill;
  categories: State["categories"];
  busy: boolean;
  read: (form: Draft) => Omit<Bill, "id" | "paidMonths"> | string;
  onSave: (next: Omit<Bill, "id" | "paidMonths">) => Promise<void>;
  onCancel: () => void;
  onRemove: () => Promise<void>;
}) {
  const [form, setForm] = useState<Draft>({
      type: bill.type ?? "bill",
      name: bill.name,
      amount: reais(bill.amount),
      day: String(bill.day),
      category: bill.category ?? "",
    }),
    [error, setError] = useState("");
  return (
    <form
      className="recurring-edit-form"
      aria-label={`Editar ${bill.name}`}
      onSubmit={async (e) => {
        e.preventDefault();
        const next = read(form);
        if (typeof next === "string") {
          setError(next);
          return;
        }
        // Spelled out so a cleared category replaces the old one.
        await onSave({ ...next, category: next.category });
      }}
    >
      <div className="recurring-fields wide">
        <label>
          Nome
          <input
            value={form.name}
            maxLength={80}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
        </label>
        <label>
          Valor (R$)
          <input
            value={form.amount}
            inputMode="decimal"
            onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
          />
        </label>
        <label>
          Dia
          <input
            value={form.day}
            inputMode="numeric"
            onChange={(e) => setForm((f) => ({ ...f, day: e.target.value }))}
          />
        </label>
        <label>
          Tipo
          <select
            value={form.type}
            onChange={(e) =>
              setForm((f) => ({ ...f, type: e.target.value as RecurringType }))
            }
          >
            <option value="subscription">Assinatura</option>
            <option value="bill">Conta fixa</option>
          </select>
        </label>
        <label>
          Categoria
          <select
            value={form.category}
            onChange={(e) =>
              setForm((f) => ({ ...f, category: e.target.value }))
            }
          >
            <option value="">Pelas regras</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p className="recurring-error" role="alert">
          {error}
        </p>
      )}
      <div className="recurring-edit-actions">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="danger-button"
          disabled={busy}
          onClick={() => void onRemove()}
        >
          <Trash2 size={14} /> Remover
        </Button>
        <span />
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          <X size={14} /> Cancelar
        </Button>
        <Button size="sm" disabled={busy}>
          <Check size={14} /> Salvar
        </Button>
      </div>
    </form>
  );
}
