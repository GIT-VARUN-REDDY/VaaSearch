import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";

const readInitial = () => {
  try {
    const saved = localStorage.getItem("theme");
    if (saved) return saved === "dark";
  } catch { /* storage blocked */ }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
};

type VT = { ready: Promise<void> };
type DocWithVT = Document & { startViewTransition?: (cb: () => void) => VT };

export function useTheme() {
  const [dark, setDark] = useState(readInitial);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#070d1c" : "#f5f3ec");
    try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch { /* ignore */ }
  }, [dark]);

  /** With an origin point (the clicked button), the new theme is revealed as an expanding circle. */
  const toggle = useCallback((origin?: { x: number; y: number }) => {
    const next = !dark;
    const doc = document as DocWithVT;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!doc.startViewTransition || reduced || !origin) { setDark(next); return; }
    const root = document.documentElement;
    const transition = doc.startViewTransition(() => {
      flushSync(() => setDark(next));
      root.classList.toggle("dark", next);
    });
    const radius = Math.hypot(Math.max(origin.x, innerWidth - origin.x), Math.max(origin.y, innerHeight - origin.y));
    transition.ready
      .then(() =>
        root.animate(
          { clipPath: [`circle(0px at ${origin.x}px ${origin.y}px)`, `circle(${radius}px at ${origin.x}px ${origin.y}px)`] },
          { duration: 900, easing: "cubic-bezier(0.22, 1, 0.36, 1)", pseudoElement: "::view-transition-new(root)" },
        ),
      )
      .catch(() => undefined);
  }, [dark]);

  return { dark, toggle };
}
