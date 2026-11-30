import { useEffect } from "react";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Writes --sy (scroll px) and --progress (0..1) on <html>, and toggles .scrolled. One rAF-throttled listener. */
export function useScrollFx() {
  useEffect(() => {
    const root = document.documentElement;
    let raf = 0;
    let last = -1;
    const tick = () => {
      raf = 0;
      const y = window.scrollY;
      if (y === last) return;
      last = y;
      const max = Math.max(1, root.scrollHeight - window.innerHeight);
      root.style.setProperty("--sy", String(Math.round(y)));
      root.style.setProperty("--progress", Math.min(1, y / max).toFixed(4));
      root.classList.toggle("scrolled", y > 8);
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
}

/**
 * Pointer effects by event delegation (no per-element listeners):
 *   [data-tilt="6"]  → --rx/--ry/--gx/--gy  (3D tilt + glare; CSS transitions smooth the motion)
 *   [data-magnetic]  → --mx/--my            (button leans toward the cursor)
 * Disabled on touch devices and under prefers-reduced-motion.
 */
export function usePointerFx() {
  useEffect(() => {
    if (reducedMotion() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let raf = 0;
    let evt: PointerEvent | null = null;
    let tilt: HTMLElement | null = null;
    let mag: HTMLElement | null = null;

    const resetTilt = (el: HTMLElement) => { el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); };
    const resetMag = (el: HTMLElement) => { el.style.setProperty("--mx", "0px"); el.style.setProperty("--my", "0px"); };

    const frame = () => {
      raf = 0;
      const e = evt;
      if (!e) return;
      const target = e.target instanceof Element ? e.target : null;
      const nextTilt = target?.closest<HTMLElement>("[data-tilt]") ?? null;
      const nextMag = target?.closest<HTMLElement>("[data-magnetic]") ?? null;
      if (tilt && tilt !== nextTilt) resetTilt(tilt);
      if (mag && mag !== nextMag) resetMag(mag);
      tilt = nextTilt;
      mag = nextMag;
      if (tilt) {
        const r = tilt.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        const max = Number(tilt.dataset.tilt) || 6;
        tilt.style.setProperty("--rx", `${((0.5 - py) * max).toFixed(2)}deg`);
        tilt.style.setProperty("--ry", `${((px - 0.5) * max).toFixed(2)}deg`);
        tilt.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
        tilt.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
      }
      if (mag) {
        const r = mag.getBoundingClientRect();
        mag.style.setProperty("--mx", `${((e.clientX - (r.left + r.width / 2)) * 0.22).toFixed(1)}px`);
        mag.style.setProperty("--my", `${((e.clientY - (r.top + r.height / 2)) * 0.3).toFixed(1)}px`);
      }
    };
    const onMove = (e: PointerEvent) => { evt = e; if (!raf) raf = requestAnimationFrame(frame); };
    const onLeave = () => { if (tilt) resetTilt(tilt); if (mag) resetMag(mag); tilt = null; mag = null; };

    document.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
}

/**
 * Adds .in to any [data-reveal] element as it enters the viewport (stagger via style="--d:120ms").
 * Watches the DOM so content that arrives later (API results) is picked up too.
 */
export function useReveal() {
  useEffect(() => {
    const root = document.documentElement;
    if (reducedMotion() || !("IntersectionObserver" in window)) {
      root.classList.add("no-reveal");
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
    );
    const scan = () => document.querySelectorAll("[data-reveal]:not(.in)").forEach((el) => io.observe(el));
    let raf = 0;
    const mo = new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; scan(); }); });
    scan();
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, []);
}
