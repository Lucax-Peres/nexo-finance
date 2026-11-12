/**
 * Public indicators from the Banco Central do Brasil (SGS API): free, no key,
 * official. Series codes: https://www3.bcb.gov.br/sgspub
 */
export const marketSeries = {
  /** Selic target set by Copom, % a year. */
  selicTarget: 432,
  /** Effective Selic, annualized (base 252), % a year. */
  selic: 1178,
  /** CDI, annualized (base 252), % a year. */
  cdi: 4389,
  /** IPCA accumulated over 12 months, %. */
  ipca: 13522,
  /** US dollar, PTAX sell rate, R$. */
  dollar: 1,
  /** Euro, sell rate, R$. */
  euro: 21619,
  /** TR, % a month. */
  tr: 226,
} as const;
export type Indicator = keyof typeof marketSeries;
export type Reading = { value: number; date: string };
export type MarketData = {
  updatedAt: string;
  indicators: Partial<Record<Indicator, Reading>>;
};

/** Latest reading of an SGS response (`[{data: "dd/mm/aaaa", valor: "1,23"}]`). */
export function latestReading(payload: unknown): Reading | null {
  if (!Array.isArray(payload)) return null;
  const readings = payload
    .map((row) => {
      const date = String(row?.data ?? "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/),
        value = Number(String(row?.valor ?? "").replace(",", "."));
      return date && Number.isFinite(value) && String(row?.valor ?? "") !== ""
        ? { value, date: `${date[3]}-${date[2]}-${date[1]}` }
        : null;
    })
    .filter((r): r is Reading => r !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  return readings.at(-1) ?? null;
}

export function seriesUrl(code: number, last = 5) {
  return `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados/ultimos/${last}?formato=json`;
}
