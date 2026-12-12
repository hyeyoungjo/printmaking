import { useEffect, useRef, useState } from "react";
import { useEscape } from "../useEscape";
import { deleteProject, fromFile, listProjects, saveProject, type ProjectInfo } from "./store";

export const openProject = (id: string) => { location.hash = `#/film/${id}`; };

const when = (t: number) => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Button that opens a .printmaking file as a new project. */
export function OpenFile({ className = "btn", onError }: { className?: string; onError: (msg: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const open = async (file: File) => {
    try {
      const p = await fromFile(file);
      await saveProject(p);
      openProject(p.id);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Couldn't open that file.");
    }
  };
  return (
    <>
      <button className={className} onClick={() => input.current?.click()}>Open a project file</button>
      <input ref={input} type="file" accept=".printmaking" hidden
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) open(f); }} />
    </>
  );
}

/** Projects saved in this browser, newest first. */
export function useRecent() {
  const [items, setItems] = useState<ProjectInfo[] | null>(null);
  const refresh = () => listProjects().then(setItems, () => setItems([]));
  useEffect(() => { refresh(); }, []);
  return { items, refresh };
}

export function RecentList({ items, onChange, currentId }: { items: ProjectInfo[]; onChange: () => void; currentId?: string }) {
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <ul className="recent">
      {items.map((p) => (
        <li key={p.id}>
          <button className="recent-open" onClick={() => openProject(p.id)} disabled={p.id === currentId}>
            <span className="recent-thumb">{p.thumb && <img src={p.thumb} alt="" />}</span>
            <span className="recent-name">{p.name}</span>
            <small>{p.id === currentId ? "Open now" : when(p.updated)}</small>
          </button>
          {p.id !== currentId && (asking === p.id ? (
            <span className="recent-ask">
              <button className="btn small danger" onClick={async () => { await deleteProject(p.id); setAsking(null); onChange(); }}>Delete</button>
              <button className="btn small ghost" onClick={() => setAsking(null)}>Keep</button>
            </span>
          ) : (
            <button className="icon recent-del" aria-label={`Delete ${p.name}`} title="Delete" onClick={() => setAsking(p.id)}>×</button>
          ))}
        </li>
      ))}
    </ul>
  );
}

export function OpenDialog({ currentId, onClose, onError }: { currentId: string; onClose: () => void; onError: (msg: string) => void }) {
  const { items, refresh } = useRecent();
  useEscape(onClose);
  return (
    <div className="scrim" onClick={onClose}>
      <div className="dialog open" role="dialog" aria-modal="true" aria-labelledby="open-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="open-title">Open</h2>
        {items && (items.length ? <RecentList items={items} onChange={refresh} currentId={currentId} /> : <p className="hint">Nothing saved in this browser yet.</p>)}
        <div className="btn-row end">
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <OpenFile onError={(m) => { onClose(); onError(m); }} />
        </div>
      </div>
    </div>
  );
}
