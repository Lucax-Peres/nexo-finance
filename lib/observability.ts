type ObservabilityContext = Record<string, string | number | boolean>;

const secretKeys =
  /password|secret|token|authorization|cookie|credential|backup/i;

function safeValue(key: string, value: unknown): unknown {
  if (secretKeys.test(key)) return "[redacted]";
  if (typeof value === "string" && value.length > 500)
    return `${value.slice(0, 497)}...`;
  return value;
}

export function safeContext(context: ObservabilityContext = {}) {
  return Object.fromEntries(
    Object.entries(context).map(([key, value]) => [
      key,
      safeValue(key, value),
    ]),
  );
}

export function logEvent(
  level: "info" | "warn" | "error",
  event: string,
  context: ObservabilityContext = {},
) {
  const row = {
    level,
    event,
    timestamp: new Date().toISOString(),
    ...safeContext(context),
  };
  if (level === "error") console.error(JSON.stringify(row));
  else if (level === "warn") console.warn(JSON.stringify(row));
  else console.info(JSON.stringify(row));
}
