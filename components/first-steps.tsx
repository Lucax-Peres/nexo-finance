"use client";
import { useState, type FormEvent } from "react";
import { Check, Plus, Repeat, Upload } from "@/components/icons";
import { Button, cn } from "./ui/button";
import type { FirstStepId } from "@/lib/onboarding";
import { parseReais } from "@/lib/transaction-filters";

/**
 * "Comece em 3 passos": shown on Visão geral while the household is new, in
 * place of cards and charts that would only show zeros.
 */
export default function FirstSteps({
  done,
  count,
  busy,
  onSaveIncome,
  onNewEntry,
  onBills,
  onImport,
  onDismiss,
}: {
  done: Record<FirstStepId, boolean>;
  count: number;
  busy: boolean;
  onSaveIncome: (cents: number) => Promise<boolean>;
  onNewEntry: () => void;
  onBills: () => void;
  onImport: () => void;
  /** Hides the card on this device (only offered once something is there). */
  onDismiss?: () => void;
}) {
  const [invalid, setInvalid] = useState(false);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cents = parseReais(String(new FormData(e.currentTarget).get("income")));
    setInvalid(!cents);
    if (cents) await onSaveIncome(cents);
  }
  const step = (id: FirstStepId, n: number) => (
    <span className="step-mark" aria-hidden="true">
      {done[id] ? <Check size={15} /> : n}
    </span>
  );
  return (
    <section className="panel first-steps" aria-labelledby="first-steps-title">
      <header>
        <div>
          <h2 id="first-steps-title">Comece em 3 passos</h2>
          <p>Com isso o Oika já mostra quanto deve sobrar no fim do mês.</p>
        </div>
        <div className="first-steps-progress">
          <span>
            {count} de 3 <span className="sr-only">passos feitos</span>
          </span>
          <span
            className="first-steps-bar"
            role="progressbar"
            aria-label="Passos feitos"
            aria-valuemin={0}
            aria-valuemax={3}
            aria-valuenow={count}
          >
            <i style={{ width: `${(count / 3) * 100}%` }} />
          </span>
        </div>
      </header>
      <ol>
        <li className={cn(done.income && "done")}>
          {step("income", 1)}
          <div>
            <strong>Quanto entra por mês</strong>
            <small>
              {done.income
                ? "Pronto: a previsão já conta com a renda da casa."
                : "Salários e outras rendas da casa. É a base da previsão."}
            </small>
            {!done.income && (
              <form className="first-steps-income" onSubmit={save}>
                <label>
                  <span className="sr-only">Renda da casa por mês (R$)</span>
                  <input
                    name="income"
                    inputMode="decimal"
                    placeholder="Ex.: 8.500,00"
                    aria-label="Renda da casa por mês (R$)"
                    aria-invalid={invalid}
                    autoComplete="off"
                  />
                </label>
                <Button size="sm" disabled={busy}>
                  Salvar renda
                </Button>
              </form>
            )}
          </div>
        </li>
        <li className={cn(done.entry && "done")}>
          {step("entry", 2)}
          <div>
            <strong>Primeiro lançamento</strong>
            <small>
              {done.entry
                ? "Pronto: os números do mês já aparecem."
                : "Um gasto de hoje, como o mercado ou a padaria."}
            </small>
            {!done.entry && (
              <Button size="sm" variant="outline" onClick={onNewEntry}>
                <Plus size={15} /> Lançar agora
              </Button>
            )}
          </div>
        </li>
        <li className={cn(done.bills && "done")}>
          {step("bills", 3)}
          <div>
            <strong>Contas fixas</strong>
            <small>
              {done.bills
                ? "Pronto: as contas entram na previsão e nos avisos."
                : "Aluguel, luz, internet e assinaturas, ou o extrato do banco, que já traz tudo."}
            </small>
            {!done.bills && (
              <span className="first-steps-actions">
                <Button size="sm" variant="outline" onClick={onBills}>
                  <Repeat size={15} /> Cadastrar contas
                </Button>
                <Button size="sm" variant="outline" onClick={onImport}>
                  <Upload size={15} /> Importar extrato
                </Button>
              </span>
            )}
          </div>
        </li>
      </ol>
      {onDismiss && (
        <button type="button" className="text-button first-steps-later" onClick={onDismiss}>
          Agora não
        </button>
      )}
    </section>
  );
}
