import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { BookingForm, EnquiryForm, OfferForm } from "../components/booking/DealForms";
import PropertyCard from "../components/property/PropertyCard";
import { Icon } from "../components/ui/Icon";
import { api } from "../services/api";
import type { Property, Room } from "../types";
import { formatINR, prettyKey } from "../utils/format";

const IDENTITY_OK = ["verified_identity", "admin_reviewed"];
const PER: Record<string, string> = { hour: "hour", night: "night", week: "week", month: "month", year: "year" };

export default function PropertyPage() {
  const { id = "" } = useParams();
  const prop = useQuery({ queryKey: ["property", id], queryFn: () => api<Property>(`/properties/${id}`) });
  const bookable = prop.data && (prop.data.division === "stay" || prop.data.division === "rent");
  const rooms = useQuery({ queryKey: ["rooms", id], queryFn: () => api<Room[]>(`/properties/${id}/rooms`), enabled: Boolean(bookable) });
  const similar = useQuery({ queryKey: ["similar", id], queryFn: () => api<Property[]>(`/properties/${id}/similar`), enabled: prop.isSuccess });

  if (prop.isPending) return <main className="container" aria-busy="true" style={{ paddingTop: "2rem" }}><div className="skeleton" style={{ minHeight: "22rem" }} /><div className="skeleton short" style={{ marginTop: "1rem" }} /></main>;
  if (prop.isError) {
    return (
      <main className="container"><div className="glass state-box" style={{ marginTop: "3rem" }}>
        <h3>{prop.error.message === "Property not found" ? "Listing not found" : "Something went wrong"}</h3><p>{prop.error.message}</p>
        <Link to="/search" className="btn btn-primary btn-sm">Back to search</Link>
      </div></main>
    );
  }
  const p = prop.data;
  const per = PER[p.price.period];
  const facts: Array<[string, unknown]> = [["BHK", p.bhk], ["Area", p.areaSqft ? `${p.areaSqft} sq ft` : undefined], ["Furnishing", p.furnishing], ...Object.entries(p.attributes ?? {}).map(([k, v]) => [prettyKey(k), v] as [string, unknown])];

  return (
    <main className="container" style={{ paddingTop: "1.5rem" }}>
      <div className="detail-grid">
        <section className="stack" style={{ gap: "1.6rem" }}>
          <div className="gallery" data-n={Math.min(p.photos.length, 4)} data-reveal>
            {p.photos.length > 0
              ? p.photos.slice(0, 4).map((ph) => <img key={ph.url} src={ph.url} alt={ph.alt ?? p.title} loading="lazy" />)
              : <div className="ph-big" aria-hidden="true"><Icon name="home" /></div>}
          </div>
          <div>
            <p className="eyebrow" style={{ marginBottom: "0.8rem" }}>{p.division} · Listing {p.listingId}</p>
            <h1 style={{ fontSize: "clamp(1.9rem, 4vw, 2.9rem)", letterSpacing: "-0.04em" }}>{p.title}</h1>
            <p className="muted" style={{ marginTop: "0.5rem", display: "flex", gap: "0.4rem", alignItems: "center" }}><Icon name="pin" />{[p.address?.locality, p.address?.city, p.address?.state].filter(Boolean).join(", ") || "Location on request"}</p>
            <p className="price-big" style={{ marginTop: "0.8rem" }}>{formatINR(p.price.amount)}{per && <small className="muted" style={{ fontSize: "1rem", fontWeight: 500 }}> / {per}</small>}</p>
            <button type="button" className="btn btn-primary btn-sm show-stacked" style={{ marginTop: "0.9rem" }} data-magnetic onClick={() => document.getElementById("book")?.scrollIntoView({ block: "start" })}>
              {bookable ? "Book this place" : "Make an offer"} <Icon name="arrow" className="arrow" />
            </button>
          </div>
          {p.description && <p style={{ whiteSpace: "pre-line", maxWidth: "65ch" }}>{p.description}</p>}
          <dl className="facts" data-reveal>
            {facts.filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{String(v)}</dd></div>)}
          </dl>
          {p.amenities.length > 0 && <ul className="chips" style={{ listStyle: "none", padding: 0, margin: 0 }}>{p.amenities.map((a) => <li key={a} className="chip">{a}</li>)}</ul>}
          <div className="glass pad stack" style={{ gap: "0.4rem" }} data-reveal>
            <h3 style={{ fontSize: "1.05rem" }}>Trust information</h3>
            <p className="small">Owner: {p.owner?.name ?? "Unknown"} · {p.owner && IDENTITY_OK.includes(p.owner.verificationStatus) ? "identity checked" : "identity not verified"}</p>
            {p.reraNumber && <p className="small">RERA number: {p.reraNumber} (submitted by the owner, not independently verified here)</p>}
            <p className="small muted">An identity check is not legal title verification. Use a qualified professional for due diligence.</p>
          </div>
          {similar.data && similar.data.length > 0 && (
            <div><h2 style={{ fontSize: "1.6rem", marginBottom: "1rem" }}>Similar listings</h2><div className="grid-2">{similar.data.map((s, i) => <PropertyCard key={s._id} p={s} delay={i * 70} />)}</div></div>
          )}
        </section>

        <aside className="aside-sticky" id="book">
          <div className="glass pad stack" data-reveal>
            <h2 style={{ fontSize: "1.25rem" }}>{bookable ? "Book this place" : "Make an offer"}</h2>
            {bookable ? (rooms.isPending ? <p className="small muted">Loading rooms…</p> : rooms.isError ? <p role="alert" className="form-error">{rooms.error.message}</p> : <BookingForm rooms={rooms.data} />) : <OfferForm property={p} />}
          </div>
          <div className="glass pad stack" data-reveal style={{ ["--d" as string]: "100ms" }}>
            <h2 style={{ fontSize: "1.25rem" }}>Contact the owner</h2>
            <EnquiryForm propertyId={p._id} />
          </div>
        </aside>
      </div>
    </main>
  );
}
