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
/** A worktop of birch ply under glass that has seen years of work: ink that got under the glass, rings from tins,
 *  cuts, tape that left its glue. */
function bench() {
  const t = birch(), c = (t.image as HTMLCanvasElement).getContext("2d")!, w = 1024, h = 1024, r = rng(23);
  c.fillStyle = "rgba(142,100,56,.42)"; c.fillRect(0, 0, w, h); // darkened with age
  for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h, s2 = 30 + r() * 170; const g = c.createRadialGradient(x, y, 0, x, y, s2); g.addColorStop(0, `rgba(${r() > 0.4 ? "96,70,44" : "232,208,172"},${0.1 + r() * 0.18})`); g.addColorStop(1, "rgba(96,70,44,0)"); c.fillStyle = g; c.fillRect(x - s2, y - s2, s2 * 2, s2 * 2); } // grime worked into the grain, and patches rubbed pale
  for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(70,50,32,${r() * 0.22})`; c.fillRect(r() * w, r() * h, 1 + r() * 1.5, 1 + r() * 1.5); } // dirt in the pores
  for (let i = 0; i < 110; i++) { // ink that dried where it fell: small, dark, round, with its spatter
    const x = r() * w, y = r() * h, col = ["30,52,104", "28,28,30", "24,74,92", "120,44,38", "40,88,62", "30,52,104", "28,28,30"][Math.floor(r() * 7)], big = 1.2 + r() * r() * 7;
    c.fillStyle = `rgba(${col},${0.4 + r() * 0.4})`; c.beginPath(); c.ellipse(x, y, big * (1 + r() * 0.5), big, r() * 3, 0, 7); c.fill();
    for (let j = 0; j < 3; j++) { c.beginPath(); c.arc(x + (r() - 0.5) * big * 8, y + (r() - 0.5) * big * 8, 0.5 + r() * 1.2, 0, 7); c.fill(); }
  }
  for (let i = 0; i < 14; i++) { c.strokeStyle = `rgba(70,56,44,${0.12 + r() * 0.2})`; c.lineWidth = 2 + r() * 3; c.beginPath(); c.arc(r() * w, r() * h, 22 + r() * 16, r() * 6, r() * 6 + 3.5 + r() * 2.7); c.stroke(); } // rings from tins and jars
  for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, a = r() * 3.14, len = 10 + r() * 120; c.strokeStyle = `rgba(${r() > 0.4 ? "74,58,42" : "250,236,214"},${0.1 + r() * 0.2})`; c.lineWidth = 0.5 + r() * 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke(); } // cuts
  t.needsUpdate = true;
  return t;
}
/** A floor of sealed concrete that has been worked on for years: clouded, scuffed where people stand and turn,
 *  hairline cracks, and here and there a drop of ink that was never got up. */
function concrete() {
  const paint = (rough: boolean) => canvasTexture(2048, 2048, (c, w, h) => {
    const r = rng(5);
    c.fillStyle = rough ? "#6a6a6a" : "#8e877c"; c.fillRect(0, 0, w, h);
    const cloud = (n: number, lo: number, hi: number, cols: string[], a: number) => { for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, s2 = lo + r() * (hi - lo), v = cols[Math.floor(r() * cols.length)]; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { if (x + dx < -s2 || x + dx > w + s2 || y + dy < -s2 || y + dy > h + s2) continue; const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, s2); g.addColorStop(0, `rgba(${v},${a})`); g.addColorStop(1, `rgba(${v},0)`); c.fillStyle = g; c.fillRect(x + dx - s2, y + dy - s2, s2 * 2, s2 * 2); } } };
    if (rough) { cloud(260, 60, 380, ["150,150,150", "70,70,70"], 0.22); cloud(90, 20, 90, ["190,190,190"], 0.3); } // worn dull in patches, still glossy in others
    else { cloud(420, 80, 460, ["172,164,150", "96,90,82", "140,128,112"], 0.13); cloud(300, 16, 70, ["70,66,60", "196,188,174"], 0.1); }
    for (let i = 0; i < 26000; i++) { const v = r() > 0.5 ? (rough ? 200 : 214) : (rough ? 50 : 62); c.fillStyle = `rgba(${v},${v - 4},${v - 10},${r() * 0.16})`; c.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6); }
    c.lineCap = "round";
    for (let i = 0; i < 9; i++) { // hairline cracks, wandering
      let x = r() * w, y = r() * h, a = r() * 6.28; c.strokeStyle = rough ? "rgba(210,210,210,.5)" : "rgba(52,48,44,.5)"; c.lineWidth = 0.8 + r(); c.beginPath(); c.moveTo(x, y);
      for (let j = 0; j < 60; j++) { a += (r() - 0.5) * 0.7; x += Math.cos(a) * 14; y += Math.sin(a) * 14; c.lineTo(x, y); }
      c.stroke();
    }
    for (let i = 0; i < 170; i++) { // scuffs from stools and shoes
      const x = r() * w, y = r() * h, a = r() * 3.14, len = 14 + r() * 70; c.strokeStyle = rough ? `rgba(215,215,215,${0.15 + r() * 0.25})` : `rgba(${r() > 0.5 ? "60,56,52" : "200,192,180"},${0.1 + r() * 0.16})`; c.lineWidth = 1 + r() * 3;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke();
    }
    if (!rough) for (let i = 0; i < 34; i++) { // ink that dripped and dried
      const x = r() * w, y = r() * h, col = ["28,63,148", "23,24,26", "217,43,43", "44,138,75", "107,63,160", "245,197,24"][Math.floor(r() * 6)], big = 3 + r() * 9;
      c.fillStyle = `rgba(${col},${0.5 + r() * 0.35})`; c.beginPath(); c.arc(x, y, big, 0, 7); c.fill();
      for (let j = 0; j < 5; j++) { c.beginPath(); c.arc(x + (r() - 0.5) * big * 6, y + (r() - 0.5) * big * 6, 0.6 + r() * big * 0.3, 0, 7); c.fill(); }
    }
  }, [0.22, 0.22]);
  const map = paint(false), roughnessMap = paint(true);
  roughnessMap.colorSpace = THREE.NoColorSpace; map.anisotropy = roughnessMap.anisotropy = 8;
  return { map, roughnessMap };
}
/** Painted cabinet fronts that hands, trolleys and ink have been at: darker round the edges and low down, smudged by the
 *  handles, a run of ink here and there. Every panel gets the whole picture, so every panel is worn at its own edges. */
function wornPaint(seed: number, base: string, wear: number) {
  return canvasTexture(512, 512, (c, w, h) => {
    const r = rng(seed);
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    const edge = c.createLinearGradient(0, 0, 0, h); edge.addColorStop(0, `rgba(120,108,92,${0.1 * wear})`); edge.addColorStop(0.12, "rgba(120,108,92,0)"); edge.addColorStop(0.8, "rgba(120,108,92,0)"); edge.addColorStop(1, `rgba(96,86,74,${0.3 * wear})`);
    c.fillStyle = edge; c.fillRect(0, 0, w, h);
    for (const [x0, x1] of [[0, 0.07], [1, 0.93]]) { const g = c.createLinearGradient(x0 * w, 0, x1 * w, 0); g.addColorStop(0, `rgba(110,100,86,${0.18 * wear})`); g.addColorStop(1, "rgba(110,100,86,0)"); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    for (let i = 0; i < 70; i++) { const x = r() * w, y = r() * h, s2 = 20 + r() * 90; const g = c.createRadialGradient(x, y, 0, x, y, s2); g.addColorStop(0, `rgba(${r() > 0.3 ? "128,116,98" : "255,255,255"},${0.07 * wear})`); g.addColorStop(1, "rgba(128,116,98,0)"); c.fillStyle = g; c.fillRect(x - s2, y - s2, s2 * 2, s2 * 2); }
    for (let i = 0; i < 60 * wear; i++) { const x = r() * w, y = r() * h, a = r() * 3.14, len = 6 + r() * 40; c.strokeStyle = `rgba(70,64,56,${0.08 + r() * 0.14})`; c.lineWidth = 0.6 + r(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke(); }
    for (let i = 0; i < 5 * wear; i++) { const x = r() * w, y = r() * h * 0.7, col = ["28,63,148", "23,24,26", "217,43,43", "44,138,75"][Math.floor(r() * 4)], len = 20 + r() * 90; const g = c.createLinearGradient(0, y, 0, y + len); g.addColorStop(0, `rgba(${col},.5)`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x, y, 1.5 + r() * 2.5, len); c.beginPath(); c.arc(x + 1.5, y, 2 + r() * 3, 0, 7); c.fill(); } // a run of ink
    for (let i = 0; i < 7000; i++) { c.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "90,80,70"},${r() * 0.06})`; c.fillRect(r() * w, r() * h, 1.4, 1.4); }
  });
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
    bench: std({ map: bench(), roughness: 0.5 }),
    white: std({ map: wornPaint(3, "#efece5", 1), roughness: 0.46 }),
    inside: std({ color: "#d9d5cd", roughness: 0.8 }), // the inside of a cabinet
    plinth: std({ color: "#2b2c2e", roughness: 0.7 }),
    steel: std({ color: "#dcdcda", roughness: 0.6, roughnessMap: brushed(), metalness: 0.95 }),
    chrome: std({ color: "#e3e6e8", roughness: 0.14, metalness: 1 }),
    wall: std({ map: wornPaint(9, "#efede8", 0.45), roughness: 0.95 }),
    darkWall: std({ color: "#6a6460", roughness: 0.95 }),
    ceiling: std({ color: "#f5f4f1", roughness: 1 }),
    floor: std({ ...concrete(), roughness: 0.62, metalness: 0 }),
    paintedSteel: std({ map: wornPaint(14, "#ece9e2", 0.8), roughness: 0.38, metalness: 0.1 }),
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
