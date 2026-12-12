import type { FromWorker } from "./worker";
import { loadImage } from "../film/processing";

export type CutoutStep = { phase: "download"; progress: number } | { phase: "find" };

let worker: Worker | null = null;
let queue: Promise<unknown> = Promise.resolve();

/** Finds the subject of a photo: white where it is, black elsewhere. One photo at a time. */
export function findSubject(src: string, onStep: (s: CutoutStep) => void): Promise<Blob> {
  const run = async () => {
    const photo = await createImageBitmap(await loadImage(src));
    worker ??= new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const w = worker;
    return new Promise<Blob>((ok, no) => {
      w.onmessage = ({ data: m }: MessageEvent<FromWorker>) => {
        if (m.type === "download") onStep({ phase: "download", progress: m.progress });
        if (m.type === "find") onStep({ phase: "find" });
        if (m.type === "done") {
          console.info(`Cutout: ${m.ms} ms`);
          ok(m.mask);
        }
        if (m.type === "failed") no(new Error(m.message));
      };
      w.onerror = () => {
        w.terminate();
        worker = null;
        no(new Error("Couldn't start the cutout in this browser. Try the latest Chrome, Edge or Safari."));
      };
      w.postMessage(photo, [photo]);
    });
  };
  const next = queue.then(run, run);
  queue = next.catch(() => {});
  return next;
}
