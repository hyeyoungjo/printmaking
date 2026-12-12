import { useMemo, useState, type ReactNode } from "react";
import { Segmented, Slider, ToolRow } from "../film/Panels";
import type { Brush, PhotoLayer } from "../film/types";
import type { Art } from "./art";
import { strokeSvg, type Pen, type PenBrush, type Symmetry } from "./drawing";
import { EMPTY_TILE, PATTERNS, patternSvg, type PatternSpec, type Tile } from "./patterns";
import TilePad from "./TilePad";

interface Common { layer: PhotoLayer; onNegative: (n: boolean) => void; children: ReactNode }

const FilmRow = ({ layer, onNegative }: Omit<Common, "children">) => (
  <ToolRow title="Film">
    <Segmented label="Film" value={layer.negative ? "negative" : "positive"} onChange={(v) => onNegative(v === "negative")}
      options={[["positive", "Positive"], ["negative", "Negative"]]} />
  </ToolRow>
);

const MIRRORS: [Symmetry, string, string][] = [
  ["vertical", "Vertical", "Mirrored left and right"],
  ["horizontal", "Horizontal", "Mirrored top and bottom"],
];
const MIRROR_LINE = '<path d="M50 0V100" stroke="#c92a42" stroke-width="5" stroke-dasharray="11 8"/>';
const KALEIDOSCOPE: [Symmetry, string, string][] = (["4", "6", "8", "12"] as const).map((n) => [n, n, `Mirrored and repeated ${n} times around the center`]);

/** Two kinds of one choice: picking in either row turns the other off, since a kaleidoscope already mirrors. */
function SymmetryPicker({ value, onChange }: { value: Symmetry; onChange: (s: Symmetry) => void }) {
  const row = (title: string, options: [Symmetry, string, string][]) => {
    const mine = options.some(([s]) => s === value);
    return (
      <div className="symmetry" role="radiogroup" aria-label={title}>
        <span>{title}</span>
        {([["off", "Off", `${title} off`], ...options] as typeof options).map(([s, name, what]) => {
          const on = s === "off" ? !mine : s === value;
          return (
            <button key={s} role="radio" aria-checked={on} aria-label={what} title={what} className={`${on ? "on" : ""} ${s === "off" ? "off" : ""}`}
              onClick={() => (s === "off" ? mine && onChange("off") : onChange(s))}>
              {/* Every picture is the same single stroke, put through the real brush code */}
              {s !== "off" && <svg viewBox="0 0 100 100" aria-hidden="true" dangerouslySetInnerHTML={{ __html:
                strokeSvg({ brush: "pen", color: "#000", size: 6, symmetry: s, points: Number(s) ? [[54, 40], [66, 32], [64, 18], [52, 8]] : [[40, 40], [12, 36], [14, 12], [40, 14]] }, 100, 100)
                + (s === "vertical" ? MIRROR_LINE : s === "horizontal" ? `<g transform="rotate(90 50 50)">${MIRROR_LINE}</g>` : "") }} />}
              <small>{name}</small>
            </button>
          );
        })}
      </div>
    );
  };
  return <div className="symmetries">{row("Symmetry", MIRRORS)}{row("Kaleidoscope", KALEIDOSCOPE)}</div>;
}

function TileMaker({ tile, onTile, photos, onPicture, onBack }: {
  tile: Tile; onTile: (t: Tile) => void; photos: PhotoLayer[]; onPicture: (photo: PhotoLayer) => void; onBack: () => void;
}) {
  const [pen, setPen] = useState<Pen>({ brush: "pen", color: "#000", size: 5, symmetry: "off" });
  const blank = !tile.strokes.length && !tile.picture;
  return (
    <div className="tile-maker">
      <div className="tile-top">
        <button className="btn small" onClick={onBack}>All patterns</button>
        <button className="btn small ghost" disabled={blank} onClick={() => onTile({ ...tile, strokes: tile.strokes.slice(0, -1), picture: tile.strokes.length ? tile.picture : undefined })}>Undo</button>
        <button className="btn small ghost" disabled={blank} onClick={() => onTile({ ...EMPTY_TILE, layout: tile.layout })}>Clear</button>
      </div>
      <div className="tile-frame">
        <TilePad tile={tile} pen={pen} onStroke={(s) => onTile({ ...tile, strokes: [...tile.strokes, s] })} />
        {blank && <span>Draw one tile here</span>}
      </div>
      <Segmented<PenBrush> label="Brush" value={pen.brush} onChange={(brush) => setPen({ ...pen, brush })}
        options={[["pen", "Pen"], ["dots", "Dots"], ["leaves", "Leaves"], ["lace", "Lace"]]} />
      <SymmetryPicker value={pen.symmetry} onChange={(symmetry) => setPen({ ...pen, symmetry })} />
      <Slider label="Pen size" value={pen.size} min={1} max={30} onChange={(size) => setPen({ ...pen, size })} />
      {photos.length > 0 && (
        <div className="tile-photos">
          <span>Or repeat a photo</span>
          {photos.map((l) => <button key={l.id} title={l.name} onClick={() => onPicture(l)}><img src={l.src} alt={l.name} /></button>)}
        </div>
      )}
      <Segmented label="Repeat" value={tile.layout} onChange={(layout) => onTile({ ...tile, layout })}
        options={[["grid", "Grid"], ["brick", "Brick"], ["mirror", "Mirrored"]]} />
    </div>
  );
}

/** `children` is the Transform row, shared with photos. */
export function PatternPanel({ layer, art, onSpec, onNegative, brush, onBrush, onUndoCut, onClearCut, photos, onPicture, children }: Common & {
  brush: Brush | null; onBrush: (b: Brush | null) => void; onUndoCut: () => void; onClearCut: () => void;
  photos: PhotoLayer[]; onPicture: (photo: PhotoLayer) => void;
  art: Extract<Art, { type: "pattern" }>; onSpec: (s: PatternSpec) => void;
}) {
  const { spec } = art;
  const thumbs = useMemo(() => PATTERNS.map(([kind, name]) =>
    [kind, name, `data:image/svg+xml,${encodeURIComponent(patternSvg({ kind, size: kind === "mandala" ? 1 : 0.05, weight: 0.5, seed: 2 }, 110, 110, 110))}`] as const), []);
  return (
    <>
      <div className="panel-head"><h2>{layer.name}</h2></div>
      <section className="section section-pad">
        {spec.kind === "custom" ? (
          <TileMaker tile={spec.tile ?? EMPTY_TILE} onTile={(tile) => onSpec({ ...spec, tile })} photos={photos} onPicture={onPicture}
            onBack={() => onSpec({ ...spec, kind: "scales" })} />
        ) : (
          <>
        <div className="swatches" role="radiogroup" aria-label="Pattern">
          {thumbs.map(([kind, name, src]) => (
            <button key={kind} role="radio" aria-checked={spec.kind === kind} className={spec.kind === kind ? "on" : ""} title={name}
              onClick={() => onSpec({ ...spec, kind })}><img src={src} alt={name} /></button>
          ))}
        </div>
            <button className="btn small own" onClick={() => onSpec({ ...spec, kind: "custom", tile: spec.tile ?? EMPTY_TILE })}>Make your own</button>
          </>
        )}
        <Slider label="Size" value={Math.round(spec.size * 100)} min={0} max={100} onChange={(v) => onSpec({ ...spec, size: v / 100 })} />
        <Slider label={spec.kind === "custom" ? "Motif size" : "Thickness"} value={Math.round(spec.weight * 100)} min={0} max={100} onChange={(v) => onSpec({ ...spec, weight: v / 100 })} />
        {spec.kind !== "custom" && <div className="btn-row">
          <button className="btn small" onClick={() => onSpec({ ...spec, seed: Math.floor(Math.random() * 1e9) })}>Shuffle</button>
        </div>}
      </section>
      <section className="section section-pad">
        <p className="sub">Cut to shape</p>
        <Segmented label="Cut to shape" value={brush?.mode ?? "off"}
          onChange={(m) => onBrush(m === "off" || m === brush?.mode ? null : { mode: m, size: brush?.size ?? 36 })}
          options={[["scissors", "Cut"], ["keep", "+ Keep"], ["erase", "− Erase"]]} />
        {brush?.mode === "scissors" && <p className="hint">Trace a shape. Only the inside stays. Press Cut again for another piece.</p>}
        {brush && brush.mode !== "scissors" && (
          <>
            <Slider label="Brush size" value={brush.size} min={4} max={160} onChange={(size) => onBrush({ ...brush, size })} />
            <p className="hint">Press the button again or Esc when done.</p>
          </>
        )}
        {layer.look.cutout.strokes.length > 0 && (
          <div className="btn-row">
            <button className="btn small" onClick={onUndoCut}>Undo cut</button>
            <button className="btn small ghost" onClick={onClearCut}>Whole again</button>
          </div>
        )}
      </section>
      <FilmRow layer={layer} onNegative={onNegative} />
      {children}
    </>
  );
}

export function DrawPanel({ layer, art, pen, drawing, onPen, onDrawing, onUndo, onClear, children }: Omit<Common, "onNegative"> & {
  art: Extract<Art, { type: "drawing" }>; pen: Pen; drawing: boolean;
  onPen: (p: Pen) => void; onDrawing: (on: boolean) => void; onUndo: () => void; onClear: () => void;
}) {
  return (
    <>
      <div className="panel-head">
        <h2>{layer.name}</h2>
        <Segmented label="Mode" value={drawing ? "draw" : "move"} onChange={(v) => onDrawing(v === "draw")} options={[["draw", "Draw"], ["move", "Move"]]} />
      </div>
      <section className="section section-pad">
        <p className="sub">Brush</p>
        <Segmented<PenBrush> label="Brush" value={pen.brush} onChange={(brush) => onPen({ ...pen, brush })}
          options={[["pen", "Pen"], ["dots", "Dots"], ["leaves", "Leaves"], ["lace", "Lace"]]} />
        <Slider label="Size" value={pen.size} min={1} max={60} onChange={(size) => onPen({ ...pen, size })} />
        <SymmetryPicker value={pen.symmetry} onChange={(symmetry) => onPen({ ...pen, symmetry })} />
        <div className="btn-row">
          <button className="btn small" disabled={!art.strokes.length} onClick={onUndo}>Undo stroke</button>
          <button className="btn small ghost" disabled={!art.strokes.length} onClick={onClear}>Clear all</button>
        </div>
      </section>
      <ToolRow title="Ink">
        <Segmented label="Ink" value={pen.color} onChange={(color) => onPen({ ...pen, color })} options={[["#000", "Black"], ["#fff", "White"]]} />
      </ToolRow>
      {children}
    </>
  );
}
