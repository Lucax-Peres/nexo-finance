import { requestMember, privateJson } from "@/lib/access";
import { mailReady } from "@/lib/mail";
import { snapshotsConfigured } from "@/lib/snapshots";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  if (!(await requestMember(request)))
    return privateJson({ error: "Faça login." }, 401);
  return privateJson({
    email: await mailReady(),
    backups: snapshotsConfigured(),
    bankConnected: false,
    openFinance: "requires_provider_and_consent",
  });
}
