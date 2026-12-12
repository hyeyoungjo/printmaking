import { Suspense, lazy, useEffect, useState } from "react";
import FilmEditor from "./film/FilmEditor";
import { loadProject, type Project } from "./projects/store";

const Studio = lazy(() => import("./studio/Studio")); // its own download: the editor never pays for it

// Tiny hash router: GitHub Pages serves one static file, so routes live in the hash.
// Every navigation gets its own number, so "New" starts a fresh editor even from the same route.
function useRoute() {
  const [route, setRoute] = useState(() => ({ path: location.hash.slice(1) || "/", n: 0 }));
  useEffect(() => {
    const on = () => setRoute((r) => ({ path: location.hash.slice(1) || "/", n: r.n + 1 }));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

function SavedFilm({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null | "loading" | "failed">("loading");
  useEffect(() => {
    let alive = true;
    loadProject(id).then((p) => alive && setProject(p), () => alive && setProject("failed"));
    return () => {
      alive = false;
    };
  }, [id]);
  if (project === "loading") return null;
  if (project === null || project === "failed") {
    return (
      <div className="page">
        <h1 className="missing">This project isn't in this browser</h1>
        <p>It may have been deleted, or saved in another browser. If you have its file, use Open.</p>
        <a className="btn primary" href="#/film">Start a new one</a>
      </div>
    );
  }
  return <FilmEditor project={project} />;
}

export default function App() {
  const { path, n } = useRoute();
  const studio = path.match(/^\/studio(?:\/([\w-]+))?$/);
  if (studio) return <Suspense fallback={null}><Studio key={n} projectId={studio[1]} /></Suspense>;
  const id = path.match(/^\/film\/([\w-]+)$/)?.[1];
  if (id) return <SavedFilm key={n} id={id} />;
  return <FilmEditor key={n} />;
}
