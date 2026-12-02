import { auth } from "@/lib/auth";
import { initializeDatabase } from "@/lib/db";
import { toNextJsHandler } from "better-auth/next-js";

const handler = toNextJsHandler(auth);
// Tables the app creates itself (passkey included) exist before auth runs.
export async function GET(request: Request) {
  await initializeDatabase();
  return handler.GET(request);
}
export async function POST(request: Request) {
  await initializeDatabase();
  return handler.POST(request);
}
