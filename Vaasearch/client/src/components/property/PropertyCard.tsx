import { Link } from "react-router-dom";
import type { Property } from "../../types";
import { formatINR } from "../../utils/format";
import { Icon } from "../ui/Icon";

const PER: Record<string, string> = { hour: "hour", night: "night", week: "week", month: "month", year: "year" };

export default function PropertyCard({ p, delay = 0 }: { p: Property; delay?: number }) {
  const photo = p.photos?.[0];
  const per = PER[p.price.period];
  return (
    <Link to={`/properties/${p._id}`} className="glass prop-card" data-tilt="4" data-reveal style={{ ["--d" as string]: `${delay}ms` }}>
      <div className="prop-media">
        {photo ? <img src={photo.url} alt={photo.alt ?? p.title} loading="lazy" /> : <div className="ph" aria-hidden="true"><Icon name="home" /></div>}
        <span className="prop-tag">{p.division}{p.bhk ? ` · ${p.bhk} BHK` : ""}</span>
      </div>
      <div className="prop-body">
        <h3 className="prop-title">{p.title}</h3>
        <p className="prop-loc">{[p.address?.locality, p.address?.city].filter(Boolean).join(", ") || "Location on request"}</p>
        <p className="prop-price">{formatINR(p.price.amount)}{per && <small> / {per}</small>}</p>
      </div>
    </Link>
  );
}
