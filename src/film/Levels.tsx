import { useEffect, useRef, useState } from "react";
import { histogram, loadImage } from "./processing";
import type { LayerLook, Mix } from "./types";

type L = LayerLook["levels"];
const W = 256, H = 72;

/** Histogram with black / midtone / white handles, like a darkroom levels dialog. */
export default function Levels({ src, mix, value, onChange }: { src: string; mix: Mix; value: L; onChange: (v: L) => void }) {
  const [bins, setBins] = useState<number[]>([]);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let alive = true;
    loadImage(src).then((img) => alive && setBins(histogram(img, mix)));
    return () => {
      alive = false;
    };
  }, [src, mix]);

  const midX = value.black + (value.white - value.black) * value.mid;

  const drag = (which: "black" | "mid" | "white") => (e: React.PointerEvent) => {
    const el = svg.current!;
    (e.target as Element).setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = Math.round(((ev.clientX - r.left) / r.width) * 255);
      if (which === "black") onChange({ ...value, black: Math.max(0, Math.min(value.white - 10, x)) });
      if (which === "white") onChange({ ...value, white: Math.min(255, Math.max(value.black + 10, x)) });
      if (which === "mid") {
        const f = (x - value.black) / Math.max(1, value.white - value.black);
        onChange({ ...value, mid: Math.min(0.9, Math.max(0.1, f)) });
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const key = (which: "black" | "mid" | "white") => (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 2;
    if (which === "black") onChange({ ...value, black: Math.max(0, Math.min(value.white - 10, value.black + d * step)) });
    if (which === "white") onChange({ ...value, white: Math.min(255, Math.max(value.black + 10, value.white + d * step)) });
    if (which === "mid") onChange({ ...value, mid: Math.min(0.9, Math.max(0.1, value.mid + d * 0.02)) });
  };

  const handle = (which: "black" | "mid" | "white", x: number, fill: string, label: string) => (
    <polygon
      className="lv-handle"
      role="slider"
      aria-label={label}
      aria-valuenow={which === "mid" ? Math.round(value.mid * 100) : value[which]}
      tabIndex={0}
      points={`${x},${H + 2} ${x - 7},${H + 14} ${x + 7},${H + 14}`}
      fill={fill}
      stroke="#22272C"
      strokeWidth={1}
      onPointerDown={drag(which)}
      onKeyDown={key(which)}
    />
  );

  return (
    <div className="levels">
      <svg ref={svg} viewBox={`-8 0 ${W + 16} ${H + 16}`} className="lv-svg">
        <rect x={0} y={0} width={W} height={H} className="lv-bg" />
        {bins.map((b, i) => (
          <rect key={i} x={i} y={H - b * H} width={1} height={b * H} className="lv-bin" />
        ))}
        <rect x={0} y={0} width={value.black} height={H} className="lv-clip" />
        <rect x={value.white} y={0} width={W - value.white} height={H} className="lv-clip" />
        {handle("black", value.black, "#22272C", "Shadows")}
        {handle("mid", midX, "#8B939B", "Midtones")}
        {handle("white", value.white, "#fff", "Highlights")}
      </svg>
      <div className="lv-nums">
        <span>{value.black}</span>
        <span>{(Math.log(0.5) / Math.log(value.mid)).toFixed(2)}</span>
        <span>{value.white}</span>
      </div>
    </div>
  );
}

/** Auto levels: clip 1% at each end of the histogram. */
export async function autoLevels(src: string, mix: Mix): Promise<L> {
  const bins = histogram(await loadImage(src), mix);
  const total = bins.reduce((a, b) => a + b, 0);
  let acc = 0, black = 0, white = 255;
  for (let i = 0; i < 256; i++) if ((acc += bins[i]) > total * 0.01) { black = i; break; }
  acc = 0;
  for (let i = 255; i >= 0; i--) if ((acc += bins[i]) > total * 0.01) { white = i; break; }
  return { black, mid: 0.5, white: Math.max(black + 10, white) };
}
