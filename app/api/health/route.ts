import { initializeDatabase, query } from "@/lib/db";
import { privateJson } from "@/lib/access";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await initializeDatabase();
    await query("SELECT 1");
    return privateJson({
      status: "ok",
      database: "ok",
      timestamp: new Date().toISOString(),
    });
  } catch {
    return privateJson(
      {
        status: "degraded",
        database: "unavailable",
        timestamp: new Date().toISOString(),
      },
      503,
    );
  }
}
