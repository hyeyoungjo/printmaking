// Every surface in the studio is painted here, in code: nothing to download.
import * as THREE from "three";

export function rng(seed: number) {
  let s = seed * 7919 + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, repeat?: [number, number]) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  draw(el.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

function speckle(c: CanvasRenderingContext2D, w: number, h: number, n: number, r: () => number, color: (a: number) => string, size = 1.6) {
  for (let i = 0; i < n; i++) {
    c.fillStyle = color(r());
    c.beginPath();
    c.arc(r() * w, r() * h, r() * size + 0.3, 0, 7);
    c.fill();
  }
}

/** Planks along x: long soft streaks and a few darker lines of grain. */
export const wood = (base: string, dark: string, seed = 1, repeat?: [number, number]) => canvasTexture(512, 512, (c, w, h) => {
  const r = rng(seed);
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const y = r() * h, len = 80 + r() * 380, x = r() * w - 60;
    c.strokeStyle = dark;
    c.globalAlpha = 0.04 + r() * 0.1;
    c.lineWidth = 0.6 + r() * 2.2;
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 7, x + len * 0.7, y + (r() - 0.5) * 7, x + len, y + (r() - 0.5) * 4);
    c.stroke();
  }
  c.globalAlpha = 0.5;
  c.strokeStyle = dark;
  c.lineWidth = 1.5;
  for (let y = 0; y <= h; y += h / 4) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  c.globalAlpha = 1;
}, repeat);

/** Painted plaster: almost flat, with slow cloudy patches so a wall is not one color. */
export const plaster = (base: string, seed = 2, repeat?: [number, number]) => canvasTexture(256, 256, (c, w, h) => {
  const r = rng(seed);
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {
    const x = r() * w, y = r() * h, s = 30 + r() * 70, g = c.createRadialGradient(x, y, 0, x, y, s);
    const v = r() > 0.5 ? "255,255,255" : "0,0,0";
    g.addColorStop(0, `rgba(${v},${0.025 + r() * 0.03})`);
    g.addColorStop(1, `rgba(${v},0)`);
    c.fillStyle = g;
    c.fillRect(x - s, y - s, s * 2, s * 2);
  }
}, repeat);

/** A studio floor: sealed concrete that years of ink and blue have dripped on. */
export const floor = (repeat?: [number, number]) => canvasTexture(1024, 1024, (c, w, h) => {
  const r = rng(11);
  c.fillStyle = "#8f8d86";
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    const x = r() * w, y = r() * h, s = 60 + r() * 160, g = c.createRadialGradient(x, y, 0, x, y, s);
    const v = r() > 0.5 ? "255,250,240" : "20,20,25";
    g.addColorStop(0, `rgba(${v},${0.03 + r() * 0.05})`);
    g.addColorStop(1, `rgba(${v},0)`);
    c.fillStyle = g;
    c.fillRect(x - s, y - s, s * 2, s * 2);
  }
  speckle(c, w, h, 5000, r, (a) => `rgba(${a > 0.5 ? "250,250,245" : "30,30,30"},${0.05 + a * 0.08})`, 1.2);
  const inks = ["#123e6b", "#123e6b", "#1f8a4c", "#d8432b", "#f2b51d", "#1a1a1a", "#e8628f", "#2459b8"];
  for (let i = 0; i < 46; i++) {
    const x = r() * w, y = r() * h, col = inks[Math.floor(r() * inks.length)];
    c.fillStyle = col;
    c.globalAlpha = 0.35 + r() * 0.5;
    const n = 1 + Math.floor(r() * 7), s = 2 + r() * 9;
    for (let k = 0; k < n; k++) {
      const a = r() * 7, d = k ? s * (1 + r() * 5) : 0;
      c.beginPath();
      c.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, (k ? s * 0.35 : s) * (0.6 + r() * 0.6), (k ? s * 0.3 : s) * (0.6 + r() * 0.6), a, 0, 7);
      c.fill();
    }
  }
  c.globalAlpha = 1;
}, repeat);

/** Woven cloth, for the apron and rags. */
export const cloth = (base: string, seed = 5, repeat?: [number, number]) => canvasTexture(128, 128, (c, w, h) => {
  const r = rng(seed);
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    c.fillStyle = `rgba(${(x / 2 + y / 2) % 2 ? "255,255,255" : "0,0,0"},${0.05 + r() * 0.07})`;
    c.fillRect(x, y, 2, 2);
  }
}, repeat);

/** White with small text or a mark on it: bottle labels, the clock face, signs. */
export const label = (w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) => canvasTexture(w, h, draw);

export const FONT = '"Shantell Sans Variable", "Comic Neue", system-ui, sans-serif';

/** Paper tooth as a gray map: used as bump, so raking light finds the fibers. */
export const tooth = () => {
  const t = canvasTexture(256, 256, (c, w, h) => {
    const r = rng(21), d = c.createImageData(w, h);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = 120 + r() * 50 + (r() > 0.985 ? 60 : 0);
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = 255;
    }
    c.putImageData(d, 0, 0);
  }, [3, 3]);
  t.colorSpace = THREE.NoColorSpace;
  return t;
};
