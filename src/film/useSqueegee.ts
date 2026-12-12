import { useCallback, useEffect, useRef, useState } from "react";

const POUR_MS = 380; // ink goes down along the top first
const PULL_MS = 1700;

/**
 * How far down the sheet the ink has been pulled, 0..1. The squeegee makes one pass by itself when
 * `ink` changes (a new color, or switching to screen print), and can be dragged by hand.
 * `wet` is the ink on the print now: a new color only appears as the squeegee lays it down.
 */
export function useSqueegee(ink: string | null) {
  const [pulled, setPulled] = useState(1);
  const [wet, setWet] = useState(ink);
  const [poured, setPoured] = useState(1); // 0..1, how much of the ink is on the screen
  const [moving, hold] = useState(false); // ink behind the blade is still wet
  const frame = useRef(0);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    setPoured(1);
    hold(false);
  }, []);
  const pull = useCallback(() => {
    stop();
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pour = still ? 0 : POUR_MS, ms = still ? 1 : PULL_MS;
    const from = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - from - pour) / ms));
      setPoured(pour ? Math.min(1, Math.max(0, (now - from) / pour)) : 1);
      setPulled(t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2); // starts and lands softly, like an arm
      if (t < 1) frame.current = requestAnimationFrame(tick);
      else hold(false);
    };
    setPulled(0);
    setPoured(0);
    hold(true);
    frame.current = requestAnimationFrame(tick);
  }, [stop]);

  useEffect(() => {
    if (ink === wet) return;
    // A short wait, so dragging around in the color picker inks up once and not a hundred times.
    const t = setTimeout(() => {
      setWet(ink);
      if (ink) pull();
    }, wet && ink ? 180 : 0);
    return () => clearTimeout(t);
  }, [ink, wet, pull]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return { pulled: ink ? pulled : 1, wet: ink && wet ? wet : ink, poured, moving, hold, setPulled, stop, pull };
}
