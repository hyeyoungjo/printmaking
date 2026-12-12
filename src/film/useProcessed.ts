import { useEffect, useRef, useState } from "react";
import type { PhotoLayer } from "./types";
import { layerCanvases, type Processed } from "./processing";

/** Processes each layer's photo off the render path and caches by its look. */
export function useProcessed(layers: PhotoLayer[]) {
  const cache = useRef(new Map<string, { sig: string; value: Processed }>());
  const [out, setOut] = useState<Record<string, Processed>>({});
  const [busy, setBusy] = useState<Set<string>>(new Set());

  const sigs = layers.map((l) => [l.id, JSON.stringify([l.src, l.maskSrc, { ...l.look, tones: 0 }, l.flipX, l.negative])] as const);
  const key = sigs.map((s) => s.join(":")).join("|");

  useEffect(() => {
    let cancelled = false;
    const pending = sigs.filter(([id, sig]) => cache.current.get(id)?.sig !== sig);
    if (pending.length) setBusy(new Set(pending.map(([id]) => id)));
    (async () => {
      for (const [id, sig] of pending) {
        const l = layers.find((x) => x.id === id)!;
        const value = await layerCanvases(l);
        if (cancelled) return;
        cache.current.set(id, { sig, value });
      }
      if (cancelled) return;
      const next: Record<string, Processed> = {};
      for (const [id] of sigs) {
        const v = cache.current.get(id);
        if (v) next[id] = v.value;
      }
      setOut(next);
      setBusy(new Set());
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { processed: out, busy };
}
