declare module "libheif-js/libheif-wasm/libheif-bundle.mjs" {
  interface HeifImage {
    get_width(): number;
    get_height(): number;
    display<T extends { data: Uint8ClampedArray }>(into: T, done: (result: T | null) => void): void;
  }
  export default function createLibheif(): { HeifDecoder: new () => { decode(bytes: Uint8Array): HeifImage[] } };
}
