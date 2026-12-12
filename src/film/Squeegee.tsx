import type { useSqueegee } from "./useSqueegee";

const HANDLE = 30;

/** The wet ink in front of the blade: a heavy bead with an uneven, rolling front edge. */
function bead(w: number, h: number, roll: number) {
  const n = 28, front = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, side = Math.min(1, Math.sin(u * Math.PI) * 4) ** 0.6; // rounds off at both ends
    const wave = 0.68 + 0.17 * Math.sin(u * 11 + roll) + 0.1 * Math.sin(u * 23 - roll * 1.6) + 0.06 * Math.sin(u * 41 + roll * 2.3);
    front.push([4 + u * (w - 8), h * wave * side]);
  }
  let d = `M4 -3L${front[0].map((v) => v.toFixed(1)).join(" ")}`;
  for (let i = 1; i < n; i++) {
    const [x, y] = front[i], [x2, y2] = front[i + 1];
    d += `Q${x.toFixed(1)} ${y.toFixed(1)} ${((x + x2) / 2).toFixed(1)} ${((y + y2) / 2).toFixed(1)}`;
  }
  return { body: `${d}L${w - 4} -3Z`, shine: front.slice(3, n - 2).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${(y * 0.5).toFixed(1)}`).join("") };
}

/** Pushes ink down the screen. `x`, `y`, `w`, `h` are the sheet as it sits in the view. */
export default function Squeegee({ x, y, w, h, ink, s }: {
  x: number; y: number; w: number; h: number; ink: string; s: ReturnType<typeof useSqueegee>;
}) {
  const { pulled, poured, moving } = s;
  const blade = y + pulled * h;
  // Ink is used up on the way down, and can't run past the bottom of the screen.
  const full = Math.min(30, h * 0.12) * poured;
  const deep = Math.min(Math.max(3, full * (1 - 0.72 * pulled)), (1 - pulled) * h + 5);
  const wake = Math.min(pulled * h, 70);
  const { body, shine } = bead(w, deep, pulled * 26);

  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation(); // not a pan
    s.stop();
    const bar = e.currentTarget, top = e.clientY - pulled * h;
    bar.setPointerCapture(e.pointerId);
    s.hold(true);
    bar.onpointermove = (m) => s.setPulled(Math.min(1, Math.max(0, (m.clientY - top) / h)));
    bar.onpointerup = bar.onpointercancel = () => {
      bar.onpointermove = bar.onpointerup = bar.onpointercancel = null;
      s.hold(false);
    };
  };

  return (
    <>
      <div className={`wake ${moving ? "on" : ""}`} style={{ left: x, top: blade - wake, width: w, height: wake, "--wet": ink } as React.CSSProperties} />
      <svg className="bead" style={{ left: x, top: blade }} width={w} height={40} aria-hidden="true">
        <path d={body} fill={ink} />
        <path d={body} fill="none" stroke="#000" strokeOpacity=".28" strokeWidth="1.5" />
        {deep > 7 && <path d={shine} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth={Math.min(3, deep / 7)} strokeLinecap="round" />}
      </svg>
      <div className="squeegee" role="slider" tabIndex={0} aria-label="Squeegee: drag to pull the ink" aria-valuenow={Math.round(pulled * 100)}
        title="Drag to pull the ink. Double-click to print again."
        style={{ left: x - 2, width: w + 4, top: blade - HANDLE, height: HANDLE }}
        onPointerDown={drag} onDoubleClick={s.pull}
        onKeyDown={(e) => {
          const d = e.key === "ArrowDown" ? 0.05 : e.key === "ArrowUp" ? -0.05 : 0;
          if (d) { e.preventDefault(); s.stop(); s.setPulled(Math.min(1, Math.max(0, pulled + d))); }
          if (e.key === "Enter") s.pull();
        }} />
    </>
  );
}
