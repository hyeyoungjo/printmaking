import { useEffect, useRef, useState } from "react";
import { hiss, isMuted, setMuted, startAudio, stopAudio } from "./audio";
import type { Game, Hud } from "./game";
import { startStudio } from "./main";
import { Minimap } from "./room/Minimap";
import { startRoom } from "./room/start";
import "./studio.css";

const ROOM = import.meta.env.DEV && location.search.includes("room");
const PROCESSES: [string, string, string[]][] = [
  ["Cyanotype", "cyano", ["Coat the paper", "Dry it in the dark", "Expose under the film", "Wash", "Dry flat on the rack"]],
  ["Screen print", "silk", ["Coat the screen", "Dry it in the dark", "Expose over the film", "Wash out", "Pull a print", "Rack"]],
  ...(ROOM ? [
    ["Monotype on plexiglass", "plexi", ["Tear paper", "Roll ink on the plate", "Lay things in the ink", "Through the press", "Rack"]],
    ["Monotype on a gel plate", "gel", ["Tear paper", "Roll paint on the plate", "Lay things in the paint", "Rub the paper down", "Peel", "Rack"]],
  ] as [string, string, string[]][] : []),
];

/** The studio in first person. Loaded only when someone walks in. */
export default function Studio({ projectId }: { projectId?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [muted, setMute] = useState(isMuted());
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [steps, setSteps] = useState(false);
  const [choice, setChoice] = useState<string | null>(null); // the process being followed on the map

  useEffect(() => {
    let g: Game;
    try {
      const s = import.meta.env.DEV && location.search.includes("room") ? startRoom(canvas.current!, projectId) : startStudio(canvas.current!, projectId); // ?room: the new room, until the processes have moved in
      g = s.game;
      s.ready.then(() => setReady(true), () => setFailed(true));
    } catch {
      setFailed(true);
      return;
    }
    game.current = g;
    g.onHud = setHud;
    setHud(g.hud);
    if (import.meta.env.DEV || location.search.includes("debug")) (window as unknown as { __studio: Game }).__studio = g;
    return () => { g.dispose(); stopAudio(); game.current = null; };
  }, [projectId]);

  // Browsers only let sound start from a click, so the first one anywhere does it.
  const wake = () => {
    startAudio();
    hiss("room", 0.014, 160, 0.4, "lowpass"); // a room is never silent
  };
  const back = projectId ? `#/film/${projectId}` : "#/film";

  if (failed) {
    return (
      <div className="page">
        <h1 className="missing">The studio needs 3D graphics</h1>
        <p>This browser has WebGL turned off or doesn't support it. The image editor works without it.</p>
        <a className="btn primary" href={back}>Open the image editor</a>
      </div>
    );
  }
  const walk = hud?.mode === "walk";
  return (
    <div className="studio" onPointerDown={wake}>
      <canvas ref={canvas} />
      {hud && ready && (
        <>
          <div className="st-top">
            {!ROOM && hud.objective && <p className="st-goal">{hud.objective}</p>}
            {!ROOM && hud.items.map((i) => <span key={i} className="st-item">{i}</span>)}
            <span className="spacer" />
            {hud.locked && <span className="st-esc">Esc frees the mouse</span>}
            <button className="btn small" aria-expanded={steps} onClick={() => setSteps(!steps)}>Steps</button>
            <button className="btn small" onClick={() => { setMuted(!muted); setMute(!muted); }}>{muted ? "Sound off" : "Sound on"}</button>
            <a className="btn small" href={back}>Image editor</a>
          </div>
          {walk && hud.locked && <span className="st-aim" data-on={!!hud.prompt} />}
          {hud.prompt && <p className={`st-prompt ${walk ? "" : "work"}`}>{hud.prompt}{walk && !hud.touch && <kbd>click</kbd>}</p>}
          {walk && !hud.locked && !hud.touch && <p className="st-note">Click to look around. Then W A S D to walk.</p>}
          {walk && hud.touch && !hud.moved && <p className="st-note">Left thumb walks, right thumb looks. Tap things to use them.</p>}
          {walk && hud.touch && <span className="st-stick" />}
          {!walk && (
            <div className="st-bottom">
              {hud.hint && <p className="st-hint">{hud.hint}</p>}
              {hud.meter && <p className="st-meter"><span>{hud.meter.label}</span><b>{hud.meter.value}</b></p>}
              <div className="st-actions">
                {hud.actions.map((a) => <button key={a.id} className="btn primary" onClick={() => game.current?.station?.action?.(a.id)}>{a.label}</button>)}
                <button className="btn" onClick={() => game.current?.stepBack()}>Step back</button>
              </div>
            </div>
          )}
          {steps && (
            <div className="st-steps">
              {PROCESSES.map(([name, key, list]) => (
                <section key={key}>
                  {ROOM ? <h3><button className={`st-pick${choice === key ? " on" : ""}`} onClick={() => { setChoice(choice === key ? null : key); setSteps(false); }}>{name}</button></h3> : <h3>{name}</h3>}
                  <ol>{list.map((s, i) => <li key={s} className={((hud.progress as Record<string, number>)[key] ?? 0) > i + 1 ? "done" : (hud.progress as Record<string, number>)[key] === i + 1 ? "now" : ""}>{s}</li>)}</ol>
                </section>
              ))}
            </div>
          )}
          {ROOM && choice && game.current && <Minimap game={game.current} process={choice} />}
          {hud.gesture && <span className="st-swish" aria-hidden="true"><i /><svg viewBox="0 0 48 56"><path d="M18 30V8a4 4 0 0 1 8 0v16l2-.2a4 4 0 0 1 7 1.600a4 4 0 0 1 7 2.600V40c0 9-5 14-13 14h-3c-6 0-9-3-12-8L7 35c-2-4 3-7 6-4z" /></svg></span>}
          {hud.later && <p className="st-later">{hud.later}</p>}
          {hud.finished && (
            <div className="scrim">
              <div className="dialog st-done">
                <img src={hud.finished} alt="Your print" />
                <div className="btn-row end">
                  <a className="btn primary" href={hud.finished} download="print.png">Save the print</a>
                  <button className="btn" onClick={() => game.current?.setHud({ finished: null })}>Back to the studio</button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
      {!ready && <p className="st-later">Opening the studio</p>}
    </div>
  );
}
