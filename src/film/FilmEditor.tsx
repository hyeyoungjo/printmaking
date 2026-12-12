import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Brayer from "../Brayer";
import About, { openExample } from "../About";
import Support, { PAGE as KOFI } from "../Support";
import { DrawPanel, PatternPanel } from "../art/ArtPanels";
import { artBlob, refill, sameArt, type Art } from "../art/art";
import type { Pen, PenStroke } from "../art/drawing";
import PanelEdges from "./PanelEdges";
import Preview from "./Preview";
import SheetCanvas from "./SheetCanvas";
import { ExportDialog, LayersPanel, PaperPanel, PhotoPanel, InkPots, PaperColor, Segmented, TransformRow, ZoomControl, type CutoutState } from "./Panels";
import { WHOLE, changePaper, fit, fromSeenBox, gridSheet, paperPt, quarterTurn, seenBox } from "./grid";
import { download } from "./render";
import { findSubject } from "../cutout/cutout";
import { useProcessed } from "./useProcessed";
import { useLinkedViews, useZoom } from "./useViewport";
import {
  DEFAULT_LOOK, INKS, PRUSSIAN,
  type Brush, type LayerLook, type Orientation, type Paper, type PhotoLayer, type Process, type Settings, type PrintLook, type Sheet, type Stroke, type Warning,
} from "./types";
import { layerCanvases, loadImage, trimmed } from "./processing";
import { EMPTY_TILE } from "../art/patterns";
import { OpenDialog } from "../projects/Recent";
import { saveProject, toFile, urlFor, type Project } from "../projects/store";
import { ACCEPT, heicToJpg, isHeic, isVideo } from "../add/heic";
import FramePicker from "../add/FramePicker";
import { useAutosave } from "../projects/useAutosave";

const uid = () => Math.random().toString(36).slice(2, 9);

const EXAMPLE = `${import.meta.env.BASE_URL}samples/cyanotype.jpg`;

const INITIAL: Settings = {
  process: "cyanotype", paper: "letter",
  background: "white", mirror: false, inkColor: INKS[0][1], paperColor: "#F6F5F0",
};

const SAVE_TEXT = { new: "", saving: "Saving", saved: "Saved in this browser", failed: "Couldn't save here. Use Save project." };

type Tab = "layers" | "edit" | "preview";
const TABS: [Tab, string][] = [["layers", "Layers"], ["edit", "Edit"], ["preview", "Preview"]];

export default function FilmEditor({ project }: { project?: Project }) {
  const [id] = useState(() => project?.id ?? crypto.randomUUID());
  const [name, setName] = useState(project?.name ?? "Untitled");
  const [opening, setOpening] = useState(false);
  const [about, setAbout] = useState(false);
  const closeAbout = useCallback(() => setAbout(false), []);
  const [s, setS] = useState<Settings>(project?.settings ?? INITIAL);
  const [sheet, setSheet] = useState<Sheet>(project?.sheet ?? { id: uid(), orientation: "portrait", auto: true, layers: [] });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [cutting, setCutting] = useState<Record<string, CutoutState>>({}); // by photo, while working or failed
  const snapRef = useRef<() => string | null>(() => null);
  const snapshot = useCallback(() => snapRef.current(), []);
  const saveState = useAutosave(id, { name, settings: s, sheet }, !!project, snapshot);
  const [brushState, setBrush] = useState<Brush | null>(null);
  const benchZoom = useZoom();
  const previewZoom = useZoom();
  const linked = useLinkedViews();
  // Small screens only: which panel is open over the workbench, and the file menu.
  const [tab, setTab] = useState<Tab | null>(null);
  const [menu, setMenu] = useState(false);

  const [sheetW, sheetH] = paperPt(s.paper, sheet.orientation);
  const layers = sheet.layers;
  const selected = layers.find((l) => l.id === selectedId) ?? null;
  const brush = selected?.visible && (selected.art?.type === "pattern" || (selected.look.cutout.on && selected.maskSrc)) ? brushState : null;
  const { processed, busy } = useProcessed(layers);

  const set = (patch: Partial<Settings>) => setS((p) => ({ ...p, ...patch }));
  const setProcess = (process: Process) => setS((p) => ({ ...p, process }));

  const setLayers = useCallback((fn: (ls: PhotoLayer[]) => PhotoLayer[]) => {
    setSheet((sh) => ({ ...sh, layers: fn(sh.layers) }));
  }, []);

  const updateSheet = setSheet;
  // Adding, removing or hiding photos re-grids the sheet until the user places one by hand.
  const regrid = (sh: Sheet) => (sh.auto ? gridSheet(sh, s.paper) : sh);
  const setOrientation = (o: Orientation) => updateSheet((sh) => changePaper(sh, s.paper, s.paper, o));
  const setPaper = (paper: Paper) => {
    setSheet((sh) => changePaper(sh, s.paper, paper, sh.orientation));
    set({ paper });
  };
  const placeByHand = (id: string, patch: Partial<PhotoLayer>) =>
    updateSheet((sh) => {
      const isPhoto = !sh.layers.find((l) => l.id === id)?.art;
      return {
        ...sh, auto: sh.auto && !isPhoto,
        layers: sh.layers.map((l) => (l.id === id ? { ...l, ...patch, art: l.art && { ...l.art, fill: false } } : l)),
      };
    });

  const updateLayer = useCallback((id: string, patch: Partial<PhotoLayer>) =>
    setLayers((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l))), [setLayers]);

  const addPhoto = async (name: string, src: string, maskSrc: string | null, look: LayerLook = DEFAULT_LOOK) => {
    const img = await loadImage(src);
    const id = uid();
    const box = fit(img.naturalWidth, img.naturalHeight, sheetW * 0.15, sheetH * 0.15, sheetW * 0.7, sheetH * 0.7);
    const layer: PhotoLayer = { id, name, src, maskSrc, flipX: false, negative: false, visible: true, look, ...box };
    updateSheet((sh) => regrid({ ...sh, layers: [...sh.layers, layer] }));
    setSelectedId(id);
    return id;
  };

  const [videos, setVideos] = useState<File[]>([]); // waiting for a frame to be picked, one at a time
  const baseName = (f: File) => f.name.replace(/\.[^.]+$/, "");
  const addFiles = async (files: FileList) => {
    const clips = [...files].filter(isVideo);
    if (clips.length) setVideos((v) => [...v, ...clips]);
    const photos = [...files].filter((f) => f.type.startsWith("image/") || isHeic(f)); // before any wait: the input is emptied after this
    for (const f of photos) {
      const heic = isHeic(f);
      if (heic) setToast(`Converting ${f.name} to JPG`);
      try {
        await addPhoto(baseName(f), urlFor(heic ? await heicToJpg(f) : f), null);
        if (heic) setToast(null);
      } catch {
        setToast(`Couldn't open ${f.name}. Try it as a JPG or PNG.`);
      }
    }
  };

  /* patterns and drawings */
  const [pen, setPen] = useState<Pen>({ brush: "pen", color: "#000", size: 6, symmetry: "off" });
  const [drawing, setDrawing] = useState(false);
  const art = selected?.art;
  const addArt = (layerName: string, a: Art, behind: boolean) => {
    const layer: PhotoLayer = {
      id: uid(), name: layerName, src: urlFor(artBlob(a)), maskSrc: null, x: 0, y: 0, width: a.w, height: a.h, rotation: 0,
      flipX: false, negative: false, visible: true, look: DEFAULT_LOOK, art: a,
    };
    drawn.current.set(layer.id, a);
    setLayers((ls) => (behind ? [layer, ...ls] : [...ls, layer]));
    setSelectedId(layer.id);
  };
  const addPattern = () => addArt("Pattern", {
    type: "pattern", w: sheetW, h: sheetH, fill: true, spec: { kind: "scales", size: 0.4, weight: 0.4, seed: Math.floor(Math.random() * 1e9) },
  }, true);
  const addDrawing = () => {
    addArt("Drawing", { type: "drawing", w: sheetW, h: sheetH, fill: true, strokes: [] }, false);
    setDrawing(true);
  };
  const setArt = (id: string, fn: (a: Art) => Art) => setLayers((ls) => ls.map((l) => (l.id === id && l.art ? { ...l, art: fn(l.art) } : l)));
  /** Makes a photo, as it looks now with its cutout, the motif of a custom pattern. */
  const repeatPhoto = async (id: string, photo: PhotoLayer) => {
    const picture = trimmed((await layerCanvases(photo, 700)).shown);
    setArt(id, (a) => (a.type === "pattern" ? { ...a, spec: { ...a.spec, tile: { ...(a.spec.tile ?? EMPTY_TILE), picture } } } : a));
  };
  const setPenStrokes = (id: string, fn: (s: PenStroke[]) => PenStroke[]) =>
    setArt(id, (a) => (a.type === "drawing" ? { ...a, strokes: fn(a.strokes) } : a));
  const undoPen = () => selected && setPenStrokes(selected.id, (st) => st.slice(0, -1));

  // Keep each piece of art covering the sheet, and its picture up to date with what it is drawn from.
  const drawn = useRef(new Map(project?.sheet.layers.flatMap((l) => (l.art ? [[l.id, l.art] as const] : []))));
  useEffect(() => {
    const loose = layers.find((l) => l.art?.fill && (l.art.w !== sheetW || l.art.h !== sheetH));
    if (loose) {
      updateLayer(loose.id, { x: 0, y: 0, width: sheetW, height: sheetH, rotation: 0, art: refill(loose.art!, sheetW, sheetH) });
      return;
    }
    const stale = layers.filter((l) => l.art && !sameArt(drawn.current.get(l.id), l.art));
    if (!stale.length) return;
    // A stroke shows at once; sliders wait until they pause.
    const t = setTimeout(() => stale.forEach((l) => {
      drawn.current.set(l.id, l.art!);
      updateLayer(l.id, { src: urlFor(artBlob(l.art!)) });
    }), stale.some((l) => l.art!.type === "pattern") ? 120 : 0);
    return () => clearTimeout(t);
  }, [layers, sheetW, sheetH, updateLayer]);

  const onLook = (patch: Partial<LayerLook>) => {
    if (!selected) return;
    updateLayer(selected.id, { look: { ...selected.look, ...patch } });
    if (patch.cutout?.on && !selected.maskSrc) cutOut(selected.id, selected.src);
  };

  const setCut = (id: string, on: boolean, more: Partial<PhotoLayer> = {}) =>
    setLayers((ls) => ls.map((l) => (l.id === id ? { ...l, ...more, look: { ...l.look, cutout: { ...l.look.cutout, on } } } : l)));
  const cutOut = async (id: string, src: string) => {
    const show = (c: CutoutState | null) => setCutting((all) => {
      const { [id]: _, ...rest } = all;
      return c ? { ...rest, [id]: c } : rest;
    });
    show({ phase: "find" });
    try {
      const mask = await findSubject(src, show);
      setCut(id, true, { maskSrc: urlFor(mask) });
      show(null);
    } catch (e) {
      setCut(id, false);
      show({ phase: "failed", message: e instanceof Error ? e.message : "Couldn't cut out this photo." });
    }
  };

  const setStrokes = (id: string, fn: (s: Stroke[]) => Stroke[]) =>
    setLayers((ls) => ls.map((l) => (l.id === id
      ? { ...l, look: { ...l.look, cutout: { ...l.look.cutout, strokes: fn(l.look.cutout.strokes) } } } : l)));
  const undoStroke = () => selected && setStrokes(selected.id, (st) => st.slice(0, -1));

  useEffect(() => setBrush(null), [selectedId]);

  const move = (id: string, dir: 1 | -1) => setLayers((ls) => {
    const i = ls.findIndex((l) => l.id === id), j = i + dir;
    if (j < 0 || j >= ls.length) return ls;
    const c = [...ls];
    [c[i], c[j]] = [c[j], c[i]];
    return c;
  });
  const remove = (id: string) => {
    updateSheet((sh) => regrid({ ...sh, layers: sh.layers.filter((l) => l.id !== id) }));
    if (selectedId === id) setSelectedId(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!selectedId || (e.target as HTMLElement).closest("input, textarea, [role=slider]")) return;
      if (art?.type === "drawing" && drawing) {
        if (e.key === "Escape") setDrawing(false);
        if (e.key === "z" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); undoPen(); }
        return;
      }
      if (brush) {
        if (e.key === "Escape") setBrush(null);
        if (e.key === "[") setBrush({ ...brush, size: Math.max(4, brush.size - 6) });
        if (e.key === "]") setBrush({ ...brush, size: Math.min(160, brush.size + 6) });
        if (e.key === "z" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); undoStroke(); }
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") remove(selectedId);
      if (e.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const print: PrintLook = useMemo(() => ({ process: s.process, inkColor: s.process === "cyanotype" ? PRUSSIAN : s.inkColor, paperColor: s.paperColor }),
    [s.process, s.inkColor, s.paperColor]);
  const background = s.background === "white" ? "#fff" : "#000";

  const job = useMemo(() => ({ layers, background, sheetW, sheetH }), [layers, background, sheetW, sheetH]);

  const empty = layers.length === 0;
  const cyan = s.process === "cyanotype";
  const inverted = layers.filter((l) => l.visible && !l.art && l.negative !== (s.process === "cyanotype")).length;
  const isGray = (l: PhotoLayer) => !l.art && l.look.tones.tone === "continuous";
  const grays = layers.filter((l) => l.visible && isGray(l)).length;
  // Only advice: exporting and printing always work, and each warning can be ignored for this project.
  const found: Warning | null = inverted > 0 ? "inverted" : !cyan && grays > 0 ? "grays" : null;
  const warning = found && !s.ignored?.includes(found) ? found : null;
  const dotsForGrays = () => setLayers((ls) => ls.map((l) =>
    (isGray(l) ? { ...l, look: { ...l.look, tones: { ...l.look.tones, tone: "halftone" } } } : l)));
  const allNegative = (negative: boolean) => setLayers((ls) => ls.map((l) => (l.art ? l : { ...l, negative })));

  // The studio prints the film as it is on the workbench now, so it is saved before walking over.
  const toStudio = async () => {
    if (empty) { location.hash = "#/studio"; return; }
    try {
      await saveProject({ id, name, settings: s, sheet, updated: Date.now(), thumb: snapshot() });
      location.hash = `#/studio/${id}`;
    } catch {
      setToast("Couldn't save the project for the studio. Try again.");
    }
  };
  const saveFile = async () => {
    try {
      download(await toFile({ id, name, settings: s, sheet, updated: Date.now(), thumb: snapshot() }), name, "printmaking");
    } catch {
      setToast("Couldn't make the file. Try again.");
    }
  };

  const turnSelected = () => {
    if (!selected) return;
    const b = processed[selected.id]?.bounds ?? WHOLE, box = seenBox(selected, b);
    placeByHand(selected.id, fromSeenBox({ ...box, ...quarterTurn(box) }, b));
  };
  const transform = selected && (
    <TransformRow onFlip={() => updateLayer(selected.id, { flipX: !selected.flipX })}
      onRotate={() => turnSelected()} />
  );

  return (
    <div className="editor" data-tab={tab ?? ""}>
      <header className="topbar">
        <span className="brand"><Brayer size={28} /> <span>Printmaking</span></span>
        <nav className="file-menu" aria-label="Project">
          <button className="btn small menu-button" aria-expanded={menu} onClick={() => setMenu(!menu)}>Menu</button>
          {menu && <div className="menu-away" onClick={() => setMenu(false)} />}
          <span className={`menu-items ${menu ? "open" : ""}`} onClick={() => setMenu(false)}>
            <button className="btn small" onClick={() => setAbout(true)}>About</button>
            <a className="btn small" href="#/film">New</a>
            <button className="btn small" onClick={() => setOpening(true)}>Open</button>
            <button className="btn small" disabled={empty} onClick={saveFile} title="A file to open and edit again, here or on another computer">Save project</button>
            <button className="btn small" title="Print it by hand in the studio" onClick={toStudio}>Studio</button>
            <a className="btn small in-menu" href={KOFI} target="_blank" rel="noopener noreferrer">Buy me a coffee</a>
            <a className="btn small in-menu" href="https://hyeyoungjo.com" target="_blank" rel="noopener noreferrer">Developed by Hye-Young</a>
          </span>
          <button className="btn small primary" disabled={empty} onClick={() => setExporting(true)} title="A PDF or PNG to print on transparency film">Export image</button>
        </nav>
        <span className="name-fit" data-value={name}>
          <input className="project-name" size={1} aria-label="Project name" value={name} maxLength={80}
          onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()}
          onBlur={() => !name.trim() && setName("Untitled")}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
        </span>
        <span className={`save-state ${saveState}`} role="status">{SAVE_TEXT[saveState]}</span>
        <span className="spacer" />
        <span className="by">Developed by <a href="https://hyeyoungjo.com" target="_blank" rel="noopener noreferrer">Hye-Young</a></span>
        <Support />
      </header>

      <LayersPanel layers={layers} s={s} orientation={sheet.orientation} selectedId={selectedId}
        onSelect={setSelectedId}
        onInk={(id) => updateSheet((sh) => ({ ...sh, layers: sh.layers.map((l) => (l.id === id ? { ...l, ink: l.ink === 2 ? 1 : 2 } : l)) }))}
        onToggle={(id) => updateSheet((sh) => regrid({ ...sh, layers: sh.layers.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)) }))}
        onMove={move} onRemove={remove} onAddFiles={(f) => { addFiles(f); setTab("edit"); }} onAddPattern={() => { addPattern(); setTab("edit"); }} onAddDrawing={() => { addDrawing(); setTab("edit"); }} canGrid={!sheet.auto} onGrid={() => updateSheet((sh) => gridSheet(sh, s.paper))} />

      <main className="table" aria-label="Workbench">
        <div className="pane-head">
          <h2>Workbench</h2>
          <span className="bench-tools">
            <ZoomControl z={benchZoom} label="Workbench zoom" />
          </span>
        </div>
        <SheetCanvas layers={layers} processed={processed} background={background} snapRef={snapRef}
          sheetW={sheetW} sheetH={sheetH} selectedId={selectedId} onSelect={setSelectedId}
          onChange={placeByHand} onDropFiles={addFiles} brush={brush}
          pen={art?.type === "drawing" && drawing && selected?.visible ? pen : null} onPenStroke={(lid, st) => setPenStrokes(lid, (all) => [...all, st])}
          onStroke={(id, stroke) => {
            setStrokes(id, (st) => [...st, stroke]);
            if (stroke.inside) setBrush(null); // one snip and the piece is ready to move
          }} zoom={benchZoom}>
          {empty ? (
            <div className="empty">
              <p className="empty-title">Add a photo to start</p>
              <p className="hint">A JPG, PNG, HEIC, or a frame from a video. Nothing is uploaded.</p>
              <label className="btn primary">Choose photos
                <input type="file" accept={ACCEPT} multiple hidden onChange={(e) => e.target.files && addFiles(e.target.files)} />
              </label>
              <button className="sample" onClick={() => openExample().catch(() => setToast("Couldn't open the example. Check your connection."))}>
                <img src={EXAMPLE} alt="" /> Or open this example
              </button>
            </div>
          ) : null}
        </SheetCanvas>
        {busy.size > 0 && <div className="working" role="status">Updating</div>}
      </main>

      <section className="preview" aria-label="Preview">
        <div className="pane-head">
          <h2>Preview</h2>
          <ZoomControl z={previewZoom} label="Preview zoom" />
        </div>
        <div className="stage-head"><h3>Film</h3></div>
        <Preview layers={layers} processed={processed} background={background} sheetW={sheetW} sheetH={sheetH} zoom={previewZoom} link={{ ...linked, id: "film" }} />
        <div className="stage-head print-head">
          <h3>Print</h3>
          <Segmented label="Print as" value={s.process} onChange={setProcess}
            options={[["cyanotype", "Cyanotype"], ["screen", "Screen print"]]} />
          <span className="spacer" />
          <PaperColor s={s} set={set} />
        </div>
        {!cyan && <InkPots s={s} set={set} />}
        {warning && (
          <div className="film-tip" role="status">
            <WarnIcon />
            <span>{warning === "grays" ? "A screen can't print gray. It needs dots."
              : `${inverted === 1 ? "1 photo prints" : `${inverted} photos print`} light and dark swapped.`}</span>
            <button className="btn small" onClick={() => (warning === "grays" ? dotsForGrays() : allNegative(cyan))}>
              {warning === "grays" ? "Use halftone" : cyan ? "Make all negative" : "Make all positive"}
            </button>
            <button className="btn small ghost" title="Keep it this way. You can still export and print."
              onClick={() => set({ ignored: [...(s.ignored ?? []), warning] })}>Ignore</button>
          </div>
        )}
        <Preview layers={layers} processed={processed} print={print} sheetW={sheetW} sheetH={sheetH} zoom={previewZoom} link={{ ...linked, id: "print" }} squeegee={!cyan && !empty}
          // An empty sheet shows bare paper rather than a solid block of blue.
          background={empty ? (s.process === "cyanotype" ? "#000" : "#fff") : background} />
      </section>

      <aside className="panel right" aria-label="Settings for the selected layer">
        {selected && art ? (art.type === "pattern" ? (
          <PatternPanel layer={selected} art={art} brush={brush} onBrush={setBrush} onUndoCut={undoStroke}
            onClearCut={() => setStrokes(selected.id, () => [])} photos={layers.filter((l) => !l.art)}
            onPicture={(photo) => repeatPhoto(selected.id, photo)} onNegative={(negative) => updateLayer(selected.id, { negative })}
            onSpec={(spec) => setArt(selected.id, (a) => (a.type === "pattern" ? { ...a, spec } : a))}>{transform}</PatternPanel>
        ) : (
          <DrawPanel layer={selected} art={art} pen={pen} onPen={setPen} drawing={drawing} onDrawing={setDrawing}
            onUndo={undoPen} onClear={() => setPenStrokes(selected.id, () => [])}>{transform}</DrawPanel>
        )) : selected ? (
          <PhotoPanel layer={selected} onLook={onLook} cutoutState={cutting[selected.id]}
            brush={brush} onBrush={setBrush} onUndoStroke={undoStroke}
            onClearStrokes={() => setStrokes(selected.id, () => [])}
            onNegative={(negative) => updateLayer(selected.id, { negative })}
            onRotate={() => turnSelected()}
            onFlip={() => updateLayer(selected.id, { flipX: !selected.flipX })} />
        ) : (
          <PaperPanel s={s} set={set} orientation={sheet.orientation} onPaper={setPaper} onOrientation={setOrientation} />
        )}
      </aside>

      <PanelEdges />

      <nav className="tabs" aria-label="Panels">
        {TABS.map(([id, label]) => (
          <button key={id} className={tab === id ? "on" : ""} aria-pressed={tab === id} onClick={() => setTab(tab === id ? null : id)}>{label}</button>
        ))}
      </nav>

      {exporting && (
        <ExportDialog s={s} set={set} name={name.trim() || "Untitled"} job={job} onClose={() => setExporting(false)}
          onDone={(msg) => { setExporting(false); setToast(msg); }} />
      )}
      {videos[0] && (
        <FramePicker key={`${videos[0].name}${videos.length}`} file={videos[0]} onClose={() => setVideos((v) => v.slice(1))}
          onPick={(frame) => {
            addPhoto(baseName(videos[0]), urlFor(frame), null);
            setVideos((v) => v.slice(1));
          }} />
      )}
      {about && <About onClose={closeAbout} />}
      {opening && <OpenDialog currentId={id} onClose={() => setOpening(false)} onError={setToast} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

const WarnIcon = () => (
  <svg className="warn" width="24" height="24" viewBox="0 0 24 24" role="img" aria-label="Warning">
    <path d="M12 3.2 22 20.5H2Z" fill="#f6c431" stroke="#1f2326" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M12 9.5v5.2M12 17.4v.2" stroke="#1f2326" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);
