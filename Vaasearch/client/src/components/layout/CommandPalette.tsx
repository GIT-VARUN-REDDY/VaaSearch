import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../stores/auth";
import { Icon, type IconName } from "../ui/Icon";
import { LISTER_ROLES } from "../../utils/roles";

interface Cmd { id: string; label: string; icon: IconName; hint?: string; run: () => void }

export default function CommandPalette({ onClose, onToggleTheme }: { onClose: () => void; onToggleTheme: (o?: { x: number; y: number }) => void }) {
  const nav = useNavigate();
  const { user, logout } = useAuth();
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const [closing, setClosing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const previous = useRef<Element | null>(document.activeElement);

  useEffect(() => {
    inputRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const prev = previous.current;
    return () => { document.body.style.overflow = overflow; (prev as HTMLElement | null)?.focus?.(); };
  }, []);

  const finish = useCallback((after?: () => void) => {
    setClosing(true);
    window.setTimeout(() => { onClose(); after?.(); }, 180);
  }, [onClose]);

  const term = q.trim();
  const items = useMemo<Cmd[]>(() => {
    const go = (to: string) => () => nav(to);
    const all: Cmd[] = [
      { id: "discover", label: "Discover all listings", icon: "search", run: go("/search") },
      { id: "stay", label: "Stay: hotels, PGs, homestays", icon: "bed", run: go("/search?division=stay") },
      { id: "rent", label: "Rent: monthly homes", icon: "key", run: go("/search?division=rent") },
      { id: "buy", label: "Buy: apartments, villas, plots", icon: "tag", run: go("/search?division=buy") },
      { id: "lease", label: "Lease: offices, shops, warehouses", icon: "building", run: go("/search?division=lease") },
      { id: "list", label: "List your property", icon: "plus", run: go("/list") },
      ...(user
        ? [
            { id: "bookings", label: "My bookings", icon: "calendar", run: go("/bookings") } as Cmd,
            ...(LISTER_ROLES.includes(user.role) ? [{ id: "dash", label: "Dashboard", icon: "list", run: go("/dashboard") } as Cmd] : []),
            { id: "notif", label: "Notifications", icon: "bell", run: go("/notifications") } as Cmd,
            { id: "out", label: "Sign out", icon: "logout", run: () => void logout() } as Cmd,
          ]
        : [{ id: "in", label: "Sign in or create an account", icon: "user", run: go("/login") } as Cmd]),
      { id: "theme", label: "Toggle light / dark theme", icon: "moon", run: () => onToggleTheme({ x: innerWidth / 2, y: innerHeight / 3 }) },
    ];
    const lower = term.toLowerCase();
    const filtered = lower ? all.filter((c) => c.label.toLowerCase().includes(lower)) : all;
    if (term) filtered.unshift({ id: "search", label: `Search listings for “${term}”`, icon: "search", hint: "Enter", run: () => nav(`/search?q=${encodeURIComponent(term)}`) });
    return filtered.slice(0, 12);
  }, [term, user, nav, logout, onToggleTheme]);

  useEffect(() => setIndex(0), [term]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); finish(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(items.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter") { const c = items[index]; if (c) { e.preventDefault(); finish(c.run); } }
  };

  return (
    <div className={`palette-backdrop${closing ? " closing" : ""}`} onMouseDown={(e) => { if (e.target === e.currentTarget) finish(); }} onKeyDown={onKey}>
      <div className="palette glass" role="dialog" aria-modal="true" aria-label="Command menu">
        <div className="palette-top">
          <Icon name="search" />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search listings or jump to a page…" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={items[index] ? `pal-${items[index]!.id}` : undefined} aria-label="Command search" />
          <span className="kbd">Esc</span>
        </div>
        {items.length === 0 ? (
          <p className="palette-empty">No matches.</p>
        ) : (
          <ul className="palette-list" id="palette-list" role="listbox">
            {items.map((c, i) => (
              <li key={c.id} id={`pal-${c.id}`} role="option" aria-selected={i === index} className="palette-item" onMouseEnter={() => setIndex(i)} onClick={() => finish(c.run)}>
                <Icon name={c.icon} /><span>{c.label}</span>{c.hint && <small>{c.hint}</small>}
              </li>
            ))}
          </ul>
        )}
        <div className="palette-foot"><span>↑↓ navigate</span><span>↵ open</span><span>esc close</span></div>
      </div>
    </div>
  );
}
