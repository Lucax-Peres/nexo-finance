import { z } from "zod";
import { privateJson, requestMember, sameOrigin } from "@/lib/access";
import { MAX_RECEIPT_BYTES, parseReceipt, saveReceipt } from "@/lib/receipts";
export const dynamic = "force-dynamic";

const LIMIT = Math.ceil((MAX_RECEIPT_BYTES * 4) / 3) + 100;

/** Stores a receipt photo and returns its id, to be set on the entry. */
export async function POST(request: Request) {
  if (!sameOrigin(request))
    return privateJson({ error: "Origem inválida." }, 403);
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  if (Number(request.headers.get("content-length") || 0) > LIMIT + 200)
    return privateJson({ error: "A foto é grande demais." }, 413);
  try {
    const { image } = z
      .object({ image: z.string().max(LIMIT) })
      .parse(await request.json());
    const photo = parseReceipt(image);
    if (!photo)
      return privateJson({ error: "Use uma foto JPG, PNG ou WebP." }, 400);
    return privateJson({ id: await saveReceipt(member, photo) });
  } catch {
    return privateJson({ error: "Dados inválidos." }, 400);
  }
}
