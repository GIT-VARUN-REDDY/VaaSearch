import { useMutation } from "@tanstack/react-query";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { post } from "../../services/api";
import { useAuth } from "../../stores/auth";
import type { Property, Room } from "../../types";
import { formatINR, formatMinor, stateLabel } from "../../utils/format";

function SignInGate({ children }: { children: ReactNode }) {
  const user = useAuth((s) => s.user);
  const loc = useLocation();
  if (user) return <>{children}</>;
  return <p className="small"><Link className="btn btn-ghost btn-sm" to={`/login?next=${encodeURIComponent(loc.pathname)}`}>Sign in to continue</Link></p>;
}

export function BookingForm({ rooms }: { rooms: Room[] }) {
  // One key per form session: a double-click or network retry cannot create two bookings.
  const key = useRef(crypto.randomUUID());
  const [err, setErr] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: (b: Record<string, unknown>) => post<{ ref: string; state: string; amountMinor: number }>("/bookings", b, { "Idempotency-Key": key.current }),
  });
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const start = String(fd.get("start")), end = String(fd.get("end"));
    if (!start || !end || end <= start) { setErr("Choose a check-out date after check-in."); return; }
    setErr(null);
    create.mutate({ roomId: fd.get("roomId"), start, end, units: Number(fd.get("units")) || 1, guests: Number(fd.get("guests")) || 1 });
  };
  if (create.isSuccess) {
    const b = create.data;
    return (
      <div role="status" className="stack" style={{ gap: "0.5rem" }}>
        <p className="form-ok">Booking {b.ref} created · {stateLabel(b.state)}</p>
        <p className="small">Total {formatMinor(b.amountMinor)}. {b.state === "payment_pending" ? "Pay from My bookings to confirm. Unpaid holds are released automatically." : "The owner needs to accept your request first."}</p>
        <Link to="/bookings" className="btn btn-primary btn-sm">Go to My bookings</Link>
      </div>
    );
  }
  if (rooms.length === 0) return <p className="small muted">No bookable rooms have been added yet. Send an enquiry instead.</p>;
  return (
    <SignInGate>
      <form onSubmit={submit} className="stack" noValidate>
        <label className="field">Room
          <select name="roomId" className="select">{rooms.map((r) => <option key={r._id} value={r._id}>{r.name} · {formatINR(r.rate.amount)}/{r.rate.period}</option>)}</select>
        </label>
        <div className="form-grid">
          <label className="field">Check-in<input name="start" type="date" min={new Date().toISOString().slice(0, 10)} className="input" /></label>
          <label className="field">Check-out<input name="end" type="date" className="input" /></label>
          <label className="field">Units<input name="units" type="number" min={1} defaultValue={1} className="input" /></label>
          <label className="field">Guests<input name="guests" type="number" min={1} defaultValue={1} className="input" /></label>
        </div>
        {(err || create.isError) && <p role="alert" className="form-error">{err ?? create.error?.message}</p>}
        <button disabled={create.isPending} className="btn btn-primary btn-block" data-magnetic>{create.isPending ? "Checking availability…" : "Request booking"}</button>
        <p className="small muted">Default cancellation policy: full refund 48h+ before check-in, 50% from 24 to 48h, none after. Host cancellations are always refunded in full.</p>
      </form>
    </SignInGate>
  );
}

export function EnquiryForm({ propertyId }: { propertyId: string }) {
  const m = useMutation({ mutationFn: (b: Record<string, unknown>) => post(`/properties/${propertyId}/enquiries`, b) });
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const when = String(fd.get("preferredTime") ?? "");
    m.mutate({ kind: fd.get("kind"), message: String(fd.get("message")).trim(), ...(when ? { preferredTime: new Date(when).toISOString() } : {}) });
  };
  if (m.isSuccess) return <p role="status" className="form-ok">Sent. The owner's reply will show under My bookings → Enquiries.</p>;
  return (
    <SignInGate>
      <form onSubmit={submit} className="stack">
        <select name="kind" aria-label="Type" className="select"><option value="enquiry">General enquiry</option><option value="visit_request">Request a visit</option></select>
        <textarea name="message" required minLength={5} maxLength={1500} rows={3} placeholder="Your message" aria-label="Message" className="textarea" />
        <label className="field">Preferred visit time (optional)<input name="preferredTime" type="datetime-local" className="input" /></label>
        {m.isError && <p role="alert" className="form-error">{m.error.message}</p>}
        <button disabled={m.isPending} className="btn btn-ghost btn-block">{m.isPending ? "Sending…" : "Send message"}</button>
      </form>
    </SignInGate>
  );
}

export function OfferForm({ property }: { property: Property }) {
  const m = useMutation({ mutationFn: (amount: number) => post<{ notice: string }>(`/properties/${property._id}/offers`, { amount }) });
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const amount = Number(new FormData(e.currentTarget).get("amount"));
    if (amount > 0) m.mutate(amount);
  };
  if (m.isSuccess) return <div role="status" className="stack" style={{ gap: "0.4rem" }}><p className="form-ok">Offer submitted.</p><p className="small muted">{m.data.notice}</p></div>;
  return (
    <SignInGate>
      <form onSubmit={submit} className="stack">
        <label className="field">Your offer (₹)<input name="amount" type="number" min={1} required defaultValue={Math.round(property.price.amount * 0.95)} className="input" /></label>
        {m.isError && <p role="alert" className="form-error">{m.error.message}</p>}
        <button disabled={m.isPending} className="btn btn-primary btn-block" data-magnetic>{m.isPending ? "Submitting…" : "Make an offer"}</button>
        <p className="small muted">An accepted offer is not a legal transfer. Verify title with a qualified professional.</p>
      </form>
    </SignInGate>
  );
}
