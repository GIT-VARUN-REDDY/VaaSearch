export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

export class ApiError extends Error {
  constructor(public code: string, message: string, public status = 0) {
    super(message);
  }
}

interface AuthHooks {
  getToken: () => string | null;
  refresh: () => Promise<boolean>;
}
let hooks: AuthHooks = { getToken: () => null, refresh: async () => false };
export const configureAuth = (h: AuthHooks) => { hooks = h; };

async function send(path: string, init?: RequestInit): Promise<Response> {
  const token = hooks.getToken();
  try {
    return await fetch(`/api/v1${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError("NETWORK", "Cannot reach the server. Check your connection and retry.");
  }
}

export async function api<T>(path: string, init?: RequestInit, retried = false): Promise<T> {
  const res = await send(path, init);
  if (res.status === 401 && !retried && !path.startsWith("/auth/") && (await hooks.refresh())) {
    return api<T>(path, init, true);
  }
  const body = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!res.ok || !body?.success) {
    throw new ApiError(body?.error?.code ?? "UNKNOWN", body?.error?.message ?? "Request failed", res.status);
  }
  return body.data as T;
}

export const post = <T,>(path: string, body: unknown, headers?: Record<string, string>) =>
  api<T>(path, { method: "POST", body: JSON.stringify(body), headers });
