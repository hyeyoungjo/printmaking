import { useEffect, useMemo, useRef } from "react";
import Konva from "konva";
import { Group, Layer, Rect, Stage } from "react-konva";
import FilmImage from "./FilmImage";
import { PT_PER_IN, type PhotoLayer, type PrintLook } from "./types";
import Squeegee from "./Squeegee";
import { useSqueegee } from "./useSqueegee";
import { useSettled, useViewport, type ZoomState } from "./useViewport";
import { filmFilter, halftoneVisible, makePrintFilter, type Processed } from "./processing";

/** Read-only picture of the workbench as film (no `print`), or as the print that film makes. */
export default function Preview({ layers, processed, print, background, sheetW, sheetH, zoom, squeegee = false }: {
  layers: PhotoLayer[];
  processed: Record<string, Processed>;
  print?: PrintLook;
  background: string;
  sheetW: number;
  sheetH: number;
  zoom: ZoomState;
  squeegee?: boolean; // pull the ink across, for screen print
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const group = useRef<Konva.Group>(null);
  const view = useViewport(wrap, sheetW, sheetH, 22, zoom);
  const { scale, x, y } = view;
  const squeegeeState = useSqueegee(squeegee && print ? print.inkColor : null);
  const { pulled, wet } = squeegeeState;

  // Cap the cached bitmap so the per-pixel sheet pass stays fast when zoomed in.
  const pixelRatio = Math.min(useSettled(scale) * Math.min(2, devicePixelRatio), 3000 / sheetW);
  const dotsShown = layers.every((l) => halftoneVisible(l.look.tones, pixelRatio * PT_PER_IN));
  const filter = useMemo(() => (print ? makePrintFilter({ ...print, inkColor: wet ?? print.inkColor }) : filmFilter), [print, wet]);

  // Run the composited sheet through the print or film filter again.
  useEffect(() => {
    const g = group.current!;
    const id = requestAnimationFrame(() => {
      g.clearCache();
      g.cache({ x: 0, y: 0, width: sheetW, height: sheetH, pixelRatio });
      g.filters([filter as unknown as Konva.Filter]);
      g.getLayer()?.batchDraw();
    });
    return () => cancelAnimationFrame(id);
  }, [layers, processed, background, filter, sheetW, sheetH, pixelRatio]);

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
            {print && <Rect x={x} y={y} width={sheetW * scale} height={sheetH * scale} fill={print.paperColor} />}
            <Group x={x} y={y} scaleX={scale} scaleY={scale} clip={{ x: 0, y: 0, width: sheetW, height: sheetH * pulled }}>
            <Group ref={group} clip={{ x: 0, y: 0, width: sheetW, height: sheetH }}>
              <Rect width={sheetW} height={sheetH} fill={background} />
              {layers.filter((l) => l.visible && processed[l.id]).map((l) => (
                <FilmImage key={l.id} layer={l} image={print || l.look.tones.tone !== "continuous" ? processed[l.id].film : processed[l.id].shown} pixelRatio={pixelRatio} />
              ))}
            </Group>
            </Group>
          </Layer>
        </Stage>
        {!print && <span className="film-sheet" style={{ left: x, top: y, width: sheetW * scale, height: sheetH * scale }} />}
        {print?.process === "screen" && <span className="screen-frame" style={{ left: x - 17, top: y - 17, width: sheetW * scale + 34, height: sheetH * scale + 34 }} />}
        {print?.process === "cyanotype" && <svg className="line" width={view.size.w} height={Math.max(0, y + 30)} aria-hidden="true">
          {/* The print hangs to dry: a line across the wall and two clips on the sheet's top edge */}
          <path d={`M0 ${y - 16}Q${view.size.w / 2} ${y - 4} ${view.size.w} ${y - 16}`} />
          {[0.16, 0.84].map((f) => {
            const cx = x + sheetW * scale * f;
            return <g key={f} transform={`translate(${cx} ${y - 14})`}><rect x="-5" width="10" height="28" rx="2" /><path d="M-5 11H5M0 0V28" /></g>;
          })}
        </svg>}
        {print && squeegee && <Squeegee x={x} y={y} w={sheetW * scale} h={sheetH * scale} ink={print.inkColor} s={squeegeeState} />}
        </div>
        </div>
      </div>
      {!dotsShown && <p className="hint preview-hint">Zoom in to see the dots.</p>}
    </div>
  );
}
