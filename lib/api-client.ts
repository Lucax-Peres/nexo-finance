export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(path, {
      ...init,
      credentials: "same-origin",
      cache: init.cache ?? "no-store",
      signal: init.signal ?? controller.signal,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
    const data = await response.json().catch(() => null);
    if (!response.ok)
      throw new ApiError(
        (data as { error?: string } | null)?.error ??
          "Não foi possível concluir a operação.",
        response.status,
      );
    return data as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw new ApiError("A operação demorou demais. Tente novamente.", 408);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
