import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import PayButton from "../components/booking/PayButton";
import OfferActions from "../components/dashboard/OfferActions";
import StatePill from "../components/ui/StatePill";
import { api, post } from "../services/api";
import { useAuth } from "../stores/auth";
import type { Booking, Page } from "../types";
import { formatINR, formatMinor } from "../utils/format";

type Tab = "bookings" | "enquiries" | "offers";
interface Enquiry { _id: string; kind: string; message: string; status: string; reply?: string; property?: { title: string } }
interface Offer { _id: string; amount: number; status: string; turn: "buyer" | "seller"; property?: { title: string } }

function Empty({ text, to, cta }: { text: string; to: string; cta: string }) {
  return <div className="glass state-box"><p>{text}</p><Link to={to} className="btn btn-primary btn-sm">{cta}</Link></div>;
}

function Bookings() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["bookings", "mine"], queryFn: () => api<Page<Booking>>("/bookings/mine?limit=50") });
  const cancel = useMutation({ mutationFn: (id: string) => post(`/bookings/${id}/cancel`, {}), onSuccess: () => qc.invalidateQueries({ queryKey: ["bookings"] }) });
  const [confirming, setConfirming] = useState<string | null>(null);
  if (list.isPending) return <div aria-busy="true" className="skeleton short" />;
  if (list.isError) return <p role="alert" className="form-error">{list.error.message}</p>;
  if (list.data.items.length === 0) return <Empty text="No bookings yet." to="/search?division=stay" cta="Find a stay" />;
  return (
    <div className="stack">
      {list.data.items.map((b, i) => (
        <article key={b._id} className="glass row-card" data-reveal style={{ ["--d" as string]: `${i * 60}ms` }}>
          <div>
            <h3 style={{ fontSize: "1.05rem" }}>{typeof b.property === "object" ? b.property.title : "Booking"}</h3>
            <p className="small muted">{b.ref} · {new Date(b.start).toLocaleDateString("en-IN")} → {new Date(b.end).toLocaleDateString("en-IN")}</p>
            <p style={{ marginTop: "0.4rem" }}><b>{formatMinor(b.amountMinor)}</b> <StatePill state={b.state} /></p>
          </div>
          <div className="row">
            {b.state === "payment_pending" && <PayButton bookingId={b._id} />}
            {["pending", "payment_pending", "confirmed"].includes(b.state) && (
              confirming === b._id ? (
                <span className="row"><span className="small">Cancel? Refunds follow the policy.</span>
                  <button className="btn btn-text btn-sm" disabled={cancel.isPending} onClick={() => { cancel.mutate(b._id); setConfirming(null); }}>Yes, cancel</button>
                  <button className="btn btn-text accent btn-sm" onClick={() => setConfirming(null)}>Keep</button></span>
              ) : <button className="btn btn-text btn-sm" onClick={() => setConfirming(b._id)}>Cancel</button>
            )}
          </div>
        </article>
      ))}
      {cancel.isError && <p role="alert" className="form-error">{cancel.error.message}</p>}
    </div>
  );
}

function Enquiries() {
  const list = useQuery({ queryKey: ["enquiries", "mine"], queryFn: () => api<Page<Enquiry>>("/enquiries/mine?limit=50") });
  if (list.isPending) return <div aria-busy="true" className="skeleton short" />;
  if (list.isError) return <p role="alert" className="form-error">{list.error.message}</p>;
  if (list.data.items.length === 0) return <Empty text="You have not sent any enquiries." to="/search" cta="Browse listings" />;
  return (
    <div className="stack">{list.data.items.map((e) => (
      <article key={e._id} className="glass row-card"><div>
        <h3 style={{ fontSize: "1.05rem" }}>{e.property?.title ?? "Listing"} <StatePill state={e.status} /></h3>
        <p className="small muted">{e.kind === "visit_request" ? "Visit request" : "Enquiry"}: {e.message}</p>
        {e.reply && <p style={{ marginTop: "0.4rem" }}><b>Owner replied:</b> {e.reply}</p>}
      </div></article>
    ))}</div>
  );
}

function Offers() {
  const list = useQuery({ queryKey: ["offers", "mine"], queryFn: () => api<Page<Offer>>("/offers/mine?limit=50") });
  if (list.isPending) return <div aria-busy="true" className="skeleton short" />;
  if (list.isError) return <p role="alert" className="form-error">{list.error.message}</p>;
  if (list.data.items.length === 0) return <Empty text="You have not made any offers." to="/search?division=buy" cta="Browse homes to buy" />;
  return (
    <div className="stack">{list.data.items.map((o) => (
      <article key={o._id} className="glass row-card">
        <div><h3 style={{ fontSize: "1.05rem" }}>{o.property?.title ?? "Listing"}</h3>
          <p style={{ marginTop: "0.3rem" }}><b>{formatINR(o.amount)}</b> <StatePill state={o.status} /> {o.status === "open" && <span className="small muted"> · waiting for the {o.turn}</span>}</p></div>
        {o.status === "open" && <OfferActions id={o._id} canWithdraw myTurn={o.turn === "buyer"} />}
      </article>
    ))}
    <p className="small muted">An accepted offer records agreed intent only. It is not a legal transfer of property.</p></div>
  );
}

export default function BookingsPage() {
  const user = useAuth((s) => s.user);
  const ready = useAuth((s) => s.ready);
  const [tab, setTab] = useState<Tab>("bookings");
  if (!ready) return <main className="container" aria-busy="true" style={{ paddingTop: "2rem" }}><div className="skeleton short" /></main>;
  if (!user) return <main className="container"><div className="glass state-box" style={{ marginTop: "3rem" }}><h3>Sign in to see your activity</h3><Link to="/login?next=/bookings" className="btn btn-primary btn-sm">Sign in</Link></div></main>;
  return (
    <main className="container" style={{ paddingBottom: "2rem" }}>
      <div className="page-head"><h1>My activity</h1><p>Bookings, enquiries and offers in one place.</p></div>
      <div className="tabs" role="tablist" style={{ marginBottom: "1.4rem" }}>
        {(["bookings", "enquiries", "offers"] as Tab[]).map((t) => <button key={t} role="tab" aria-selected={tab === t} className="tab" onClick={() => setTab(t)}>{t[0]!.toUpperCase() + t.slice(1)}</button>)}
      </div>
      {tab === "bookings" ? <Bookings /> : tab === "enquiries" ? <Enquiries /> : <Offers />}
    </main>
  );
}
