/**
 * Educational investment math in cents and annual percentages. Simulations,
 * not advice: real returns vary with the rates over time.
 */

/**
 * Brazilian income tax on fixed income, by days invested (regressive table,
 * Lei 11.033/2004; unchanged in 2026 after MP 1.303/2025 lapsed). LCI, LCA
 * and the savings account are exempt for individuals.
 */
export const incomeTaxBrackets = [
  { upTo: 180, rate: 0.225 },
  { upTo: 360, rate: 0.2 },
  { upTo: 720, rate: 0.175 },
  { upTo: Infinity, rate: 0.15 },
] as const;
export function incomeTaxRate(days: number) {
  return incomeTaxBrackets.find((b) => days <= b.upTo)!.rate;
}
/** Average days per month, so 12 months is a year (365 days) and not 360. */
export const DAYS_PER_MONTH = 365.25 / 12;
const daysFor = (months: number) => Math.round(months * DAYS_PER_MONTH);

export function monthlyRate(annualPercent: number) {
  return (1 + annualPercent / 100) ** (1 / 12) - 1;
}
/** "X% do CDI": the percentage applies to each business day's CDI rate. */
export function cdiPercentToAnnual(cdiAnnual: number, percent: number) {
  const daily = ((1 + cdiAnnual / 100) ** (1 / 252) - 1) * (percent / 100);
  return ((1 + daily) ** 252 - 1) * 100;
}
/** Prefixed real rate on top of inflation (Tesouro IPCA+). */
export function inflationPlus(ipcaAnnual: number, realAnnual: number) {
  return ((1 + ipcaAnnual / 100) * (1 + realAnnual / 100) - 1) * 100;
}
/**
 * Savings account: 0.5% a month + TR while the Selic target is above 8.5% a
 * year; 70% of the Selic + TR otherwise. `trMonthly` is TR in % a month.
 */
export function savingsAnnual(selicTarget: number, trMonthly = 0) {
  const base = selicTarget > 8.5 ? 0.005 : monthlyRate(selicTarget * 0.7);
  return ((1 + base) ** 12 * (1 + trMonthly / 100) ** 12 - 1) * 100;
}

export type SimulationInput = {
  /** Cents invested on day one. */
  initial: number;
  /** Cents added at the start of every month, the first one with the initial amount. */
  monthly: number;
  months: number;
  /** Annual return in %. */
  annualRate: number;
  /** Whether income tax applies (false for LCI, LCA and savings). */
  taxed: boolean;
};

/**
 * Each deposit grows for the months left and pays the tax of its own holding
 * time, as banks do when the whole amount is withdrawn at the end.
 */
export function simulate({
  initial,
  monthly,
  months,
  annualRate,
  taxed,
}: SimulationInput) {
  const rate = monthlyRate(annualRate);
  const deposits = Array.from({ length: months }, (_, t) => ({
    at: t,
    amount: monthly + (t === 0 ? initial : 0),
  }));
  if (!months) deposits.push({ at: 0, amount: initial });
  let gross = 0,
    tax = 0;
  for (const d of deposits) {
    const held = months - d.at,
      value = d.amount * (1 + rate) ** held,
      gain = value - d.amount;
    gross += value;
    if (taxed && gain > 0) tax += gain * incomeTaxRate(daysFor(held));
  }
  const invested = deposits.reduce((sum, d) => sum + d.amount, 0);
  const series = Array.from({ length: months + 1 }, (_, m) => {
    const made = deposits.filter((d) => d.at < m || (m === 0 && d.at === 0));
    return {
      month: m,
      invested: Math.round(made.reduce((sum, d) => sum + d.amount, 0)),
      value: Math.round(
        made.reduce((sum, d) => sum + d.amount * (1 + rate) ** (m - d.at), 0),
      ),
    };
  });
  // Rounded first, so the amounts on screen always add up.
  const grossCents = Math.round(gross),
    taxCents = Math.round(tax);
  return {
    invested,
    gross: grossCents,
    gain: grossCents - invested,
    tax: taxCents,
    net: grossCents - taxCents,
    netGain: grossCents - taxCents - invested,
    series,
  };
}

/** Smallest monthly deposit (cents) whose net result reaches `target`. */
export function requiredMonthly(
  target: number,
  input: Omit<SimulationInput, "monthly">,
) {
  if (input.months < 1) return null;
  if (simulate({ ...input, monthly: 0 }).net >= target) return 0;
  let low = 0,
    high = Math.max(1, target);
  while (simulate({ ...input, monthly: high }).net < target) high *= 2;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (simulate({ ...input, monthly: mid }).net >= target) high = mid;
    else low = mid;
  }
  return high;
}

export type Rates = {
  /** CDI, % a year. */
  cdi: number;
  /** Effective Selic, % a year (Tesouro Selic). */
  selic: number;
  /** Selic target, % a year (savings rule). */
  selicTarget: number;
  /** IPCA over the last 12 months, %. */
  ipca: number;
  /** TR, % a month. */
  tr: number;
};
export type Product = {
  id: string;
  name: string;
  detail: string;
  annualRate: number;
  taxed: boolean;
};

/** The usual fixed-income choices with the given rates and the person's percentages. */
export function products(
  rates: Rates,
  choice: { cdbPercent: number; lciPercent: number; realRate: number },
): Product[] {
  return [
    {
      id: "cdb",
      name: "CDB",
      detail: `${choice.cdbPercent}% do CDI · com IR`,
      annualRate: cdiPercentToAnnual(rates.cdi, choice.cdbPercent),
      taxed: true,
    },
    {
      id: "lci",
      name: "LCI / LCA",
      detail: `${choice.lciPercent}% do CDI · isento de IR`,
      annualRate: cdiPercentToAnnual(rates.cdi, choice.lciPercent),
      taxed: false,
    },
    {
      id: "selic",
      name: "Tesouro Selic",
      detail: "100% da Selic · com IR",
      annualRate: rates.selic,
      taxed: true,
    },
    {
      id: "ipca",
      name: "Tesouro IPCA+",
      detail: `IPCA + ${choice.realRate.toLocaleString("pt-BR")}% · com IR`,
      annualRate: inflationPlus(rates.ipca, choice.realRate),
      taxed: true,
    },
    {
      id: "savings",
      name: "Poupança",
      detail: "Regra atual · isenta de IR",
      annualRate: savingsAnnual(rates.selicTarget, rates.tr),
      taxed: false,
    },
  ];
}

/** Same deposits in every product, best net result first. */
export function compareProducts(
  list: Product[],
  input: Omit<SimulationInput, "annualRate" | "taxed">,
) {
  return list
    .map((p) => ({ ...p, ...simulate({ ...input, ...p }) }))
    .sort((a, b) => b.net - a.net);
}

/** The CDB percentage of CDI that pays the same, after tax, as an exempt one. */
export function taxedEquivalent(exemptPercent: number, months: number) {
  return exemptPercent / (1 - incomeTaxRate(daysFor(months)));
}
