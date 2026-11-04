import { requestMember, sameOrigin, privateJson } from "@/lib/access";
import {
  createSnapshot,
  listSnapshots,
  readSnapshot,
  snapshotsConfigured,
} from "@/lib/snapshots";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  const id = new URL(request.url).searchParams.get("id");
  try {
    return privateJson(
      id
        ? { state: await readSnapshot(member, id) }
        : {
            configured: snapshotsConfigured(),
            snapshots: await listSnapshots(member),
          },
    );
  } catch {
    return privateJson({ error: "Backup indisponível." }, 404);
  }
}
export async function POST(request: Request) {
  if (!sameOrigin(request))
    return privateJson({ error: "Origem inválida." }, 403);
  const member = await requestMember(request);
  if (!member) return privateJson({ error: "Faça login." }, 401);
  try {
    const snapshot = await createSnapshot(member, "manual");
    return privateJson({ snapshot });
  } catch {
    return privateJson(
      {
        error:
          "Não foi possível gerar o backup. Confira a configuração do armazenamento.",
      },
      503,
    );
  }
}
