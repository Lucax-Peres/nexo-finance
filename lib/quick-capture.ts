import { classify } from "./domain";
import type { Rule, Transaction } from "./domain";

export type QuickCapture = {
  description: string;
  amount: number;
  date: string;
  category: string;
  kind: "expense" | "income";
};

const amountPattern =
/(?:r\$\s*)?(\d{1,3}(?:[.\s]\d{3})*(?:,\d{1,2})|\d+(?:[.]\d{1,2})|\d+)/i;

export function parseQuickCapture(
  text: string,
  today: string,
  rules: Rule[],
): QuickCapture | null {
  const input = text.trim();
  if (!input) return null;
  const amountMatch = input.match(amountPattern);
  if (!amountMatch) return null;
  const raw = amountMatch[1].replace(/\s/g, "");
  const normalized =
    raw.includes(",")
      ? raw.replace(/\./g, "").replace(",", ".")
      : raw.includes(".")
        ? raw
        : raw;
  const cents = Math.round(Number(normalized) * 100);
  if (!Number.isFinite(cents) || cents <= 0) return null;

  const income =
    /\b(recebi|receita|entrada|ganhei|salario|salário)\b/i.test(input);
  const description = input
    .replace(amountMatch[0], "")
    .replace(
      /\b(gastei|gast(ei)?|paguei|pag(o|uei)?|recebi|receita|entrada|ganhei|comprei|de|em|no|na|por|r\$)\b/gi,
      "",
    )
    .replace(/\s+/g, " ")
    .replace(/^[,;:. -]+|[,;:. -]+$/g, "")
    .trim();
  const finalDescription =
    description.length >= 2
      ? description.charAt(0).toUpperCase() + description.slice(1)
      : income
        ? "Receita"
        : "Despesa rápida";
  return {
    description: finalDescription,
    amount: income ? cents : -cents,
    date: today,
    category: income ? "income" : classify(finalDescription, rules),
    kind: income ? "income" : "expense",
  };
}
