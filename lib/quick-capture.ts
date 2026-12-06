import { classify, normalize } from "./domain";
import type { Rule } from "./domain";
import { readAmount } from "./amount-input";

/** What a sentence such as "gastei 32,50 no mercado ontem" says. */
export type Sentence = {
  /** Positive, in cents. */
  amount?: number;
  description?: string;
  date?: string;
  /** Only when a word says it ("gastei", "recebi"). */
  type?: "expense" | "income";
};

const spentWords =
  /^(gastei|gastamos|gastou|paguei|pagamos|pagou|comprei|compramos|comprou|saiu|transferi|mandei|enviei)$/;
const incomeWords =
  /^(recebi|recebemos|recebeu|ganhei|ganhamos|ganhou|entrou|salario|rendimentos?|reembolso)$/;
// Dropped from the description: the verbs and the words of money.
const fillerWords =
  /^(gastei|gastamos|gastou|paguei|pagamos|pagou|comprei|compramos|comprou|saiu|transferi|mandei|enviei|recebi|recebemos|recebeu|ganhei|ganhamos|ganhou|entrou|r\$|reais|real|conto|contos|pila|pilas|centavos?)$/;
// Trimmed only at the ends: "no mercado" is "mercado", "almoço com a Ana" stays.
const edgeWords =
  /^(de|do|da|dos|das|no|na|nos|nas|em|num|numa|com|por|pra|pro|para|o|a|os|as|um|uma|e|foi)$/;

const shift = (date: string, days: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + days * 86400000)
    .toISOString()
    .slice(0, 10);
function validDate(y: number, m: number, d: number) {
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const parsed = new Date(`${iso}T12:00:00Z`);
  return !isNaN(+parsed) && parsed.toISOString().slice(0, 10) === iso
    ? iso
    : undefined;
}

/** "ontem", "dia 20", "20/11": the date and where the sentence said it. */
function findDate(text: string, today: string) {
  // Same length as `text` (accents only drop their marks).
  const plain = normalize(text);
  const words: [RegExp, number][] = [
    [/\banteontem\b/, -2],
    [/\bontem\b/, -1],
    [/\bhoje\b/, 0],
    [/\bamanha\b/, 1],
  ];
  for (const [pattern, days] of words) {
    const m = plain.match(pattern);
    if (m) return { date: shift(today, days), at: m.index!, length: m[0].length };
  }
  const [y, mo] = today.split("-").map(Number);
  const day = plain.match(/\bdia (\d{1,2})\b/);
  if (day) {
    const date = validDate(y, mo, Number(day[1]));
    if (date) return { date, at: day.index!, length: day[0].length };
  }
  const full = plain.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/);
  if (full) {
    const year = full[3] ? Number(full[3].padStart(4, "20")) : y;
    const date = validDate(year, Number(full[2]), Number(full[1]));
    if (date) return { date, at: full.index!, length: full[0].length };
  }
  return null;
}

/**
 * The amount: "32 reais e 50", "R$ 1.250,90", "32,50", "2 mil" or "25".
 * With several numbers ("2 pães 8 reais"), the one marked as money wins,
 * then the last one.
 */
function findAmount(text: string) {
  const spoken = text.match(
    /(\d{1,3}(?:\.\d{3})+|\d+)\s*(?:reais|real)\s+e\s+(\d{1,2})\b(?:\s*centavos?)?/i,
  );
  if (spoken) {
    const reais = readAmount(spoken[1]);
    if (reais)
      return {
        cents: reais + Number(spoken[2]),
        at: spoken.index!,
        length: spoken[0].length,
      };
  }
  let best: { cents: number; at: number; length: number; score: number } | null =
    null;
  const pattern =
    /(r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+,\d{1,2}|\d+(?:\.\d{1,2})?)(\s*mil\b)?(\s*(?:reais|real|conto|contos|pila|pilas)\b)?/gi;
  for (const m of text.matchAll(pattern)) {
    const value = readAmount(m[2]);
    if (!value) continue;
    const score = (m[1] || m[4] ? 2 : 0) + (m[2].includes(",") ? 1 : 0);
    if (!best || score >= best.score)
      best = {
        cents: m[3] ? value * 1000 : value,
        at: m.index!,
        length: m[0].length,
        score,
      };
  }
  return best;
}

/**
 * Reads a sentence typed or spoken in "Novo lançamento": "gastei 32,50 no
 * mercado ontem" is R$ 32,50 out, "Mercado", yesterday. Only what it says
 * comes back, so the rest of the form stays as it is.
 */
export function parseSentence(text: string, today: string): Sentence {
  let rest = text.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!rest) return {};
  const result: Sentence = {};
  const cut = (at: number, length: number) =>
    `${rest.slice(0, at)} ${rest.slice(at + length)}`;
  // Dates first, so "dia 20" and "20/11" are not read as amounts.
  const date = findDate(rest, today);
  if (date) {
    result.date = date.date;
    rest = cut(date.at, date.length);
  }
  const amount = findAmount(rest);
  if (amount) {
    result.amount = amount.cents;
    rest = cut(amount.at, amount.length);
  }
  const words = rest.split(" ").filter(Boolean),
    plain = words.map((w) => normalize(w).replace(/[.,;:!?]+$/, ""));
  if (plain.some((w) => spentWords.test(w))) result.type = "expense";
  else if (plain.some((w) => incomeWords.test(w))) result.type = "income";
  const kept = words.filter((_, i) => !fillerWords.test(plain[i]));
  while (kept.length && edgeWords.test(normalize(kept[0]))) kept.shift();
  while (kept.length && edgeWords.test(normalize(kept[kept.length - 1])))
    kept.pop();
  const description = kept
    .join(" ")
    .replace(/^[,;:. -]+|[,;:. -]+$/g, "")
    .trim();
  if (description.length >= 2)
    result.description =
      description.charAt(0).toUpperCase() + description.slice(1);
  return result;
}

export type QuickCapture = {
  description: string;
  amount: number;
  date: string;
  category: string;
  kind: "expense" | "income";
};

/** A sentence as a whole entry (the receipt reader), or null without an amount. */
export function parseQuickCapture(
  text: string,
  today: string,
  rules: Rule[],
): QuickCapture | null {
  const sentence = parseSentence(text, today);
  if (!sentence.amount) return null;
  const income = sentence.type === "income",
    description =
      sentence.description ?? (income ? "Receita" : "Despesa rápida");
  return {
    description,
    amount: income ? sentence.amount : -sentence.amount,
    date: sentence.date ?? today,
    category: income ? "income" : classify(description, rules),
    kind: income ? "income" : "expense",
  };
}
