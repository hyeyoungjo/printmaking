import { useState } from "react";
import { strokeSvg, type Pen, type PenStroke, type Point } from "./drawing";
import { TILE, tileBody, type Tile } from "./patterns";

const EDGE = 26; // how much of the neighboring tiles shows around the one being drawn

/** One tile to draw on, with its neighbors showing how it repeats. Lines may run over the edge. */
export default function TilePad({ tile, pen, onStroke }: { tile: Tile; pen: Pen; onStroke: (s: PenStroke) => void }) {
  const [ink, setInk] = useState<Point[]>([]);
  const body = tileBody(tile) + (ink.length ? strokeSvg({ ...pen, points: ink }, TILE, TILE) : "");

  const start = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const pad = e.currentTarget, at = (m: { clientX: number; clientY: number }): Point => {
      const b = pad.getBoundingClientRect(), k = (TILE + EDGE * 2) / b.width;
      return [(m.clientX - b.left) * k - EDGE, (m.clientY - b.top) * k - EDGE];
    };
    let points = [at(e)];
    setInk(points);
    pad.setPointerCapture(e.pointerId);
    pad.onpointermove = (m) => {
      const q = at(m), z = points[points.length - 1];
      if (Math.hypot(q[0] - z[0], q[1] - z[1]) > 0.7) setInk((points = [...points, q]));
    };
    pad.onpointerup = pad.onpointercancel = () => {
      pad.onpointermove = pad.onpointerup = pad.onpointercancel = null;
      setInk([]);
      onStroke({ ...pen, points });
    };
  };

  const around = [];
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const shift = tile.layout === "brick" && y ? TILE / 2 : 0;
    const flipX = tile.layout === "mirror" && x, flipY = tile.layout === "mirror" && y;
    const place = `translate(${x * TILE - shift} ${y * TILE})${flipX ? `translate(${TILE} 0)scale(-1 1)` : ""}${flipY ? `translate(0 ${TILE})scale(1 -1)` : ""}`;
    if (x || y) around.push(`<g transform="${place}">${body}</g>`);
    if (x === 1 && shift) around.push(`<g transform="translate(${2 * TILE - shift} ${y * TILE})">${body}</g>`);
  }
  return (
    <svg className="tile-pad" viewBox={`${-EDGE} ${-EDGE} ${TILE + EDGE * 2} ${TILE + EDGE * 2}`} role="img" aria-label="Draw one tile of the pattern" onPointerDown={start}>
      <g opacity=".25" dangerouslySetInnerHTML={{ __html: around.join("") }} />
      <g dangerouslySetInnerHTML={{ __html: body }} />
      <rect width={TILE} height={TILE} fill="none" stroke="#5d6562" strokeWidth=".8" strokeDasharray="3 2.5" />
    </svg>
  );
}
