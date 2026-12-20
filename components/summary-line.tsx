import { summaryParts } from "@/lib/glossary";
import { brl } from "@/lib/money";
import AnimatedNumber from "./animated-number";

/**
 * A page's one summary line: "Saiu R$ … · Entrou R$ … · Sobrou R$ …". The
 * dots sit between the parts and never start or end a wrapped line.
 */
export default function SummaryLine({
  totals,
  extra,
  className,
}: {
  totals: { income: number; expenses: number; balance: number };
  /** One more part after the result (a comparison, for instance). */
  extra?: string;
  className?: string;
}) {
  return (
    <p className={className ? `summary-line ${className}` : "summary-line"}>
      <span className="summary-items">
        {summaryParts(totals).map((part) => (
          <span key={part.id} className={part.id}>
            {part.label}{" "}
            <AnimatedNumber cents={part.cents} format={brl} />
          </span>
        ))}
        {extra && <span>{extra}</span>}
      </span>
    </p>
  );
}
