"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CalendarDays, X } from "@/components/icons";
import { Button } from "./ui/button";

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const short = (date: string) => date.split("-").reverse().slice(0, 2).join("/");
const lastDay = (month: string) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0))
    .toISOString()
    .slice(0, 10);

/**
 * "Mudar data": quick choices (today, tomorrow, a week later) or any date.
 * Monthly items only change within their month.
 */
export default function MoveSheet({
  name,
  date,
  today,
  monthly,
  busy,
  onMove,
  onClose,
}: {
  name: string;
  date: string;
  today: string;
  /** Recurring bill or monthly income: only days of the same month. */
  monthly: boolean;
  busy: boolean;
  onMove: (to: string) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState(date),
    dialog = useRef<HTMLDivElement>(null);
  const month = date.slice(0, 7),
    min = monthly ? `${month}-01` : undefined,
    max = monthly ? lastDay(month) : undefined,
    allowed = (d: string) => d !== date && (!monthly || d.slice(0, 7) === month);
  const quick = [
    { label: "Hoje", to: today },
    { label: "Amanhã", to: addDays(today, 1) },
    { label: "+7 dias", to: addDays(date, 7) },
  ].filter((q, i, all) => allowed(q.to) && all.findIndex((x) => x.to === q.to) === i);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLElement>("button, input")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      previous?.focus?.();
    };
  }, [onClose]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (/^\d{4}-\d{2}-\d{2}$/.test(picked) && allowed(picked)) onMove(picked);
  };

  return (
    <div className="move-sheet-backdrop" onClick={onClose}>
      <div
        ref={dialog}
        className="move-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <span>
            <h2 id="move-sheet-title">Mudar data</h2>
            <small>
              {name} · está em {short(date)}
            </small>
          </span>
          <button type="button" aria-label="Fechar" onClick={onClose}>
            <X size={16} />
          </button>
        </header>
        {quick.length > 0 && (
          <div className="move-quick">
            {quick.map((q) => (
              <button
                key={q.label}
                type="button"
                disabled={busy}
                onClick={() => onMove(q.to)}
              >
                <strong>{q.label}</strong>
                <small>{short(q.to)}</small>
              </button>
            ))}
          </div>
        )}
        <form onSubmit={submit}>
          <label>
            <span>
              <CalendarDays size={14} aria-hidden="true" /> Outra data
            </span>
            <input
              type="date"
              value={picked}
              min={min}
              max={max}
              required
              onChange={(e) => setPicked(e.target.value)}
            />
          </label>
          <Button disabled={busy || !allowed(picked)}>Mover</Button>
        </form>
        {monthly && (
          <p className="move-note">
            Item mensal: muda só neste mês. Nos outros, continua no dia de
            sempre.
          </p>
        )}
      </div>
    </div>
  );
}
