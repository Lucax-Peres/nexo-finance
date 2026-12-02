import { privateJson, requestMember, sameOrigin } from "@/lib/access";
import { readReceipt, removeReceipt } from "@/lib/receipts";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  const photo = await readReceipt(member, (await params).id.slice(0, 100));
  if (!photo) return privateJson({ error: "Comprovante não encontrado." }, 404);
  return new Response(new Uint8Array(photo.bytes), {
    headers: {
      "Content-Type": photo.contentType,
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!sameOrigin(request))
    return privateJson({ error: "Origem inválida." }, 403);
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  await removeReceipt(member, (await params).id.slice(0, 100));
  return privateJson({ ok: true });
}
