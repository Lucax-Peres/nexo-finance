import FinanceApp from "@/components/finance-app";
import AccessScreen from "@/components/access-screen";
import { headers } from "next/headers";
import { auth, googleLoginEnabled } from "@/lib/auth";
import { initializeDatabase } from "@/lib/db";
import { membership, readStateWithIds } from "@/lib/store";
import { mailReady } from "@/lib/mail";
import { avatarUrl } from "@/lib/profile";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  // Browser-only mode is available in local development, never on Vercel.
  if (!process.env.VERCEL && !process.env.DATABASE_URL && !params.private)
    return <FinanceApp />;
  await initializeDatabase();
  const session = await auth.api.getSession({ headers: await headers() });
  const member = session ? await membership(session.user.id) : undefined;
  if (!session || !member)
    return (
      <AccessScreen
        recoveryAvailable={await mailReady()}
        challenge={params.challenge === "1"}
        reset={Boolean(params.token)}
        googleLogin={googleLoginEnabled()}
        googleError={
          params.acesso === "google" ? (params.error ?? "") : undefined
        }
      />
    );
  return (
    <FinanceApp
      initialState={await readStateWithIds(member)}
      initialUser={session.user.name}
      initialEmail={session.user.email}
      initialAvatar={await avatarUrl(session.user.id, session.user.image)}
      privateOnly
    />
  );
}
