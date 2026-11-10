import { z } from "zod";
import { auth } from "@/lib/auth";
import { privateJson, requestMember, sameOrigin } from "@/lib/access";
import {
  avatarUrl,
  parsePhoto,
  readPhoto,
  removePhoto,
  savePhoto,
} from "@/lib/profile";
export const dynamic = "force-dynamic";

/** ?photo=<userId> returns that household member's photo; otherwise the caller's avatar URL. */
export async function GET(request: Request) {
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  const userId = new URL(request.url).searchParams.get("photo");
  if (!userId) {
    const session = await auth.api.getSession({ headers: request.headers });
    return privateJson({
      url: await avatarUrl(member.user_id, session?.user.image),
    });
  }
  const photo = await readPhoto(member, userId.slice(0, 100));
  if (!photo) return privateJson({ error: "Foto não encontrada." }, 404);
  return new Response(new Uint8Array(photo.bytes), {
    headers: {
      "Content-Type": photo.contentType,
      // The URL carries a version, so a changed photo gets a new address.
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

async function guarded(request: Request) {
  if (!sameOrigin(request))
    return { error: privateJson({ error: "Origem inválida." }, 403) };
  const member = await requestMember(request);
  if (!member) return { error: privateJson({ error: "Faça login." }, 401) };
  return { member };
}

export async function POST(request: Request) {
  const { member, error } = await guarded(request);
  if (!member) return error;
  if (Number(request.headers.get("content-length") || 0) > 450 * 1024)
    return privateJson({ error: "A foto é grande demais." }, 413);
  try {
    const { image } = z
      .object({ image: z.string().max(450 * 1024) })
      .parse(await request.json());
    const photo = parsePhoto(image);
    if (!photo)
      return privateJson(
        { error: "Use uma imagem JPG, PNG ou WebP de até 300 KB." },
        400,
      );
    await savePhoto(member, photo);
    return privateJson({ url: await avatarUrl(member.user_id) });
  } catch {
    return privateJson({ error: "Dados inválidos." }, 400);
  }
}

export async function DELETE(request: Request) {
  const { member, error } = await guarded(request);
  if (!member) return error;
  await removePhoto(member);
  const session = await auth.api.getSession({ headers: request.headers });
  return privateJson({ url: session?.user.image ?? null });
}
