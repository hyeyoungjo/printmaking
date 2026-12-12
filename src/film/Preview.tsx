import { useEffect, useMemo, useRef, useState } from "react";
import Konva from "konva";
import { Group, Layer, Rect, Stage } from "react-konva";
import { PAPER_MARGIN, makeCyanotypeFilter } from "./cyanotype";
import FilmImage from "./FilmImage";
import { PT_PER_IN, type PhotoLayer, type PrintLook } from "./types";
import Loupe, { LOUPE } from "./Loupe";
import Squeegee from "./Squeegee";
import { useSqueegee } from "./useSqueegee";
import { useSettled, useViewport, type Link, type ZoomState } from "./useViewport";
import { filmFilter, halftoneVisible, makePrintFilter, type Processed } from "./processing";

/** Read-only picture of the workbench as film (no `print`), or as the print that film makes. */
export default function Preview({ layers, processed, print, background, sheetW, sheetH, zoom, link, squeegee = false }: {
  layers: PhotoLayer[];
  processed: Record<string, Processed>;
  print?: PrintLook;
  background: string;
  sheetW: number;
  sheetH: number;
  zoom: ZoomState;
  link: Omit<Link, "inset">; // film and print touch when exposed, so both show the same spot at the same size
  squeegee?: boolean; // pull the ink across, for screen print
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const group = useRef<Konva.Group>(null);
  // The paper is a little larger than the film. On a cyanotype the brushed edge of the coating shows there.
  const cyan = print?.process === "cyanotype", m = print ? PAPER_MARGIN : 0, paperW = sheetW + m * 2, paperH = sheetH + m * 2;
  const view = useViewport(wrap, paperW, paperH, cyan ? 14 : 22, zoom, { ...link, inset: m });
  const { scale } = view, x = view.x + m * scale, y = view.y + m * scale;
  const squeegeeState = useSqueegee(squeegee && print ? print.inkColor : null);
  const { pulled, wet } = squeegeeState;

  // Cap the cached bitmap so the per-pixel sheet pass stays fast when zoomed in.
  const pixelRatio = Math.min(useSettled(scale) * Math.min(2, devicePixelRatio), (cyan ? 1500 : 3000) / paperW);
  const dotsShown = layers.every((l) => halftoneVisible(l.look.tones, pixelRatio * PT_PER_IN));
  const filter = useMemo(() => (print && cyan && layers.length ? makeCyanotypeFilter(paperW, print.paperColor, false) : print ? makePrintFilter({ ...print, inkColor: wet ?? print.inkColor }) : filmFilter), [print, wet, cyan, paperW, !layers.length]);
  const quick = useMemo(() => (print && cyan && layers.length ? makeCyanotypeFilter(paperW, print.paperColor, true) : null), [print, cyan, paperW, !layers.length]);

  // Run the composited sheet through the print or film filter again.
  useEffect(() => {
    const g = group.current!;
    const draw = (f: typeof filter) => {
      g.clearCache();
      g.cache({ x: -m, y: -m, width: paperW, height: paperH, pixelRatio });
      g.filters([f as unknown as Konva.Filter]);
      g.getLayer()?.batchDraw();
    };
    const id = requestAnimationFrame(() => draw(quick ?? filter));
    const t = quick && setTimeout(() => draw(filter), 180);
    return () => {
      cancelAnimationFrame(id);
      if (t) clearTimeout(t);
    };
  }, [layers, processed, background, filter, quick, m, paperW, paperH, pixelRatio]);

  // Until the pointer is over the sheet, the loupe looks at the middle of the front photo that has dots.
  const [over, setOver] = useState<{ x: number; y: number } | null>(null);
  const dotted = layers.findLast((l) => l.visible && l.look.tones.tone === "halftone");
  const turn = ((dotted?.rotation ?? 0) * Math.PI) / 180, hx = (dotted?.width ?? 0) * 0.5, hy = (dotted?.height ?? 0) * 0.42;
  const look = over ?? { x: (dotted?.x ?? 0) + hx * Math.cos(turn) - hy * Math.sin(turn), y: (dotted?.y ?? 0) + hx * Math.sin(turn) + hy * Math.cos(turn) };
  // The glass lies beside the sheet, over its corner when there is no room.
  const half = LOUPE / 2 + 6;
  const glass = { x: Math.max(half, Math.min(view.size.w - half, view.x + paperW * scale + half + 10)), y: Math.max(half, view.size.h - half) };
  const hover = (e: React.PointerEvent) => {
    if (dotsShown || e.pointerType === "touch") return;
    const r = wrap.current!.getBoundingClientRect(), px = (e.clientX - r.left - x) / scale, py = (e.clientY - r.top - y) / scale;
    setOver(px >= 0 && py >= 0 && px <= sheetW && py <= sheetH ? { x: px, y: py } : null);
  };

  // The preview has nothing to edit, so dragging moves around in it.
  const pan = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return; // touch already scrolls
    const el = wrap.current!, from = { x: e.clientX + el.scrollLeft, y: e.clientY + el.scrollTop };
    el.setPointerCapture(e.pointerId);
    el.onpointermove = (m) => el.scrollTo(from.x - m.clientX, from.y - m.clientY);
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; };
  };

  return (
    <div className="preview-view">
      <div ref={wrap} className={`preview-wrap ${zoom.zoom === "fit" ? "" : "pan"}`} onScroll={view.onScroll} onPointerDown={pan} onPointerMove={hover} onPointerLeave={() => setOver(null)}>
        <div style={view.full}>
        <div className="view" style={{ width: view.size.w, height: view.size.h }}>
        <Stage width={view.size.w} height={view.size.h} listening={false}>
          <Layer>
            {print && <Rect x={x - m * scale} y={y - m * scale} width={paperW * scale} height={paperH * scale} fill={print.paperColor} />}
            <Group x={x} y={y} scaleX={scale} scaleY={scale} clip={{ x: -m, y: -m, width: paperW, height: paperH * pulled }}>
            <Group ref={group}>
              {/* No film over the margin: the sun turns it blue, unless there is nothing to print yet. No ink goes there either. */}
              {print && <Rect x={-m} y={-m} width={paperW} height={paperH} fill={cyan && !layers.length ? "#000" : "#fff"} />}
              <Group clip={{ x: 0, y: 0, width: sheetW, height: sheetH }}>
              <Rect width={sheetW} height={sheetH} fill={background} />
              {layers.filter((l) => l.visible && processed[l.id]).map((l) => (
                <FilmImage key={l.id} layer={l} image={print || l.look.tones.tone !== "continuous" ? processed[l.id].film : processed[l.id].shown} pixelRatio={pixelRatio} />
              ))}
              </Group>
            </Group>
            </Group>
          </Layer>
        </Stage>
        {!print && <span className="film-sheet" style={{ left: x, top: y, width: sheetW * scale, height: sheetH * scale }} />}
        {print?.process === "screen" && <span className="screen-frame" style={{ left: view.x - 17, top: view.y - 17, width: paperW * scale + 34, height: paperH * scale + 34 }} />}
        {cyan && <svg className="line" width={view.size.w} height={Math.max(0, view.y + 30)} aria-hidden="true">
          {/* The print hangs to dry: a line across the wall and two clips on the sheet's top edge */}
          <path d={`M0 ${view.y - 12}Q${view.size.w / 2} ${view.y - 2} ${view.size.w} ${view.y - 12}`} />
          {[0.16, 0.84].map((f) => {
            const cx = view.x + paperW * scale * f;
            return <g key={f} transform={`translate(${cx} ${view.y - 11})`}><rect x="-5" width="10" height="28" rx="2" /><path d="M-5 11H5M0 0V28" /></g>;
          })}
        </svg>}
        {print && !dotsShown && pulled >= 1 && (
          <Loupe layers={layers} processed={processed} print={wet ? { ...print, inkColor: wet } : print}
            at={look} scale={scale} spot={{ x: x + look.x * scale, y: y + look.y * scale }} place={glass} />
        )}
        {print && squeegee && <Squeegee x={view.x} y={view.y} w={paperW * scale} h={paperH * scale} ink={print.inkColor} s={squeegeeState} />}
        </div>
        </div>
      </div>
    </div>
  );
}
