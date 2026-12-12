import { useEffect, useMemo, useRef } from "react";
import Konva from "konva";
import { Group, Layer, Rect, Stage } from "react-konva";
import { PAPER_MARGIN, makeCyanotypeFilter } from "./cyanotype";
import FilmImage from "./FilmImage";
import { PT_PER_IN, type PhotoLayer, type PrintLook } from "./types";
import Squeegee from "./Squeegee";
import { useSqueegee } from "./useSqueegee";
import { useSettled, useViewport, type SharedFit, type ZoomState } from "./useViewport";
import { filmFilter, halftoneVisible, makePrintFilter, type Processed } from "./processing";

/** Read-only picture of the workbench as film (no `print`), or as the print that film makes. */
export default function Preview({ layers, processed, print, background, sheetW, sheetH, zoom, fit, squeegee = false }: {
  layers: PhotoLayer[];
  processed: Record<string, Processed>;
  print?: PrintLook;
  background: string;
  sheetW: number;
  sheetH: number;
  zoom: ZoomState;
  fit: SharedFit; // film and print touch when exposed, so both are shown at one size
  squeegee?: boolean; // pull the ink across, for screen print
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const group = useRef<Konva.Group>(null);
  // The paper is a little larger than the film. On a cyanotype the brushed edge of the coating shows there.
  const cyan = print?.process === "cyanotype", m = print ? PAPER_MARGIN : 0, paperW = sheetW + m * 2, paperH = sheetH + m * 2;
  const view = useViewport(wrap, paperW, paperH, cyan ? 14 : 22, zoom, fit);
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
      <div ref={wrap} className={`preview-wrap ${zoom.zoom === "fit" ? "" : "pan"}`} onScroll={view.onScroll} onPointerDown={pan}>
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
        {print && squeegee && <Squeegee x={view.x} y={view.y} w={paperW * scale} h={paperH * scale} ink={print.inkColor} s={squeegeeState} />}
        </div>
        </div>
      </div>
      {!dotsShown && <p className="hint preview-hint">Zoom in to see the dots.</p>}
    </div>
  );
}
