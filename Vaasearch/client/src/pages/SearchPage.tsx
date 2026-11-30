import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import PropertyCard from "../components/property/PropertyCard";
import { Icon } from "../components/ui/Icon";
import { api, post } from "../services/api";
import type { Page, Property } from "../types";
import { formatINR } from "../utils/format";

interface Parsed { division?: string; bhk?: number; furnishing?: string; maxPrice?: number; amenities: string[]; locationText?: string }

const chipLabel = (k: string, v: string) =>
  k === "maxPrice" ? `Under ${formatINR(Number(v))}` : k === "bhk" ? `${v} BHK` : k === "q" ? `“${v}”` : k === "division" ? v[0]!.toUpperCase() + v.slice(1) : `${k}: ${v}`;

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [nl, setNl] = useState("");
  const [usedRules, setUsedRules] = useState(false);
  const qs = params.toString();

  const results = useInfiniteQuery({
    queryKey: ["search", qs],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api<Page<Property>>(`/search?${qs}${qs ? "&" : ""}page=${pageParam}&limit=12`),
    getNextPageParam: (last: Page<Property>) => (last.page * last.limit < last.total ? last.page + 1 : undefined),
  });

  const parse = useMutation({
    mutationFn: (text: string) => post<Parsed>("/search/parse", { text }),
    onSuccess: (p) => {
      const next = new URLSearchParams();
      if (p.division) next.set("division", p.division);
      if (p.bhk !== undefined) next.set("bhk", String(p.bhk));
      if (p.furnishing) next.set("furnishing", p.furnishing);
      if (p.maxPrice !== undefined) next.set("maxPrice", String(p.maxPrice));
      if (p.amenities.length) next.set("amenities", p.amenities.join(","));
      if (p.locationText) next.set("q", p.locationText);
      setUsedRules(true);
      setParams(next);
    },
  });

  const submitNl = (e: FormEvent) => { e.preventDefault(); if (nl.trim() && !parse.isPending) parse.mutate(nl.trim()); };
  const setParam = (k: string, v: string) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); setParams(n); };
  const items = results.data?.pages.flatMap((p) => p.items) ?? [];
  const total = results.data?.pages[0]?.total ?? 0;
  const active = Array.from(params.entries()).filter(([k]) => k !== "sort" && k !== "page");

  return (
    <main className="container">
      <div className="page-head"><h1>Find your place</h1><p>Describe it in plain words, or narrow it down with filters.</p></div>

      <form onSubmit={submitNl} role="search" className="glass search-card" style={{ maxWidth: "none", marginTop: 0 }}>
        <label htmlFor="nl" className="sr-only">Describe what you need</label>
        <div className="search-row">
          <input id="nl" className="input" value={nl} onChange={(e) => setNl(e.target.value)} maxLength={300} placeholder="e.g. furnished 2 BHK near Whitefield under ₹25,000 per month with parking" />
          <button className="btn btn-primary" disabled={parse.isPending || !nl.trim()}>{parse.isPending ? "Searching…" : <>Search <Icon name="arrow" className="arrow" /></>}</button>
        </div>
      </form>
      {parse.isError && <p role="alert" className="form-error" style={{ marginTop: "0.6rem" }}>{parse.error.message}</p>}
      {usedRules && <p className="small muted" style={{ marginTop: "0.6rem" }}>Filters from plain-words search come from simple rules, not AI. Check the chips below.</p>}

      <div className="filter-bar glass" style={{ marginTop: "1rem" }}>
        <select aria-label="Category" className="select" value={params.get("division") ?? ""} onChange={(e) => setParam("division", e.target.value)}>
          <option value="">All categories</option><option value="stay">Stay</option><option value="rent">Rent</option><option value="buy">Buy</option><option value="lease">Lease</option>
        </select>
        <input aria-label="City" className="input" key={`c-${params.get("city")}`} placeholder="City" defaultValue={params.get("city") ?? ""} onBlur={(e) => setParam("city", e.target.value.trim())} />
        <input aria-label="Max price" className="input" key={`p-${params.get("maxPrice")}`} inputMode="numeric" placeholder="Max price (₹)" defaultValue={params.get("maxPrice") ?? ""} onBlur={(e) => setParam("maxPrice", e.target.value.replace(/\D/g, ""))} />
        <select aria-label="Sort" className="select" value={params.get("sort") ?? "newest"} onChange={(e) => setParam("sort", e.target.value)}>
          <option value="newest">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option>
        </select>
      </div>

      {active.length > 0 && (
        <div className="chips" style={{ marginTop: "0.9rem" }}>
          {active.map(([k, v]) => <button key={k} className="chip" onClick={() => setParam(k, "")} aria-label={`Remove filter ${chipLabel(k, v)}`}>{chipLabel(k, v)} ×</button>)}
          <button className="btn-text accent btn" onClick={() => setParams(new URLSearchParams())}>Clear all</button>
        </div>
      )}

      <section style={{ marginTop: "1.6rem" }} aria-live="polite">
        {results.isPending && <div className="grid-cards" aria-busy="true">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton" />)}</div>}
        {results.isError && (
          <div role="alert" className="glass state-box"><h3>Search is unavailable</h3><p>{results.error.message}</p><button onClick={() => void results.refetch()} className="btn btn-ghost btn-sm">Try again</button></div>
        )}
        {results.isSuccess && items.length === 0 && (
          <div className="glass state-box"><h3>No listings match yet</h3><p>Try removing a filter, or check back as new listings are approved.</p></div>
        )}
        {items.length > 0 && (
          <>
            <p className="small muted" style={{ marginBottom: "1rem" }}>{total} listing{total === 1 ? "" : "s"}</p>
            <div className="grid-cards">{items.map((p, i) => <PropertyCard key={p._id} p={p} delay={(i % 3) * 70} />)}</div>
            {results.hasNextPage && <div className="center" style={{ marginTop: "2rem" }}><button onClick={() => void results.fetchNextPage()} disabled={results.isFetchingNextPage} className="btn btn-ghost">{results.isFetchingNextPage ? "Loading…" : "Load more"}</button></div>}
          </>
        )}
      </section>
    </main>
  );
}
