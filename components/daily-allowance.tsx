"use client";
import { useId } from "react";
import { brl, brlCompact, brlWhole } from "@/lib/money";
import type { DailyAllowance as Allowance } from "@/lib/month-end";
import { cn } from "./ui/button";

const SIZE = 104,
  STROKE = 9,
  RADIUS = (SIZE - STROKE) / 2,
  CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** "até o dia 5", "até amanhã" or "até o fim do mês". */
export function allowanceWhen(a: Allowance) {
  // Held back by the whole month, the amount holds until its end.
  if (!a.until || a.limitedBy === "month") return "até o fim do mês";
  return a.days === 1 ? "até amanhã" : `até o dia ${Number(a.until.slice(8))}`;
}

/**
 * "Quanto dá para gastar hoje": the daily amount in a ring that fills as far
 * as it covers a usual day, with until when it holds. Reusable on its own
 * (the forecast card, the overview's top).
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
  const center = brlCompact(a.perDay);
  const detail =
    a.perDay <= 0
      ? a.available < 0
        ? `Até lá, gastos e contas passam o que entrou em ${brl(-a.available)}.`
        : a.limitedBy === "month"
          ? "As contas que faltam passam do que deve entrar no mês."
          : "O que entrou já está separado para as contas."
      : a.limitedBy === "month"
        ? "No ritmo que fecha o mês sem faltar, já contando as contas."
        : `${brl(a.available)} livres por ${a.days} ${a.days === 1 ? "dia" : "dias"}, já sem as contas.`;
  return (
    <div
      className={cn("allowance", tone, className)}
      role="group"
      aria-labelledby={`${id}-title`}
    >
      <div className="allowance-ring" aria-hidden="true">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`}>
          <circle
            className="allowance-track"
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            strokeWidth={STROKE}
          />
          {a.share > 0 && (
            <circle
              className="allowance-arc"
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              strokeWidth={STROKE}
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - a.share)}
              style={{ ["--ring-full" as string]: CIRCUMFERENCE }}
            />
          )}
        </svg>
        <span className={cn("allowance-center", center.length > 7 && "long")}>
          <strong>{center}</strong>
          <small>por dia</small>
        </span>
      </div>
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
            Sem folga {when}: segure os gastos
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
