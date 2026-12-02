import { z } from "zod";
import { privateJson, requestMember, sameOrigin } from "@/lib/access";
import { nfceUrl, parseNfcePage, parseNfceQr } from "@/lib/nfce";
export const dynamic = "force-dynamic";

const MAX_PAGE = 1024 * 1024;

/** Follows at most a few redirects, and only to other ".gov.br" pages. */
async function fetchPage(start: URL) {
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "Mozilla/5.0 (NEXO Finance)", Accept: "text/html" },
    });
    if (response.status >= 300 && response.status < 400) {
      const next = nfceUrl(new URL(response.headers.get("location") ?? "", url).href);
      if (!next) return "";
      url = next;
      continue;
    }
    if (!response.ok || !response.body) return "";
    const reader = response.body.getReader(),
      chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_PAGE) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    const bytes = Buffer.concat(chunks);
    // Many state portals still answer in Latin-1.
    const charset = /charset=([\w-]+)/i.exec(response.headers.get("content-type") ?? "")?.[1];
    return new TextDecoder(charset && /8859|latin/i.test(charset) ? "latin1" : "utf-8").decode(bytes);
  }
  return "";
}

/**
 * Reads the QR code of a store receipt (NFC-e): store, total and date from the
 * state's public page, or what the code itself carries when that page cannot
 * be read.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request))
    return privateJson({ error: "Origem inválida." }, 403);
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  const parsed = z
    .object({ text: z.string().max(2000) })
    .safeParse(await request.json().catch(() => null));
  const url = parsed.success ? nfceUrl(parsed.data.text) : null;
  if (!url)
    return privateJson(
      { error: "Este QR code não é de uma nota fiscal (NFC-e)." },
      400,
    );
  const fromQr = parseNfceQr(url);
  let fromPage = {};
  try {
    fromPage = parseNfcePage(await fetchPage(url));
  } catch {
    /* The state's site may be slow or down: keep what the code says. */
  }
  return privateJson({ ...fromQr, ...fromPage });
}
