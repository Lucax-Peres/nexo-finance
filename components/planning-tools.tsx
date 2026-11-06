"use client";
import { useState, type FormEvent } from "react";
import { Button } from "./ui/button";
import type { State, Transaction } from "@/lib/domain";
import {
  emptyPlanning,
  planningSchema,
  cardInstallments,
  invoice,
  proportionalSplit,
  type Planning,
} from "@/lib/planning";
import { parseAmount } from "@/lib/import";
const money = (value: number) =>
  (value / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export default function PlanningTools({
  state,
  month,
  save,
  add,
}: {
  state: State;
  month: string;
  save: (planning: Planning) => Promise<boolean>;
  add: (rows: Transaction[]) => Promise<boolean>;
}) {
  const p = state.planning ?? emptyPlanning(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function submit(
    e: FormEvent<HTMLFormElement>,
    kind: "goal" | "bill" | "card" | "incomes" | "purchase",
  ) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    setBusy(true);
    setMessage("");
    try {
      const next = structuredClone(p),
        name = String(f.get("name") ?? "").trim();
      if (kind === "goal")
        next.goals.push({
          id: crypto.randomUUID(),
          name,
          target: parseAmount(f.get("target")),
          saved: parseAmount(f.get("saved") || "0"),
          deadline: String(f.get("deadline")),
        });
      if (kind === "bill")
        next.bills.push({
          id: crypto.randomUUID(),
          name,
          amount: parseAmount(f.get("amount")),
          day: Number(f.get("day")),
          paidMonths: [],
        });
      if (kind === "card")
        next.cards.push({
          id: crypto.randomUUID(),
          name,
          limit: parseAmount(f.get("limit")),
          closingDay: Number(f.get("closingDay")),
          dueDay: Number(f.get("dueDay")),
        });
      if (kind === "incomes")
        next.incomes = [
          parseAmount(f.get("first")),
          parseAmount(f.get("second")),
        ];
      let success = false;
      if (kind === "purchase") {
        const card = p.cards.find((c) => c.id === f.get("card"));
        if (!card) throw Error("Selecione um cartão.");
        const amount = parseAmount(f.get("amount"));
        if (amount <= 0) throw Error("Informe um valor positivo.");
        const base: Transaction = {
          id: crypto.randomUUID(),
          date: String(f.get("date")),
          description: name,
          amount: -amount,
          category: String(f.get("category")),
          owner: f.get("owner") === "me" ? "me" : "shared",
          account: card.name,
          cardId: card.id,
        };
        const rows = cardInstallments(
          base,
          Number(f.get("count")),
          card.closingDay,
        );
        if (!name) throw Error("Informe a descrição.");
        // Typed on purpose: identical or previously deleted purchases must not make the save a no-op.
        success = await add(
          rows.map((row) => ({ ...row, externalId: `manual:${row.id}` })),
        );
      } else success = await save(planningSchema.parse(next));
      if (success) {
        form.reset();
        setMessage("Salvo.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Revise os campos.");
    } finally {
      setBusy(false);
    }
  }
  const shared = Math.abs(
      state.transactions
        .filter(
          (t) =>
            t.owner === "shared" &&
            t.date.startsWith(month) &&
            t.amount < 0 &&
            t.kind !== "transfer" &&
            t.kind !== "card_payment",
        )
        .reduce((sum, t) => sum + t.amount, 0),
    ),
    split = proportionalSplit(shared, p.incomes);
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/Cuiaba",
  });
  return (
    <div className="planning-grid">
      {message && (
        <p role="status" className="inline-note">
          {message}
        </p>
      )}
      <section className="panel settings-card">
        <h2>Divisão proporcional da casa</h2>
        <p>
          Informe rendas de referência que ambos concordam em compartilhar. Isso
          não revela os lançamentos pessoais de ninguém.
        </p>
        <form className="tool-form" onSubmit={(e) => submit(e, "incomes")}>
          <label>
            Renda de referência · membro 1
            <input
              name="first"
              inputMode="decimal"
              required
              defaultValue={(p.incomes[0] / 100).toFixed(2)}
            />
          </label>
          <label>
            Renda de referência · membro 2
            <input
              name="second"
              inputMode="decimal"
              required
              defaultValue={(p.incomes[1] / 100).toFixed(2)}
            />
          </label>
          <Button disabled={busy}>Atualizar divisão</Button>
        </form>
        <p>
          {month}: membro 1 {money(split[0])} · membro 2 {money(split[1])}.
        </p>
        <small className="muted">
          Sem rendas informadas, a divisão é de 50% para cada membro.
        </small>
      </section>
      <section className="panel settings-card">
        <h2>Metas da casa</h2>
        {p.goals.map((g) => (
          <div className="planning-item" key={g.id}>
            <strong>{g.name}</strong>
            <p>
              {money(g.saved)} de {money(g.target)} · até{" "}
              {g.deadline.split("-").reverse().join("/")}
            </p>
            <progress
              max={g.target}
              value={Math.min(g.saved, g.target)}
              aria-label={`Progresso de ${g.name}`}
            />
            <form
              className="tool-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const saved = parseAmount(
                  new FormData(e.currentTarget).get("saved"),
                );
                if (saved < 0) return;
                await save({
                  ...p,
                  goals: p.goals.map((x) =>
                    x.id === g.id ? { ...x, saved } : x,
                  ),
                });
              }}
            >
              <label>
                Total reservado (R$)
                <input
                  name="saved"
                  defaultValue={(g.saved / 100).toFixed(2)}
                  required
                  inputMode="decimal"
                />
              </label>
              <Button variant="outline" size="sm">
                Atualizar reserva
              </Button>
            </form>
          </div>
        ))}
        <details>
          <summary>Nova meta</summary>
          <form className="tool-form" onSubmit={(e) => submit(e, "goal")}>
            <label>
              Nome
              <input name="name" required maxLength={80} />
            </label>
            <label>
              Valor desejado (R$)
              <input name="target" required inputMode="decimal" />
            </label>
            <label>
              Já reservado (R$)
              <input name="saved" inputMode="decimal" defaultValue="0" />
            </label>
            <label>
              Prazo
              <input name="deadline" type="date" required />
            </label>
            <Button disabled={busy}>Criar meta</Button>
          </form>
        </details>
        <p className="muted">Valores reservados são informados manualmente.</p>
      </section>
      <section className="panel settings-card">
        <h2>Contas recorrentes</h2>
        <p>
          Controle de vencimentos. Marcar como paga não cria uma transação;
          importe ou registre a despesa separadamente.
        </p>
        {p.bills.map((b) => {
          const day = Math.min(
              b.day,
              new Date(
                Number(month.slice(0, 4)),
                Number(month.slice(5)),
                0,
              ).getDate(),
            ),
            due = `${month}-${String(day).padStart(2, "0")}`,
            paid = b.paidMonths.includes(month);
          return (
            <div className="planning-item" key={b.id}>
              <strong>
                {b.name} · {money(b.amount)}
              </strong>
              <p>
                {paid
                  ? "Paga"
                  : due < today
                    ? "Vencida"
                    : due === today
                      ? "Vence hoje"
                      : "A vencer"}{" "}
                · {due.split("-").reverse().join("/")}
              </p>
              <Button
                disabled={busy}
                variant="outline"
                size="sm"
                onClick={async () => {
                  setBusy(true);
                  try {
                    await save({
                      ...p,
                      bills: p.bills.map((x) =>
                        x.id === b.id
                          ? {
                              ...x,
                              paidMonths: paid
                                ? x.paidMonths.filter((m) => m !== month)
                                : [...x.paidMonths, month],
                            }
                          : x,
                      ),
                    });
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {paid ? "Desmarcar pagamento" : "Marcar como paga"}
              </Button>
            </div>
          );
        })}
        <details>
          <summary>Nova conta recorrente</summary>
          <form className="tool-form" onSubmit={(e) => submit(e, "bill")}>
            <label>
              Descrição
              <input name="name" required maxLength={80} />
            </label>
            <label>
              Valor mensal (R$)
              <input name="amount" inputMode="decimal" required />
            </label>
            <label>
              Dia do vencimento
              <input name="day" type="number" min={1} max={31} required />
            </label>
            <Button disabled={busy}>Adicionar conta</Button>
          </form>
        </details>
      </section>
      <section className="panel settings-card">
        <h2>Cartões e faturas</h2>
        <p>
          Compras entram nas despesas; pagamento de fatura é uma movimentação
          entre contas e fica fora das despesas. Os totais abaixo consideram
          apenas lançamentos visíveis.
        </p>
        {p.cards.map((c) => {
          const bill = invoice(state.transactions, c.id, month, c.closingDay);
          return (
            <div className="planning-item" key={c.id}>
              <strong>{c.name}</strong>
              <p>
                Fechamento dia {c.closingDay} · vencimento dia {c.dueDay} do mês
                seguinte ao ciclo {month}.
              </p>
              <p>
                Compras {money(bill.purchases)} · pago {money(bill.paid)} · em
                aberto {money(bill.outstanding)}
              </p>
              <p>Limite informado: {money(c.limit)}</p>
              {bill.outstanding > c.limit && c.limit > 0 && (
                <p role="status">
                  As compras em aberto ultrapassam o limite informado.
                </p>
              )}
              {bill.paid > bill.purchases && (
                <p role="status">
                  Há pagamentos sem compras correspondentes neste ciclo. Confira
                  se a fatura foi importada.
                </p>
              )}
              <form
                className="tool-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  try {
                    const amount = parseAmount(f.get("amount"));
                    if (amount <= 0) throw Error();
                    await add([
                      {
                        id: crypto.randomUUID(),
                        date: String(f.get("date")),
                        description: `Pagamento da fatura · ${c.name}`,
                        amount: -amount,
                        owner: "shared",
                        category: "other",
                        account: "Conta principal",
                        kind: "card_payment",
                        cardId: c.id,
                        statementMonth: month,
                        externalId: `manual:${crypto.randomUUID()}`,
                      },
                    ]);
                  } catch {
                    setMessage("Revise a data e o valor do pagamento.");
                  }
                }}
              >
                <label>
                  Valor pago (R$)
                  <input name="amount" required inputMode="decimal" />
                </label>
                <label>
                  Data do pagamento
                  <input
                    type="date"
                    name="date"
                    required
                    defaultValue={today}
                  />
                </label>
                <Button variant="outline" size="sm">
                  Registrar pagamento deste ciclo
                </Button>
              </form>
            </div>
          );
        })}
        <details>
          <summary>Adicionar cartão</summary>
          <form className="tool-form" onSubmit={(e) => submit(e, "card")}>
            <label>
              Apelido do cartão
              <input name="name" required maxLength={80} />
            </label>
            <label>
              Dia de fechamento
              <input
                name="closingDay"
                required
                type="number"
                min={1}
                max={31}
              />
            </label>
            <label>
              Dia de vencimento no mês seguinte
              <input name="dueDay" required type="number" min={1} max={31} />
            </label>
            <label>
              Limite (R$)
              <input name="limit" inputMode="decimal" required />
            </label>
            <Button disabled={busy}>Salvar cartão</Button>
          </form>
        </details>
        {p.cards.length > 0 && (
          <details>
            <summary>Registrar compra parcelada</summary>
            <form className="tool-form" onSubmit={(e) => submit(e, "purchase")}>
              <label>
                Descrição
                <input name="name" required maxLength={180} />
              </label>
              <label>
                Cartão
                <select name="card">
                  {p.cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Valor total (R$)
                <input name="amount" required inputMode="decimal" />
              </label>
              <label>
                Número de parcelas
                <input
                  name="count"
                  required
                  type="number"
                  min={1}
                  max={48}
                  defaultValue={1}
                />
              </label>
              <label>
                Data da compra
                <input type="date" name="date" required defaultValue={today} />
              </label>
              <label>
                Categoria
                <select name="category">
                  {state.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Visibilidade
                <select name="owner">
                  <option value="shared">Compartilhado</option>
                  <option value="me">Pessoal</option>
                </select>
              </label>
              <Button disabled={busy}>Adicionar parcelas</Button>
            </form>
          </details>
        )}
      </section>
    </div>
  );
}
