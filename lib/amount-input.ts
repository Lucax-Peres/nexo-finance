/**
 * The amount fields type like a banking app: digits fill from the cents, so
 * "4590" reads R$ 45,90. A comma closes the reais: "4590," reads
 * R$ 4.590,00 and "45,9" reads R$ 45,90. An amount pasted or filled in at
 * once ("1.250,90") is read as written.
 *
 * A field keeps the keys typed (digits, at most one comma and two decimals
 * after it) and always shows the formatted amount.
 */

// R$ 999.999.999,99 at most, below what an entry may hold.
const MAX_DIGITS = 11,
  MAX_REAIS_DIGITS = 9;

/** Cents of the keys typed: "4590" → 4590, "4590," → 459000, "45,9" → 4590. */
export function typedCents(typed: string) {
  const [whole, decimals] = typed.split(",");
  if (decimals === undefined) return Number(whole || 0);
  return Number(whole || 0) * 100 + Number(`${decimals}00`.slice(0, 2));
}

/** "4.590,00" for 459000 cents (no "R$": the field shows it apart). */
export function centsText(cents: number) {
  const abs = Math.abs(Math.round(cents)),
    reais = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${reais},${String(abs % 100).padStart(2, "0")}`;
}

/** What the field shows; nothing typed leaves the "0,00" placeholder. */
export const typedText = (typed: string) =>
  typed ? centsText(typedCents(typed)) : "";

/** The keys for an amount set at once (a shortcut, a sentence, a paste). */
export const typedFor = (cents: number) =>
  cents > 0 ? String(Math.round(cents)) : "";

/** One key pressed at the end of the field. */
export function pressKey(typed: string, key: string) {
  const [whole, decimals] = typed.split(",");
  if (key === ",")
    return decimals !== undefined || whole.length > MAX_REAIS_DIGITS
      ? typed
      : `${typed},`;
  // "." is skipped: the field writes the thousands dots itself.
  if (!/^\d$/.test(key)) return typed;
  if (decimals !== undefined)
    return decimals.length < 2 ? typed + key : typed;
  if (whole.length >= MAX_DIGITS) return typed;
  return (whole + key).replace(/^0+/, "");
}

/**
 * An amount written in full, as people paste it: "1.250,90", "R$ 45",
 * "1250.90", "1.250". Null when it is not an amount.
 */
export function readAmount(text: string): number | null {
  let s = text.replace(/R\$|\s/gi, "").replace(/^[-+]/, "");
  if (!s) return null;
  if (s.includes(",")) {
    if (!/^(\d{1,3}(\.\d{3})+|\d*),\d{0,2}$/.test(s)) return null;
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  else if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  if (s === ".") return null;
  const cents = Math.round(Number(s) * 100);
  return Number.isFinite(cents) && cents < 10 ** MAX_DIGITS ? cents : null;
}

/**
 * The keys after the field changed from `shown` to `raw`: a key at the end,
 * backspace, typing over a selection, or anything else (a paste, autofill,
 * an edit in the middle), which is read as written.
 */
export function nextTyped(typed: string, shown: string, raw: string) {
  if (raw === shown) return typed;
  if (raw.length === shown.length + 1 && raw.startsWith(shown))
    return pressKey(typed, raw.slice(-1));
  if (raw.length === shown.length - 1 && shown.startsWith(raw))
    return typed.slice(0, -1);
  if (raw.length <= 1) return raw ? pressKey("", raw) : "";
  const cents = readAmount(raw);
  return cents === null ? typed : typedFor(cents);
}
