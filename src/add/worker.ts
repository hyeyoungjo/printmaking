// Decodes a HEIC photo away from the page, so the page doesn't freeze. Loaded only when one is added.
import createLibheif from "libheif-js/libheif-wasm/libheif-bundle.mjs";

self.onmessage = async ({ data: bytes }: MessageEvent<ArrayBuffer>) => {
  try {
    const heif = createLibheif();
    const [image] = new heif.HeifDecoder().decode(new Uint8Array(bytes)); // the first is the photo itself
    if (!image) throw new Error("No picture inside");
    const width = image.get_width(), height = image.get_height();
    const out = { data: new Uint8ClampedArray(width * height * 4), width, height };
    await new Promise<void>((ok, no) => image.display(out, (d: unknown) => (d ? ok() : no(new Error("Couldn't decode")))));
    self.postMessage({ pixels: out.data, width, height }, { transfer: [out.data.buffer] });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
