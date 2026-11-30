import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import HeroArt from "../components/ui/HeroArt";
import { Icon, type IconName } from "../components/ui/Icon";
import PropertyCard from "../components/property/PropertyCard";
import { SearchBar } from "../components/search/SearchBar";
import { api } from "../services/api";
import type { Page, Property } from "../types";

const HEADLINE = ["Every", "space", "has", "a", "story.", "Find", "yours."];

const DIVISIONS: Array<{ name: string; to: string; icon: IconName; text: string }> = [
  { name: "Stay", to: "/search?division=stay", icon: "bed", text: "Hotels, PGs, homestays and resorts. Pick your dates and see live availability." },
  { name: "Rent", to: "/search?division=rent", icon: "key", text: "Monthly homes. The owner accepts your request first, then you pay to confirm." },
  { name: "Buy", to: "/search?division=buy", icon: "tag", text: "Apartments, villas, plots and commercial space. Enquire, visit or make an offer." },
  { name: "Lease", to: "/search?division=lease", icon: "building", text: "Offices, shops and warehouses on fixed terms, with offers negotiated turn by turn." },
];

const STEPS = [
  ["Say what you need", "Type it the way you would say it. Simple rules turn it into filters, and you see exactly what was understood."],
  ["Compare listings", "Only reviewed listings appear, with the price, location and facts the owner provided."],
  ["Book, ask or offer", "Request dates, send an enquiry or visit request, or make an offer on a sale or lease."],
  ["Pay or negotiate safely", "A booking is confirmed only after the payment provider confirms it. Offers are tracked turn by turn."],
] as const;

const TRUST: Array<{ icon: IconName; title: string; text: string }> = [
  { icon: "shield", title: "Reviewed before going live", text: "Every new listing and every edit is checked by our team before it shows up in search." },
  { icon: "card", title: "Paid means confirmed", text: "Your booking is confirmed only when the payment provider's signed confirmation reaches our server, never from your browser alone." },
  { icon: "check", title: "Honest about verification", text: "An identity check is not a legal title check. We label what has been verified and recommend a qualified professional for title due diligence." },
];

export default function HomePage() {
  const featured = useQuery({ queryKey: ["featured"], queryFn: () => api<Page<Property>>("/search?limit=6&sort=newest") });

  return (
    <main>
      <section className="hero container">
        <div className="hero-grid">
          <div>
            <span className="eyebrow"><i />Stays · Rentals · Sales · Leases</span>
            <h1 className="h-display" aria-label="Every space has a story. Find yours.">
              {HEADLINE.map((w, i) => (
                <span key={i} aria-hidden="true">
                  <span className={`word${i >= 5 ? " accent-word" : ""}`} style={{ ["--i" as string]: i }}>{w}</span>{" "}
                </span>
              ))}
            </h1>
            <p className="lede">Discover stays, homes, rentals, land and commercial spaces. Everything you need to find your next place, in one intelligent platform.</p>
            <SearchBar />
            <div className="hero-cta">
              <Link to="/search" className="btn btn-primary" data-magnetic>Explore Properties <Icon name="arrow" className="arrow" /></Link>
              <Link to="/list" className="btn btn-ghost" data-magnetic>List Your Property</Link>
            </div>
          </div>
          <div className="hero-art hero-parallax" data-reveal>
            <div className="glass art-frame" data-tilt="5"><HeroArt /></div>
            <div className="glass art-chip a"><i><Icon name="zap" /></i>Instant booking for stays</div>
            <div className="glass art-chip b"><i><Icon name="shield" /></i>Reviewed listings</div>
            <div className="glass art-chip c"><i><Icon name="card" /></i>Provider-confirmed payments</div>
          </div>
        </div>
      </section>

      <section className="section container" aria-labelledby="h-div">
        <div className="section-head" data-reveal>
          <div><h2 id="h-div">Four ways to find your place</h2><p>Each one has its own filters, rules and steps, so a hotel night is never treated like a home purchase.</p></div>
        </div>
        <div className="grid-4">
          {DIVISIONS.map((d, i) => (
            <Link key={d.name} to={d.to} className="glass division" data-tilt="6" data-reveal style={{ ["--d" as string]: `${i * 90}ms` }}>
              <span className="badge-ic"><Icon name={d.icon} /></span>
              <div><h3>{d.name}</h3><p style={{ marginTop: "0.4rem" }}>{d.text}</p></div>
              <span className="go">Browse {d.name.toLowerCase()} <Icon name="arrow" /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="section container" aria-labelledby="h-new">
        <div className="section-head" data-reveal>
          <div><h2 id="h-new">Recently added</h2><p>The newest listings that passed review.</p></div>
          <Link to="/search" className="btn btn-ghost btn-sm">View all <Icon name="arrow" className="arrow" /></Link>
        </div>
        {featured.isPending && <div className="grid-cards" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton" />)}</div>}
        {featured.isError && (
          <div className="glass state-box" role="alert"><h3>We could not load listings</h3><p>{featured.error.message}</p><button className="btn btn-ghost btn-sm" onClick={() => void featured.refetch()}>Try again</button></div>
        )}
        {featured.isSuccess && featured.data.items.length === 0 && (
          <div className="glass state-box"><h3>No listings yet</h3><p>New listings appear here once they pass review. Own a property? Be the first to list it.</p><Link to="/list" className="btn btn-primary btn-sm">List your property</Link></div>
        )}
        {featured.isSuccess && featured.data.items.length > 0 && (
          <div className="grid-cards">{featured.data.items.map((p, i) => <PropertyCard key={p._id} p={p} delay={i * 80} />)}</div>
        )}
      </section>

      <section className="section container" aria-labelledby="h-how">
        <div className="section-head" data-reveal><div><h2 id="h-how">From first search to confirmed</h2></div></div>
        <div className="steps">
          {STEPS.map(([t, d], i) => (
            <div key={t} className="glass step" data-reveal style={{ ["--d" as string]: `${i * 100}ms` }}><h3>{t}</h3><p>{d}</p></div>
          ))}
        </div>
      </section>

      <section className="section container" aria-labelledby="h-trust">
        <div className="section-head" data-reveal><div><h2 id="h-trust">Built to be trusted</h2><p>Clear about what is checked, what is not, and when money counts as paid.</p></div></div>
        <div className="grid-3">
          {TRUST.map((t, i) => (
            <div key={t.title} className="glass trust" data-tilt="4" data-reveal style={{ ["--d" as string]: `${i * 100}ms` }}>
              <Icon name={t.icon} /><h3>{t.title}</h3><p>{t.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section container">
        <div className="glass cta-band" data-reveal>
          <div>
            <h2>Own a property? Put it in front of the right people.</h2>
            <p className="muted">Add stays, rentals, sale or lease listings. Our team reviews each one before it goes live.</p>
          </div>
          <Link to="/list" className="btn btn-primary" data-magnetic>List Your Property <Icon name="arrow" className="arrow" /></Link>
        </div>
      </section>
    </main>
  );
}
