import webpush from "web-push";
import { z } from "zod";
import { execute, query } from "./db";
import type { Membership } from "./store";

// Only real browser push services; anything else would let a client point the server at arbitrary hosts.
const pushHosts = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /(^|\.)push\.apple\.com$/,
  /\.notify\.windows\.com$/,
];
export const subscriptionSchema = z.object({
  endpoint: z
    .string()
    .max(1000)
    .url()
    .refine((value) => {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        pushHosts.some((host) => host.test(url.hostname))
      );
    }, "Serviço de notificação não reconhecido."),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});
export type PushSubscriptionInput = z.infer<typeof subscriptionSchema>;
export type PushMessage = {
  title: string;
  body: string;
  tag: string;
  url: string;
  /** Buttons where the system shows them; each one only opens its own app link. */
  actions?: { action: string; title: string; url: string }[];
};

const MAX_DEVICES = 10;

export const pushReady = () =>
  Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
export const pushPublicKey = () => process.env.VAPID_PUBLIC_KEY ?? "";

export async function saveSubscription(
  member: Membership,
  subscription: PushSubscriptionInput,
) {
  await execute(
    "INSERT INTO push_subscription(endpoint,user_id,household_id,payload,created_at) VALUES (?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,household_id=excluded.household_id,payload=excluded.payload,created_at=excluded.created_at",
    [
      subscription.endpoint,
      member.user_id,
      member.household_id,
      JSON.stringify(subscription),
      Date.now(),
    ],
  );
  const devices = await query<{ endpoint: string }>(
    "SELECT endpoint FROM push_subscription WHERE user_id=? ORDER BY created_at DESC",
    [member.user_id],
  );
  for (const old of devices.slice(MAX_DEVICES))
    await execute("DELETE FROM push_subscription WHERE endpoint=?", [
      old.endpoint,
    ]);
}

export async function removeSubscription(member: Membership, endpoint: string) {
  await execute(
    "DELETE FROM push_subscription WHERE endpoint=? AND user_id=?",
    [endpoint, member.user_id],
  );
}

export async function isSubscribed(member: Membership, endpoint: string) {
  const rows = await query<{ endpoint: string }>(
    "SELECT endpoint FROM push_subscription WHERE endpoint=? AND user_id=?",
    [endpoint, member.user_id],
  );
  return rows.length > 0;
}

let configured = false;
/** Sends to every device the member enabled; drops devices the push service says are gone. */
export async function notifyMember(userId: string, message: PushMessage) {
  if (!pushReady()) return 0;
  if (!configured) {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || "https://nexo-finance-peres.vercel.app",
      process.env.VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    );
    configured = true;
  }
  const devices = await query<{ endpoint: string; payload: string }>(
    "SELECT endpoint,payload FROM push_subscription WHERE user_id=?",
    [userId],
  );
  let sent = 0;
  for (const device of devices) {
    try {
      await webpush.sendNotification(
        JSON.parse(device.payload),
        JSON.stringify(message),
        { TTL: 12 * 60 * 60, urgency: "high" },
      );
      sent++;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410)
        await execute("DELETE FROM push_subscription WHERE endpoint=?", [
          device.endpoint,
        ]);
    }
  }
  return sent;
}
