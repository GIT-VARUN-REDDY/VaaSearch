import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import OfferActions from "../components/dashboard/OfferActions";
import StatePill from "../components/ui/StatePill";
import { api, post } from "../services/api";
import { useAuth } from "../stores/auth";
import type { Page } from "../types";
import { formatINR, formatMinor } from "../utils/format";
import { isLister } from "../utils/roles";

interface Listing { _id: string; title: string; division: string; status: string; moderationNote?: string; price: { amount: number; period: string } }
interface Req { _id: string; ref: string; state: string; start: string; end: string; amountMinor: number; property?: { title: string } }
interface Enq { _id: string; kind: string; message: string; status: string; preferredTime?: string; property?: { title: string } }
interface Off { _id: string; amount: number; status: string; turn: "buyer" | "seller"; property?: { title: string } }
interface Pending { _id: string; title: string; division: string; owner?: { name: string; verificationStatus: string }; price: { amount: number } }

const Loading = () => <div aria-busy="true" className="skeleton short" />;
const Err = ({ e }: { e: Error }) => <p role="alert" className="form-error">{e.message}</p>;
const Empty = ({ text }: { text: string }) => <div className="glass state-box"><p>{text}</p></div>;

function Listings() {
  const q = useQuery({ queryKey: ["dash", "listings"], queryFn: () => api<Page<Listing>>("/properties/mine?limit=50") });
  if (q.isPending) return <Loading />;
  if (q.isError) return <Err e={q.error} />;
  if (q.data.items.length === 0) return <div className="glass state-box"><p>You have no listings yet.</p><Link to="/list" className="btn btn-primary btn-sm">List your property</Link></div>;
  return (
    <div className="glass table-wrap pad-sm"><table className="data">
      <thead><tr><th>Listing</th><th>Type</th><th>Price</th><th>Status</th><th>Reviewer note</th></tr></thead>
      <tbody>{q.data.items.map((l) => (
        <tr key={l._id}><td><Link to={`/properties/${l._id}`} className="btn-text accent" style={{ padding: 0 }}>{l.title}</Link></td><td>{l.division}</td><td>{formatINR(l.price.amount)}</td><td><StatePill state={l.status} /></td><td className="muted">{l.moderationNote ?? "—"}</td></tr>
      ))}</tbody>
    </table></div>
  );
}

function Requests() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["bookings", "received"], queryFn: () => api<Page<Req>>("/bookings/received?limit=50") });
  const act = useMutation({ mutationFn: ({ id, a }: { id: string; a: string }) => post(`/bookings/${id}/${a}`, {}), onSuccess: () => qc.invalidateQueries({ queryKey: ["bookings"] }) });
  if (q.isPending) return <Loading />;
  if (q.isError) return <Err e={q.error} />;
  if (q.data.items.length === 0) return <Empty text="No booking requests yet." />;
  const btn = (id: string, a: string, label: string, cls = "btn-ghost") => <button className={`btn ${cls} btn-sm`} disabled={act.isPending} onClick={() => act.mutate({ id, a })}>{label}</button>;
  return (
    <div className="stack">{q.data.items.map((r) => (
      <article key={r._id} className="glass row-card"><div>
        <h3 style={{ fontSize: "1.05rem" }}>{r.property?.title ?? "Booking"}</h3>
        <p className="small muted">{r.ref} · {new Date(r.start).toLocaleDateString("en-IN")} → {new Date(r.end).toLocaleDateString("en-IN")}</p>
        <p style={{ marginTop: "0.3rem" }}><b>{formatMinor(r.amountMinor)}</b> <StatePill state={r.state} /></p></div>
        <div className="row">
          {r.state === "pending" && <>{btn(r._id, "accept", "Accept", "btn-success")}{btn(r._id, "reject", "Decline")}</>}
          {r.state === "confirmed" && btn(r._id, "check-in", "Check in")}
          {r.state === "active" && btn(r._id, "complete", "Complete stay")}
        </div>
      </article>
    ))}{act.isError && <Err e={act.error} />}</div>
  );
}

function Enquiries() {
  const qc = useQueryClient();
  const [reply, setReply] = useState<Record<string, string>>({});
  const q = useQuery({ queryKey: ["enquiries", "received"], queryFn: () => api<Page<Enq>>("/enquiries/received?limit=50") });
  const send = useMutation({ mutationFn: ({ id, text }: { id: string; text: string }) => post(`/enquiries/${id}/respond`, { reply: text }), onSuccess: () => qc.invalidateQueries({ queryKey: ["enquiries"] }) });
  if (q.isPending) return <Loading />;
  if (q.isError) return <Err e={q.error} />;
  if (q.data.items.length === 0) return <Empty text="No enquiries yet." />;
  return (
    <div className="stack">{q.data.items.map((e) => (
      <article key={e._id} className="glass pad-sm stack" style={{ gap: "0.5rem" }}>
        <h3 style={{ fontSize: "1.05rem" }}>{e.property?.title ?? "Listing"} <StatePill state={e.status} /></h3>
        <p className="small"><b>{e.kind === "visit_request" ? "Visit request" : "Enquiry"}:</b> {e.message}{e.preferredTime && <span className="muted"> · prefers {new Date(e.preferredTime).toLocaleString("en-IN")}</span>}</p>
        {e.status === "open" && (
          <form className="row" onSubmit={(ev) => { ev.preventDefault(); const t = (reply[e._id] ?? "").trim(); if (t) send.mutate({ id: e._id, text: t }); }}>
            <input aria-label="Reply" className="input" style={{ flex: 1, minWidth: "12rem" }} placeholder="Write a reply…" value={reply[e._id] ?? ""} onChange={(ev) => setReply({ ...reply, [e._id]: ev.target.value })} />
            <button className="btn btn-primary btn-sm" disabled={send.isPending}>Reply</button>
          </form>
        )}
      </article>
    ))}{send.isError && <Err e={send.error} />}</div>
  );
}

function Offers() {
  const q = useQuery({ queryKey: ["offers", "received"], queryFn: () => api<Page<Off>>("/offers/received?limit=50") });
  if (q.isPending) return <Loading />;
  if (q.isError) return <Err e={q.error} />;
  if (q.data.items.length === 0) return <Empty text="No offers yet." />;
  return (
    <div className="stack">{q.data.items.map((o) => (
      <article key={o._id} className="glass row-card">
        <div><h3 style={{ fontSize: "1.05rem" }}>{o.property?.title ?? "Listing"}</h3>
          <p style={{ marginTop: "0.3rem" }}><b>{formatINR(o.amount)}</b> <StatePill state={o.status} /> {o.status === "open" && <span className="small muted"> · waiting for the {o.turn}</span>}</p></div>
        {o.status === "open" && o.turn === "seller" && <OfferActions id={o._id} />}
      </article>
    ))}<p className="small muted">An accepted offer records agreed intent only. It is not a legal transfer of property.</p></div>
  );
}

function Moderation() {
  const qc = useQueryClient();
  const [note, setNote] = useState<Record<string, string>>({});
  const q = useQuery({ queryKey: ["admin", "pending"], queryFn: () => api<Page<Pending>>("/admin/properties?status=pending_review&limit=50") });
  const decide = useMutation({
    mutationFn: ({ id, decision, text }: { id: string; decision: "publish" | "reject"; text?: string }) => post(`/admin/properties/${id}/moderate`, { decision, note: text }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin"] }); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <Err e={q.error} />;
  if (q.data.items.length === 0) return <Empty text="The review queue is empty." />;
  return (
    <div className="stack">{q.data.items.map((p) => (
      <article key={p._id} className="glass pad-sm stack" style={{ gap: "0.6rem" }}>
        <div className="row between"><div>
          <h3 style={{ fontSize: "1.05rem" }}><Link to={`/properties/${p._id}`}>{p.title}</Link></h3>
          <p className="small muted">{p.division} · {formatINR(p.price.amount)} · owner {p.owner?.name ?? "?"} ({p.owner?.verificationStatus.replace(/_/g, " ") ?? "unknown"})</p></div>
          <button className="btn btn-success btn-sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: p._id, decision: "publish" })}>Publish</button></div>
        <div className="row">
          <input aria-label="Reason to reject" className="input" style={{ flex: 1, minWidth: "12rem" }} placeholder="Reason (required to reject)" value={note[p._id] ?? ""} onChange={(e) => setNote({ ...note, [p._id]: e.target.value })} />
          <button className="btn btn-text btn-sm" disabled={decide.isPending || !(note[p._id] ?? "").trim()} onClick={() => decide.mutate({ id: p._id, decision: "reject", text: note[p._id] })}>Reject</button>
        </div>
      </article>
    ))}{decide.isError && <Err e={decide.error} />}</div>
  );
}

function Overview() {
  const q = useQuery({ queryKey: ["admin", "stats"], queryFn: () => api<Record<string, number>>("/admin/stats") });
  if (q.isPending) return <Loading />;
  if (q.isError) return <Err e={q.error} />;
  const labels: Record<string, string> = { users: "Users", pendingListings: "Awaiting review", publishedListings: "Live listings", bookings: "Bookings", paidPayments: "Paid payments" };
  return <div className="grid-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(10rem, 1fr))" }}>{Object.entries(q.data).map(([k, v]) => <div key={k} className="glass stat"><b>{v}</b><span>{labels[k] ?? k}</span></div>)}</div>;
}

export default function DashboardPage() {
  const { user, ready } = useAuth();
  const [params, setParams] = useSearchParams();
  if (!ready) return <main className="container" aria-busy="true" style={{ paddingTop: "2rem" }}><div className="skeleton short" /></main>;
  if (!user) return <main className="container"><div className="glass state-box" style={{ marginTop: "3rem" }}><h3>Sign in to open your dashboard</h3><Link to="/login?next=/dashboard" className="btn btn-primary btn-sm">Sign in</Link></div></main>;
  if (!isLister(user.role)) return <main className="container"><div className="glass state-box" style={{ marginTop: "3rem" }}><h3>The dashboard is for owners, agents, builders and admins</h3><p>Your bookings, enquiries and offers are under My activity.</p><Link to="/bookings" className="btn btn-primary btn-sm">Open My activity</Link></div></main>;

  const admin = user.role === "admin";
  const tabs: Array<[string, string]> = admin ? [["moderation", "Moderation"], ["overview", "Overview"]] : [["listings", "Listings"], ["bookings", "Booking requests"], ["enquiries", "Enquiries"], ["offers", "Offers"]];
  const tab = tabs.some(([k]) => k === params.get("tab")) ? params.get("tab")! : tabs[0]![0];
  const body = { listings: <Listings />, bookings: <Requests />, enquiries: <Enquiries />, offers: <Offers />, moderation: <Moderation />, overview: <Overview /> }[tab];

  return (
    <main className="container" style={{ paddingBottom: "2rem" }}>
      <div className="page-head row between"><div><h1>Dashboard</h1><p>{admin ? "Review listings and keep an eye on the platform." : "Your listings and everything people send you."}</p></div>
        {!admin && <Link to="/list" className="btn btn-primary" data-magnetic>Add listing</Link>}</div>
      <div className="tabs" role="tablist" style={{ marginBottom: "1.4rem" }}>
        {tabs.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} className="tab" onClick={() => setParams({ tab: k })}>{label}</button>)}
      </div>
      {body}
    </main>
  );
}
