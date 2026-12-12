import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

export type Zoom = "fit" | number; // number = multiple of actual size
const CSS_PER_PT = 96 / 72; // sheet coordinates are in points
const MAX_ZOOM = 8;

/** Zoom level for one view, with the steps its − and + buttons take. */
export function useZoom() {
  const [zoom, setZoom] = useState<Zoom>("fit");
  const fit = useRef(1); // what "fit" currently amounts to, kept by the view
  const step = (dir: 1 | -1) => setZoom((z) => clamp((z === "fit" ? fit.current : z) * (dir > 0 ? 1.5 : 1 / 1.5), fit.current));
  return { zoom, setZoom, fit, step };
}
export type ZoomState = ReturnType<typeof useZoom>;

/** Ties views of the same sheet together: they "fit" at one scale, and looking at a spot in one moves the others there. */
export function useLinkedViews() {
  const [fits, setFits] = useState<Record<string, number>>({});
  const report = useCallback((id: string, scale: number) => setFits((f) => (f[id] === scale ? f : { ...f, [id]: scale })), []);
  const views = useRef(new Map<string, (p: Point) => void>()); // how to center each view on a point of the sheet
  return { scale: Math.min(...Object.values(fits)), report, views: views.current };
}
interface Point { x: number; y: number }
/** `inset`: how far the sheet lies inside this view's paper. */
export type Link = ReturnType<typeof useLinkedViews> & { id: string; inset: number };

const clamp = (z: number, fit: number): Zoom => (z <= fit * 1.02 ? "fit" : Math.min(MAX_ZOOM, z));

/**
 * A scrolling view of the sheet. The canvas is only as big as the view, however far it is zoomed in.
 * Pinch, or ⌘/Ctrl + wheel, zooms around the pointer; two fingers or the scrollbars move around.
 */
export function useViewport(wrap: RefObject<HTMLDivElement | null>, sheetW: number, sheetH: number, pad: number, z: ZoomState, link?: Link) {
  const [size, setSize] = useState({ w: 400, h: 600 });
  const [scroll, setScroll] = useState({ x: 0, y: 0 });

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(wrap.current!);
    return () => ro.disconnect();
  }, [wrap]);

  const ownFit = Math.max(0.1, Math.min((size.w - pad * 2) / sheetW, (size.h - pad * 2) / sheetH));
  const report = link?.report, reportId = link?.id;
  useLayoutEffect(() => { if (report && reportId) report(reportId, ownFit); }, [report, reportId, ownFit]);
  const fitScale = link ? Math.min(ownFit, link.scale) : ownFit;
  const scale = z.zoom === "fit" ? fitScale : z.zoom * CSS_PER_PT;
  const fullW = z.zoom === "fit" ? size.w : Math.max(size.w, sheetW * scale + pad * 2);
  const fullH = z.zoom === "fit" ? size.h : Math.max(size.h, sheetH * scale + pad * 2);
  const left = (fullW - sheetW * scale) / 2, top = (fullH - sheetH * scale) / 2;
  useEffect(() => { z.fit.current = fitScale / CSS_PER_PT; });

  // The point of the sheet in the middle of this view, told to the linked views when it changes here.
  const sent = useRef<{ x: number; y: number } | null>(null); // a scroll that came from a linked view, not to be sent back
  const views = link?.views, inset = link?.inset ?? 0;
  const tell = () => {
    const el = wrap.current!;
    if (!views || z.zoom === "fit") return;
    const at = { x: (el.scrollLeft + size.w / 2 - left) / scale - inset, y: (el.scrollTop + size.h / 2 - top) / scale - inset };
    views.forEach((center, id) => id !== reportId && center(at));
  };
  useLayoutEffect(() => {
    if (!views || !reportId) return;
    views.set(reportId, (at) => {
      const el = wrap.current!;
      el.scrollLeft = (at.x + inset) * scale + left - size.w / 2;
      el.scrollTop = (at.y + inset) * scale + top - size.h / 2;
      sent.current = { x: el.scrollLeft, y: el.scrollTop };
      setScroll(sent.current);
    });
    return () => { views.delete(reportId); };
  }, [wrap, views, reportId, inset, scale, left, top, size.w, size.h]);

  // Keep the point under the pointer (or the middle of the view) in place while the scale changes.
  const before = useRef({ scale, left, top });
  const pointer = useRef<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current!, b = before.current;
    if (b.scale !== scale) {
      const at = pointer.current ?? { x: size.w / 2, y: size.h / 2 };
      el.scrollLeft = left + ((el.scrollLeft + at.x - b.left) / b.scale) * scale - at.x;
      el.scrollTop = top + ((el.scrollTop + at.y - b.top) / b.scale) * scale - at.y;
      setScroll({ x: el.scrollLeft, y: el.scrollTop });
      pointer.current = null;
    }
    before.current = { scale, left, top };
  }, [wrap, scale, left, top, size.w, size.h]);

  const { setZoom, fit } = z;
  useEffect(() => {
    const el = wrap.current!;
    const zoomAt = (e: MouseEvent, next: (z: number) => number) => {
      const r = el.getBoundingClientRect();
      pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
      setZoom((now) => clamp(next(now === "fit" ? fit.current : now), fit.current));
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return; // a trackpad pinch arrives as ctrl + wheel
      e.preventDefault();
      const d = Math.max(-40, Math.min(40, e.deltaY));
      zoomAt(e, (now) => now * Math.exp(-d * 0.01));
    };
    // Safari reports pinches as gesture events instead.
    let last = 1;
    const gestureStart = (e: Event) => { e.preventDefault(); last = 1; };
    const gesture = (e: Event) => {
      e.preventDefault();
      const s = (e as Event & { scale: number }).scale, k = s / last;
      last = s;
      zoomAt(e as MouseEvent, (now) => now * k);
    };
    // Other touch browsers report plain touches.
    const native = "GestureEvent" in window;
    const spread = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    let apart = 0;
    const touch = (e: TouchEvent) => {
      if (native || e.touches.length !== 2) { apart = 0; return; }
      e.preventDefault();
      const now = spread(e.touches), k = apart ? now / apart : 1;
      apart = now;
      const mid = new MouseEvent("move", { clientX: (e.touches[0].clientX + e.touches[1].clientX) / 2, clientY: (e.touches[0].clientY + e.touches[1].clientY) / 2 });
      if (k !== 1) zoomAt(mid, (z) => z * k);
    };
    el.addEventListener("touchstart", touch, { passive: false });
    el.addEventListener("touchmove", touch, { passive: false });
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("gesturestart", gestureStart);
    el.addEventListener("gesturechange", gesture);
    return () => {
      el.removeEventListener("touchstart", touch);
      el.removeEventListener("touchmove", touch);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("gesturestart", gestureStart);
      el.removeEventListener("gesturechange", gesture);
    };
  }, [wrap, setZoom, fit]);

  return {
    scale, size, full: { width: fullW, height: fullH },
    x: left - scroll.x, y: top - scroll.y, // where the sheet sits in the view
    onScroll: () => {
      const now = { x: wrap.current!.scrollLeft, y: wrap.current!.scrollTop }, s = sent.current;
      sent.current = null;
      setScroll(now);
      if (!s || Math.abs(s.x - now.x) > 1 || Math.abs(s.y - now.y) > 1) tell();
    },
  };
}

/** The value once it has stopped changing, so dots are not redrawn on every step of a pinch. */
export function useSettled(value: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), 140);
    return () => clearTimeout(t);
  }, [value]);
  return settled;
}
