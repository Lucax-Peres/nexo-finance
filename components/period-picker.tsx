"use client";
import { ChevronDown, ChevronLeft, ChevronRight } from "@/components/icons";
import { periodLabel, periodMonths, shiftMonth } from "@/lib/period";

const fullLabel = (month: string) => {
  const label = new Date(`${month}-15T12:00:00Z`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
};

/**
 * The month in view, next to the page title: "‹ Dezembro ▾ ›". The arrows
 * step one month; the list starts at the current month, with the months
 * ahead under "Planejar" and the past ones under "Anteriores".
 */
export default function PeriodPicker({
  month,
  current,
  dataMonths,
  onChange,
}: {
  month: string;
  current: string;
  /** Months that have entries, so the list reaches back to the first one. */
  dataMonths: string[];
  onChange: (month: string) => void;
}) {
  const p = periodMonths(dataMonths, current, month);
  return (
    <div className="period" role="group" aria-label="Mês em exibição">
      <button
        type="button"
        className="period-step"
        aria-label="Mês anterior"
        disabled={month <= p.first}
        onClick={() => onChange(shiftMonth(month, -1))}
      >
        <ChevronLeft size={18} />
      </button>
      <label className="period-pick">
        <span aria-hidden="true">{periodLabel(month, current)}</span>
        <ChevronDown size={15} aria-hidden="true" />
        <select
          aria-label="Período"
          value={month}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value={current}>{fullLabel(current)} · este mês</option>
          {p.ahead.length > 0 && (
            <optgroup label="Planejar">
              {p.ahead.map((m) => (
                <option key={m} value={m}>
                  {fullLabel(m)}
                </option>
              ))}
            </optgroup>
          )}
          {p.before.length > 0 && (
            <optgroup label="Anteriores">
              {p.before.map((m) => (
                <option key={m} value={m}>
                  {fullLabel(m)}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      <button
        type="button"
        className="period-step"
        aria-label="Próximo mês"
        disabled={month >= p.last}
        onClick={() => onChange(shiftMonth(month, 1))}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}
