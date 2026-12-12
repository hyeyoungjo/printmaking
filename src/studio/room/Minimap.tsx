import { useEffect, useRef } from "react";
import type { Game } from "../game";
import { DARK, DOOR, HALL, ITEMS, SIZE } from "./plan";

/** The floor from above: where you are, where the chosen process wants you next, and a click takes you there. */
export function Minimap({ game, process }: { game: Game; process: string }) {
  const me = useRef<SVGGElement>(null), mark = useRef<SVGGElement>(null);
  useEffect(() => {
    let raf = 0, last = "";
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const x = game.pos.x + SIZE.w / 2, y = game.pos.z + SIZE.d / 2;
      me.current?.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${(-game.yaw * 180 / Math.PI).toFixed(0)})`);
      const id = game.nav?.target(process) ?? "";
      if (id !== last) {
        last = id;
        const it = ITEMS[id];
        if (mark.current) { mark.current.style.display = it ? "" : "none"; if (it) mark.current.setAttribute("transform", `translate(${it.x + it.w / 2} ${it.y + it.d / 2})`); }
        document.querySelectorAll(".st-map [data-id]").forEach((el) => el.classList.toggle("next", (el as SVGElement).dataset.id === id));
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [game, process]);
  const H = SIZE.d + DARK.d;
  return (
    <svg className="st-map" viewBox={`-0.15 -0.15 ${SIZE.w + 0.3} ${H + 0.3}`} role="img" aria-label="Map of the studio">
      <path className="room" d={`M0 0H${SIZE.w}V${SIZE.d}H${DARK.x + DARK.w}V${H}H${DARK.x}V${SIZE.d}H${HALL.w}V${SIZE.d + HALL.d}H0Z`} />
      <rect className="dark" x={DARK.x} y={SIZE.d} width={DARK.w} height={DARK.d} />
      <line className="door" x1={DOOR.x0} x2={DOOR.x1} y1={SIZE.d} y2={SIZE.d} />
      {Object.entries(ITEMS).filter(([, it]) => !["hooks", "board", "mirror"].includes(it.kind)).map(([id, it]) => (
        <rect key={id} data-id={id} className="item" x={it.x} y={it.y} width={it.w} height={it.d} rx={0.06} onClick={() => game.nav?.go(id)}><title>{it.name ?? ""}</title></rect>
      ))}
      <g ref={mark} className="mark"><circle r={0.75} /></g>
      <g ref={me} className="me"><path d="M0 -0.42L0.26 0.24L0 0.1L-0.26 0.24Z" /></g>
    </svg>
  );
}
