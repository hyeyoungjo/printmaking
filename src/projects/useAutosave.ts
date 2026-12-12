import { useCallback, useEffect, useRef, useState } from "react";
import { saveProject, type Project } from "./store";

type Work = Pick<Project, "name" | "settings" | "sheet">;
export type SaveState = "new" | "saving" | "saved" | "failed";

/** Saves the work shortly after each change, and at once when leaving. A blank sheet is never saved. */
export function useAutosave(id: string, work: Work, isSaved: boolean, snapshot: () => string | null) {
  const [state, setState] = useState<SaveState>(isSaved ? "saved" : "new");
  const now = useRef(work);
  const last = useRef(work);
  const exists = useRef(isSaved);
  const thumb = useRef<string | null>(null);
  now.current = work;

  const save = useCallback(async () => {
    const w = now.current;
    const same = w.name === last.current.name && w.settings === last.current.settings && w.sheet === last.current.sheet;
    if (same || (!exists.current && w.sheet.layers.length === 0)) return;
    last.current = w;
    thumb.current = snapshot() ?? thumb.current;
    try {
      await saveProject({ id, ...w, updated: Date.now(), thumb: thumb.current });
      if (!exists.current) {
        exists.current = true;
        // Reloading should come back to this project. replaceState does not remount the editor.
        if (!location.hash.startsWith("#/film/")) history.replaceState(null, "", `#/film/${id}`);
        navigator.storage?.persist?.().catch(() => {});
      }
      if (last.current === w) setState("saved");
    } catch {
      last.current = { ...w, name: `${w.name}\u0000` }; // still unsaved: try again on the next change
      setState("failed");
    }
  }, [id, snapshot]);

  useEffect(() => {
    const w = now.current, l = last.current;
    if (w.name === l.name && w.settings === l.settings && w.sheet === l.sheet) return;
    if (!exists.current && w.sheet.layers.length === 0) return;
    setState("saving");
    const t = setTimeout(save, 700);
    return () => clearTimeout(t);
  }, [work.name, work.settings, work.sheet, save]);

  useEffect(() => {
    const hide = () => { if (document.visibilityState === "hidden") save(); };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      save();
    };
  }, [save]);

  return state;
}
