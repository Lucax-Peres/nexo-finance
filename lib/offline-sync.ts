import type { State } from "./domain";

export type OfflineMutation = {
  id: string;
  action: Record<string, unknown>;
  createdAt: number;
};

const key = "nexo-offline-mutations-v1";

export function queueOfflineMutation(action: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  const queue = readOfflineMutations();
  queue.push({
    id: crypto.randomUUID(),
    action,
    createdAt: Date.now(),
  });
  localStorage.setItem(key, JSON.stringify(queue));
}

export function readOfflineMutations(): OfflineMutation[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function clearOfflineMutation(id: string) {
  if (typeof window === "undefined") return;
  const queue = readOfflineMutations().filter((item) => item.id !== id);
  localStorage.setItem(key, JSON.stringify(queue));
}

export async function replayOfflineMutations(
  request: (action: Record<string, unknown>) => Promise<unknown>,
) {
  let result: State | undefined;
  for (const item of readOfflineMutations()) {
    await request(item.action);
    clearOfflineMutation(item.id);
  }
  return result;
}
