import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { api, post } from "../services/api";
import { useAuth } from "../stores/auth";

interface Note { _id: string; title: string; body?: string; link?: string; readAt?: string; createdAt: string }

/** Server links point at logical places; map them to real routes. */
const LINKS: Record<string, string> = {
  "/bookings/received": "/dashboard?tab=bookings", "/enquiries/received": "/dashboard?tab=enquiries",
  "/offers/received": "/dashboard?tab=offers", "/properties/mine": "/dashboard?tab=listings",
  "/enquiries/mine": "/bookings", "/offers/mine": "/bookings", "/bookings": "/bookings",
};

export default function NotificationsPage() {
  const { user, ready } = useAuth();
  const qc = useQueryClient();
  const nav = useNavigate();
  const list = useQuery({ queryKey: ["notifications", "all"], queryFn: () => api<{ items: Note[]; unread: number }>("/notifications"), enabled: Boolean(user) });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["notifications"] }); };
  const readAll = useMutation({ mutationFn: () => post("/notifications/read-all", {}), onSuccess: refresh });
  const readOne = useMutation({ mutationFn: (id: string) => post(`/notifications/${id}/read`, {}), onSuccess: refresh });

  if (!ready) return <main className="container" aria-busy="true" style={{ paddingTop: "2rem" }}><div className="skeleton short" /></main>;
  if (!user) return <main className="container"><div className="glass state-box" style={{ marginTop: "3rem" }}><h3>Sign in to see notifications</h3><Link to="/login?next=/notifications" className="btn btn-primary btn-sm">Sign in</Link></div></main>;

  return (
    <main className="container" style={{ paddingBottom: "2rem" }}>
      <div className="page-head row between"><div><h1>Notifications</h1><p>Updates about your bookings, listings, enquiries and offers. In-app only for now; email and push are not set up.</p></div>
        <button className="btn btn-ghost btn-sm" disabled={readAll.isPending || !list.data?.unread} onClick={() => readAll.mutate()}>Mark all read</button></div>
      {list.isPending && <div aria-busy="true" className="skeleton short" />}
      {list.isError && <p role="alert" className="form-error">{list.error.message}</p>}
      {list.isSuccess && list.data.items.length === 0 && <div className="glass state-box"><p>You are all caught up.</p></div>}
      <div className="stack">
        {list.data?.items.map((n) => (
          <button key={n._id} className="glass row-card" style={{ textAlign: "left", width: "100%", opacity: n.readAt ? 0.7 : 1 }}
            onClick={() => { if (!n.readAt) readOne.mutate(n._id); const to = n.link ? LINKS[n.link] : undefined; if (to) nav(to); }}>
            <div><h3 style={{ fontSize: "1.02rem" }}>{n.title}</h3>{n.body && <p className="small muted">{n.body}</p>}</div>
            <span className="small muted">{new Date(n.createdAt).toLocaleString("en-IN")}</span>
          </button>
        ))}
      </div>
    </main>
  );
}
