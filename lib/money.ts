/**
 * Every amount on screen goes through `brl`. In discreet mode (chosen on this
 * device) amounts read "R$ •••" so the app can be opened in public.
 */
let hidden = false;
export function setMoneyHidden(value: boolean) {
  hidden = value;
}
export const moneyHidden = () => hidden;
const format = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
/**
 * Negative amounts use the typographic minus (−), as everywhere else in the
 * app. Anything that rounds to nothing reads as zero, never "−R$ 0,00".
 */
function written(f: Intl.NumberFormat, value: number) {
  const text = f.format(value);
  return /[1-9]/.test(text) ? text.replace("-", "−") : f.format(0);
}
export function brl(cents: number) {
  return hidden ? "R$ •••" : written(format, cents / 100);
}
/** With its sign: "+R$ 12,00" or "−R$ 12,00"; nothing reads "R$ 0,00". */
export function brlSigned(cents: number) {
  if (Math.round(cents) === 0) return brl(0);
  return `${cents > 0 ? "+" : "−"}${brl(Math.abs(cents))}`;
}
const compact = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});
/** Short form for tight spots, like chart labels: "R$ 4,3 mil". */
export function brlCompact(cents: number) {
  return hidden ? "R$ •••" : written(compact, cents / 100);
}
const whole = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
/** Whole reais, for rounded amounts like a daily allowance: "R$ 85". */
export function brlWhole(cents: number) {
  return hidden ? "R$ •••" : written(whole, Math.trunc(cents / 100));
}
