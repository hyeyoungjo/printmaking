import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Brush, LayerLook, PhotoLayer, Orientation, Paper, Settings, ToneLook } from "./types";
import { INKS, PAPER_IN, PAPER_NAME } from "./types";
import Levels, { autoLevels } from "./Levels";
import type { CutoutStep } from "../cutout/cutout";
import { download, printPdf, renderSheet, toPdf, toPng, type SheetJob } from "./render";
import { ACCEPT } from "../add/heic";
import { useEscape } from "../useEscape";
import type { ZoomState } from "./useViewport";

/* ---------- small controls ---------- */

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: [T, string][]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={value === v} className={value === v ? "on" : ""}
          onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

export function ZoomControl({ z, label }: { z: ZoomState; label: string }) {
  return (
    <div className="zoom-control" role="group" aria-label={label}>
      <button onClick={() => z.step(-1)} disabled={z.zoom === "fit"} aria-label="Zoom out">−</button>
      <button className="zoom-now" onClick={() => z.setZoom("fit")} title="Fit the whole sheet">
        {z.zoom === "fit" ? "Fit" : `${Math.round(z.zoom * 100)}%`}
      </button>
      <button onClick={() => z.step(1)} aria-label="Zoom in">+</button>
    </div>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange, ends, fmt }: {
  label: string; value: number; min: number; max: number; step?: number;
  onChange: (v: number) => void; ends?: [string, string]; fmt?: (v: number) => string;
}) {
  return (
    <label className="slider">
      <span className="row"><span>{label}</span><output>{fmt ? fmt(value) : value}</output></span>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))} />
      {ends && <span className="ends"><span>{ends[0]}</span><span>{ends[1]}</span></span>}
    </label>
  );
}

function Field({ title, children, hint }: { title: string; children: React.ReactNode; hint?: string }) {
  return (
    <section className="field">
      <h3>{title}</h3>
      {children}
      {hint && <p className="hint">{hint}</p>}
    </section>
  );
}

/* ---------- left: layers ---------- */

const badges = (l: PhotoLayer) => [
  (l.look.cutout.on || (l.art && l.look.cutout.strokes.length > 0)) && "Cutout",
  l.negative && "Negative",
  l.look.tones.tone === "halftone" && "Halftone",
  l.look.tones.tone === "threshold" && "Solid",
].filter(Boolean).join(", ");

export function LayersPanel({ layers, s, orientation, selectedId, onSelect, onToggle, onInk, onMove, onRemove, onAddFiles, onAddPattern, onAddDrawing, canGrid, onGrid }: {
  layers: PhotoLayer[]; selectedId: string | null;
  onSelect: (id: string | null) => void; onToggle: (id: string) => void; onInk: (id: string) => void;
  onMove: (id: string, dir: 1 | -1) => void; onRemove: (id: string) => void;
  onAddFiles: (f: FileList) => void; onAddPattern: () => void; onAddDrawing: () => void;
  s: Settings;
  orientation: Orientation;
  canGrid: boolean;
  onGrid: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const ordered = [...layers].reverse(); // frontmost first

  return (
    <aside className="panel left" aria-label="Layers">
      <div className="panel-head">
        <h2>Layers</h2>
      </div>
      <div className="add-row">
        <button className="btn small" onClick={() => file.current?.click()}>+ Photo</button>
        <button className="btn small" onClick={onAddPattern}>+ Pattern</button>
        <button className="btn small" onClick={onAddDrawing}>+ Draw</button>
        <input ref={file} type="file" accept={ACCEPT} multiple hidden
          onChange={(e) => { if (e.target.files?.length) onAddFiles(e.target.files); e.target.value = ""; }} />
      </div>
      <ol className="layer-list">
        {ordered.map((l) => (
          <li key={l.id} className={`${l.id === selectedId ? "sel" : ""} ${l.visible ? "" : "hidden-layer"}`}>
            <button className="layer-main" onClick={() => onSelect(l.id)} aria-pressed={l.id === selectedId}>
              <span className={`thumb ${l.look.cutout.on ? "cut" : ""}`}><img src={l.src} alt="" /></span>
              <span className="lname">{l.name}{badges(l) && <em>{badges(l)}</em>}</span>
            </button>
            <span className="layer-tools">
              {s.process === "screen" && (
                <button className={`icon ink-pick ink${l.ink ?? 1}`} onClick={() => onInk(l.id)} aria-label={`Colour ${l.ink ?? 1} of the print. Change`} title={`Printed in colour ${l.ink ?? 1}: each colour gets its own film`}>{l.ink ?? 1}</button>
              )}
              <button className="icon" onClick={() => onToggle(l.id)} aria-label={l.visible ? "Hide" : "Show"} title={l.visible ? "Hide" : "Show"}>
                {l.visible ? <Eye /> : <EyeOff />}
              </button>
              <button className="icon" onClick={() => onMove(l.id, 1)} aria-label="Bring forward" title="Bring forward">↑</button>
              <button className="icon" onClick={() => onMove(l.id, -1)} aria-label="Send backward" title="Send backward">↓</button>
              <button className="icon" onClick={() => onRemove(l.id)} aria-label="Remove" title="Remove">×</button>
            </span>
          </li>
        ))}
        <li className={selectedId === null ? "sel" : ""}>
          <button className="layer-main" aria-pressed={selectedId === null} onClick={() => onSelect(null)}>
            <span className="thumb" style={{ background: s.background }} />
            <span className="lname">Paper<small>{PAPER_NAME[s.paper]}, {orientation}</small></span>
          </button>
        </li>
      </ol>
      {layers.length > 0 && canGrid && (
        <div className="arrange">
          <button className="btn small" onClick={onGrid}>Arrange in a grid</button>
        </div>
      )}
    </aside>
  );
}

const Eye = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"/><circle cx="8" cy="8" r="2"/></svg>
);
const EyeOff = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z" opacity=".4"/><path d="M2 14L14 2"/></svg>
);

/* ---------- right: settings of whatever is selected ---------- */

type Tool = "cutout" | "contrast" | "halftone" | "saturation";
let lastOpen: Tool[] = ["cutout"]; // stays as left while switching between photos

/** A tool that folds, only ever by hand. Closed, it still shows its value. */
function Section({ title, value, open, onToggle, children }: {
  title: string; value: string; open: boolean; onToggle: () => void; children: ReactNode;
}) {
  return (
    <section className="section">
      <button className="section-head" aria-expanded={open} onClick={onToggle}>
        <span>{title}</span><small>{value}</small>
      </button>
      {open && <div className="section-body">{children}</div>}
    </section>
  );
}

/** A tool small enough to stay on one line. */
export const ToolRow = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="section tool-row"><h3>{title}</h3>{children}</section>
);

export const TransformRow = ({ onFlip, onRotate }: { onFlip: () => void; onRotate: () => void }) => (
  <ToolRow title="Transform">
    <span className="tool-buttons">
      <button className="btn small" onClick={onFlip}>Flip</button>
      <button className="btn small" onClick={onRotate}>Rotate 90°</button>
    </span>
  </ToolRow>
);

export type CutoutState = CutoutStep | { phase: "failed"; message: string };

const signed = (v: number) => (v > 0 ? `+${v}` : `${v}`);

export function PhotoPanel({ layer, onLook, onNegative, onFlip, onRotate, cutoutState, brush, onBrush, onUndoStroke, onClearStrokes }: {
  layer: PhotoLayer;
  onLook: (patch: Partial<LayerLook>) => void;
  onNegative: (negative: boolean) => void;
  onFlip: () => void;
  onRotate: () => void;
  cutoutState?: CutoutState;
  brush: Brush | null;
  onBrush: (b: Brush | null) => void;
  onUndoStroke: () => void;
  onClearStrokes: () => void;
}) {
  const { look } = layer;
  const busy = cutoutState?.phase === "download" || cutoutState?.phase === "find";
  const { tones, levels } = look;
  const inColor = tones.tone === "continuous";
  const setTones = (patch: Partial<ToneLook>) => onLook({ tones: { ...tones, ...patch } });
  const [openTools, setOpenTools] = useState(lastOpen);
  const fold = (id: Tool) => ({
    open: openTools.includes(id),
    onToggle: () => {
      const closing = openTools.includes(id);
      lastOpen = closing ? openTools.filter((x) => x !== id) : [...openTools, id];
      setOpenTools(lastOpen);
      if (closing && id === "cutout") onBrush(null);
    },
  });
  return (
    <>
      <div className="panel-head">
        <h2>{layer.name}</h2>
      </div>

      <ToolRow title="Film">
        <Segmented label="Film" value={layer.negative ? "negative" : "positive"}
          onChange={(v) => onNegative(v === "negative")}
          options={[["positive", "Positive"], ["negative", "Negative"]]} />
      </ToolRow>

      <Section title="Cutout" value={look.cutout.on ? "On" : "Off"} {...fold("cutout")}>
        <label className="switch">
          <input type="checkbox" checked={look.cutout.on} disabled={busy}
            onChange={(e) => onLook({ cutout: { ...look.cutout, on: e.target.checked } })} />
          <span>Cut out the subject</span>
        </label>
        {cutoutState?.phase === "failed" && <p className="error" role="alert">{cutoutState.message}</p>}
        {busy && (
          <div className="progress" role="status">
            {cutoutState.phase === "download" ? (
              <>
                <span>Downloading the cutout tool, {Math.round(cutoutState.progress * 88)} of 88 MB. Only the first time.</span>
                <span className="bar"><span style={{ width: `${cutoutState.progress * 100}%` }} /></span>
              </>
            ) : (
              <>
                <span>Finding the subject.</span>
                <span className="bar wait"><span /></span>
              </>
            )}
          </div>
        )}
        {look.cutout.on && !busy && (
          <>
            <Slider label="Edge" value={look.cutout.edge} min={-20} max={20} ends={["Shrink", "Expand"]} fmt={signed}
              onChange={(edge) => onLook({ cutout: { ...look.cutout, edge } })} />
            <Slider label="Softness" value={look.cutout.soft} min={0} max={10}
              onChange={(soft) => onLook({ cutout: { ...look.cutout, soft } })} />
            <p className="sub">Fix by hand</p>
            <Segmented label="Fix by hand" value={!brush || brush.mode === "scissors" ? "off" : brush.mode}
              onChange={(m) => onBrush(m === "off" || m === brush?.mode ? null : { mode: m, size: brush?.size ?? 36 })}
              options={[["keep", "+ Keep"], ["erase", "− Erase"]]} />
            {brush && (
              <>
                <Slider label="Brush size" value={brush.size} min={4} max={160} onChange={(size) => onBrush({ ...brush, size })} />
                <p className="hint">Red is what the cutout removed. Press the button again or Esc when done.</p>
              </>
            )}
            {look.cutout.strokes.length > 0 && (
              <div className="btn-row">
                <button className="btn small" onClick={onUndoStroke}>Undo stroke</button>
                <button className="btn small ghost" onClick={onClearStrokes}>Clear all</button>
              </div>
            )}
          </>
        )}
      </Section>

      <Section title="Contrast" value={levels.black === 0 && levels.white === 255 && levels.mid === 0.5 ? "" : `${levels.black} to ${levels.white}`} {...fold("contrast")}>
        <Levels src={layer.src} mix={look.mix} value={look.levels} onChange={(v) => onLook({ levels: v })} />
        <div className="btn-row">
          <button className="btn small" onClick={async () => onLook({ levels: await autoLevels(layer.src, look.mix) })}>Auto</button>
          <button className="btn small ghost" onClick={() => onLook({ levels: { black: 0, mid: 0.5, white: 255 } })}>Reset</button>
        </div>
        <Slider label="Texture" value={Math.round(look.localContrast * 100)} min={0} max={100}
          onChange={(v) => onLook({ localContrast: v / 100 })} fmt={(v) => `${v}%`} />
      </Section>

      <Section title="Halftone" value={tones.tone === "continuous" ? "Off" : tones.tone === "threshold" ? "Solid"
        : `${tones.halftone.lpi} ${tones.halftone.shape === "dot" ? "dots" : "lines"}`} {...fold("halftone")}>
        <Segmented label="Halftone" value={tones.tone === "halftone" ? tones.halftone.shape : tones.tone}
          onChange={(v) => setTones(v === "dot" || v === "line"
            ? { tone: "halftone", halftone: { ...tones.halftone, shape: v } } : { tone: v })}
          options={[["continuous", "Off"], ["dot", "Dots"], ["line", "Lines"], ["threshold", "Solid"]]} />
        <p className="hint">Screens can't print gray, so grays become dots. Cyanotype doesn't need this.</p>
        {tones.tone === "threshold" && (
          <Slider label="Cutoff" value={tones.threshold} min={1} max={254} ends={["More white", "More black"]}
            onChange={(threshold) => setTones({ threshold })} />
        )}
        {tones.tone === "halftone" && (
          <>
            <Slider label={tones.halftone.shape === "dot" ? "Dots per inch" : "Lines per inch"} value={tones.halftone.lpi} min={5} max={65} ends={["Coarse", "Fine"]}
              onChange={(lpi) => setTones({ halftone: { ...tones.halftone, lpi } })} />
            <Slider label="Angle" value={tones.halftone.angle} min={0} max={90} fmt={(v) => `${v}°`}
              onChange={(angle) => setTones({ halftone: { ...tones.halftone, angle } })} />
          </>
        )}
      </Section>

      <Section title="Saturation" value={inColor && look.saturation > 0 ? `${Math.round(look.saturation * 100)}%` : "Black & white"} {...fold("saturation")}>
        {/* Dots and solids are always black and white */}
        {inColor && <Slider label="Saturation" value={Math.round(look.saturation * 100)} min={0} max={100}
          ends={["Black & white", "Color"]} fmt={(v) => `${v}%`} onChange={(v) => onLook({ saturation: v / 100 })} />}
        <p className="sub">How light each color prints</p>
        {([["r", "Reds"], ["g", "Greens"], ["b", "Blues"]] as const).map(([k, label]) => (
          <Slider key={k} label={label} value={Math.round(look.mix[k] * 100)} min={-100} max={100} fmt={signed}
            onChange={(v) => onLook({ mix: { ...look.mix, [k]: v / 100 } })} />
        ))}
      </Section>

      <TransformRow onFlip={onFlip} onRotate={onRotate} />
    </>
  );
}

export function PaperPanel({ s, set, orientation, onPaper, onOrientation }: {
  s: Settings; set: (patch: Partial<Settings>) => void;
  orientation: Orientation; onPaper: (p: Paper) => void; onOrientation: (o: Orientation) => void;
}) {
  return (
    <>
      <div className="panel-head"><h2>Paper</h2></div>
      <ToolRow title="Size">
        <select aria-label="Paper size" value={s.paper} onChange={(e) => onPaper(e.target.value as Paper)}>
          {(Object.keys(PAPER_IN) as Paper[]).map((k) => (
            <option key={k} value={k}>{PAPER_NAME[k]} ({PAPER_IN[k].join(" × ")} in)</option>
          ))}
        </select>
      </ToolRow>
      <ToolRow title="Direction">
        <Segmented label="Direction" value={orientation} onChange={onOrientation}
          options={[["portrait", "Portrait"], ["landscape", "Landscape"]]} />
      </ToolRow>
      <ToolRow title="Background">
        <Segmented label="Background" value={s.background} onChange={(background) => set({ background })}
          options={[["white", "White"], ["black", "Black"]]} />
      </ToolRow>
    </>
  );
}

/* ---------- preview: how it is printed ---------- */

type SetProps = { s: Settings; set: (patch: Partial<Settings>) => void };

export const PaperColor = ({ s, set }: SetProps) => (
  <label className="paper-color">Paper
    <input type="color" aria-label="Paper color" value={s.paperColor} onChange={(e) => set({ paperColor: e.target.value })} />
  </label>
);

/** Only for screen print: a cyanotype has no ink to choose, its chemistry always makes Prussian blue. */
export function InkPots({ s, set }: SetProps) {
  const now = s.inkColor.toUpperCase(), own = !INKS.some(([, c]) => c === now);
  return (
    <div className="ink-pots" role="group" aria-label="Ink">
      <span>Ink</span>
      {INKS.map(([name, c]) => (
        <button key={c} className={c === now ? "on" : ""} aria-pressed={c === now} aria-label={`${name} ink`} title={name}
          style={{ background: c }} onClick={() => set({ inkColor: c })} />
      ))}
      <label className={`mix ${own ? "on" : ""}`} title="Mix your own" style={own ? { background: s.inkColor } : undefined}>
        {!own && "+"}
        {/* Opens on a bright color: starting from black, the hue slider would change nothing */}
        <input type="color" aria-label="Ink color" value={now === "#1A1A1A" ? "#8E3BBF" : s.inkColor} onChange={(e) => set({ inkColor: e.target.value })} />
      </label>
    </div>
  );
}

/* ---------- export ---------- */

export function ExportDialog({ s, set, name, job, onClose, onDone }: {
  s: Settings; set: (patch: Partial<Settings>) => void; name: string; job: Omit<SheetJob, "extras">;
  onClose: () => void; onDone: (msg: string) => void;
}) {
  const [format, setFormat] = useState<"pdf" | "png">("pdf");
  const [dpi, setDpi] = useState<"300" | "600">("300");
  const [strip, setStrip] = useState(false);
  const two = s.process === "screen" && job.layers.some((l) => l.ink === 2); // a film for each colour
  const [which, setWhich] = useState<"1" | "2">("1");
  const [marks, setMarks] = useState(two); // two films have to be lined up
  const [thumb, setThumb] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEscape(() => !busy && onClose());
  const full = useMemo(() => ({ ...job, layers: two ? job.layers.filter((l) => String(l.ink ?? 1) === which) : job.layers, extras: { mirror: s.mirror, strip, marks } }), [job, two, which, s.mirror, strip, marks]);
  const fileName = two ? `${name} colour ${which}` : name;

  // The picture comes from the same drawing code as the file, so it shows the extras too.
  useEffect(() => {
    let alive = true;
    renderSheet(full, 100).then((c) => alive && setThumb(c.toDataURL()), () => alive && setThumb(null));
    return () => {
      alive = false;
    };
  }, [full]);

  const make = async (then: (c: HTMLCanvasElement) => Promise<string>) => {
    setBusy(true);
    setError(null);
    await new Promise((ok) => setTimeout(ok, 30)); // let "Making the file" show first
    try {
      onDone(await then(await renderSheet(full, Number(dpi))));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't make the file. Try 300 dpi.");
      setBusy(false);
    }
  };
  const save = () => make(async (c) => {
    const blob = format === "pdf" ? await toPdf(c, job.sheetW, job.sheetH) : await toPng(c, Number(dpi));
    download(blob, fileName, format);
    return `Saved ${fileName}.${format}. Print it at 100% size.`;
  });
  const print = () => make(async (c) => {
    printPdf(await toPdf(c, job.sheetW, job.sheetH));
    return "Opening the print dialog. Keep the scale at 100%.";
  });

  return (
    <div className="scrim" onClick={busy ? undefined : onClose}>
      <div className="dialog export" role="dialog" aria-modal="true" aria-labelledby="exp-title" onClick={(e) => e.stopPropagation()}>
        <div className="export-thumb">{thumb && <img src={thumb} alt="The sheet as it will be saved" />}</div>
        <div>
          <h2 id="exp-title">Export image</h2>
          <p className="hint">The workbench exactly as it looks, at full size, to print on transparency film.</p>
          {two && (
            <Field title="Film">
              <Segmented label="Film" value={which} onChange={setWhich} options={[["1", "Colour 1"], ["2", "Colour 2"]]} />
            </Field>
          )}
          <Field title="Format">
            <Segmented label="Format" value={format} onChange={setFormat} options={[["pdf", "PDF"], ["png", "PNG"]]} />
            <Segmented label="Resolution" value={dpi} onChange={setDpi} options={[["300", "300 dpi"], ["600", "600 dpi"]]} />
          </Field>
          <Field title="Add if you need it">
            <label className="switch"><input type="checkbox" checked={s.mirror} onChange={(e) => set({ mirror: e.target.checked })} />
              <span>Mirror (printed side faces down)</span></label>
            <label className="switch"><input type="checkbox" checked={strip} onChange={(e) => setStrip(e.target.checked)} />
              <span>Exposure test strip along the bottom</span></label>
            <label className="switch"><input type="checkbox" checked={marks} onChange={(e) => setMarks(e.target.checked)} />
              <span>Registration marks in the corners</span></label>
          </Field>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="btn-row end">
            <button className="btn ghost" disabled={busy} onClick={onClose}>Cancel</button>
            <button className="btn" disabled={busy} onClick={print}>Print</button>
            <button className="btn primary" disabled={busy} onClick={save}>{busy ? "Making the file" : "Download"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
