// The room's materials: birch, white lacquer, steel, glass. Warm, light and clean.
import * as THREE from "three";
import { canvasTexture, rng } from "../textures";

const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);

/** Birch ply: pale, fine grain along u, one board to the meter. */
function birch() {
  const t = canvasTexture(1024, 1024, (c, w, h) => {
    const r = rng(11);
    c.fillStyle = "#e3cba6"; c.fillRect(0, 0, w, h);
    for (let b = 0; b < 8; b++) { c.fillStyle = `rgba(${r() > 0.5 ? "255,236,205" : "190,140,90"},${0.05 + r() * 0.1})`; c.fillRect(0, b * h / 8, w, h / 8); }
    for (let i = 0; i < 1500; i++) {
      const y = r() * h, x = r() * w, len = 120 + r() * 700, a = (r() - 0.5) * 5;
      c.strokeStyle = r() > 0.35 ? "#b98d58" : "#f6dfba"; c.globalAlpha = 0.05 + r() * 0.12; c.lineWidth = 0.5 + r() * 1.5;
      for (const dx of [0, -w]) { c.beginPath(); c.moveTo(x + dx, y); c.bezierCurveTo(x + dx + len * 0.3, y + a, x + dx + len * 0.7, y - a, x + dx + len, y); c.stroke(); }
    }
    c.globalAlpha = 1;
  }, [1, 1]);
  t.anisotropy = 8;
  return t;
}
/** Poured floor: one warm pale gray with slow clouds in it, no joints to collect dirt. */
function poured() {
  const t = canvasTexture(1024, 1024, (c, w, h) => {
    const r = rng(5);
    c.fillStyle = "#d3cdc3"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) {
      const x = r() * w, y = r() * h, s = 50 + r() * 190, v = r() > 0.5 ? "236,230,220" : "168,160,150";
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
        if (x + dx < -s || x + dx > w + s || y + dy < -s || y + dy > h + s) continue;
        const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, s);
        g.addColorStop(0, `rgba(${v},.09)`); g.addColorStop(1, `rgba(${v},0)`);
        c.fillStyle = g; c.fillRect(x + dx - s, y + dy - s, s * 2, s * 2);
      }
    }
    for (let i = 0; i < 5200; i++) { c.fillStyle = `rgba(${r() > 0.5 ? "255,252,245" : "120,112,104"},${r() * 0.16})`; c.fillRect(r() * w, r() * h, 1 + r(), 1 + r()); }
  }, [0.3, 0.3]);
  t.anisotropy = 8;
  return t;
}
/** Brushed steel: streaks in the roughness, so reflections smear along them. */
function brushed() {
  const t = canvasTexture(256, 256, (c, w, h) => {
    const r = rng(8);
    c.fillStyle = "#808080"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const v = r() > 0.5 ? 170 : 70; c.fillStyle = `rgba(${v},${v},${v},.16)`; c.fillRect(0, r() * h, w, 0.6 + r()); }
  }, [2, 2]);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Sheet glass: what is under it shows through, and what it reflects is added on top, more so at a low angle. */
function sheetGlass() {
  const m = std({ color: "#e4f3ec", roughness: 0.06, transparent: true, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", `
      float shine = clamp( max( totalSpecular.r, max( totalSpecular.g, totalSpecular.b ) ), 0.0, 1.0 );
      diffuseColor.a = clamp( 0.05 + shine, 0.0, 1.0 );
      outgoingLight = ( totalSpecular + totalDiffuse * 0.05 ) / diffuseColor.a;
      #include <opaque_fragment>`);
  };
  return m;
}

export type Mats = ReturnType<typeof materials>;
export function materials() {
  return {
    birch: std({ map: birch(), roughness: 0.55 }),
    white: std({ color: "#f6f5f2", roughness: 0.42 }),
    inside: std({ color: "#d9d5cd", roughness: 0.8 }), // the inside of a cabinet
    plinth: std({ color: "#2b2c2e", roughness: 0.7 }),
    steel: std({ color: "#dcdcda", roughness: 0.6, roughnessMap: brushed(), metalness: 0.95 }),
    chrome: std({ color: "#e3e6e8", roughness: 0.14, metalness: 1 }),
    wall: std({ color: "#f4f3f0", roughness: 0.95 }),
    darkWall: std({ color: "#6a6460", roughness: 0.95 }),
    ceiling: std({ color: "#f5f4f1", roughness: 1 }),
    floor: std({ map: poured(), roughness: 0.38 }),
    paintedSteel: std({ color: "#f2f0eb", roughness: 0.35, metalness: 0.1 }),
    black: std({ color: "#202124", roughness: 0.6 }),
    rubber: std({ color: "#1b1c1e", roughness: 0.85 }),
    glass: sheetGlass(),
    glassEdge: std({ color: "#4f9c86", roughness: 0.2, transparent: true, opacity: 0.75 }),
    amber: std({ color: "#6b3410", roughness: 0.12 }),
    orange: std({ color: "#f07c12", roughness: 0.18, emissive: "#a04000", emissiveIntensity: 0.15 }),
    clear: std({ color: "#f4f8f8", roughness: 0.08, transparent: true, opacity: 0.1 }),
    paper: std({ color: "#faf8f2", roughness: 0.95 }),
    towel: std({ color: "#f4f2ed", roughness: 1 }),
    grayTowel: std({ color: "#8d8f90", roughness: 1 }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff6ea").multiplyScalar(3) }),
    red: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff2b16").multiplyScalar(1.7) }),
  };
}
