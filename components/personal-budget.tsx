"use client";
import { useInk } from "@/lib/theme";
import { useState } from "react";
import { Button } from "./ui/button";
import type { State } from "@/lib/domain";
import { parseAmount } from "@/lib/import";
import {
  bucketLabels,
  bucketOf,
  defaultSplit,
  emptyPersonalBudget,
  personalBudgetHistory,
  personalBudgetSummary,
  type BucketId,
  type PersonalBudget,
} from "@/lib/personal-budget";
import { brl } from "@/lib/money";

// Hidden as "R$ •••" in discreet mode.
const money = (n: number) => brl(n || 0);
const centsToInput = (value: number) =>
  value ? (value / 100).toFixed(2).replace(".", ",") : "";
const hints: Record<BucketId, string> = {
  needs: "Moradia, mercado, transporte, saúde e contas que não dá para cortar.",
  wants: "Lazer, compras, restaurantes, assinaturas e tudo que é escolha.",
  savings: "Reserva de emergência, investimentos e metas.",
};
const buckets: BucketId[] = ["needs", "wants", "savings"];

export default function PersonalBudgetView({
  state,
  month,
  save,
}: {
  state: State;
  month: string;
  save: (budget: PersonalBudget) => Promise<boolean>;
}) {
  const ink = useInk();
  const saved = state.personalBudget ?? emptyPersonalBudget(),
    [draft, setDraft] = useState<PersonalBudget>(saved),
    [incomeText, setIncomeText] = useState(centsToInput(saved.income)),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const total = draft.split.needs + draft.split.wants + draft.split.savings,
    valid = total === 100,
    dirty = JSON.stringify(draft) !== JSON.stringify(saved),
    summary = personalBudgetSummary(state, draft, month),
    history = personalBudgetHistory(state, draft, month),
    categories = state.categories.filter((c) => c.id !== "income");

  function setIncome(text: string) {
    setIncomeText(text);
    try {
      const cents = text.trim() ? parseAmount(text) : 0;
      if (cents >= 0) setDraft((d) => ({ ...d, income: cents }));
    } catch {
      /* Keep the last valid amount while the person is typing. */
    }
  }
  function setPercent(id: BucketId, text: string) {
    const value = Math.max(0, Math.min(100, Math.round(Number(text) || 0)));
    setDraft((d) => ({ ...d, split: { ...d.split, [id]: value } }));
  }
  async function submit() {
    if (!valid) return;
    setBusy(true);
    setMessage("");
    try {
      if (await save(draft)) setMessage("Orçamento pessoal salvo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="personal-budget">
      <section className="panel pb-setup">
        <div className="pb-setup-head">
          <div>
            <h2>Sua renda e a divisão</h2>
            <p className="muted">
              Só você vê este orçamento. O outro membro da casa não vê sua renda
              nem esta divisão.
            </p>
          </div>
          <span className={valid ? "pb-total" : "pb-total invalid"}>
            Total {total}%
          </span>
        </div>
        <div className="pb-fields">
          <label className="pb-income">
            Quanto você ganha por mês (R$)
            <input
              inputMode="decimal"
              placeholder="0,00"
              value={incomeText}
              onChange={(e) => setIncome(e.target.value)}
            />
          </label>
          {buckets.map((id) => (
            <label key={id}>
              {bucketLabels[id]} (%)
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={draft.split[id]}
                onChange={(e) => setPercent(id, e.target.value)}
              />
              <small>{money(summary.planned[id])} por mês</small>
            </label>
          ))}
        </div>
        <div className="pb-split" aria-hidden="true">
          {buckets.map((id) => (
            <i
              key={id}
              className={id}
              style={{
                width: `${(draft.split[id] / Math.max(total, 100)) * 100}%`,
              }}
            >
              {draft.split[id] >= 8 && `${draft.split[id]}%`}
            </i>
          ))}
        </div>
        {!valid && (
          <p className="pb-warning" role="alert">
            As três partes precisam somar 100%. Hoje somam {total}%.
          </p>
        )}
        <div className="pb-actions">
          <Button disabled={busy || !valid || !dirty} onClick={submit}>
            Salvar orçamento
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              setDraft((d) => ({ ...d, split: { ...defaultSplit } }))
            }
          >
            Usar 50/30/20
          </Button>
          {dirty && valid && (
            <span className="muted">Alterações ainda não salvas.</span>
          )}
          {message && !dirty && <span role="status">{message}</span>}
        </div>
      </section>

      {draft.income > 0 && (
        <section className="panel settings-card">
          <div className="panel-heading">
            <div>
              <h2>Sugestão inteligente dos últimos meses</h2>
              <p>
                Média dos gastos pessoais e compartilhados incluídos no orçamento.
              </p>
            </div>
          </div>
          <div className="advanced-stats">
            <article>
              <span>Média em necessidades</span>
              <strong>{money(history.needs)}</strong>
            </article>
            <article>
              <span>Média em desejos</span>
              <strong>{money(history.wants)}</strong>
            </article>
            <article>
              <span>Excesso médio disponível</span>
              <strong>{money(history.available)}</strong>
            </article>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              const needs = Math.min(
                100,
                Math.round((history.needs / Math.max(draft.income, 1)) * 100),
              );
              const wants = Math.min(
                100 - needs,
                Math.round((history.wants / Math.max(draft.income, 1)) * 100),
              );
              setDraft((d) => ({
                ...d,
                split: { needs, wants, savings: 100 - needs - wants },
              }));
            }}
          >
            Aplicar médias
          </Button>
        </section>
      )}

      <div className="pb-buckets">
        {buckets.map((id) => {
          const planned = summary.planned[id];
          const used =
            id === "savings"
              ? Math.max(0, summary.left)
              : summary.spent[id as "needs" | "wants"];
          const ratio = planned > 0 ? used / planned : 0;
          const over = id !== "savings" && used > planned && planned > 0;
          return (
            <section key={id} className={`panel pb-bucket ${id}`}>
              <div className="pb-bucket-head">
                <h2>{bucketLabels[id]}</h2>
                <span className="subtle-chip">{draft.split[id]}%</span>
              </div>
              <p className="muted pb-hint">{hints[id]}</p>
              {draft.income ? (
                <>
                  <div className="pb-numbers">
                    <strong>{money(used)}</strong>
                    <span>
                      {id === "savings" ? "sobram · meta de" : "gastos de"}{" "}
                      {money(planned)}
                    </span>
                  </div>
                  <div className="progress-track">
                    <i
                      style={{
                        width: `${Math.min(100, ratio * 100)}%`,
                        background: over ? "#f47b91" : undefined,
                      }}
                    />
                  </div>
                  <p className={over ? "pb-status over" : "pb-status"}>
                    {id === "savings"
                      ? summary.left >= planned
                        ? `Dá para guardar a meta do mês, e ainda sobram ${money(summary.left - planned)}.`
                        : summary.left > 0
                          ? `Faltam ${money(planned - summary.left)} para a meta de guardar ${money(planned)}.`
                          : "Os gastos do mês já passaram da sua renda."
                      : over
                        ? `${money(used - planned)} acima do planejado.`
                        : `Ainda pode gastar ${money(planned - used)}.`}
                  </p>
                </>
              ) : (
                <p className="pb-status">
                  Informe quanto ganha para calcular esta parte.
                </p>
              )}
            </section>
          );
        })}
      </div>

      <details className="panel pb-categories">
        <summary>
          <h2>O que conta em cada parte</h2>
          <small>Necessidade ou desejo por categoria</small>
        </summary>
        <p className="muted">
          Contam os seus lançamentos pessoais do mês. Transferências e
          pagamentos de fatura não contam como gasto.
        </p>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={draft.includeShared}
            onChange={(e) =>
              setDraft((d) => ({ ...d, includeShared: e.target.checked }))
            }
          />
          Incluir também as despesas compartilhadas da casa
        </label>
        <div className="pb-category-list">
          {categories.map((c) => (
            <label key={c.id} className="pb-category">
              <span>
                <i style={{ background: ink(c.color) }} />
                {c.name}
              </span>
              <select
                aria-label={`Parte do orçamento para ${c.name}`}
                value={bucketOf(draft, c.id)}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    categories: {
                      ...d.categories,
                      [c.id]: e.target.value as "needs" | "wants",
                    },
                  }))
                }
              >
                <option value="needs">Necessidade</option>
                <option value="wants">Desejo</option>
              </select>
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}
