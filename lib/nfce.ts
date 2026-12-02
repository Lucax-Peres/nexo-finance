/**
 * NFC-e (nota fiscal do consumidor): what the QR code printed on the receipt
 * says, and what the state's public page for it shows.
 */
export type NfceData = {
  /** Store name, when the state's page could be read. */
  store?: string;
  /** Total paid, in cents. */
  amount?: number;
  date?: string;
  /** Year-month from the access key, when nothing better is known. */
  month?: string;
};

/** Only state tax portals (".gov.br") are ever fetched. */
export function nfceUrl(text: string): URL | null {
  try {
    const url = new URL(text.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!/^[a-z0-9.-]+\.gov\.br$/i.test(url.hostname)) return null;
    if (url.username || url.password || (url.port && url.port !== "443" && url.port !== "80"))
      return null;
    return url;
  } catch {
    return null;
  }
}

const cents = (value: string) =>
  Math.round(Number(value.replace(/\./g, "").replace(",", ".")) * 100);

/**
 * Reads the "p" parameter: the access key always gives the month; a receipt
 * issued offline (contingency) also carries the day and the total.
 */
export function parseNfceQr(url: URL): NfceData {
  const parts = (url.searchParams.get("p") ?? "").split("|");
  const key = parts[0]?.replace(/\D/g, "") ?? "";
  const data: NfceData = {};
  if (key.length === 44) data.month = `20${key.slice(2, 4)}-${key.slice(4, 6)}`;
  // Offline version 2: key|2|environment|day|total|digest|...
  if (parts[1] === "2" && parts.length >= 6 && /^\d{1,2}$/.test(parts[3])) {
    const total = Number(parts[4]);
    if (Number.isFinite(total) && total > 0) data.amount = Math.round(total * 100);
    if (data.month) data.date = `${data.month}-${parts[3].padStart(2, "0")}`;
  }
  return data;
}

const marks: Record<string, string> = {
  acute: "\u0301",
  grave: "\u0300",
  circ: "\u0302",
  tilde: "\u0303",
  uml: "\u0308",
  cedil: "\u0327",
};
const decode = (s: string) =>
  s
    // Accented letters written as entities (&Ccedil;, &atilde;…).
    .replace(/&([A-Za-z])(acute|grave|circ|tilde|uml|cedil);/g, (_, letter, mark) =>
      (letter + marks[mark]).normalize("NFC"),
    )
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();

/**
 * The public NFC-e page used by most states (store at the top, "Valor a
 * pagar", "Emissão"). Unknown layouts just return less.
 */
export function parseNfcePage(html: string): NfceData {
  const data: NfceData = {};
  const store =
    /class="txtTopo"[^>]*>([^<]{2,120})</i.exec(html)?.[1] ??
    /id="u20"[^>]*>([^<]{2,120})</i.exec(html)?.[1];
  if (store) data.store = decode(store);
  const total =
    /Valor a pagar R\$:?\s*<\/label>\s*<span[^>]*>\s*([\d.]+,\d{2})/i.exec(html)?.[1] ??
    /class="totalNumb txtMax"[^>]*>\s*([\d.]+,\d{2})/i.exec(html)?.[1] ??
    /Valor total R\$:?\s*<\/label>\s*<span[^>]*>\s*([\d.]+,\d{2})/i.exec(html)?.[1];
  if (total) data.amount = cents(total);
  const issued = /Emiss[ãa]o:?\s*(?:<\/strong>)?\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(html);
  if (issued) data.date = `${issued[3]}-${issued[2]}-${issued[1]}`;
  return data;
}
