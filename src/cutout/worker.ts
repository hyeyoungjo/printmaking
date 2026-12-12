// Finds the subject of a photo with IS-Net (MIT), inside this browser. Only the model is downloaded.
// It runs on the CPU, so it works on any computer. Sharper models (BiRefNet lite, BEN2) need 7 to 10 GB
// of memory at this size, more than a browser tab can have.
import * as ort from "onnxruntime-web/wasm";

const SIDE = 1024;
const REV = "440dea96dd4a3b06bbbf5abec3e26569dd7ec49f"; // pinned, so the model can't change underneath us
const MODEL = `https://huggingface.co/imgly/isnet-general-onnx/resolve/${REV}/onnx/model_fp16.onnx`;
const CACHE = "printmaking-model";

export type FromWorker =
  | { type: "download"; progress: number }
  | { type: "find" }
  | { type: "done"; mask: Blob; ms: number }
  | { type: "failed"; message: string };
const say = (m: FromWorker) => postMessage(m);

async function modelBytes(): Promise<ArrayBuffer> {
  const cache = await caches.open(CACHE).catch(() => null); // not available in some private windows
  const kept = await cache?.match(MODEL);
  if (kept) return kept.arrayBuffer();

  const res = await fetch(MODEL);
  if (!res.ok || !res.body) throw new Error("Couldn't download the cutout model. Check your connection and try again.");
  const total = Number(res.headers.get("content-length")) || 88_152_708;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let got = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    say({ type: "download", progress: Math.min(1, (got += value.length) / total) });
  }
  const blob = new Blob(parts);
  await cache?.put(MODEL, new Response(blob)).catch(() => {}); // full disk: just download again next time
  return blob.arrayBuffer();
}

let loading: Promise<ort.InferenceSession> | null = null;
function load() {
  loading ??= modelBytes().then((bytes) => {
    say({ type: "find" });
    ort.env.logLevel = "error";
    return ort.InferenceSession.create(bytes, { executionProviders: ["wasm"], logSeverityLevel: 3 });
  });
  loading.catch(() => (loading = null));
  return loading;
}

function toTensor(photo: ImageBitmap) {
  const ctx = new OffscreenCanvas(SIDE, SIDE).getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, 0, 0, SIDE, SIDE);
  const { data } = ctx.getImageData(0, 0, SIDE, SIDE);
  const n = SIDE * SIDE, x = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) x[c * n + i] = (data[i * 4 + c] - 128) / 256;
  }
  return new ort.Tensor("float32", x, [1, 3, SIDE, SIDE]);
}

async function toMask(subject: Float32Array) {
  const img = new ImageData(SIDE, SIDE);
  for (let i = 0; i < subject.length; i++) {
    const v = subject[i] * 255; // 0..1 from the model
    img.data.set([v, v, v, 255], i * 4);
  }
  const c = new OffscreenCanvas(SIDE, SIDE);
  c.getContext("2d")!.putImageData(img, 0, 0);
  return c.convertToBlob({ type: "image/png" });
}

onmessage = async (e: MessageEvent<ImageBitmap>) => {
  try {
    const session = await load();
    say({ type: "find" });
    const t = performance.now();
    const out = await session.run({ [session.inputNames[0]]: toTensor(e.data) });
    const subject = (await out[session.outputNames[0]].getData()) as Float32Array;
    say({ type: "done", mask: await toMask(subject), ms: Math.round(performance.now() - t) });
  } catch (err) {
    console.error("Cutout failed", err);
    say({ type: "failed", message: err instanceof Error && err.message.startsWith("Couldn't") ? err.message : "Couldn't cut out this photo. Try again, or close other tabs to free memory." });
  }
};
