// The loop, the walker and the hands: everything a station needs to be stood at and used.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { sfx, startAudio } from "./audio";
import { ROOM, buildWorld, type World } from "./world";

export interface Hud {
  objective: string;
  prompt: string | null; // what a click would do now
  mode: "walk" | "work";
  station: string | null;
  hint: string | null; // how to use the station you are at
  locked: boolean; // the pointer is steering the view
  touch: boolean;
  later: string | null; // "40 minutes later"
  items: string[];
  actions: { id: string; label: string }[]; // buttons for the station you are at
  meter: { label: string; value: string } | null;
  finished: string | null; // a picture of the finished print
  progress: { cyano: number; silk: number }; // how far each process has come
  gesture: "swish" | null; // a hand showing the movement to make, until it has been made
  moved: boolean; // has walked or looked: the first instructions can go
}

/** Something that can be pointed at and used. `label` null = not now. */
export interface Hot { obj: THREE.Object3D; label: () => string | null; use: () => void; reach?: number; quiet?: boolean } // quiet: no dot, only answers when pointed at exactly

export interface Station {
  name: string;
  eye: THREE.Vector3;
  look: THREE.Vector3;
  width?: number; // how much of the table must be in view, in meters: on a narrow screen the eye moves back to fit it
  hint?: () => string | null;
  enter?: () => void;
  leave?: () => void;
  /** Pointer over the work, as a ray. Return true on "down" to keep the gesture (the click then uses nothing). */
  pointer?: (type: "down" | "move" | "up", ray: THREE.Ray, e: PointerEvent) => boolean | void;
  action?: (id: string) => void;
}

interface Tween { t: number; dur: number; step: (k: number) => void; done?: () => void }
const ease = (k: number) => k * k * (3 - 2 * k);
const RADIUS = 0.25;

export class Game {
  renderer: THREE.WebGLRenderer;
  camera = new THREE.PerspectiveCamera(64, 1, 0.04, 30);
  world: World;
  scene: THREE.Scene;
  body = new THREE.Group(); // follows the walker, turning but never tilting: the apron hangs from it
  hand = new THREE.Group(); // what is being carried, in the corner of the view
  skin = new THREE.MeshStandardMaterial({ color: "#e0b090", roughness: 0.6 });
  hud: Hud = { objective: "", prompt: null, mode: "walk", station: null, hint: null, locked: false, touch: false, later: null, items: [], actions: [], meter: null, finished: null, progress: { cyano: 0, silk: 0 }, gesture: null, moved: false };
  onHud: (h: Hud) => void = () => {};
  pos = new THREE.Vector3(-1.5, 0, 2.2);
  yaw = 0.62; // looking toward the pegs and into the room
  pitch = -0.06;
  hots: Hot[] = [];
  carryAt = new THREE.Vector3(-0.2, -0.2, -0.5); // where a carried thing is held, seen from the eyes
  /** Where to go next for a process, and a way to be there at once. Set by a room that has a map. */
  nav: { target: (process: string) => string | null; go: (id: string) => void } | null = null;
  /** Handles that are in the hand now: where a hand would hold each tool. */
  grips: { obj: THREE.Object3D | (() => THREE.Object3D | null); on: () => boolean; at: [number, number, number]; dir: [number, number, number]; turn?: number; hold?: "fist" | "light" | "flat"; left?: boolean }[] = [];
  ticks: ((dt: number) => boolean | void)[] = []; // return true while something is still changing
  station: Station | null = null;
  private stations = new Map<THREE.Object3D, Station>();
  private tweens: Tween[] = [];
  private keys = new Set<string>();
  private awakeUntil = 0;
  private raf = 0;
  private last = 0;
  private ray = new THREE.Raycaster();
  private aim: Hot | null = null;
  bob = 0; // how far into a step
  stride = 0; // meters per second
  heading = { forward: 0, side: 0 }; // where the feet go, seen from the body
  eye = 1.6; // height of the eyes
  pace = 1.9; // walking speed
  private stepAt = 0;
  private stick = { id: -1, x: 0, y: 0, ox: 0, oy: 0 };
  private drag = { id: -1, x: 0, y: 0, moved: 0, kept: false };
  private noLock = !matchMedia("(pointer: fine)").matches;
  private ratio = Math.min(1.5, devicePixelRatio);
  private slow = 0;
  private fast = 0;
  private disposed = false;
  private observer: ResizeObserver;
  stats = { ms: 0, frames: 0 };

  private canvas: HTMLCanvasElement;
  constructor(canvas: HTMLCanvasElement, build: (r: THREE.WebGLRenderer) => World = buildWorld) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // drawn once, and again only when something that casts one moves
    this.world = build(this.renderer);
    // Something for steel, glass and water to reflect: a plain lit room, made once.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.world.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.world.scene.environmentIntensity = 0.45;
    pmrem.dispose();
    this.scene = this.world.scene;
    this.scene.userData.wake = () => this.wake();
    this.scene.add(this.camera, this.body);
    this.camera.add(this.hand);
    // What shows of your own hands: a thumb over the edge of whatever you carry, and the heel of the palm under it.
    for (const side of [-1, 1]) {
      const g = new THREE.Group(), thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.045, 4, 10), this.skin), palm = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), this.skin);
      thumb.position.set(0, 0.012, 0.012); // on top of the sheet
      thumb.rotation.z = side * 0.55;
      palm.scale.set(0.9, 1.0, 0.3); // under it, showing only past the near edge
      palm.position.set(-side * 0.016, -0.045, -0.014);
      g.add(thumb, palm);
      if (side < 0) { g.position.set(-0.165, -0.232, -0.408); g.rotation.x = -1.05; } else { g.position.set(0.235, -0.318, -0.497); g.rotation.set(-1.1, -0.3, 0.1); }
      g.visible = false;
      g.userData.hand = side;
      this.hand.add(g);
    }
    this.camera.rotation.order = "YXZ";
    this.hud.touch = this.noLock;
    this.world.relight();

    this.marks.className = "st-marks";
    canvas.parentElement!.appendChild(this.marks);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas.parentElement!);
    this.resize();
    const on = <K extends keyof DocumentEventMap>(el: HTMLElement | Document, k: K, f: (e: DocumentEventMap[K]) => void, o?: AddEventListenerOptions) => {
      el.addEventListener(k, f as EventListener, o);
      this.off.push(() => el.removeEventListener(k, f as EventListener, o));
    };
    on(document, "keydown", (e) => this.key(e, true));
    on(document, "keyup", (e) => this.key(e, false));
    on(window as unknown as Document, "blur", () => this.keys.clear()); // a key held while switching away would walk forever
    on(document, "pointerlockchange", () => this.setHud({ locked: document.pointerLockElement === canvas }));
    on(document, "pointerlockerror", () => { this.noLock = true; });
    on(canvas, "pointerdown", (e) => this.down(e));
    on(canvas, "pointermove", (e) => this.move(e));
    on(canvas, "pointerup", (e) => this.up(e));
    on(canvas, "pointercancel", (e) => this.up(e));
    on(canvas, "contextmenu", (e) => e.preventDefault());
    this.raf = requestAnimationFrame(this.frame);
  }
  private off: (() => void)[] = [];

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    this.marks.remove();
    this.off.forEach((f) => f());
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
        for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
        mat.dispose();
      }
    });
    this.renderer.dispose();
  }

  /** A way of drawing the frame other than straight to the screen (the room adds shade where things meet). */
  post: { render: () => void; size: (w: number, h: number, ratio: number) => void } | null = null;

  /* ---------- drawing only when something moves ---------- */

  wake(seconds = 0.25) { this.awakeUntil = Math.max(this.awakeUntil, performance.now() + seconds * 1000); }
  tween(dur: number, step: (k: number) => void, done?: () => void) { this.tweens.push({ t: 0, dur, step, done }); this.wake(); }
  wait(seconds: number, done: () => void) { this.tween(seconds, () => {}, done); }

  private resize() {
    const el = this.canvas.parentElement!, w = el.clientWidth || 1, h = el.clientHeight || 1;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.post?.size(w, h, this.ratio);
    this.camera.aspect = w / h;
    this.wide = w < h ? 78 : 64; // a tall phone sees as much of the table as a wide screen
    this.camera.fov = this.narrowed(this.zoom);
    this.camera.updateProjectionMatrix();
    this.wake();
  }

  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016), gap = now - this.last;
    this.last = now;
    let active = now < this.awakeUntil;
    if (this.hud.mode === "walk" && this.walk(dt)) active = true;
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      tw.step(tw.t);
      if (tw.t >= 1) { this.tweens.splice(i, 1); tw.done?.(); }
      active = true;
    }
    for (const f of this.ticks) if (f(dt)) active = true;
    if (!active) { this.slow = this.fast = 0; return; }
    for (const h of this.hand.children) if (h.userData.hand) h.visible = this.hud.mode === "walk" && this.hand.children.some((c) => !c.userData.hand && c.visible && Math.sign(c.position.x) === h.userData.hand);
    this.pose();
    if (this.post) this.post.render(); else this.renderer.render(this.scene, this.camera);
    this.overlay();
    this.stats.frames++;
    if (gap < 200) this.adapt(gap);
  };

  /** Fewer pixels when frames come late, more again when there is time to spare. */
  private adapt(ms: number) {
    this.stats.ms += (ms - this.stats.ms) * 0.05;
    if (ms > 24) this.slow++; else this.slow = Math.max(0, this.slow - 1);
    if (ms < 14) this.fast++; else this.fast = 0;
    const cap = Math.min(1.5, devicePixelRatio);
    if (this.slow > 45 && this.ratio > 0.6) { this.ratio = Math.max(0.6, this.ratio - 0.2); this.slow = 0; this.resize(); }
    if (this.fast > 600 && this.ratio < cap) { this.ratio = Math.min(cap, this.ratio + 0.1); this.fast = 0; this.resize(); }
  }

  /* ---------- walking ---------- */

  private pose() {
    if (this.hud.mode === "walk") {
      this.camera.position.set(this.pos.x, this.eye + Math.sin(this.bob * 2) * 0.014, this.pos.z);
      this.camera.rotation.set(this.pitch, this.yaw, 0);
    }
    this.body.position.set(this.pos.x, 0, this.pos.z);
    this.body.rotation.y = this.yaw;
  }

  private walk(dt: number) {
    const k = this.keys, f = (k.has("w") || k.has("arrowup") ? 1 : 0) - (k.has("s") || k.has("arrowdown") ? 1 : 0) - this.stick.y;
    const s = (k.has("d") || k.has("arrowright") ? 1 : 0) - (k.has("a") || k.has("arrowleft") ? 1 : 0) + this.stick.x;
    const len = Math.hypot(f, s);
    if (len < 0.05) { this.stride = 0; return false; }
    const speed = this.pace * (k.has("shift") ? 1.6 : 1) * Math.min(1, len) * dt / len;
    this.heading = { forward: f / len, side: s / len };
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const dx = (-sin * f + cos * s) * speed, dz = (-cos * f - sin * s) * speed;
    const floors = this.world.floors ?? [ROOM];
    const free = (x: number, z: number) => floors.some((r) => x > r.x0 + RADIUS && x < r.x1 - RADIUS && z > r.z0 + RADIUS && z < r.z1 - RADIUS)
      && !this.world.solids.some((r) => x > r.x0 - RADIUS && x < r.x1 + RADIUS && z > r.z0 - RADIUS && z < r.z1 + RADIUS);
    const from = this.pos.clone();
    if (free(this.pos.x + dx, this.pos.z)) this.pos.x += dx;
    if (free(this.pos.x, this.pos.z + dz)) this.pos.z += dz;
    const went = this.pos.distanceTo(from);
    this.stride = went / dt;
    this.bob += went * 3.4;
    this.stepAt += went;
    if (this.stepAt > 0.62) { this.stepAt = 0; sfx.step(); }
    this.findAim();
    if (went > 0) this.setHud({ moved: true });
    return true;
  }

  private key(e: KeyboardEvent, down: boolean) {
    if ((e.target as HTMLElement).tagName === "INPUT") return;
    // By where the key is, not what it types: with a Korean (or any other) layout, W types something else.
    const k = e.code.startsWith("Key") ? e.code.slice(3).toLowerCase() : e.code.startsWith("Shift") ? "shift" : e.code === "NumpadEnter" ? "enter" : e.code.toLowerCase();
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "space"].includes(k)) e.preventDefault();
    if (!down) return;
    this.wake();
    if (k === "e" || k === "enter") this.use();
    if (this.station && (k === "escape" || k === "s" || k === "arrowdown" || k === "backspace")) this.stepBack();
  }

  /* ---------- pointing and using ---------- */

  add(h: Hot) { this.hots.push(h); return h; }
  /** Using this object walks up to the station. */
  stand(obj: THREE.Object3D, s: Station, label: () => string | null) {
    this.stations.set(obj, s);
    this.add({ obj, label: () => (this.station === s ? null : label()), use: () => this.enter(s), reach: 2.6 });
  }

  /** A name that floats over a part of the room, so a look around says what is where. */
  place(name: string, x: number, y: number, z: number) { this.places.push({ name, at: new THREE.Vector3(x, y, z) }); }
  private places: { name: string; at: THREE.Vector3 }[] = [];
  private near: { hot: Hot; x: number; y: number }[] = []; // what can be used from here, and where it is on the screen
  private scanned = 0;
  private marks = document.createElement("div");
  private aimAt: THREE.Vector2 | null = null;

  /** Everything usable within reach, as points on the screen. */
  private scan(force = false) {
    const now = performance.now();
    if (!force && now - this.scanned < 110) return;
    this.scanned = now;
    this.near.length = 0;
    const box = new THREE.Box3(), c = new THREE.Vector3(), w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.camera.updateMatrixWorld();
    for (const hot of this.hots) {
      if (hot.quiet || hot.label() === null) continue;
      box.setFromObject(hot.obj).getCenter(c);
      if (c.distanceTo(this.camera.position) > (this.station ? 4 : (hot.reach ?? 2.1) + 0.5)) continue;
      c.project(this.camera);
      if (c.z > 1 || Math.abs(c.x) > 1 || Math.abs(c.y) > 1) continue;
      this.near.push({ hot, x: (c.x + 1) / 2 * w, y: (1 - c.y) / 2 * h });
    }
  }

  /** What a click would use: the thing under the aim, or else the nearest usable thing around it. */
  private hit(ndc: THREE.Vector2 | null) {
    this.ray.setFromCamera(ndc ?? new THREE.Vector2(0, 0), this.camera);
    let best: Hot | null = null, bestD = Infinity;
    for (const h of this.hots) {
      if (h.label() === null) continue;
      const hitAt = this.ray.intersectObject(h.obj, true)[0];
      if (hitAt && hitAt.distance < (this.station ? 4 : h.reach ?? 2.1) && hitAt.distance < bestD) { best = h; bestD = hitAt.distance; }
    }
    if (best) return best;
    this.scan(true);
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, x = ((ndc?.x ?? 0) + 1) / 2 * w, y = (1 - (ndc?.y ?? 0)) / 2 * h;
    let reach = Math.min(w, h) * (this.station ? 0.1 : 0.26);
    for (const n of this.near) { const d = Math.hypot(n.x - x, n.y - y); if (d < reach) { reach = d; best = n.hot; } }
    return best;
  }
  private findAim(ndc: THREE.Vector2 | null = null) {
    this.aimAt = ndc;
    this.aim = this.hit(ndc);
    this.setHud({ prompt: this.aim?.label() ?? null });
  }
  /** Dots on what can be used, names over the parts of the room. Plain elements: moved every frame, never re-rendered. */
  private overlay() {
    this.scan();
    const kids = this.marks.children as HTMLCollectionOf<HTMLElement>;
    let n = 0;
    const put = (cls: string, x: number, y: number, text = "") => {
      const el = kids[n] ?? this.marks.appendChild(document.createElement("span"));
      if (el.className !== cls) el.className = cls;
      if (el.textContent !== text) el.textContent = text;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.display = "";
      n++;
    };
    for (const m of this.near) put(m.hot === this.aim ? "st-dot on" : "st-dot", m.x, m.y);
    if (this.hud.mode === "walk") {
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight, v = new THREE.Vector3();
      for (const p of this.places) {
        if (this.world.named && !this.world.named(p.at, this.pos)) continue;
        v.copy(p.at).project(this.camera);
        if (v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1) put("st-place", (v.x + 1) / 2 * w, (1 - v.y) / 2 * h, p.name);
      }
    }
    for (let i = n; i < kids.length; i++) kids[i].style.display = "none";
  }
  private ndc(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }
  use(ndc: THREE.Vector2 | null = null) {
    const h = this.hit(ndc);
    if (!h) return;
    h.use();
    this.wake(0.5);
    this.findAim(ndc);
  }

  private down(e: PointerEvent) {
    startAudio();
    this.wake();
    const locked = document.pointerLockElement === this.canvas;
    if (this.hud.mode === "work") {
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, kept: false };
      this.canvas.setPointerCapture(e.pointerId);
      this.ray.setFromCamera(this.ndc(e), this.camera);
      this.drag.kept = !!this.station?.pointer?.("down", this.ray.ray, e);
      return;
    }
    if (locked) { this.use(); return; }
    const r = this.canvas.getBoundingClientRect();
    if (e.pointerType === "touch" && this.stick.id < 0 && e.clientX - r.left < r.width * 0.4 && e.clientY - r.top > r.height * 0.4) {
      this.stick = { id: e.pointerId, x: 0, y: 0, ox: e.clientX, oy: e.clientY };
      this.canvas.setPointerCapture(e.pointerId);
      return;
    }
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, kept: false };
    this.canvas.setPointerCapture(e.pointerId);
  }

  private move(e: PointerEvent) {
    if (this.hud.mode === "work") {
      this.ray.setFromCamera(this.ndc(e), this.camera);
      if (this.drag.id === e.pointerId) this.drag.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
      this.station?.pointer?.("move", this.ray.ray, e);
      this.findAim(this.ndc(e));
      this.wake();
      return;
    }
    if (document.pointerLockElement === this.canvas) return this.turn(e.movementX, e.movementY, 0.0022);
    if (e.pointerId === this.stick.id) {
      const dx = (e.clientX - this.stick.ox) / 55, dy = (e.clientY - this.stick.oy) / 55, l = Math.max(1, Math.hypot(dx, dy));
      this.stick.x = dx / l;
      this.stick.y = dy / l;
      this.wake();
      return;
    }
    if (e.pointerId !== this.drag.id) { if (e.pointerType !== "touch" && this.noLock) this.findAim(this.ndc(e)); return; }
    const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
    this.drag.x = e.clientX;
    this.drag.y = e.clientY;
    this.drag.moved += Math.abs(dx) + Math.abs(dy);
    this.turn(-dx, -dy, e.pointerType === "touch" ? 0.005 : 0.004); // dragging pulls the room, like a map
  }
  private turn(dx: number, dy: number, k: number) {
    this.yaw -= dx * k;
    this.pitch = Math.max(-1.35, Math.min(1.2, this.pitch - dy * k));
    this.findAim();
    this.wake();
  }

  private up(e: PointerEvent) {
    if (e.pointerId === this.stick.id) { this.stick = { id: -1, x: 0, y: 0, ox: 0, oy: 0 }; return; }
    if (e.pointerId !== this.drag.id) return;
    const tap = this.drag.moved < 8 && e.type === "pointerup";
    this.drag.id = -1;
    if (this.hud.mode === "work") {
      this.ray.setFromCamera(this.ndc(e), this.camera);
      this.station?.pointer?.("up", this.ray.ray, e);
      if (tap && !this.drag.kept) this.use(this.ndc(e));
      return;
    }
    if (!tap) return;
    if (!this.noLock && e.pointerType !== "touch") { this.lock(); return; } // the first click takes the view; later ones use things
    this.use(this.ndc(e));
  }
  lock() {
    if (this.noLock || this.hud.mode !== "walk") return;
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => { this.noLock = true; this.setHud({ touch: true }); });
    } catch { this.noLock = true; }
  }

  /* ---------- standing at a station ---------- */

  /** Moves the eye, while at a station, to look at part of it more closely or to draw back again. */
  view(eye: THREE.Vector3, look: THREE.Vector3, seconds = 0.7, zoom = 1) {
    const from = this.camera.position.clone(), q0 = this.camera.quaternion.clone(), q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, look, new THREE.Vector3(0, 1, 0))), z0 = this.zoom;
    this.tween(seconds, (k) => { this.camera.position.lerpVectors(from, eye, ease(k)); this.camera.quaternion.slerpQuaternions(q0, q1, ease(k)); this.zoom = z0 + (zoom - z0) * ease(k); this.camera.fov = this.narrowed(this.zoom); this.camera.updateProjectionMatrix(); });
  }
  /** Looking closely is done as the eye does it, by attending to less, not by putting the face on the table:
   *  the field of view narrows and the eye stays where the body has it. Arms and tools keep their true sizes. */
  zoom = 1;
  private wide = 64;
  private narrowed(zoom: number) { return (2 * Math.atan(Math.tan((this.wide * Math.PI) / 360) / zoom) * 180) / Math.PI; }
  enter(s: Station) {
    if (this.station === s) return;
    if (this.zoom !== 1) { this.zoom = 1; this.camera.fov = this.wide; this.camera.updateProjectionMatrix(); }
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.station?.leave?.();
    this.station = s;
    this.body.visible = false; // the apron would hang into the picture
    this.keys.clear();
    this.setHud({ mode: "work", station: s.name, hint: s.hint?.() ?? null, prompt: null, actions: [], meter: null });
    const from = this.camera.position.clone(), q0 = this.camera.quaternion.clone(), eye = s.eye.clone();
    if (s.width) {
      const across = 2 * Math.atan(Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect), need = s.width / 2 / Math.tan(across / 2);
      const back = eye.clone().sub(s.look);
      if (back.length() < need) eye.copy(s.look).add(back.setLength(need));
    }
    const q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, s.look, new THREE.Vector3(0, 1, 0)));
    this.tween(0.75, (k) => {
      this.camera.position.lerpVectors(from, eye, ease(k));
      this.camera.quaternion.slerpQuaternions(q0, q1, ease(k));
    });
    s.enter?.();
  }
  stepBack() {
    if (this.zoom !== 1) { this.zoom = 1; this.camera.fov = this.wide; this.camera.updateProjectionMatrix(); }
    const s = this.station;
    if (!s) return;
    s.leave?.();
    this.station = null;
    const from = this.camera.position.clone(), q0 = this.camera.quaternion.clone();
    // step back to where you stood, still looking at the work
    const to = new THREE.Vector3(this.pos.x, this.eye, this.pos.z), look = new THREE.Euler(-0.42, this.yaw, 0, "YXZ");
    const q1 = new THREE.Quaternion().setFromEuler(look);
    this.tween(0.55, (k) => {
      this.camera.position.lerpVectors(from, to, ease(k));
      this.camera.quaternion.slerpQuaternions(q0, q1, ease(k));
    }, () => {
      this.yaw = look.y;
      this.pitch = look.x;
      this.body.visible = true;
      this.setHud({ mode: "walk", station: null, hint: null, actions: [], meter: null, gesture: null });
      this.findAim();
    });
  }
  /** Moves the eye while staying at the station: down over the work, or back up. */
  lean(eye: THREE.Vector3, look: THREE.Vector3) {
    const from = this.camera.position.clone(), q0 = this.camera.quaternion.clone();
    const q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, look, new THREE.Vector3(0, 1, 0))), at = this.station;
    this.tween(0.7, (k) => {
      if (this.station !== at) return;
      this.camera.position.lerpVectors(from, eye, ease(k));
      this.camera.quaternion.slerpQuaternions(q0, q1, ease(k));
    });
  }
  /** Where the feet go for a station, so stepping back is a step and not a flight. */
  feet(x: number, z: number, yaw: number) { this.pos.set(x, 0, z); this.yaw = yaw; }

  /** Moves a thing into another's keeping (the hand, a tray, the line) without a jump. */
  give(obj: THREE.Object3D, parent: THREE.Object3D, pos: THREE.Vector3, rot: THREE.Euler, scale = 1, dur = 0.5, done?: () => void) {
    parent.attach(obj);
    const p0 = obj.position.clone(), q0 = obj.quaternion.clone(), s0 = obj.scale.x, q1 = new THREE.Quaternion().setFromEuler(rot);
    this.tween(dur, (k) => {
      const e = ease(k);
      obj.position.lerpVectors(p0, pos, e);
      obj.position.y += Math.sin(k * Math.PI) * 0.06 * Math.min(1, p0.distanceTo(pos)); // lifted, not slid
      obj.quaternion.slerpQuaternions(q0, q1, e);
      obj.scale.setScalar(s0 + (scale - s0) * e);
    }, done);
  }
  /** In the corner of the view, as if held out in front. */
  carry(obj: THREE.Object3D, done?: () => void) {
    this.give(obj, this.hand, this.carryAt.clone(), new THREE.Euler(-1.05, 0.25, -0.08), 0.62, 0.5, done); // paper in the left hand, a screen in the right
  }

  /** The clock runs ahead. Used wherever the real thing is: wait. */
  later(minutes: number, text: string, each: (k: number) => void, done: () => void) {
    const { minute, hour } = this.world.clock, m0 = minute.rotation.z, h0 = hour.rotation.z;
    this.setHud({ later: text });
    let ticked = 0;
    this.tween(Math.min(4.5, 2 + minutes / 60), (k) => {
      minute.rotation.z = m0 - ease(k) * (minutes / 60) * Math.PI * 2;
      hour.rotation.z = h0 - ease(k) * (minutes / 720) * Math.PI * 2;
      if (k * 14 > ticked) { ticked++; sfx.tick(); }
      each(ease(k));
    }, () => { this.setHud({ later: null }); done(); });
  }

  /** Where the walking thumb is, for drawing it. */
  get thumb() { return this.stick.id < 0 ? null : { x: this.stick.ox, y: this.stick.oy, dx: this.stick.x, dy: this.stick.y }; }

  setHud(patch: Partial<Hud>) {
    if (patch.finished && document.pointerLockElement === this.canvas) document.exitPointerLock();
    let changed = false;
    for (const k of Object.keys(patch) as (keyof Hud)[]) if (this.hud[k] !== patch[k]) { changed = true; break; }
    if (!changed) return;
    this.hud = { ...this.hud, ...patch };
    this.onHud(this.hud);
  }
  refreshHint() { if (this.station) this.setHud({ hint: this.station.hint?.() ?? null }); this.findAim(this.station ? this.aimAt : null); this.wake(); }
}
