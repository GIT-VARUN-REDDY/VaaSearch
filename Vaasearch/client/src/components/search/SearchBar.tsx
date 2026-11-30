import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { post } from "../../services/api";
import { Icon } from "../ui/Icon";

interface Parsed { division?: string; bhk?: number; furnishing?: string; maxPrice?: number; amenities: string[]; locationText?: string }

const EXAMPLES = [
  "Furnished 2 BHK near Whitefield under ₹25,000 per month with parking",
  "Hotel in Goa under ₹8,000 per night",
  "Office to lease in Hyderabad",
];

/** Plain-words search → rule-based filters → results. The results page shows what was understood. */
export function SearchBar() {
  const [text, setText] = useState("");
  const nav = useNavigate();
  const parse = useMutation({
    mutationFn: (t: string) => post<Parsed>("/search/parse", { text: t }),
    onSuccess: (p) => {
      const q = new URLSearchParams();
      if (p.division) q.set("division", p.division);
      if (p.bhk !== undefined) q.set("bhk", String(p.bhk));
      if (p.furnishing) q.set("furnishing", p.furnishing);
      if (p.maxPrice !== undefined) q.set("maxPrice", String(p.maxPrice));
      if (p.amenities.length) q.set("amenities", p.amenities.join(","));
      if (p.locationText) q.set("q", p.locationText);
      nav(`/search?${q.toString()}`);
    },
  });

  const run = (t: string) => { const v = t.trim(); if (v && !parse.isPending) parse.mutate(v); };
  const submit = (e: FormEvent) => { e.preventDefault(); run(text); };

  return (
    <form onSubmit={submit} className="glass search-card" role="search">
      <label htmlFor="hero-q" className="sr-only">Describe the place you are looking for</label>
      <div className="search-row">
        <input id="hero-q" className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="Describe it in your own words…" autoComplete="off" />
        <button type="submit" className="btn btn-primary" data-magnetic disabled={parse.isPending || !text.trim()}>
          {parse.isPending ? "Searching…" : <>Search <Icon name="arrow" className="arrow" /></>}
        </button>
      </div>
      <div className="chips">
        {EXAMPLES.map((ex) => (
          <button key={ex} type="button" className="chip" onClick={() => { setText(ex); run(ex); }}>{ex.length > 38 ? ex.slice(0, 36) + "…" : ex}</button>
        ))}
      </div>
      {parse.isError && <p role="alert" className="form-error" style={{ padding: "0 1rem 0.7rem" }}>{parse.error.message}</p>}
    </form>
  );
}
