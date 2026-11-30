import { create } from "zustand";
import { ApiError, api, configureAuth, post } from "../services/api";

interface User { id: string; email: string; name: string; role: string }
interface Session { user: User; accessToken: string; refreshToken: string }

const KEY = "nivaas.rt";
const readRT = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const writeRT = (v: string | null) => {
  try {
    if (v) {
      localStorage.setItem(KEY, v);
    } else {
      localStorage.removeItem(KEY);
    }
  } catch {
    /* storage blocked */
  }
};

interface AuthState {
  user: User | null;
  accessToken: string | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { email: string; password: string; name: string; role: string }) => Promise<void>;
  logout: () => Promise<void>;
  bootstrap: () => Promise<void>;
}

let inflight: Promise<boolean> | null = null;

export const useAuth = create<AuthState>((set, get) => {
  const apply = (s: Session) => { writeRT(s.refreshToken); set({ user: s.user, accessToken: s.accessToken }); };

  // Single in-flight refresh: parallel 401s must not each burn the (single-use) refresh token.
  const refresh = () => {
    inflight ??= (async () => {
      const rt = readRT();
      if (!rt) return false;
      try {
        const t = await post<{ accessToken: string; refreshToken: string }>("/auth/refresh", { refreshToken: rt });
        writeRT(t.refreshToken);
        set({ accessToken: t.accessToken });
        if (!get().user) {
          const me = await api<{ _id: string; email: string; name: string; role: string }>("/auth/me");
          set({ user: { id: me._id, email: me.email, name: me.name, role: me.role } });
        }
        return true;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) { writeRT(null); set({ user: null, accessToken: null }); }
        return false;
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  };

  configureAuth({ getToken: () => get().accessToken, refresh });

  return {
    user: null,
    accessToken: null,
    ready: false,
    login: async (email, password) => apply(await post<Session>("/auth/login", { email, password })),
    register: async (input) => apply(await post<Session>("/auth/register", input)),
    logout: async () => {
      const rt = readRT();
      if (rt) await post("/auth/logout", { refreshToken: rt }).catch(() => undefined);
      writeRT(null);
      set({ user: null, accessToken: null });
    },
    bootstrap: async () => { await refresh(); set({ ready: true }); },
  };
});
