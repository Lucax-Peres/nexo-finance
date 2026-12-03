"use client";
import { useId } from "react";
import { brl, brlCompact, brlWhole } from "@/lib/money";
import type { DailyAllowance as Allowance } from "@/lib/month-end";
import { cn } from "./ui/button";

const SIZE = 104,
  STROKE = 9,
  RADIUS = (SIZE - STROKE) / 2,
  CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** The amount holds until the end of the month (the last day reads "hoje"). */
export function allowanceWhen(a: Allowance) {
  return a.days === 1 ? "hoje, último dia do mês" : "até o fim do mês";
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
