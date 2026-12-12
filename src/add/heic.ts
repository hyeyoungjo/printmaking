// iPhone photos (HEIC) become JPG as they are added, so a project opens in every browser.

export const ACCEPT = "image/*,video/*,.heic,.heif";
export const isVideo = (f: File) => f.type.startsWith("video/") || /\.(mov|mp4|m4v|webm)$/i.test(f.name);
export const isHeic = (f: File) => /\.(heic|heif)$/i.test(f.name) || /^image\/hei[cf]/.test(f.type);

interface Decoded { pixels: Uint8ClampedArray<ArrayBuffer>; width: number; height: number }

function decode(bytes: ArrayBuffer): Promise<Decoded> {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  return new Promise<Decoded>((ok, no) => {
    worker.onmessage = ({ data }) => (data.error ? no(new Error(data.error)) : ok(data));
    worker.onerror = (e) => no(new Error(e.message));
    worker.postMessage(bytes);
  }).finally(() => worker.terminate());
}

/** iPhones shoot in Display P3. Read as plain sRGB, those colors would come out washed. */
function isP3(bytes: ArrayBuffer) {
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 1 << 20)).replaceAll("\0", ""); // profile names are UTF-16
  return head.includes("Display P3") || head.includes("colrnclx\x0c");
}

/** Safari can open HEIC by itself. */
async function openNatively(f: File) {
  const url = URL.createObjectURL(f), img = new Image();
  img.src = url;
  try {
    await img.decode();
    return img;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function heicToJpg(f: File): Promise<Blob> {
  const c = document.createElement("canvas"), ctx = c.getContext("2d")!;
  const img = await openNatively(f);
  if (img) {
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    ctx.drawImage(img, 0, 0);
  } else {
    const bytes = await f.arrayBuffer();
    const { pixels, width, height } = await decode(bytes);
    c.width = width;
    c.height = height;
    ctx.putImageData(new ImageData(pixels, width, height, { colorSpace: isP3(bytes) ? "display-p3" : "srgb" }), 0, 0); // converts to sRGB
  }
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Couldn't convert"))), "image/jpeg", 0.95));
}
