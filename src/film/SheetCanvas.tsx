import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import Konva from "konva";
import { Circle, Group, Image as KImage, Layer, Line, Rect, Stage, Transformer } from "react-konva";
import { strokeSvg, type Pen, type PenStroke, type Point } from "../art/drawing";
import { fromSeenBox, seenBox } from "./grid";
import FilmImage from "./FilmImage";
import { PT_PER_IN, type Brush, type PhotoLayer, type Stroke } from "./types";
import { useSettled, useViewport, type ZoomState } from "./useViewport";
import { halftoneVisible, type Processed } from "./processing";

const RUBY = "#C92A42";

// Circular arrow on a 24-unit grid, shared by the rotate handle and its cursor.
const TURN_ARC = "M18.5 9.5 A7 7 0 1 0 19 12";
const TURN_HEAD = "M20.5 4.5 L20 11 L14 9 Z";
const turnSvg =
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">` +
  `<g stroke="white" stroke-width="5" stroke-linejoin="round" fill="none"><path d="${TURN_ARC}"/><path d="${TURN_HEAD}" stroke-width="3"/></g>` +
  `<path d="${TURN_ARC}" fill="none" stroke="black" stroke-width="2"/><path d="${TURN_HEAD}" fill="black"/></svg>`;
const TURN_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(turnSvg)}") 12 12, grab`;
const HANDLE = 24;

// Resize corners stay small squares; the rotate handle becomes a round button with the arrow.
function styleAnchor(anchor: Konva.Rect) {
  if (!anchor.hasName("rotater")) return;
  anchor.setAttrs({ width: HANDLE, height: HANDLE, offsetX: HANDLE / 2, offsetY: HANDLE / 2, cornerRadius: HANDLE / 2 });
  anchor.sceneFunc((ctx, shape) => {
    ctx.beginPath();
    ctx.arc(HANDLE / 2, HANDLE / 2, HANDLE / 2, 0, Math.PI * 2);
    ctx.fillStrokeShape(shape);
    const c = ctx._context;
    c.save();
    c.translate(HANDLE / 2, HANDLE / 2);
    c.scale(0.75, 0.75);
    c.translate(-12, -12);
    c.strokeStyle = c.fillStyle = RUBY;
    c.lineWidth = 2;
    c.stroke(new Path2D(TURN_ARC));
    c.fill(new Path2D(TURN_HEAD));
    c.restore();
  });
}

interface Props {
  layers: PhotoLayer[];
  processed: Record<string, Processed>;
  background: string; // color where no photo is
  snapRef: RefObject<() => string | null>; // small picture of the sheet, for the export dialog
  sheetW: number;
  sheetH: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (id: string, patch: Partial<PhotoLayer>) => void;
  onDropFiles: (files: FileList) => void;
  zoom: ZoomState;
  brush: Brush | null; // touching up the selected cutout
  onStroke: (id: string, stroke: Stroke) => void;
  pen: Pen | null; // drawing on the selected drawing layer
  onPenStroke: (id: string, s: PenStroke) => void;
  children?: ReactNode; // empty-state overlay
}

export default function SheetCanvas(p: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [turning, setTurning] = useState<number | null>(null); // degrees while rotating
  const groupRef = useRef<Konva.Group>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const rectRefs = useRef(new Map<string, Konva.Rect>());

  const view = useViewport(wrap, p.sheetW, p.sheetH, 36, p.zoom);
  const { scale, x: ox, y: oy } = view;
  const { w: stageW, h: stageH } = view.size;
  const visible = p.layers.filter((l) => l.visible && p.processed[l.id]);
  const pixelRatio = useSettled(scale) * Math.min(2, devicePixelRatio);
  const dotsShown = p.layers.every((l) => halftoneVisible(l.look.tones, pixelRatio * PT_PER_IN));

  useEffect(() => {
    p.snapRef.current = () => groupRef.current?.getLayer()?.toDataURL({
      x: ox, y: oy, width: p.sheetW * scale, height: p.sheetH * scale, pixelRatio: Math.min(2, 520 / (p.sheetW * scale)),
    }) ?? null;
  });

  useEffect(() => {
    const node = p.selectedId && !p.brush && !p.pen ? rectRefs.current.get(p.selectedId) : null;
    trRef.current?.nodes(node ? [node] : []);
    trRef.current?.getLayer()?.batchDraw();
  }, [p.selectedId, p.layers, p.processed, p.brush, p.pen]);

  const target = p.brush ? (visible.find((l) => l.id === p.selectedId) ?? null) : null;
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null); // brush position on the stage
  const [live, setLive] = useState<number[]>([]); // current stroke, stage coordinates

  const startStroke = (e: Konva.KonvaEventObject<PointerEvent>) => {
    const brush = p.brush!, l = target!;
    const stage = e.target.getStage()!;
    const toPhoto = rectRefs.current.get(l.id)!.getAbsoluteTransform().copy().invert();
    const points: Stroke["points"] = [];
    const flat: number[] = [];
    const add = () => {
      const pos = stage.getPointerPosition()!;
      const r = toPhoto.point(pos), b = p.processed[l.id].bounds;
      const q = { x: r.x + b.x * l.width, y: r.y + b.y * l.height }; // from the visible box to the whole photo
      points.push([(l.flipX ? l.width - q.x : q.x) / l.width, q.y / l.width]);
      flat.push(pos.x, pos.y);
      setTip(pos);
      setLive([...flat]);
    };
    const move = (ev: PointerEvent) => {
      stage.setPointersPositions(ev);
      add();
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setLive([]);
      if (brush.mode !== "scissors") p.onStroke(l.id, { mode: brush.mode, size: brush.size / scale / l.width, points });
      else if (points.length > 5) p.onStroke(l.id, { mode: "keep", size: 0, points, inside: true }); // a stray click cuts nothing
    };
    add();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const canvasLayer = p.pen ? (p.layers.find((l) => l.id === p.selectedId && l.art) ?? null) : null;
  const [ink, setInk] = useState<Point[]>([]); // the line being drawn, in the drawing's own points
  const startInk = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const l = canvasLayer!, art = l.art!, pen = p.pen!, box = e.currentTarget, a = (-l.rotation * Math.PI) / 180;
    const local = (m: { clientX: number; clientY: number }): Point => {
      const b = box.getBoundingClientRect(), x = (m.clientX - b.left - ox) / scale - l.x, y = (m.clientY - b.top - oy) / scale - l.y;
      const u = ((x * Math.cos(a) - y * Math.sin(a)) * art.w) / l.width, v = ((x * Math.sin(a) + y * Math.cos(a)) * art.h) / l.height;
      return [l.flipX ? art.w - u : u, v];
    };
    let points = [local(e)];
    setInk(points);
    box.setPointerCapture(e.pointerId);
    box.onpointermove = (m) => {
      // Fast strokes arrive in batches; take every point, skipping ones too close to matter.
      for (const c of m.getCoalescedEvents?.().length ? m.getCoalescedEvents() : [m]) {
        const q = local(c), z = points[points.length - 1];
        if (Math.hypot(q[0] - z[0], q[1] - z[1]) > 1.2 / scale) points = [...points, q];
      }
      setInk(points);
    };
    box.onpointerup = box.onpointercancel = () => {
      box.onpointermove = box.onpointerup = box.onpointercancel = null;
      setInk([]);
      p.onPenStroke(l.id, { ...pen, points });
    };
  };

  const tipColor = p.brush?.mode === "erase" ? RUBY : "#123E6B";

  return (
    <div
      ref={wrap}
      className="sheet-wrap"
      onScroll={view.onScroll}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length) p.onDropFiles(e.dataTransfer.files);
      }}
    >
      <div style={view.full}>
      <div className="view mat" style={{
        width: stageW, height: stageH,
        // One square of the press-bed grid is one inch of paper, lined up with the sheet's corner.
        backgroundSize: `${scale * PT_PER_IN}px ${scale * PT_PER_IN}px`, backgroundPosition: `${ox}px ${oy}px`,
      }}>
      <Stage
        width={stageW}
        height={stageH}
        onMouseDown={(e) => {
          if (e.target === e.target.getStage() || e.target.name() === "paper") p.onSelect(null);
        }}
      >
        <Layer listening={false}>
          <Rect x={ox} y={oy} width={p.sheetW * scale} height={p.sheetH * scale} fill="#fff"
            shadowColor="#1f2326" shadowOpacity={0.35} shadowBlur={10} shadowOffsetY={4} />
        </Layer>
        <Layer listening={false}>
          <Group ref={groupRef} x={ox} y={oy} scaleX={scale} scaleY={scale}
            clip={{ x: 0, y: 0, width: p.sheetW, height: p.sheetH }}>
            <Rect width={p.sheetW} height={p.sheetH} fill={p.background} />
            {visible.map((l) => (
              <FilmImage key={l.id} layer={l} pixelRatio={pixelRatio}
                // Dots and solids are black and clear; otherwise the photo stays in color.
                image={l.look.tones.tone === "continuous" ? p.processed[l.id].shown : p.processed[l.id].film} />
            ))}
          </Group>
        </Layer>
        <Layer>
          <Group x={ox} y={oy} scaleX={scale} scaleY={scale}>
            <Rect name="paper" width={p.sheetW} height={p.sheetH} fill="rgba(0,0,0,0.001)" />
            {visible.map((l) => (
              <Rect
                key={l.id}
                ref={(n) => {
                  if (n) rectRefs.current.set(l.id, n);
                  else rectRefs.current.delete(l.id);
                }}
                {...seenBox(l, p.processed[l.id].bounds)}
                fill="rgba(0,0,0,0.001)"
                draggable
                onMouseDown={() => p.onSelect(l.id)}
                onTap={() => p.onSelect(l.id)}
                onDragMove={(e) => {
                  const b = p.processed[l.id].bounds;
                  const { x, y } = fromSeenBox({ ...seenBox(l, b), x: e.target.x(), y: e.target.y() }, b);
                  p.onChange(l.id, { x, y });
                }}
                onTransform={(e) => {
                  const n = e.target;
                  const next = {
                    x: n.x(), y: n.y(), rotation: n.rotation(),
                    width: Math.max(10, n.width() * n.scaleX()),
                    height: Math.max(10, n.height() * n.scaleY()),
                  };
                  n.scaleX(1);
                  n.scaleY(1);
                  p.onChange(l.id, fromSeenBox(next, p.processed[l.id].bounds));
                  if (trRef.current?.getActiveAnchor() === "rotater") setTurning(Math.round(next.rotation));
                }}
                onTransformEnd={() => setTurning(null)}
                onMouseEnter={(e) => (e.target.getStage()!.container().style.cursor = "move")}
                onMouseLeave={(e) => (e.target.getStage()!.container().style.cursor = "")}
              />
            ))}
            <Transformer
              ref={trRef}
              keepRatio
              enabledAnchors={["top-left", "top-right", "bottom-left", "bottom-right"]}
              borderStroke={RUBY}
              borderStrokeWidth={1.5}
              anchorStroke={RUBY}
              anchorFill="#fff"
              anchorSize={10}
              anchorCornerRadius={2}
              rotateAnchorOffset={30}
              rotateAnchorCursor={TURN_CURSOR}
              rotationSnaps={[0, 90, 180, 270]}
              rotationSnapTolerance={4}
              anchorStyleFunc={styleAnchor}
              ignoreStroke
            />
          </Group>
        </Layer>
        {target && p.brush && (
          <Layer>
            <Group x={ox} y={oy} scaleX={scale} scaleY={scale} listening={false}>
              {p.processed[target.id].removed && (
                <KImage image={p.processed[target.id].removed!} x={target.x} y={target.y}
                  width={target.width} height={target.height} rotation={target.rotation} />
              )}
            </Group>
            {p.brush.mode === "scissors" ? live.length > 2 && (
              <>
                <Line points={live} closed fill={tipColor} opacity={0.18} listening={false} />
                <Line points={live} closed stroke="#fff" strokeWidth={3.5} listening={false} />
                <Line points={live} closed stroke={tipColor} strokeWidth={1.8} dash={[7, 5]} listening={false} />
              </>
            ) : (
              <>
            {live.length > 0 && (
              <Line points={live.length === 2 ? [...live, ...live] : live} stroke={tipColor} opacity={0.45}
                strokeWidth={p.brush.size} lineCap="round" lineJoin="round" listening={false} />
            )}
            {tip && (
              <Group x={tip.x} y={tip.y} listening={false}>
                <Circle radius={p.brush.size / 2} stroke="#fff" strokeWidth={3} />
                <Circle radius={p.brush.size / 2} stroke={tipColor} strokeWidth={1.5} />
                <Line points={[-4, 0, 4, 0]} stroke={tipColor} strokeWidth={1.5} />
                {p.brush.mode === "keep" && <Line points={[0, -4, 0, 4]} stroke={tipColor} strokeWidth={1.5} />}
              </Group>
            )}
              </>
            )}
            <Rect width={stageW} height={stageH} fill="rgba(0,0,0,0.001)"
              onPointerDown={startStroke}
              onPointerMove={(e) => setTip(e.target.getStage()!.getPointerPosition())}
              onMouseEnter={(e) => (e.target.getStage()!.container().style.cursor = p.brush!.mode === "scissors" ? "crosshair" : "none")}
              onMouseLeave={(e) => {
                e.target.getStage()!.container().style.cursor = "";
                setTip(null);
              }} />
          </Layer>
        )}
      </Stage>
      {canvasLayer && p.pen && (
        <div className="draw-pad" onPointerDown={startInk}>
          {ink.length > 0 && (
            <svg width={stageW} height={stageH}>
              <g transform={`translate(${ox + canvasLayer.x * scale} ${oy + canvasLayer.y * scale}) rotate(${canvasLayer.rotation}) scale(${(canvasLayer.width / canvasLayer.art!.w) * scale}) ${canvasLayer.flipX ? `translate(${canvasLayer.art!.w} 0) scale(-1 1)` : ""}`}
                opacity={p.pen.color === "#fff" ? 0.8 : 1}
                dangerouslySetInnerHTML={{ __html: strokeSvg({ ...p.pen, points: ink }, canvasLayer.art!.w, canvasLayer.art!.h) }} />
            </svg>
          )}
        </div>
      )}
      {turning !== null && <div className="angle" role="status">{turning}°</div>}
      {!dotsShown && <div className="bench-hint">Zoom in to see the dots.</div>}
      {p.children && (
        <div className="sheet-overlay" style={{ left: ox, top: oy, width: p.sheetW * scale, height: p.sheetH * scale }}>
          {p.children}
        </div>
      )}
      </div>
      </div>
    </div>
  );
}
