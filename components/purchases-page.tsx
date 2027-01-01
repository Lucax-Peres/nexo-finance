"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  CalendarClock,
  Check,
  ExternalLink,
  EyeOff,
  PackageCheck,
  Pencil,
  PiggyBank,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Wallet,
} from "lucide-react";
import { Button, cn } from "./ui/button";
import Sheet from "./sheet";
import type { State } from "@/lib/domain";
import {
  addMonths,
  emptyPlanning,
  type Planning,
  type Purchase,
} from "@/lib/planning";
import { memberLabel, type Slot } from "@/lib/couple";
import { parseAmount } from "@/lib/import";
import {
  buyPurchase,
  householdGoods,
  installmentPlan,
  newGood,
  plannedPurchases,
  priorityLabel,
  purchasesMonth,
  purchasesSummary,
  orphanPurchaseEntries,
  purchaseEntries,
  savingPlan,
  unrecordPurchase,
  warrantyFrom,
  warrantyState,
  type BuyInput,
} from "@/lib/purchases";
import { brl } from "@/lib/money";

type Mutate = (
  action: Record<string, unknown>,
  update: (state: State) => State,
) => Promise<boolean>;

// Hidden as "R$ •••" in discreet mode.
const money = (n: number) => brl(n || 0);
const reais = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
const brDate = (date: string) => date.split("-").reverse().join("/");
const monthYear = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

function wantedLabel(state: State, wantedBy: Purchase["wantedBy"]) {
  return wantedBy === 0
    ? "Os dois querem"
    : `${memberLabel(state, wantedBy as Slot)} quer`;
}

/** Name, price, priority, who wants it, link, wanted date and notes; for a new or an edited item. */
function PurchaseFields({
  state,
  initial,
}: {
  state: State;
  initial?: Purchase;
}) {
  return (
    <div className="form-grid purchase-fields">
      <label className="wide">
        O que vocês querem comprar
        <input
          name="name"
          required
          maxLength={80}
          defaultValue={initial?.name}
          placeholder="Ex.: Geladeira frost free, sofá, viagem"
        />
      </label>
      <label>
        Preço estimado (R$)
        <input
          name="price"
          required
          inputMode="decimal"
          placeholder="0,00"
          defaultValue={initial ? reais(initial.price) : undefined}
        />
      </label>
      <label>
        Prioridade
        <select name="priority" defaultValue={initial?.priority ?? "medium"}>
          <option value="high">Alta</option>
          <option value="medium">Média</option>
          <option value="low">Baixa</option>
        </select>
      </label>
      <label>
        Quem quer
        <select name="wantedBy" defaultValue={String(initial?.wantedBy ?? 0)}>
          <option value="0">Os dois</option>
          <option value="1">{memberLabel(state, 1)}</option>
          <option value="2">{memberLabel(state, 2)}</option>
        </select>
      </label>
      <label>
        Quando querem comprar
        <input
          name="targetDate"
          type="date"
          defaultValue={initial?.targetDate}
        />
      </label>
      <label className="wide">
        Link do produto (opcional)
        <input
          name="link"
          type="url"
          maxLength={500}
          placeholder="https://"
          defaultValue={initial?.link}
        />
      </label>
      <label className="wide">
        Observações (opcional)
        <textarea
          name="notes"
          maxLength={300}
          rows={2}
          defaultValue={initial?.notes}
          placeholder="Modelo, cor, medidas, loja preferida…"
        />
      </label>
    </div>
  );
}

function readFields(f: FormData) {
  const price = parseAmount(f.get("price"));
  if (price <= 0) throw Error("Informe um preço maior que zero.");
  const link = String(f.get("link") ?? "").trim(),
    notes = String(f.get("notes") ?? "").trim(),
    targetDate = String(f.get("targetDate") ?? "");
  if (link && !/^https?:\/\/\S+$/i.test(link))
    throw Error("Use um link que comece com https://");
  return {
    name: String(f.get("name") ?? "").trim(),
    price,
    priority: String(f.get("priority")) as Purchase["priority"],
    wantedBy: Number(f.get("wantedBy")) as Purchase["wantedBy"],
    ...(link ? { link } : {}),
    ...(notes ? { notes } : {}),
    ...(targetDate ? { targetDate } : {}),
  };
}

/**
 * Marks a plan as bought or, without `purchase`, adds a good the couple
 * already has: then it asks what it is and never records it in Transações.
 */
function BuyForm({
  state,
  purchase,
  today,
  busy,
  onBuy,
  onCancel,
}: {
  state: State;
  purchase?: Purchase;
  today: string;
  busy: boolean;
  onBuy: (input: BuyInput, name: string) => Promise<void>;
  onCancel: () => void;
}) {
  const adding = !purchase;
  const cards = state.planning?.cards ?? [],
    [payment, setPayment] = useState("account"),
    [owner, setOwner] = useState<"shared" | "me">("shared"),
    [warranty, setWarranty] = useState("12"),
    [parts, setParts] = useState(1),
    // Off by default: the plan does not count as spending unless asked.
    [record, setRecord] = useState(false),
    [error, setError] = useState("");
  const viewer = state.viewerSlot;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const name = String(f.get("name") ?? purchase?.name ?? "").trim();
      if (!name) throw Error("Informe o que é.");
      const price = parseAmount(f.get("price"));
      if (price <= 0) throw Error("Informe o valor pago.");
      const date = String(f.get("date"));
      const warrantyUntil =
        warranty === "custom"
          ? String(f.get("warrantyUntil") || "") || undefined
          : warranty === "0"
            ? undefined
            : warrantyFrom(date, Number(warranty));
      const paidBy = f.get("paidBy") ? (Number(f.get("paidBy")) as 1 | 2) : undefined;
      const paidCount = Number(f.get("paidCount") || 0);
      if (parts > 1 && (paidCount < 0 || paidCount > parts))
        throw Error(`Parcelas pagas: de 0 a ${parts}.`);
      setError("");
      await onBuy(
        {
          date,
          price,
          store: String(f.get("store") ?? "").trim() || undefined,
          warrantyUntil,
          remindWarranty: Boolean(warrantyUntil && f.get("remindWarranty")),
          record,
          installments: parts,
          ...(parts > 1
            ? {
                firstDue: String(f.get("firstDue") || "") || addMonths(date, 1),
                installmentsPaid: paidCount,
              }
            : {}),
          owner,
          ...(owner === "shared" && paidBy ? { paidBy } : {}),
          payment:
            record && payment !== "account"
              ? { method: "card", cardId: payment, installments: parts }
              : { method: "account" },
        },
        name,
      );
    } catch (failure) {
      setError(
        failure instanceof Error && failure.message
          ? failure.message
          : "Revise o valor e a data.",
      );
    }
  }
  return (
    <form
      className={adding ? "purchase-sheet-form tool-form" : "purchase-inline tool-form"}
      onSubmit={submit}
    >
      {!adding && (
        <h4>
          <PackageCheck size={16} /> Marcar como comprado
        </h4>
      )}
      <div className={cn("form-grid", adding && "purchase-fields")}>
        {adding && (
          <label className="wide">
            O que é
            <input
              name="name"
              required
              maxLength={80}
              placeholder="Ex.: Geladeira, sofá, TV da sala"
            />
          </label>
        )}
        <label>
          Data da compra
          <input name="date" type="date" required max={today} defaultValue={today} />
        </label>
        <label>
          Valor pago (R$)
          <input
            name="price"
            required
            inputMode="decimal"
            placeholder="0,00"
            defaultValue={purchase ? reais(purchase.price) : undefined}
          />
        </label>
        <label>
          Parcelas
          <select
            name="installments"
            value={parts}
            onChange={(e) => setParts(Number(e.target.value))}
          >
            {Array.from({ length: 48 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n === 1 ? "À vista" : `${n}x`}
              </option>
            ))}
          </select>
        </label>
        {parts > 1 && (
          <>
            <label>
              1ª parcela em
              <input
                name="firstDue"
                type="date"
                required
                defaultValue={addMonths(today, 1)}
              />
            </label>
            <label>
              Parcelas já pagas
              <input
                name="paidCount"
                type="number"
                inputMode="numeric"
                min={0}
                max={parts}
                defaultValue={0}
              />
            </label>
          </>
        )}
        <label>
          Loja (opcional)
          <input name="store" maxLength={80} placeholder="Onde comprou" />
        </label>
        <label>
          Garantia
          <select value={warranty} onChange={(e) => setWarranty(e.target.value)}>
            <option value="0">Sem garantia</option>
            <option value="3">3 meses</option>
            <option value="6">6 meses</option>
            <option value="12">1 ano</option>
            <option value="24">2 anos</option>
            <option value="36">3 anos</option>
            <option value="custom">Outra data</option>
          </select>
        </label>
        {warranty === "custom" && (
          <label>
            Garantia até
            <input name="warrantyUntil" type="date" required />
          </label>
        )}
      </div>
      {warranty !== "0" && (
        <label className="checkbox-label">
          <input type="checkbox" name="remindWarranty" />
          Lembrar o fim da garantia no Calendário
        </label>
      )}
      {!adding && (
        <label className="purchase-record">
          <input
            type="checkbox"
            role="switch"
            checked={record}
            onChange={(e) => setRecord(e.target.checked)}
          />
          <span className="cal-switch" aria-hidden="true" />
          <span>
            <strong>Lançar como gasto em Transações</strong>
            <small>
              {record
                ? "A compra entra no saldo do mês e nas faturas, se for no cartão."
                : "Desligado, a compra fica só aqui: não entra no saldo nem no Calendário."}
            </small>
          </span>
        </label>
      )}
      {record && (
        <div className="form-grid">
          <label>
            Pagamento
            <select value={payment} onChange={(e) => setPayment(e.target.value)}>
              <option value="account">Conta</option>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  Cartão {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Visibilidade
            <select
              value={owner}
              onChange={(e) => setOwner(e.target.value as "shared" | "me")}
            >
              <option value="shared">Da casa</option>
              <option value="me">Só meu</option>
            </select>
          </label>
          {owner === "shared" && viewer !== 0 && (
            <label>
              Quem pagou
              <select name="paidBy" defaultValue={String(viewer ?? 1)}>
                <option value="1">{memberLabel(state, 1)}</option>
                <option value="2">{memberLabel(state, 2)}</option>
              </select>
            </label>
          )}
        </div>
      )}
      <p className="muted">
        {record
          ? payment !== "account"
            ? `Entra em Transações nas faturas do cartão${parts > 1 ? `, em ${parts}x` : ""}.`
            : `Entra em Transações na data da compra, pelo valor total${parts > 1 ? "; as parcelas ficam acompanhadas aqui" : ""}.`
          : parts > 1
            ? `As ${parts} parcelas ficam acompanhadas aqui, mês a mês.`
            : adding
              ? "Fica nos bens da casa, sem contar como gasto: não entra no saldo nem no Calendário."
              : "O item passa para os bens da casa."}
      </p>
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      <div className="purchase-actions">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Cancelar
        </Button>
        <Button size="sm" disabled={busy}>
          <Check size={15} /> {adding ? "Adicionar aos bens" : "Confirmar compra"}
        </Button>
      </div>
    </form>
  );
}

function Stat({
  icon,
  label,
  value,
  detail,
  children,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
  children?: ReactNode;
}) {
  // The value has the card's whole width: it shrinks or wraps, never cut.
  return (
    <article className="purchases-stat">
      <header>
        <span className="purchases-stat-icon">{icon}</span>
        <small>{label}</small>
      </header>
      <strong>{value}</strong>
      <span>{detail}</span>
      {children}
    </article>
  );
}

export default function PurchasesPage({
  state,
  today,
  busy,
  mutate,
  notify,
}: {
  state: State;
  today: string;
  busy: boolean;
  mutate: Mutate;
  notify: (message: string) => void;
}) {
  const planning = state.planning ?? emptyPlanning(),
    planned = plannedPurchases(planning),
    goods = householdGoods(planning),
    summary = purchasesSummary(planning, today),
    month = purchasesMonth(planning, today),
    orphans = orphanPurchaseEntries(state),
    [tab, setTab] = useState<"planned" | "goods">("planned"),
    [open, setOpen] = useState<{ id: string; panel: "save" | "buy" | "edit" | "warranty" } | null>(null),
    [error, setError] = useState(""),
    [adding, setAdding] = useState(false),
    [addingGood, setAddingGood] = useState(false),
    [addError, setAddError] = useState("");

  const toggle = (id: string, panel: "save" | "buy" | "edit" | "warranty") =>
    setOpen((o) => (o?.id === id && o.panel === panel ? null : { id, panel }));

  async function savePurchases(
    next: (list: Purchase[]) => Purchase[],
    message: string,
  ) {
    const updated: Planning = {
      ...planning,
      purchases: next(planning.purchases ?? []),
    };
    const ok = await mutate({ action: "planning", planning: updated }, (s) => ({
      ...s,
      planning: updated,
    }));
    if (ok) {
      setOpen(null);
      setError("");
      notify(message);
    }
    return ok;
  }

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      const fields = readFields(new FormData(form));
      // The sheet closes once the plan is saved; it stays open to retry.
      if (
        await savePurchases(
          (list) => [
            ...list,
            { id: crypto.randomUUID(), saved: 0, createdAt: today, ...fields },
          ],
          `“${fields.name}” entrou nos planos de compra.`,
        )
      )
        setAdding(false);
      else setAddError("Não foi possível salvar. Tente de novo.");
    } catch (failure) {
      setAddError((failure as Error).message || "Revise os campos.");
    }
  }

  async function edit(e: FormEvent<HTMLFormElement>, p: Purchase) {
    e.preventDefault();
    try {
      const fields = readFields(new FormData(e.currentTarget));
      await savePurchases(
        (list) =>
          list.map((item) =>
            item.id === p.id
              ? {
                  id: item.id,
                  saved: Math.min(item.saved, fields.price),
                  createdAt: item.createdAt,
                  ...(item.bought ? { bought: item.bought } : {}),
                  ...fields,
                }
              : item,
          ),
        "Plano de compra atualizado.",
      );
    } catch (failure) {
      setError((failure as Error).message || "Revise os campos.");
    }
  }

  /** Adds to (or takes from) the money set aside for an item; nothing is moved or recorded. */
  async function reserve(form: HTMLFormElement, p: Purchase, sign: 1 | -1) {
    try {
      const amount = parseAmount(new FormData(form).get("amount"));
      if (amount <= 0) throw Error("Informe um valor maior que zero.");
      const saved = Math.max(0, Math.min(p.price, p.saved + sign * amount));
      await savePurchases(
        (list) => list.map((item) => (item.id === p.id ? { ...item, saved } : item)),
        saved >= p.price
          ? `Reserva completa para “${p.name}”.`
          : `Reserva de “${p.name}”: ${money(saved)} de ${money(p.price)}.`,
      );
    } catch (failure) {
      setError((failure as Error).message || "Informe um valor.");
    }
  }

  async function buy(p: Purchase, input: BuyInput) {
    const ok = await mutate({ action: "purchaseBought", id: p.id, input }, (s) => {
      const result = buyPurchase(s, p.id, input, () => crypto.randomUUID());
      return result
        ? {
            ...s,
            planning: result.planning,
            transactions: [...s.transactions, ...result.transactions],
          }
        : s;
    });
    if (ok) {
      setOpen(null);
      setTab("goods");
      notify(
        input.record
          ? `“${p.name}” comprado! A despesa foi lançada em Transações e o item está nos bens da casa.`
          : `“${p.name}” comprado! Fica nos bens da casa, sem contar como gasto.`,
      );
    }
  }

  /** A good already at home goes straight to the goods; the sheet stays open to retry. */
  async function addGood(input: BuyInput, name: string) {
    const good = newGood(name, input, crypto.randomUUID(), today);
    if (!(await savePurchases((list) => [...list, good], `“${good.name}” entrou nos bens da casa.`)))
      throw Error("Não foi possível salvar. Tente de novo.");
    setAddingGood(false);
  }

  /** One more part paid (or one less, to undo a tap). */
  function markPart(p: Purchase, delta: 1 | -1) {
    const plan = installmentPlan(p, today);
    if (!plan || !p.bought) return;
    const paid = Math.min(plan.count, Math.max(0, plan.paid + delta));
    void savePurchases(
      (list) =>
        list.map((item) =>
          item.id === p.id && item.bought
            ? { ...item, bought: { ...item.bought, installmentsPaid: paid } }
            : item,
        ),
      delta > 0
        ? paid >= plan.count
          ? `“${p.name}”: última parcela paga. Quitado!`
          : `“${p.name}”: parcela ${paid} de ${plan.count} paga.`
        : `“${p.name}”: ${paid} de ${plan.count} parcelas pagas.`,
    );
  }

  /** Takes a bought item out of Transações and the Calendário; it stays here. */
  async function unrecord(p: Purchase) {
    const count = purchaseEntries(state, p.id).length;
    if (
      !window.confirm(
        `Tirar “${p.name}” dos gastos? ${count === 1 ? "O lançamento da compra sai" : `Os ${count} lançamentos da compra saem`} de Transações e do Calendário, e o item continua aqui nos Planos de compra${count > 1 ? ", com as parcelas" : ""}.`,
      )
    )
      return;
    const ok = await mutate({ action: "purchaseUnrecord", id: p.id }, (s) => {
      const result = unrecordPurchase(s, p.id, today);
      return result
        ? {
            ...s,
            planning: result.planning,
            transactions: s.transactions.filter((t) => !result.remove.includes(t.id)),
          }
        : s;
    });
    if (ok) notify(`“${p.name}” saiu dos gastos e do Calendário.`);
  }

  /** Entries left by goods removed earlier leave Transações and the Calendário. */
  async function removeOrphans() {
    if (
      !window.confirm(
        `Tirar dos gastos ${orphans.length === 1 ? "o lançamento" : `os ${orphans.length} lançamentos`} de compras antigas (${orphans.map((t) => t.description).join(", ")})? ${orphans.length === 1 ? "Ele sai" : "Eles saem"} de Transações e do Calendário; os planos de compra continuam como estão.`,
      )
    )
      return;
    const ids = new Set(orphans.map((t) => t.id));
    const ok = await mutate({ action: "purchaseOrphansRemove" }, (s) => ({
      ...s,
      transactions: s.transactions.filter((t) => !ids.has(t.id)),
    }));
    if (ok) notify("Compras antigas fora dos gastos e do Calendário.");
  }

  function remove(p: Purchase, fromGoods = false) {
    if (
      !window.confirm(
        fromGoods
          ? `Remover “${p.name}” dos bens da casa?${purchaseEntries(state, p.id).length ? " Os lançamentos da compra também saem de Transações e do Calendário." : ""}`
          : `Remover “${p.name}” dos planos de compra?`,
      )
    )
      return;
    const linked = new Set(purchaseEntries(state, p.id).map((t) => t.id));
    const updated: Planning = {
      ...planning,
      purchases: (planning.purchases ?? []).filter((item) => item.id !== p.id),
    };
    // The good and the spending it recorded go together (nothing is left behind).
    void (async () => {
      if (
        linked.size &&
        !(await mutate({ action: "purchaseUnrecord", id: p.id }, (s) => ({
          ...s,
          transactions: s.transactions.filter((t) => !linked.has(t.id)),
        })))
      )
        return;
      const ok = await mutate({ action: "planning", planning: updated }, (s) => ({
        ...s,
        planning: updated,
      }));
      if (ok) {
        setOpen(null);
        notify(fromGoods ? "Item removido dos bens da casa." : "Plano de compra removido.");
      }
    })();
  }

  return (
    <div className="purchases-page">
      <section className="purchases-summary" aria-label="Controle do mês dos planos de compra">
        <Stat
          icon={<PackageCheck size={18} />}
          label="Já gasto em bens"
          value={money(month.spent)}
          detail={
            month.spentCount
              ? `${month.spentCount} ${month.spentCount === 1 ? "item" : "itens"} · ${
                  month.remaining ? `${money(month.remaining)} ainda em parcelas` : "tudo quitado"
                }`
              : "Nenhum bem registrado"
          }
        />
        <Stat
          icon={<PiggyBank size={18} />}
          label="Orçamento dos planos"
          value={money(month.plannedTotal)}
          detail={
            month.plannedTotal
              ? `${money(month.saved)} guardado · falta juntar ${money(month.toSave)}`
              : "Nada planejado ainda"
          }
        >
          <span className="purchase-bar" aria-hidden>
            <i
              style={{
                width: `${month.plannedTotal ? Math.min(100, (month.saved / month.plannedTotal) * 100) : 0}%`,
              }}
            />
          </span>
        </Stat>
        <Stat
          icon={<CalendarClock size={18} />}
          label="Parcelas deste mês"
          value={money(month.dueThisMonth)}
          detail={
            month.late
              ? `${month.late} ${month.late === 1 ? "parcela atrasada" : "parcelas atrasadas"}`
              : month.dueCount
                ? `${month.dueCount} ${month.dueCount === 1 ? "parcela a pagar" : "parcelas a pagar"}`
                : month.activeCount
                  ? "Tudo pago neste mês"
                  : "Nenhuma compra parcelada"
          }
        />
        <Stat
          icon={<Wallet size={18} />}
          label="Falta pagar"
          value={money(month.remaining)}
          detail={`${month.activeCount} ${month.activeCount === 1 ? "compra parcelada" : "compras parceladas"}`}
        />
      </section>
      {orphans.length > 0 && (
        <div className="cal-planned purchases-orphans" role="note">
          <span className="cal-planned-icon" aria-hidden="true">
            <EyeOff size={18} />
          </span>
          <div>
            <strong>
              {orphans.length === 1
                ? "1 compra antiga ainda conta como gasto"
                : `${orphans.length} compras antigas ainda contam como gasto`}
            </strong>
            <small>
              {orphans.map((t) => `${t.description} (${money(-t.amount)})`).join(", ")}:
              lançadas quando foram marcadas como compradas e que ficaram em
              Transações e no Calendário depois de saírem dos bens da casa.
            </small>
          </div>
          <Button size="sm" disabled={busy} onClick={() => void removeOrphans()}>
            Tirar dos gastos
          </Button>
        </div>
      )}
      <p className="purchases-note muted">
        Os planos de compra não contam como gasto nem entram no Calendário, a
        menos que vocês escolham ao marcar como comprado.
      </p>

      <div className="purchases-toolbar">
        <div className="purchases-tabs" role="tablist" aria-label="Planos de compra">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "planned"}
            onClick={() => setTab("planned")}
          >
            Planos <span>{planned.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "goods"}
            onClick={() => setTab("goods")}
          >
            Bens da casa <span>{goods.length}</span>
          </button>
        </div>
        {tab === "planned" && (
          <Button
            onClick={() => {
              setAddError("");
              setAdding(true);
            }}
          >
            <Plus size={15} /> Novo plano
          </Button>
        )}
        {tab === "goods" && (
          <Button onClick={() => setAddingGood(true)}>
            <Plus size={15} /> Adicionar bem
          </Button>
        )}
      </div>
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}

      {tab === "planned" ? (
        <div className="purchases-layout single">
          <section className="purchases-list" aria-label="Planos de compra">
            {planned.length === 0 && (
              <div className="panel purchases-empty">
                <ShoppingBag size={28} />
                <strong>Nenhum plano de compra ainda.</strong>
                <p className="muted">
                  Anote o que vocês querem comprar, guardem aos poucos e
                  acompanhem quanto falta.
                </p>
              </div>
            )}
            {planned.map((p) => {
              const plan = savingPlan(p, today),
                progress = Math.min(100, Math.round((p.saved / p.price) * 100)),
                panel = open?.id === p.id ? open.panel : null;
              return (
                <article key={p.id} className={cn("panel purchase-card", p.priority)}>
                  <header>
                    <div>
                      <h3>{p.name}</h3>
                      <p className="purchase-meta">
                        <strong>{money(p.price)}</strong>
                        <span>{wantedLabel(state, p.wantedBy)}</span>
                        {p.targetDate && (
                          <span className={cn(plan?.late && "late")}>
                            <CalendarClock size={13} /> {brDate(p.targetDate)}
                          </span>
                        )}
                      </p>
                    </div>
                    <span className={cn("purchase-priority", p.priority)}>
                      {priorityLabel[p.priority]}
                    </span>
                  </header>
                  <div
                    className="purchase-bar"
                    role="progressbar"
                    aria-label={`Guardado para ${p.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress}
                  >
                    <i style={{ width: `${progress}%` }} />
                  </div>
                  <p className="purchase-progress">
                    {money(p.saved)} de {money(p.price)} guardados ({progress}%)
                    {plan &&
                      (plan.late
                        ? ` · a data passou; faltam ${money(plan.remaining)}`
                        : ` · guardem ${money(plan.monthly)} por mês até ${monthYear(p.targetDate!)}`)}
                    {p.saved >= p.price && " · pronto para comprar"}
                  </p>
                  {(p.notes || p.link) && (
                    <p className="purchase-notes">
                      {p.notes}
                      {p.link && (
                        <a href={p.link} target="_blank" rel="noopener noreferrer">
                          Ver produto <ExternalLink size={13} />
                        </a>
                      )}
                    </p>
                  )}
                  <div className="purchase-actions">
                    {/* Saving towards the plan is the everyday step; once it is
                        all saved, buying becomes the main one. */}
                    <Button
                      size="sm"
                      variant={p.saved >= p.price ? "outline" : "default"}
                      onClick={() => toggle(p.id, "save")}
                    >
                      <PiggyBank size={15} /> Guardar
                    </Button>
                    <Button
                      size="sm"
                      variant={p.saved >= p.price ? "default" : "outline"}
                      onClick={() => toggle(p.id, "buy")}
                    >
                      <PackageCheck size={15} /> Comprado
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Editar ${p.name}`}
                      onClick={() => toggle(p.id, "edit")}
                    >
                      <Pencil size={15} />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Remover ${p.name}`}
                      onClick={() => remove(p)}
                    >
                      <Trash2 size={15} />
                    </Button>
                  </div>
                  {panel === "save" && (
                    <form
                      className="purchase-inline purchase-reserve"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void reserve(e.currentTarget, p, 1);
                      }}
                    >
                      <label>
                        Valor (R$)
                        <input name="amount" inputMode="decimal" required autoFocus placeholder="0,00" />
                      </label>
                      <Button size="sm" disabled={busy}>
                        Guardar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy || !p.saved}
                        onClick={(e) => {
                          const form = e.currentTarget.form;
                          if (form?.reportValidity()) void reserve(form, p, -1);
                        }}
                      >
                        Retirar
                      </Button>
                      <small className="muted">
                        Só anota a reserva; não movimenta dinheiro nem cria
                        lançamento.
                      </small>
                    </form>
                  )}
                  {panel === "buy" && (
                    <BuyForm
                      state={state}
                      purchase={p}
                      today={today}
                      busy={busy}
                      onBuy={(input) => buy(p, input)}
                      onCancel={() => setOpen(null)}
                    />
                  )}
                  {panel === "edit" && (
                    <form className="purchase-inline tool-form" onSubmit={(e) => edit(e, p)}>
                      <PurchaseFields state={state} initial={p} />
                      <div className="purchase-actions">
                        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(null)}>
                          Cancelar
                        </Button>
                        <Button size="sm" disabled={busy}>
                          Salvar
                        </Button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })}
          </section>
        </div>
      ) : (
        <section className="purchases-goods" aria-label="Bens da casa">
          {goods.length === 0 && (
            <div className="panel purchases-empty">
              <PackageCheck size={28} />
              <strong>Nenhum bem registrado.</strong>
              <p className="muted">
                Quando marcarem uma compra como feita, ou usarem Adicionar bem
                para o que já têm em casa, ela aparece aqui com o valor pago e
                a garantia.
              </p>
            </div>
          )}
          {goods.map((p) => {
            const w = warrantyState(p, today),
              plan = installmentPlan(p, today),
              // Older items count only while their entries are still there.
              recorded =
                p.bought.recorded !== false && purchaseEntries(state, p.id).length > 0,
              panel = open?.id === p.id ? open.panel : null;
            return (
              <article key={p.id} className="panel purchase-good">
                <div className="purchase-good-main">
                  <span className="purchases-stat-icon">
                    <PackageCheck size={18} />
                  </span>
                  <div>
                    <h3>{p.name}</h3>
                    <p className="purchase-meta">
                      <strong>{money(p.bought.price)}</strong>
                      <span>Comprado em {brDate(p.bought.date)}</span>
                      {p.bought.store && <span>{p.bought.store}</span>}
                      <span className={cn("purchase-record-tag", !recorded && "off")}>
                        {recorded ? "Lançado em Transações" : "Não conta como gasto"}
                      </span>
                    </p>
                  </div>
                  <span className={cn("purchase-warranty", w.kind)}>
                    {w.kind === "none"
                      ? "Sem garantia registrada"
                      : w.kind === "ended"
                        ? `Garantia encerrada em ${brDate(w.until)}`
                        : w.kind === "ending"
                          ? w.daysLeft === 0
                            ? "Garantia termina hoje"
                            : `Garantia termina em ${w.daysLeft} ${w.daysLeft === 1 ? "dia" : "dias"}`
                          : `Garantia até ${brDate(w.until)}`}
                  </span>
                </div>
                {plan && (
                  <div className={cn("purchase-parts", plan.done && "done", plan.late > 0 && "late")}>
                    <div className="purchase-parts-head">
                      <strong>
                        {plan.count}x de {money(plan.amount)}
                      </strong>
                      <span>
                        {plan.paid} de {plan.count} pagas
                      </span>
                    </div>
                    <span
                      className="purchase-bar"
                      role="img"
                      aria-label={`${plan.paid} de ${plan.count} parcelas pagas`}
                    >
                      <i style={{ width: `${(plan.paid / plan.count) * 100}%` }} />
                    </span>
                    <p>
                      Pago {money(plan.paidAmount)} · falta {money(plan.remaining)}
                      {plan.done
                        ? " · quitado"
                        : plan.late > 0
                          ? ` · ${plan.late} ${plan.late === 1 ? "parcela atrasada" : "parcelas atrasadas"}`
                          : plan.next
                            ? ` · próxima em ${brDate(plan.next.date)}`
                            : ""}
                    </p>
                    <div className="purchase-parts-actions">
                      {!plan.done && (
                        <Button size="sm" disabled={busy} onClick={() => markPart(p, 1)}>
                          <Check size={15} /> Paguei a parcela {plan.paid + 1}
                        </Button>
                      )}
                      {plan.paid > 0 && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => markPart(p, -1)}
                        >
                          Desmarcar a última
                        </Button>
                      )}
                    </div>
                  </div>
                )}
                <div className="purchase-actions">
                  <Button size="sm" variant="outline" onClick={() => toggle(p.id, "warranty")}>
                    <ShieldCheck size={15} /> Garantia
                  </Button>
                  {recorded && (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void unrecord(p)}>
                      <EyeOff size={15} /> Tirar dos gastos
                    </Button>
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Remover ${p.name} dos bens`}
                    onClick={() => remove(p, true)}
                  >
                    <Trash2 size={15} />
                  </Button>
                </div>
                {panel === "warranty" && (
                  <form
                    className="purchase-inline purchase-reserve"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget),
                        until = String(f.get("until") || ""),
                        remind = Boolean(until && f.get("remind"));
                      void savePurchases(
                        (list) =>
                          list.map((item) => {
                            if (item.id !== p.id || !item.bought) return item;
                            const {
                              warrantyUntil: _until,
                              remindWarranty: _remind,
                              ...rest
                            } = item.bought;
                            return {
                              ...item,
                              bought: {
                                ...rest,
                                ...(until ? { warrantyUntil: until } : {}),
                                ...(remind ? { remindWarranty: true } : {}),
                              },
                            };
                          }),
                        !until
                          ? "Garantia removida."
                          : remind
                            ? "Garantia atualizada. O fim aparece no Calendário."
                            : "Garantia atualizada.",
                      );
                    }}
                  >
                    <label>
                      Garantia até
                      <input name="until" type="date" defaultValue={p.bought.warrantyUntil} />
                    </label>
                    <Button size="sm" disabled={busy}>
                      Salvar
                    </Button>
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        name="remind"
                        defaultChecked={Boolean(p.bought.remindWarranty)}
                      />
                      Lembrar no Calendário
                    </label>
                    <small className="muted">Deixe a data em branco para remover.</small>
                  </form>
                )}
              </article>
            );
          })}
        </section>
      )}
      {addingGood && (
        <Sheet title="Adicionar bem" onClose={() => setAddingGood(false)}>
          <BuyForm
            state={state}
            today={today}
            busy={busy}
            onBuy={addGood}
            onCancel={() => setAddingGood(false)}
          />
        </Sheet>
      )}
      {adding && (
        <Sheet title="Novo plano de compra" onClose={() => setAdding(false)}>
          <form className="purchase-sheet-form tool-form" onSubmit={add}>
            <PurchaseFields state={state} />
            {addError && (
              <p className="error-message" role="alert">
                {addError}
              </p>
            )}
            <Button className="form-submit" disabled={busy}>
              Adicionar aos planos
            </Button>
          </form>
        </Sheet>
      )}
    </div>
  );
}
