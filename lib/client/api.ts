/** Every failure becomes an ApiError whose message can be shown as it is. */
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

export async function call<T = any>(path: string, opts: { method?: string; json?: unknown; form?: FormData; timeoutMs?: number } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: opts.method ?? (opts.json !== undefined || opts.form ? "POST" : "GET"),
      headers: opts.json !== undefined ? { "content-type": "application/json" } : undefined,
      body: opts.form ?? (opts.json !== undefined ? JSON.stringify(opts.json) : undefined),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
    });
  } catch (e) {
    if ((e as Error).name === "TimeoutError") throw new ApiError("timeout", "This is taking too long. Please try again.");
    throw new ApiError("offline", "We can't reach the site. Check your connection and try again.");
  }
  const body = await res.json().catch(() => null);
  if (res.status === 401) {
    location.href = `/signin?error=signed_out&next=${encodeURIComponent(location.pathname)}`;
    throw new ApiError("signed_out", "You've been signed out.", 401);
  }
  if (!res.ok || !body) throw new ApiError(body?.error ?? "server", body?.message ?? "Something went wrong on our side. Please try again.", res.status);
  return body as T;
}
