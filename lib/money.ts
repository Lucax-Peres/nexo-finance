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
/** Negative amounts use the typographic minus (−), as everywhere else in the app. */
export function brl(cents: number) {
  return hidden ? "R$ •••" : format.format(cents / 100).replace("-", "−");
}
const compact = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});
/** Short form for tight spots, like chart labels: "R$ 4,3 mil". */
export function brlCompact(cents: number) {
  return hidden ? "R$ •••" : compact.format(cents / 100).replace("-", "−");
}
const whole = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
/** Whole reais, for rounded amounts like a daily allowance: "R$ 85". */
export function brlWhole(cents: number) {
  return hidden ? "R$ •••" : whole.format(Math.trunc(cents / 100)).replace("-", "−");
}
