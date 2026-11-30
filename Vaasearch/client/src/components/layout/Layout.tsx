import { useQuery } from "@tanstack/react-query";
import { Suspense, lazy, useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useReveal, usePointerFx, useScrollFx } from "../../hooks/fx";
import { useTheme } from "../../hooks/useTheme";
import { api } from "../../services/api";
import { useAuth } from "../../stores/auth";
import { LISTER_ROLES } from "../../utils/roles";
import { Icon, Logo, type IconName } from "../ui/Icon";

const CommandPalette = lazy(() => import("./CommandPalette"));


const NAV: Array<{ label: string; to: string; division?: string }> = [
  { label: "Discover", to: "/search" },
  { label: "Stay", to: "/search?division=stay", division: "stay" },
  { label: "Rent", to: "/search?division=rent", division: "rent" },
  { label: "Buy", to: "/search?division=buy", division: "buy" },
  { label: "Lease", to: "/search?division=lease", division: "lease" },
];

export default function Layout() {
  const { dark, toggle } = useTheme();
  const { user, logout } = useAuth();
  const loc = useLocation();
  const [palette, setPalette] = useState(false);
  useScrollFx();
  usePointerFx();
  useReveal();

  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior }); }, [loc.pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((p) => !p); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const unread = useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: () => api<{ unread: number }>("/notifications"),
    enabled: Boolean(user),
    refetchInterval: 60_000,
  });

  const division = new URLSearchParams(loc.search).get("division");
  const isLister = Boolean(user && LISTER_ROLES.includes(user.role));
  const dock: Array<{ label: string; to: string; icon: IconName }> = [
    { label: "Home", to: "/", icon: "home" },
    { label: "Search", to: "/search", icon: "search" },
    isLister ? { label: "Dashboard", to: "/dashboard", icon: "list" } : { label: "Bookings", to: "/bookings", icon: "calendar" },
    user ? { label: "Alerts", to: "/notifications", icon: "bell" } : { label: "Sign in", to: "/login", icon: "user" },
  ];

  return (
    <>
      <div className="progress" aria-hidden="true" />
      <header className="site-header">
        <div className="container">
          <div className="nav-shell">
            <Link to="/" className="brand" aria-label="Nivaas home"><Logo uid="hd" /> Nivaas</Link>
            <nav className="nav" aria-label="Primary">
              {NAV.map((n) => {
                const active = loc.pathname === "/search" && (n.division ? division === n.division : !division);
                return <Link key={n.label} to={n.to} aria-current={active ? "page" : undefined}>{n.label}</Link>;
              })}
            </nav>
            <div className="header-actions">
              <button className="search-trigger" onClick={() => setPalette(true)} aria-label="Open command menu">
                <Icon name="search" /><span className="hide-mobile">Search or jump to…</span><span className="kbd">Ctrl K</span>
              </button>
              <button className="icon-btn" aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} onClick={(e) => toggle({ x: e.clientX, y: e.clientY })}>
                <Icon name={dark ? "sun" : "moon"} />
              </button>
              {user ? (
                <>
                  <Link to="/notifications" className="icon-btn hide-mobile" aria-label="Notifications">
                    <Icon name="bell" />{(unread.data?.unread ?? 0) > 0 && <span className="dot" />}
                  </Link>
                  {isLister && <Link to="/dashboard" className="btn btn-ghost btn-sm hide-mobile">Dashboard</Link>}
                  <button className="btn btn-ghost btn-sm" onClick={() => void logout()}>Sign out</button>
                </>
              ) : (
                <Link to="/login" className="btn btn-primary btn-sm" data-magnetic>Sign in</Link>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="page" key={loc.pathname}><Outlet /></div>

      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div>
              <Link to="/" className="brand"><Logo uid="ft" /> Nivaas</Link>
              <p style={{ marginTop: "0.8rem", maxWidth: "22rem" }}>Stays, rentals, sales and leases in one place. Every listing is reviewed before it goes live.</p>
            </div>
            <div><h3>Explore</h3>{NAV.slice(1).map((n) => <Link key={n.label} to={n.to}>{n.label}</Link>)}</div>
            <div><h3>Owners</h3><Link to="/list">List your property</Link><Link to="/dashboard">Dashboard</Link></div>
            <div><h3>Account</h3><Link to="/bookings">My bookings</Link>{!user && <Link to="/login">Sign in</Link>}</div>
          </div>
          <p className="legal">Prices, calculators and AI-style suggestions are estimates. An owner identity check is not legal title verification. Always use a qualified professional before buying or leasing property.</p>
        </div>
      </footer>

      <nav className="dock" aria-label="Mobile">
        {dock.map((d) => (
          <Link key={d.label} to={d.to} aria-current={loc.pathname === d.to ? "page" : undefined}><Icon name={d.icon} />{d.label}</Link>
        ))}
      </nav>

      {palette && (
        <Suspense fallback={null}>
          <CommandPalette onClose={() => setPalette(false)} onToggleTheme={toggle} />
        </Suspense>
      )}
    </>
  );
}
