import { useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { Logo } from "../components/ui/Icon";
import { useAuth } from "../stores/auth";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(10, "Use at least 10 characters"),
  name: z.string().trim().min(1, "Enter your name").optional(),
});

export default function LoginPage() {
  const { user, login, register } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/";
  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  if (user) return <Navigate to={next} replace />;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return; // no duplicate submissions
    const fd = new FormData(e.currentTarget);
    const input = { email: String(fd.get("email") ?? ""), password: String(fd.get("password") ?? ""), name: mode === "register" ? String(fd.get("name") ?? "") : undefined };
    const parsed = schema.safeParse(input);
    if (!parsed.success) { setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]))); return; }
    setErrors({}); setFormError(null); setBusy(true);
    try {
      if (mode === "login") await login(input.email, input.password);
      else await register({ email: input.email, password: input.password, name: input.name ?? "", role: String(fd.get("role")) });
      nav(next, { replace: true });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Something went wrong");
    } finally { setBusy(false); }
  };

  const field = (name: string, label: string, type = "text", auto?: string) => (
    <label className="field" htmlFor={name}>{label}
      <input id={name} name={name} type={type} autoComplete={auto} className="input" aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `${name}-err` : undefined} />
      {errors[name] && <span id={`${name}-err`} className="field-error">{errors[name]}</span>}
    </label>
  );

  return (
    <main className="container auth-wrap">
      <form onSubmit={submit} className="glass auth-card" noValidate>
        <div className="brand"><Logo uid="au" /> Nivaas</div>
        <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        {mode === "register" && field("name", "Full name", "text", "name")}
        {field("email", "Email", "email", "email")}
        {field("password", "Password", "password", mode === "login" ? "current-password" : "new-password")}
        {mode === "register" && (
          <label className="field" htmlFor="role">I am a…
            <select id="role" name="role" defaultValue="customer" className="select">
              <option value="customer">Guest, tenant or buyer</option>
              <option value="owner">Property owner</option>
              <option value="agent">Agent</option>
              <option value="builder">Builder or developer</option>
              <option value="service_provider">Service provider</option>
            </select>
          </label>
        )}
        {formError && <p role="alert" className="form-error">{formError}</p>}
        <button disabled={busy} className="btn btn-primary btn-block" data-magnetic>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        <button type="button" className="btn btn-text accent" onClick={() => { setMode(mode === "login" ? "register" : "login"); setErrors({}); setFormError(null); }}>
          {mode === "login" ? "New here? Create an account" : "Have an account? Sign in"}
        </button>
      </form>
    </main>
  );
}
