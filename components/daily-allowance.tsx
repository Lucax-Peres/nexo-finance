"use client";
import { useId } from "react";
import { brl, brlWhole } from "@/lib/money";
import type { DailyAllowance as Allowance } from "@/lib/month-end";
import { cn } from "./ui/button";

/** The amount holds until the end of the month (the last day reads "hoje"). */
export function allowanceWhen(a: Allowance) {
  return a.days === 1 ? "hoje, último dia do mês" : "até o fim do mês";
}

/**
 * "Quanto dá para gastar hoje": the daily amount, with until when it holds
 * and how it compares with a usual day. Just the number: a ring around it
 * only repeated it (it was full whenever the amount covered a usual day).
 * Reusable on its own (the forecast card, the overview's top).
 */
export default function DailyAllowance({
  allowance: a,
  className,
}: {
  allowance: Allowance;
  className?: string;
}) {
  const id = useId(),
    when = allowanceWhen(a),
    tone = a.perDay <= 0 ? "neg" : a.share >= 0.75 ? "pos" : "warn";
  const detail =
    a.perDay <= 0
      ? a.available < 0
        ? `As contas e os gastos do mês passam o que entra em ${brl(-a.available)}.`
        : "O que ainda entra no mês já está separado para as contas."
      : a.usual > 0 && a.perDay < a.usual
        ? "Menos que o seu dia a dia normal: dá para fechar o mês, com cuidado."
        : "Fecha o mês sem faltar, já contando as contas e o que ainda entra.";
  return (
    <div
      className={cn("allowance", tone, className)}
      role="group"
      aria-labelledby={`${id}-title`}
    >
      <div className="allowance-text">
        <span className="allowance-eyebrow" id={`${id}-title`}>
          Dá para gastar hoje
        </span>
        {a.perDay > 0 ? (
          <strong className="allowance-value">
            {brlWhole(a.perDay)}
            <span>/dia {when}</span>
          </strong>
        ) : (
          <strong className="allowance-value hold">
            Sem folga no mês: segure os gastos
          </strong>
        )}
        <small>{detail}</small>
        {a.usual > 0 && (
          <small className="allowance-usual">
            Seu dia a dia normal: {brlWhole(a.usual)}/dia
          </small>
        )}
      </div>
    </div>
  );
}
