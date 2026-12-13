// The traces of work that make a room a studio and not a showroom, kept tidy: tools on a rail, test strips taped up,
// notes on the board, brushes in a cup, a rag over the edge of the sink, sockets where a lamp or a fan plugs in.
import * as THREE from "three";
import type { Kit } from "./kit";
import type { Mats } from "./materials";

interface Where { add: <O extends THREE.Object3D>(o: O) => O; wx: (x: number) => number; wz: (y: number) => number; X1: number; Z0: number; board: { z: number; w: number } }
const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => { const el = document.createElement("canvas"); el.width = w; el.height = h; draw(el.getContext("2d")!); const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);

export function livedIn(k: Kit, m: Mats, at: Where) {
  const { add, wx, wz, X1, Z0 } = at, tape = std({ color: "#e9dcae", roughness: 0.8 }), ferrule = std({ color: "#b9bcc0", roughness: 0.3, metalness: 0.9 }), bristle = std({ color: "#3a2f28", roughness: 0.9 });

  /* a rail of tools over the sink: three rollers of different widths, a palette knife, a baren */
  k.place(wx(3.75), Z0, 0, () => {
    k.box(1.5, 0.055, 0.018, m.birch, 0, 1.52, 0.011, { r: 0.004 });
    const peg = (x: number) => k.cyl(0.005, 0.045, m.chrome, x, 1.52, 0.04, { rx: Math.PI / 2, seg: 10 });
    [-0.58, -0.36, -0.1].forEach((x, i) => { // rollers hang by the hole in the handle, roller down
      const wide = [0.06, 0.1, 0.15][i], y = 1.52;
      peg(x);
      k.cyl(0.013, 0.11, m.birch, x, y - 0.06, 0.035, { seg: 14 });
      k.box(0.008, 0.07, 0.005, m.chrome, x, y - 0.15, 0.035);
      k.box(wide + 0.02, 0.006, 0.005, m.chrome, x, y - 0.185, 0.035);
      for (const s of [-1, 1]) k.box(0.004, 0.04, 0.005, m.chrome, x + s * (wide / 2 + 0.008), y - 0.205, 0.035);
      k.cyl(0.02, wide, m.rubber, x, y - 0.222, 0.035, { rz: Math.PI / 2, seg: 20 });
    });
    peg(0.14); k.cyl(0.009, 0.1, m.birch, 0.14, 1.46, 0.03, { seg: 12 }); k.box(0.02, 0.1, 0.0015, m.chrome, 0.14, 1.36, 0.03); // the knife
    peg(0.36); k.cyl(0.055, 0.012, m.birch, 0.36, 1.45, 0.028, { rx: Math.PI / 2, seg: 28 }); k.cyl(0.012, 0.03, m.birch, 0.36, 1.45, 0.045, { rx: Math.PI / 2, seg: 12 }); // the baren
    peg(0.6); k.box(0.012, 0.17, 0.004, m.chrome, 0.6, 1.42, 0.03); k.box(0.03, 0.006, 0.005, m.chrome, 0.6, 1.335, 0.03); // a steel rule
  });

  /* sockets above the counters */
  for (const x of [1.2, 5.2, 8.6]) k.place(wx(x), Z0, 0, () => { k.box(0.075, 0.118, 0.008, m.white, 0, 1.13, 0.004, { r: 0.004 }); for (const y of [1.108, 1.152]) k.box(0.03, 0.03, 0.002, m.paintedSteel, 0, y, 0.0085, { r: 0.003 }); });

  /* brushes in a cup, a roll of tape, a stack of blotters, on the corner counter */
  k.place(wx(0.36), wz(0.42), 0, () => {
    const Y = 0.906;
    k.cyl(0.04, 0.105, m.steel, 0, Y + 0.0525, 0, { seg: 24 });
    [[0.012, 0.01, 0.16, 0.12], [-0.015, 0.006, -0.1, 0.2], [0.004, -0.016, 0.22, -0.1], [-0.008, -0.01, -0.2, -0.16], [0.018, -0.004, 0.08, 0.26]].forEach(([x, z, rz, rx], i) => {
      const len = 0.2 + i * 0.012, top = Y + 0.03 + len;
      k.cyl(0.0042, len, m.birch, x + Math.sin(rz) * len / 2, Y + 0.03 + len / 2, z - Math.sin(rx) * len / 2, { rz: -rz, rx: -rx, seg: 8 });
      k.cyl(0.0052, 0.022, ferrule, x + Math.sin(rz) * len, top - 0.004, z - Math.sin(rx) * len, { rz: -rz, rx: -rx, seg: 8 });
      k.cyl(0.0058, 0.026, bristle, x + Math.sin(rz) * (len + 0.022), top + 0.018, z - Math.sin(rx) * (len + 0.022), { rz: -rz, rx: -rx, seg: 8, top: 0.002 });
    });
    k.geo(new THREE.TorusGeometry(0.043, 0.014, 10, 32).rotateX(Math.PI / 2).scale(1, 1.25, 1), tape, 0.13, Y + 0.018, 0.06);
    k.geo(new THREE.TorusGeometry(0.03, 0.009, 8, 28).rotateX(Math.PI / 2).scale(1, 1.4, 1), std({ color: "#2f6fb5", roughness: 0.7 }), 0.15, Y + 0.049, 0.07);
  });

  /* test strips and a sheet of roller swatches, taped up beside the tools: this is how a time or a colour gets settled */
  const sheet = (tex: THREE.Texture, w: number, h: number, x: number, y: number, tilt: number) => {
    const p = add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, roughness: 0.95 })));
    p.position.set(wx(x), y, Z0 + 0.004); p.rotation.z = tilt; p.receiveShadow = true;
    for (const [sx, sy] of [[-1, 1], [1, 1]]) { const t = add(new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.016), tape)); t.position.set(wx(x) + sx * (w / 2 - 0.012) * Math.cos(tilt) - sy * (h / 2) * Math.sin(tilt), y + sy * (h / 2) * Math.cos(tilt) + sx * (w / 2 - 0.012) * Math.sin(tilt), Z0 + 0.0052); t.rotation.z = tilt + sx * -0.5; }
  };
  sheet(canvas(300, 400, (c) => { // a cyanotype exposure test: the same negative, longer and longer under the lamp
    c.fillStyle = "#f3efe4"; c.fillRect(0, 0, 300, 400);
    ["#cfdcea", "#9fb9d6", "#5f88b8", "#2e5c95", "#173f77"].forEach((col, i) => { c.fillStyle = col; c.fillRect(30 + i * 48, 40, 48, 300); c.fillStyle = "#f3efe4"; c.beginPath(); c.ellipse(54 + i * 48, 190, 14, 46, 0.3, 0, 7); c.fill(); });
    c.fillStyle = "#555"; c.font = "22px 'Shantell Sans Variable', cursive"; [2, 4, 6, 8, 10].forEach((n, i) => c.fillText(String(n), 46 + i * 48, 372)); c.fillText("min", 250, 395);
  }), 0.2, 0.27, 2.72, 1.5, 0.03);
  sheet(canvas(300, 400, (c) => { // roller swatches: a colour, and what it does thinned out
    c.fillStyle = "#f4f1e8"; c.fillRect(0, 0, 300, 400);
    [["#1c3f94", 40], ["#2c8a4b", 150], ["#d92b2b", 260]].forEach(([col, y]) => { const g = c.createLinearGradient(30, 0, 270, 0); g.addColorStop(0, col as string); g.addColorStop(1, "rgba(244,241,232,0.2)"); c.fillStyle = g; c.fillRect(30, y as number, 240, 78); });
  }), 0.19, 0.25, 4.72, 1.46, -0.04);

  /* the board: this week's list, in marker */
  const notes = add(new THREE.Mesh(new THREE.PlaneGeometry(at.board.w - 0.2, 1.0), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.6, map: canvas(1400, 700, (c) => {
    c.clearRect(0, 0, 1400, 700);
    c.fillStyle = "#1f3f77"; c.font = "44px 'Shantell Sans Variable', cursive";
    c.fillText("this week", 60, 80); c.fillRect(60, 96, 210, 4);
    ["edition of 12, blue", "proof the two-colour screen", "clean the press blankets", "order paper"].forEach((t, i) => { c.strokeStyle = "#1f3f77"; c.lineWidth = 4; c.strokeRect(64, 140 + i * 74, 34, 34); c.fillText(t, 120, 172 + i * 74); if (i === 0) { c.beginPath(); c.moveTo(68, 158); c.lineTo(80, 172); c.lineTo(104, 136); c.stroke(); } });
    c.fillStyle = "#a33a2a"; c.fillText("exposure 8 min", 1020, 600); c.fillText("ink: less is more", 1000, 660);
  }) })));
  notes.position.set(X1 - 0.03, 1.62, at.board.z); notes.rotation.y = -Math.PI / 2;

  /* a rag over the edge of the sink */
  const cloth = new THREE.PlaneGeometry(0.26, 0.36, 10, 12), pos = cloth.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, 0.012 * Math.sin(x * 26 + y * 6) * (0.4 + (0.18 - y) * 1.6) + (y > 0.14 ? (y - 0.14) * -1.2 : 0)); }
  cloth.computeVertexNormals();
  const rag = add(new THREE.Mesh(cloth, std({ side: THREE.DoubleSide, roughness: 1, map: canvas(256, 256, (c) => { c.fillStyle = "#dfe3e6"; c.fillRect(0, 0, 256, 256); for (const [x, y, r, col] of [[80, 150, 46, "rgba(28,63,148,.5)"], [170, 190, 34, "rgba(44,138,75,.4)"], [150, 90, 26, "rgba(217,43,43,.28)"]] as const) { const g = c.createRadialGradient(x, y, 2, x, y, r); g.addColorStop(0, col); g.addColorStop(1, "rgba(223,227,230,0)"); c.fillStyle = g; c.fillRect(0, 0, 256, 256); } c.strokeStyle = "rgba(0,0,0,.05)"; for (let i = 0; i < 256; i += 4) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.moveTo(0, i); c.lineTo(256, i); c.stroke(); } }) })));
  rag.position.set(wx(4.55), 0.745, wz(0.75) + 0.008); rag.castShadow = true;
}
