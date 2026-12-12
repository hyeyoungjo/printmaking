import { useLayoutEffect, useRef, useState } from "react";

// Layers, workbench, tools, preview: the narrowest each can get, in px.
const MIN = [236, 280, 250, 240]; // the first keeps + Photo, + Pattern and + Draw on one line
const NAMES = ["layers and workbench", "workbench and tools", "tools and preview"];
const STORE = "printmaking.panels";

function saved(): number[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "null");
    return Array.isArray(v) && v.length === MIN.length && v.every((n) => Number.isFinite(n) && n > 0) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Drag the line between two panels to share their width. Only those two change. Sizes are kept as
 * fractions, so they follow the window, and are remembered. Double-click goes back to the default.
 */
export default function PanelEdges() {
  const first = useRef<HTMLDivElement>(null);
  const grid = () => first.current!.parentElement!; // the edges sit in the grid they resize
  const [sizes, setSizes] = useState(saved);

  useLayoutEffect(() => {
    const el = grid();
    const wide = matchMedia("(min-width: 1007px)"); // below this the panels stack
    const apply = () => {
      el.style.gridTemplateColumns = sizes && wide.matches ? sizes.map((f, i) => `minmax(${MIN[i]}px, ${f}fr)`).join(" ") : "";
    };
    apply();
    wide.addEventListener("change", apply);
    return () => wide.removeEventListener("change", apply);
  }, [sizes]);

  const keep = (s: number[] | null) => {
    setSizes(s);
    try {
      if (s) localStorage.setItem(STORE, JSON.stringify(s));
      else localStorage.removeItem(STORE);
    } catch { /* sizes just won't be remembered */ }
  };
  const widths = () => getComputedStyle(grid()).gridTemplateColumns.split(" ").map(parseFloat);
  const moved = (from: number[], i: number, by: number) => {
    const d = Math.max(MIN[i] - from[i], Math.min(from[i + 1] - MIN[i + 1], by));
    return from.map((w, k) => (k === i ? w + d : k === i + 1 ? w - d : w));
  };

  const start = (i: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const h = e.currentTarget, x = e.clientX, from = widths();
    let now = from;
    h.setPointerCapture(e.pointerId);
    h.classList.add("drag");
    h.onpointermove = (m) => setSizes((now = moved(from, i, m.clientX - x)));
    h.onpointerup = h.onpointercancel = () => {
      h.onpointermove = h.onpointerup = h.onpointercancel = null;
      h.classList.remove("drag");
      if (now !== from) keep(now);
    };
  };

  return NAMES.map((name, i) => (
    <div key={name} ref={i === 0 ? first : undefined} className="edge" style={{ gridColumn: i + 2 }} role="separator" aria-orientation="vertical" tabIndex={0}
      aria-label={`Resize ${name}`} title="Drag to resize. Double-click to reset."
      onPointerDown={start(i)} onDoubleClick={() => keep(null)}
      onKeyDown={(e) => {
        const d = e.key === "ArrowRight" ? 16 : e.key === "ArrowLeft" ? -16 : 0;
        if (d) keep(moved(widths(), i, d));
      }} />
  ));
}
