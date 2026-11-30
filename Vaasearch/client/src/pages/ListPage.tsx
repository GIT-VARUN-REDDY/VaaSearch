import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import StatePill from "../components/ui/StatePill";
import { api, post } from "../services/api";
import { useAuth } from "../stores/auth";
import type { Category, Division, Room } from "../types";
import { cityCentre } from "../utils/cities";
import { isLister } from "../utils/roles";

const PERIODS: Record<Division, string[]> = { stay: ["night", "month"], rent: ["month"], buy: ["total"], lease: ["month", "year"] };
interface Created { _id: string; title: string; status: string; division: Division }

function RoomForm({ propertyId, division }: { propertyId: string; division: Division }) {
  const [added, setAdded] = useState<Room[]>([]);
  const add = useMutation({
    mutationFn: (b: Record<string, unknown>) => post<Room>(`/properties/${propertyId}/rooms`, b),
    onSuccess: (r) => setAdded((a) => [...a, r]),
  });
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const amount = Number(fd.get("amount"));
    if (!(amount >= 0)) return;
    add.mutate({ name: String(fd.get("name")).trim(), quantity: Number(fd.get("quantity")) || 1, maxGuests: Number(fd.get("maxGuests")) || 2, rate: { amount, period: String(fd.get("period")) } });
    e.currentTarget.reset();
  };
  return (
    <div className="stack">
      <h3>Add bookable rooms</h3>
      <p className="small muted">Guests book rooms, not the listing. {division === "stay" ? "Add each room type and how many units you have." : "For a rental, add the whole unit with quantity 1."}</p>
      {added.map((r) => <p key={r._id} className="pill ok">{r.name} × {r.quantity}</p>)}
      <form onSubmit={submit} className="form-grid">
        <label className="field">Room name<input name="name" required maxLength={80} className="input" defaultValue={division === "rent" ? "Entire home" : ""} /></label>
        <label className="field">Units available<input name="quantity" type="number" min={1} defaultValue={1} className="input" /></label>
        <label className="field">Max guests per unit<input name="maxGuests" type="number" min={1} defaultValue={2} className="input" /></label>
        <label className="field">Rate (₹)<input name="amount" type="number" min={0} required className="input" /></label>
        <label className="field">Per<select name="period" className="select" defaultValue={division === "rent" ? "month" : "night"}><option value="night">night</option><option value="month">month</option></select></label>
        <div className="field" style={{ alignSelf: "end" }}><button className="btn btn-primary" disabled={add.isPending}>{add.isPending ? "Adding…" : "Add room"}</button></div>
        {add.isError && <p role="alert" className="form-error wide">{add.error.message}</p>}
      </form>
    </div>
  );
}

export default function ListPage() {
  const { user, ready } = useAuth();
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/categories") });
  const [division, setDivision] = useState<Division>("rent");
  const [categoryId, setCategoryId] = useState("");
  const [coords, setCoords] = useState({ lat: "", lng: "" });
  const [autoPin, setAutoPin] = useState(false);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [created, setCreated] = useState<Created | null>(null);

  const options = useMemo(() => (cats.data ?? []).filter((c) => c.division === division), [cats.data, division]);
  const category = options.find((c) => c._id === categoryId) ?? options[0];
  const create = useMutation({ mutationFn: (b: Record<string, unknown>) => post<Created>("/properties", b), onSuccess: setCreated });

  if (!ready) return <main className="container" aria-busy="true" style={{ paddingTop: "2rem" }}><div className="skeleton short" /></main>;
  if (!user) return <main className="container"><div className="glass state-box" style={{ marginTop: "3rem" }}><h3>Sign in to list a property</h3><p>Create an owner, agent or builder account to publish listings.</p><Link to="/login?next=/list" className="btn btn-primary btn-sm">Sign in or register</Link></div></main>;
  if (!isLister(user.role)) return <main className="container"><div className="glass state-box" style={{ marginTop: "3rem" }}><h3>Listings need an owner, agent or builder account</h3><p>You are signed in as a {user.role.replace("_", " ")}. Sign out and register with a listing role.</p></div></main>;

  if (created) {
    return (
      <main className="container" style={{ paddingTop: "2rem", paddingBottom: "2rem" }}>
        <div className="glass pad stack">
          <h1 style={{ fontSize: "2rem" }}>Listing submitted</h1>
          <p><b>{created.title}</b> <StatePill state={created.status} /></p>
          <p className="muted">{created.status === "published" ? "It is live." : "Our team reviews every listing before it appears in search. You will get a notification with the decision."}</p>
          {(created.division === "stay" || created.division === "rent") && <RoomForm propertyId={created._id} division={created.division} />}
          <div className="row"><Link to="/dashboard" className="btn btn-primary">Go to dashboard</Link><button className="btn btn-ghost" onClick={() => { setCreated(null); create.reset(); }}>List another</button></div>
        </div>
      </main>
    );
  }

  const useMyLocation = () => {
    if (!navigator.geolocation) { setGeoMsg("This browser cannot share location. Enter coordinates manually."); return; }
    setGeoMsg("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setAutoPin(false); setCoords({ lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) }); setGeoMsg(null); },
      () => setGeoMsg("Location permission was denied. Enter coordinates manually."),
      { timeout: 8000 },
    );
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (create.isPending) return;
    const fd = new FormData(e.currentTarget);
    const text = (k: string) => String(fd.get(k) ?? "").trim();
    const num = (k: string) => (text(k) === "" ? undefined : Number(text(k)));
    const errs: string[] = [];
    const title = text("title"), city = text("city"), amount = num("amount");
    const pin = coords.lat && coords.lng ? coords : cityCentre(city) ?? coords;
    const lat = Number(pin.lat), lng = Number(pin.lng);
    if (!category) errs.push("Choose a category.");
    if (title.length < 5) errs.push("Title needs at least 5 characters.");
    if (!(amount !== undefined && amount > 0)) errs.push("Enter a price above zero.");
    if (!city) errs.push("Enter the city.");
    if (!(pin.lat && pin.lng && Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) errs.push("We do not know that city yet. Enter latitude and longitude, or use your current location.");
    if (text("pincode") && !/^\d{6}$/.test(text("pincode"))) errs.push("PIN code must be 6 digits.");
    const photos = text("photos").split("\n").map((s) => s.trim()).filter(Boolean);
    if (photos.some((u) => !u.startsWith("https://"))) errs.push("Photo links must start with https://");

    const attributes: Record<string, unknown> = {};
    for (const d of category?.attributeSchema ?? []) {
      const raw = fd.get(`attr:${d.key}`);
      if (d.type === "boolean") { attributes[d.key] = raw === "on"; continue; }
      const v = String(raw ?? "").trim();
      if (!v) { if (d.required) errs.push(`${d.label} is required.`); continue; }
      attributes[d.key] = d.type === "number" ? Number(v) : v;
    }
    setErrors(errs);
    if (errs.length || !category) return;

    create.mutate({
      category: category._id, division, title, description: text("description"),
      price: { amount, period: text("period") }, bhk: num("bhk"), areaSqft: num("areaSqft"), furnishing: text("furnishing") || undefined,
      amenities: text("amenities").split(",").map((s) => s.trim()).filter(Boolean),
      address: { city, locality: text("locality") || undefined, state: text("state") || undefined, pincode: text("pincode") || undefined },
      location: { lat, lng }, attributes, photos: photos.map((url) => ({ url })),
      showExactAddress: fd.get("exact") === "on", reraNumber: text("rera") || undefined,
    });
  };

  return (
    <main className="container" style={{ paddingBottom: "2rem" }}>
      <div className="page-head"><h1>List your property</h1><p>Tell us about it. Every listing is reviewed before it goes live.</p></div>
      <form onSubmit={submit} className="glass pad stack" noValidate style={{ gap: "1.4rem" }}>
        <div className="form-grid">
          <label className="field">What are you listing?
            <select className="select" value={division} onChange={(e) => { setDivision(e.target.value as Division); setCategoryId(""); }}>
              <option value="stay">Stay (hotel, PG, homestay)</option><option value="rent">Rent (monthly home)</option><option value="buy">Sell (for sale)</option><option value="lease">Lease (commercial or residential)</option>
            </select></label>
          <label className="field">Category
            <select className="select" value={category?._id ?? ""} onChange={(e) => setCategoryId(e.target.value)} disabled={cats.isPending}>
              {options.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select></label>
          {cats.isError && <p role="alert" className="form-error wide">{cats.error.message}</p>}
          {cats.isSuccess && options.length === 0 && <p className="small muted wide">No categories exist for this type yet. An admin can add them.</p>}
          <label className="field wide">Title<input name="title" className="input" maxLength={160} placeholder="e.g. Sunny 2 BHK near the metro" /></label>
          <label className="field wide">Description<textarea name="description" className="textarea" maxLength={5000} placeholder="Describe the space, the neighbourhood and house rules." /></label>
          <label className="field">Price (₹)<input name="amount" type="number" min={0} className="input" /></label>
          <label className="field">Per<select name="period" className="select">{PERIODS[division].map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
          <label className="field">BHK<input name="bhk" type="number" min={0} max={20} className="input" /></label>
          <label className="field">Area (sq ft)<input name="areaSqft" type="number" min={0} className="input" /></label>
          <label className="field">Furnishing<select name="furnishing" className="select"><option value="">Not specified</option><option value="unfurnished">Unfurnished</option><option value="semi">Semi-furnished</option><option value="furnished">Furnished</option></select></label>
          <label className="field">Amenities (comma separated)<input name="amenities" className="input" placeholder="parking, lift, wifi" /></label>
        </div>

        {(category?.attributeSchema.length ?? 0) > 0 && (
          <div className="stack"><h3>{category!.name} details</h3>
            <div className="form-grid">
              {category!.attributeSchema.map((d) => d.type === "boolean" ? (
                <label key={`${category!._id}-${d.key}`} className="check"><input type="checkbox" name={`attr:${d.key}`} />{d.label}</label>
              ) : d.type === "select" ? (
                <label key={`${category!._id}-${d.key}`} className="field">{d.label}{d.required ? " *" : ""}<select name={`attr:${d.key}`} className="select"><option value="">Not specified</option>{d.options?.map((o) => <option key={o} value={o}>{o.replace(/_/g, " ")}</option>)}</select></label>
              ) : (
                <label key={`${category!._id}-${d.key}`} className="field">{d.label}{d.required ? " *" : ""}<input name={`attr:${d.key}`} className="input" type={d.type === "number" ? "number" : d.type === "date" ? "date" : "text"} /></label>
              ))}
            </div></div>
        )}

        <div className="stack"><h3>Location</h3>
          <div className="form-grid">
            <label className="field">City<input name="city" className="input" autoComplete="address-level2" onBlur={(e) => {
              const c = cityCentre(e.target.value);
              if (c && (autoPin || (!coords.lat && !coords.lng))) { setCoords(c); setAutoPin(true); setGeoMsg(`Pin set to the approximate centre of ${e.target.value.trim()}. Edit the coordinates for a precise spot.`); }
            }} /></label>
            <label className="field">Locality<input name="locality" className="input" /></label>
            <label className="field">State<input name="state" className="input" /></label>
            <label className="field">PIN code<input name="pincode" className="input" inputMode="numeric" maxLength={6} /></label>
            <label className="field">Latitude<input className="input" inputMode="decimal" value={coords.lat} onChange={(e) => { setAutoPin(false); setCoords({ ...coords, lat: e.target.value }); }} /></label>
            <label className="field">Longitude<input className="input" inputMode="decimal" value={coords.lng} onChange={(e) => { setAutoPin(false); setCoords({ ...coords, lng: e.target.value }); }} /></label>
          </div>
          <div className="row"><button type="button" className="btn btn-ghost btn-sm" onClick={useMyLocation}>Use my current location</button>{geoMsg && <span className="small muted">{geoMsg}</span>}</div>
          <label className="check"><input type="checkbox" name="exact" />Show the exact location publicly (otherwise it is rounded to about 1 km)</label>
        </div>

        <div className="form-grid">
          <label className="field wide">Photo links, one per line (https only)<textarea name="photos" className="textarea" placeholder="https://…" /></label>
          <label className="field wide">RERA registration number (optional)<input name="rera" className="input" maxLength={60} /><span className="small muted">Shown as submitted by you. It is not verified automatically.</span></label>
        </div>

        {errors.length > 0 && <ul role="alert" className="form-error" style={{ margin: 0, paddingLeft: "1.1rem" }}>{errors.map((m) => <li key={m}>{m}</li>)}</ul>}
        {create.isError && <p role="alert" className="form-error">{create.error.message}</p>}
        <div className="row"><button className="btn btn-primary" disabled={create.isPending} data-magnetic>{create.isPending ? "Submitting…" : "Submit for review"}</button></div>
      </form>
    </main>
  );
}
