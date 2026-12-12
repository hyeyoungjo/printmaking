// Shared helpers for a scripted, narrated demo video (Playwright + the installed Google Chrome).
// Copy to <app>/demos/lib.ts, put check_take.py next to it, and set DEMO_URL / OUT below.
// Run one demo:  npx tsx demos/<name>.demo.ts   (the app's dev server must be running)
// Reference use: IRB-tool web/demos/00-overview.demo.ts (github.com/hyeyoungjo/IRB-tool).
import { chromium, type Locator, type Page } from 'playwright';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

/** "A, B, and C." */
/** What the narrator says for a step number: "Step one." */
export const stepWord = (n: number) => `Step ${['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n] ?? n}.`;

export const listLine = (items: string[]) => `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}.`;

export const OUT = resolve(process.env.DEMO_OUT ?? resolve(import.meta.dirname, '../docs/demos'));
// The app URL; add a query flag that makes the app repeatable (scripted AI, no saved state), e.g. ?demo=1.
const DEMO_URL = process.env.DEMO_URL ?? 'http://localhost:5179/';
// Smaller viewport = larger UI relative to the frame, so the demo stays readable when scaled down.
const APP = { width: 1280, height: 760 };
const CAPTION_BAND = 64; // caption band under the app, so captions never cover the UI
const TITLE_BAND = 72; // band above the app for "Step n" titles

// Visible cursor, click ripple, caption bar and key badge. Plain JS string: tsx would inject
// helpers into a function passed to addInitScript.
const overlay = (BAND: number, TOP: number) => `
(() => {
  const css = \`
    #demo-cursor { position: fixed; z-index: 2147483647; width: 44px; height: 44px; margin: -4px 0 0 -4px; filter: drop-shadow(0 2px 3px rgba(0,0,0,.45)); pointer-events: none;
      background: no-repeat url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 18 18'><path d='M2 2l13 6-6 1.5L7 16z' fill='%23111' stroke='white' stroke-width='1.2'/></svg>"); }
    .demo-ripple { position: fixed; z-index: 2147483646; width: 64px; height: 64px; margin: -32px 0 0 -32px; border-radius: 50%;
      border: 5px solid rgba(201,42,66,.9); pointer-events: none; animation: demo-rip .65s ease-out forwards; }
    @keyframes demo-rip { from { transform: scale(.3); opacity: 1 } to { transform: scale(1.4); opacity: 0 } }
    html, body { background: #fff; }
    .editor { height: calc(100vh - ${BAND + TOP}px) !important; margin-top: ${TOP}px; }
    body { overflow: hidden; }
    #demo-scene { position: fixed; inset: 0; z-index: 2147483640; display: none; overflow: hidden; background: #cfcabf; }
    #demo-scene img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity .35s; }
    #demo-scene img.on { opacity: 1; }
    #demo-tag { position: absolute; left: 50%; bottom: 34px; translate: -50% 0; z-index: 2; display: none; padding: 10px 26px 9px; background: #ecdba8; color: #1f2326; font: 700 27px/1.25 "Shantell Sans Variable", sans-serif; rotate: -.8deg; box-shadow: 0 2px 7px rgba(0,0,0,.4); white-space: nowrap; }
    #demo-tag small { font: 500 22px "Shantell Sans Variable", sans-serif; margin-left: 10px; }
    #demo-title { position: absolute; inset: 0; display: none; place-content: center; justify-items: center; gap: 26px; background: #fff; color: #1f2326; text-align: center; }
    #demo-title p { margin: 0; font: 500 34px/1.3 "Shantell Sans Variable", sans-serif; }
    #demo-title small { font: 500 24px/1.4 "Shantell Sans Variable", sans-serif; color: #5d6562; }
    dialog.dialog { margin-top: calc(50vh - ${TOP / 2}px); }
    .toast { bottom: ${BAND + 20}px !important; }
    #demo-caption { position: fixed; z-index: 2147483645; left: 0; right: 0; bottom: 0; height: ${BAND}px; overflow: hidden;
      display: flex; align-items: center; justify-content: center; padding: 0 140px;
      background: #18181b; color: #fff; font: 500 18px/1.35 system-ui, sans-serif; text-align: center; pointer-events: none; }
    #demo-step { position: fixed; z-index: 2147483644; left: 0; right: 0; top: 0; height: ${TOP}px; pointer-events: none;
      display: none; align-items: center; gap: 12px; padding: 0 26px; background: #fff;
      font: 700 30px/1 "Shantell Sans Variable", system-ui, sans-serif; color: #1f2326; }
    #demo-step b { color: #18181b; font-weight: 700; }
    #demo-card { position: fixed; inset: 0; z-index: 2147483643; background: #fff; color: #18181b; display: none;
      padding: 0 72px; font-family: "Shantell Sans Variable", system-ui, sans-serif; flex-direction: column; justify-content: center; }
    #demo-card h1 { font: 600 76px/1.05 "Shantell Sans Variable", system-ui, sans-serif; letter-spacing: -0.035em; margin: 0 0 14px; }
    #demo-card .sub { font: 400 30px/1.4 "Shantell Sans Variable", system-ui, sans-serif; color: #52525b; margin: 0 0 52px; max-width: 900px; }
    #demo-card ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(5, 1fr); gap: 16px; }
    #demo-card li { background: #f4f4f5; border-radius: 16px; padding: 26px 22px 28px; min-height: 300px; opacity: 0; transform: translateY(10px); transition: opacity .35s, transform .35s; }
    #demo-card li.on { opacity: 1; transform: none; }
    #demo-card li b { display: block; font: 600 19px "Shantell Sans Variable", system-ui, sans-serif; color: #71717a; margin-bottom: 14px; }
    #demo-card li span { display: block; font: 600 34px/1.12 "Shantell Sans Variable", system-ui, sans-serif; letter-spacing: -0.02em; margin-bottom: 12px; }
    #demo-card li small { display: block; font: 400 21px/1.4 "Shantell Sans Variable", system-ui, sans-serif; color: #52525b; }
    /* A spotlight: the part being talked about stays as it is, everything else goes 30% darker */
    #demo-ring { position: fixed; z-index: 2147483642; pointer-events: none; border-radius: 8px; box-shadow: 0 0 0 4000px rgba(0,0,0,.3); display: none; }
    #demo-tip { position: fixed; z-index: 2147483646; pointer-events: none; display: none; background: #fff; color: #1f2326; border: 2px solid #1f2326;
      font: 600 17px/1.2 "Shantell Sans Variable", system-ui, sans-serif; padding: 8px 12px; border-radius: 8px; white-space: nowrap; box-shadow: 0 6px 18px rgba(0,0,0,.3); }
    #demo-tip::after { content: ''; position: absolute; left: var(--ax, 24px); border: 9px solid transparent; }
    #demo-tip.above::after { top: 100%; border-top-color: #1f2326; }
    #demo-tip.below::after { bottom: 100%; border-bottom-color: #1f2326; }
    #demo-key { position: fixed; z-index: 2147483646; right: 20px; bottom: 15px; background: #fff; color: #18181b; border: 1px solid #d9d9dd;
      font: 600 14px system-ui; padding: 6px 10px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,.12); pointer-events: none; opacity: 0; transition: opacity .2s; }
  \`;
  const mount = () => {
    if (document.getElementById('demo-cursor')) return;
    const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
    const c = document.createElement('div'); c.id = 'demo-cursor'; document.body.appendChild(c);
    const cap = document.createElement('div'); cap.id = 'demo-caption'; document.body.appendChild(cap);
    const k = document.createElement('div'); k.id = 'demo-key'; document.body.appendChild(k);
    const st = document.createElement('div'); st.id = 'demo-step'; document.body.appendChild(st);
    const card = document.createElement('div'); card.id = 'demo-card'; document.body.appendChild(card);
    window.__demoStep = (n, t) => { st.innerHTML = ''; if (!t) { st.style.display = 'none'; return; } st.style.display = 'flex'; st.textContent = t; };
    const scene = document.createElement('div'); scene.id = 'demo-scene'; scene.innerHTML = '<div id="demo-title"></div><div id="demo-tag"></div>'; document.body.appendChild(scene);
    window.__demoTag = (name, what) => { const g = scene.querySelector('#demo-tag'); g.style.display = name ? 'block' : 'none'; g.textContent = name || ''; if (what) { const s = document.createElement('small'); s.textContent = what; g.appendChild(s); } };
    window.__demoScene = (src) => { c.style.opacity = src ? 0 : 1; if (!src) { scene.style.display = 'none'; return; } scene.style.display = 'block'; scene.querySelector('#demo-title').style.display = 'none';
      scene.querySelectorAll('img.on').forEach((i) => setTimeout(() => i.remove(), 800)); const i = new Image(); i.onload = () => requestAnimationFrame(() => i.classList.add('on')); i.src = src; scene.appendChild(i); };
    window.__demoTitle = (line, small) => { window.__demoTag(''); c.style.opacity = 0; scene.style.display = 'block'; scene.querySelectorAll('img').forEach((i) => i.remove()); const t = scene.querySelector('#demo-title'); t.style.display = 'grid'; window.__demoStep(0, '');
      t.innerHTML = '<div class="about" style="zoom:2"><h1>' + (window.__demoBanner || 'Printmaking') + '</h1></div><p></p><small></small>'; t.querySelector('p').textContent = line; t.querySelector('small').textContent = small || ''; };
    window.__demoCard = (title, items, sub, notes) => {
      if (!title) { card.style.display = 'none'; return; }
      card.innerHTML = '<h1></h1><p class="sub"></p><ol></ol>'; card.querySelector('h1').textContent = title;
      card.querySelector('.sub').textContent = sub || '';
      const ol = card.querySelector('ol');
      items.forEach((it, i) => {
        const li = document.createElement('li'); li.innerHTML = '<b></b><span></span><small></small>';
        li.querySelector('b').textContent = 'Step ' + (i + 1); li.querySelector('span').textContent = it;
        li.querySelector('small').textContent = (notes || [])[i] || ''; ol.appendChild(li);
      });
      card.style.display = 'flex';
    };
    const ring = document.createElement('div'); ring.id = 'demo-ring'; document.body.appendChild(ring);
    const tip = document.createElement('div'); tip.id = 'demo-tip'; document.body.appendChild(tip);
    window.__demoPoint = (r, label, place) => {
      if (!r) { ring.style.display = 'none'; tip.style.display = 'none'; return; }
      const layer = document.querySelector('dialog[open]') || document.body;
      if (ring.parentElement !== layer) { layer.appendChild(ring); layer.appendChild(tip); }
      const pad = 6, M = 12; // keep the ring on screen
      const x2 = Math.min(r.x + r.w, innerWidth - M), y2 = Math.min(r.y + r.h, innerHeight - M); r = { x: Math.max(r.x, M), y: Math.max(r.y, M), w: 0, h: 0 }; r.w = x2 - r.x; r.h = y2 - r.y;
      Object.assign(ring.style, { display: 'block', left: (r.x - pad) + 'px', top: (r.y - pad) + 'px', width: (r.w + pad * 2) + 'px', height: (r.h + pad * 2) + 'px' });
      if (!label) { tip.style.display = 'none'; return; }
      tip.textContent = label; tip.style.display = 'block';
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      const above = place === 'below' ? false : place === 'above' ? true : r.y - pad - th - 16 > 80;
      tip.className = above ? 'above' : 'below';
      const left = Math.max(12, Math.min(innerWidth - tw - 12, r.x + r.w / 2 - tw / 2));
      tip.style.left = left + 'px';
      tip.style.top = (above ? r.y - pad - th - 14 : r.y + r.h + pad + 14) + 'px';
      tip.style.setProperty('--ax', Math.max(12, Math.min(tw - 30, r.x + r.w / 2 - left - 9)) + 'px');
    };
    window.__demoCardReveal = (i) => { const li = card.querySelectorAll('li')[i]; if (li) li.classList.add('on'); };
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', (e) => { const r = document.createElement('div'); r.className = 'demo-ripple';
      r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 700); }, true);
    window.__demoCaption = (t) => { cap.textContent = t; };
    window.__demoKey = (t) => { k.textContent = t; k.style.opacity = '1'; clearTimeout(window.__demoKeyT); window.__demoKeyT = setTimeout(() => k.style.opacity = '0', 900); };
  };
  if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);
})();
`;

interface Line { wav: string; dur: number; words: { w: string; t: number }[] }

export interface Demo {
  /** Wait until this word of the line being spoken. */
  on(word: string, leadMs?: number): Promise<void>;
  /** Ring a control, bring the cursor to it, and click exactly on a spoken word. */
  press(target: Locator, word: string, label?: string, place?: 'above' | 'below'): Promise<void>;
  page: Page;
  caption(text: string, holdMs?: number): Promise<void>;
  click(target: Locator, holdMs?: number): Promise<void>;
  moveTo(target: Locator): Promise<void>;
  type(target: Locator, text: string): Promise<void>;
  /** Triple-click to select a paragraph. */
  selectParagraph(target: Locator): Promise<void>;
  /** Wait for the agent to finish (typing indicator gone). */
  idle(): Promise<void>;
  /** Fail loudly if the locator isn't visible. */
  expect(target: Locator, what: string): Promise<void>;
  key(key: string, label?: string): Promise<void>;
  hold(ms: number): Promise<void>;
  /** Ring an element and point at it with a short label; pass null to clear. */
  point(target: Locator | null, label?: string, place?: 'above' | 'below'): Promise<void>;
  /** Show "Step n: title" at the top left (map2video talk style) and say the line. */
  step(n: number, title: string, line: string): Promise<void>;
  /** Feature name at the top, no step number. */
  title(text: string): Promise<void>;
  /** Full-screen picture; null goes back to the app. */
  scene(src: string | null, label?: string, tag?: [string, string?]): Promise<void>;
  /** Full-screen card with the app's banner. */
  card(line: string, small?: string): Promise<void>;
  /** Full-screen workflow card listing the steps; each step appears as its line is spoken. */
  workflow(title: string, steps: string[], intro: string, extra?: { sub?: string; notes?: string[] }): Promise<void>;
  /** Wait until every document tab in the workspace has finished loading. */
  docsReady(): Promise<void>;
  /** Wait until the line being spoken has finished. */
  waitLine(): Promise<void>;
  /** Cut everything between cutStart() and cutEnd() from the final video (for short overviews). */
  cutStart(): Promise<void>;
  cutEnd(): void;
}

const pos = { x: 700, y: 400 };

// ---------- narration (voice-narration skill: cloned voice, local) ----------
const VOICE_DIR = join(homedir(), '.claude/skills/voice-narration');
const VOICE = join(VOICE_DIR, 'voice/voice.wav');
const PY = join(homedir(), '.local/share/voice-narration/.venv/bin/python');
const CACHE = join(homedir(), '.local/share/voice-narration/cache');
const SEED = 0;
// VoiceStudio (OmniVoice, run locally; the app must be open) sounds most like Hye-Young and is the default.
// Chatterbox stays available: NARRATOR=chatterbox npx tsx demos/<name>.demo.ts
const ENGINE = (process.env.NARRATOR ?? 'voicestudio') as 'voicestudio' | 'chatterbox';
// 1.1 was too fast with the 2026-11-10 sample; she asked for slower with pauses.
const SPEED = Number(process.env.NARRATION_SPEED ?? 0.82); // 0.95 still measured ~170 wpm
const GAP_MS = Number(process.env.NARRATION_GAP_MS ?? 500); // silence after every line

/** What the narrator says for a caption: no asides in parentheses, symbols spelled out. */
const spoken = (caption: string) => caption
  .replace(/\s*\([^)]*\)/g, '')
  .replace(/@/g, 'the at sign ')
  .replace(/\.docx/g, ' dot docx')
  // app-specific spellings go here, e.g. .replace(/\beRA\b/g, 'E R A')
  .replace(/\s+/g, ' ').trim()
  .replace(/([^.!?])$/, '$1.');

const lineWav = (caption: string, seed = SEED) => {
  const voiceHash = createHash('sha1').update(readFileSync(VOICE)).digest('hex');
  const engineKey = ENGINE === 'voicestudio' ? `voicestudio|${SPEED}` : 'chatterbox';
  return join(CACHE, createHash('sha1').update(`${voiceHash}|${engineKey}|${seed}|en|${spoken(caption)}`).digest('hex') + '.wav');
};
const seconds = (wav: string) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav]).toString());

/** Synthesize every caption in demos/<name>.demo.ts that isn't cached yet (before recording, so nothing waits on TTS).
 *  Each line is tried with up to 5 seeds; a take is kept only if Whisper hears exactly the intended words
 *  (catches weak "Step" onsets and invented words such as a stray "This."). */
function prepareNarration(name: string, extra: string[] = []): Map<string, Line> {
  const src = readFileSync(join(import.meta.dirname, `${name}.demo.ts`), 'utf8');
  const captions = [...[...src.matchAll(/caption\((['"`])((?:(?!\1).)+)\1/g)].map((m) => m[2]), ...extra];
  mkdirSync(CACHE, { recursive: true });
  const picks = join(CACHE, 'picked-seeds.json');
  const picked: Record<string, number> = existsSync(picks) ? JSON.parse(readFileSync(picks, 'utf8')) : {};
  const keyOf = (c: string) => `${ENGINE}|${SPEED}|${spoken(c)}`;
  const worker = join(VOICE_DIR, ENGINE === 'voicestudio' ? 'scripts/tts_voicestudio.py' : 'scripts/tts.py');
  for (const c of [...new Set(captions)]) {
    if (picked[keyOf(c)] !== undefined && existsSync(lineWav(c, picked[keyOf(c)]))) continue;
    let chosen = -1;
    for (let seed = 0; seed < 5 && chosen < 0; seed++) {
      const out = lineWav(c, seed);
      if (!existsSync(out)) {
        execFileSync(PY, [worker, VOICE], { input: JSON.stringify({ text: spoken(c), out, seed, speed: SPEED }) + '\n', stdio: ['pipe', 'pipe', 'ignore'] });
      }
      const verdict = JSON.parse(execFileSync(PY, [join(import.meta.dirname, 'check_take.py'), out, spoken(c)], { stdio: ['ignore', 'pipe', 'ignore'] }).toString());
      console.log(`  take ${seed} ${verdict.ok ? 'ok ' : 'bad'} p=${verdict.first_prob} match=${verdict.match} "${verdict.heard}"`);
      if (verdict.ok && verdict.match > 0.95) chosen = seed; // one wrong word is enough to try again
    }
    picked[keyOf(c)] = chosen < 0 ? 0 : chosen;
    if (chosen < 0) console.warn(`  no clean take for: ${spoken(c)} (using seed 0)`);
    writeFileSync(picks, JSON.stringify(picked, null, 1));
  }
  const wavs = captions.map((c) => lineWav(c, picked[keyOf(c)] ?? 0));
  // When each word is said, so actions can land on it
  const times = JSON.parse(execFileSync(PY, [join(import.meta.dirname, 'words.py'), ...wavs], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1e7 }).toString());
  return new Map(captions.map((c, i) => [c, { wav: wavs[i], dur: seconds(wavs[i]), words: times[i] }]));
}

export async function record(name: string, script: (d: Demo) => Promise<void>,
  opts: { narrate?: boolean; captions?: boolean; titleBand?: boolean; lines?: string[] } = {}) {
  const band = opts.captions === false ? 0 : CAPTION_BAND;
  const top = opts.titleBand ? TITLE_BAND : 0;
  const SIZE = { width: APP.width, height: APP.height + band + top };
  // STORYBOARD=1: no video and no voice; one frame per overlay with the line spoken there, for review before recording.
  const storyboard = process.env.STORYBOARD === '1';
  const lines = opts.narrate && !storyboard ? prepareNarration(name, opts.lines) : new Map<string, Line>();
  const board: { img: string; step: string; label: string; line: string }[] = [];
  let currentStep = '', currentLine = '';
  const boardDir = join(OUT, 'storyboard', name);
  if (storyboard) { rmSync(boardDir, { recursive: true, force: true }); mkdirSync(boardDir, { recursive: true }); }
  const spokenAt: { t: number; wav: string }[] = [];
  let busyUntil = 0;
  let said: { at: number; line: Line } | null = null;
  mkdirSync(OUT, { recursive: true });
  const tmp = join(OUT, `.raw-${name}`);
  rmSync(tmp, { recursive: true, force: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext(storyboard ? { viewport: SIZE, acceptDownloads: true }
    : { viewport: SIZE, recordVideo: { dir: tmp, size: SIZE }, acceptDownloads: true });
  await context.addInitScript(overlay(band, top));
  const page = await context.newPage();
  const t0 = Date.now();
  const cuts: [number, number][] = [];
  let cutFrom = 0, flashAt = 0;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  const hold = (ms: number) => page.waitForTimeout(ms);
  const glide = async (x: number, y: number) => {
    const steps = Math.max(8, Math.round(Math.hypot(x - pos.x, y - pos.y) / 18));
    await page.mouse.move(x, y, { steps });
    Object.assign(pos, { x, y });
  };
  const center = async (t: Locator) => {
    await t.scrollIntoViewIfNeeded();
    const b = await t.boundingBox();
    if (!b) throw new Error(`not visible: ${t}`);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const d: Demo = {
    page,
    hold,
    async caption(text, holdMs = 2200) {
      if (storyboard) { if (text) currentLine = currentLine && !/^Step \w+\.$/.test(currentLine) ? text : `${currentLine} ${text}`.trim(); await hold(Math.min(holdMs, 300)); return; }
      // Never talk over the previous line.
      if (busyUntil > Date.now()) await hold(busyUntil - Date.now());
      const line = text ? lines.get(text) : undefined;
      if (line) {
        spokenAt.push({ t: (Date.now() - t0) / 1000, wav: line.wav });
        busyUntil = Date.now() + line.dur * 1000 + GAP_MS;
        said = { at: Date.now(), line };
      }
      await page.evaluate(`window.__demoCaption && window.__demoCaption(${JSON.stringify(text)})`);
      await hold(holdMs);
    },
    async on(word, leadMs = 0) {
      if (storyboard || !said) return;
      const hit = said.line.words.find((x) => x.w === word.toLowerCase());
      if (!hit) throw new Error(`"${word}" is not in the line: ${said.line.words.map((x) => x.w).join(' ')}`);
      const wait = said.at + hit.t * 1000 - leadMs - Date.now();
      if (wait < -250) console.warn(`  late for "${word}" by ${-wait | 0} ms`);
      if (wait > 0) await hold(wait);
    },
    async press(t, word, label, place) {
      await d.point(t, label ?? '', place);
      const c = await center(t);
      await glide(c.x, c.y);
      await d.on(word);
      await page.mouse.click(c.x, c.y);
      await hold(160);
      await d.point(null); // gone before whatever the click opens can slide under it
      await hold(260);
    },
    async moveTo(t) { const c = await center(t); await glide(c.x, c.y); },
    async click(t, holdMs = 500) {
      const c = await center(t);
      await glide(c.x, c.y);
      await hold(150);
      await page.mouse.click(c.x, c.y);
      await hold(holdMs);
    },
    async type(t, text) {
      await d.click(t, 200);
      await page.keyboard.type(text, { delay: 28 });
      await hold(300);
    },
    async selectParagraph(t) {
      const c = await center(t);
      await glide(c.x - 120, c.y);
      await hold(200);
      await page.mouse.click(c.x - 120, c.y, { clickCount: 3 });
      await hold(700);
    },
    async idle() {
      await hold(300);
      await page.locator('.typing').waitFor({ state: 'detached', timeout: 30000 }).catch(() => {});
      await hold(400);
    },
    async expect(t, what) {
      try { await t.first().waitFor({ state: 'visible', timeout: 15000 }); }
      catch { throw new Error(`expected to see: ${what}`); }
    },
    async key(k, label) {
      await page.evaluate(`window.__demoKey && window.__demoKey(${JSON.stringify(label ?? k)})`);
      await page.keyboard.press(k);
      await hold(450);
    },
    async point(t, label, place) {
      if (!t) { await page.evaluate('window.__demoPoint(null)'); return; }
      await t.scrollIntoViewIfNeeded().catch(() => {});
      const b = await t.boundingBox();
      if (!b) return;
      await page.evaluate(`window.__demoPoint(${JSON.stringify({ x: b.x, y: b.y, w: b.width, h: b.height })}, ${JSON.stringify(label ?? '')}, ${JSON.stringify(place ?? '')})`);
      if (storyboard) await frame(label ?? '');
    },
    async step(n, title, line) {
      if (busyUntil > Date.now()) await hold(busyUntil - Date.now());
      await d.point(null);
      currentStep = `Step ${n}: ${title}`; currentLine = '';
      await page.evaluate(`window.__demoStep(${n}, ${JSON.stringify(title)})`);
      await d.caption(stepWord(n), 0);
      await d.caption(line, 300);
    },
    async title(text) {
      if (busyUntil > Date.now()) await hold(busyUntil - Date.now());
      await d.point(null); currentStep = text; currentLine = '';
      await page.evaluate(`window.__demoStep(1, ${JSON.stringify(text)})`);
    },
    async scene(src, label, tag) {
      await page.evaluate(`window.__demoTag(${JSON.stringify(tag?.[0] ?? '')}, ${JSON.stringify(tag?.[1] ?? '')})`);
      await page.evaluate(`window.__demoScene(${JSON.stringify(src)})`);
      if (src && storyboard) { currentStep = label ?? ''; await hold(1000); await frame(''); }
    },
    async card(line, small) {
      await page.evaluate(`window.__demoTitle(${JSON.stringify(line)}, ${JSON.stringify(small ?? '')})`);
      if (!cuts.length) cuts.push([0, (Date.now() - t0) / 1000 + 0.1]);
      if (storyboard) { currentStep = 'Card'; await hold(2300); await frame(''); }
    },
    async workflow(title, steps, intro, extra = {}) {
      await page.evaluate(`window.__demoCard(${JSON.stringify(title)}, ${JSON.stringify(steps)}, ${JSON.stringify(extra.sub ?? '')}, ${JSON.stringify(extra.notes ?? [])})`);
      currentStep = 'Opening';
      if (!cuts.length) cuts.push([0, (Date.now() - t0) / 1000 + 0.1]); // drop the page-load flash before the card
      if (storyboard) {
        currentLine = `${intro} ${listLine(steps)}`;
        for (let i = 0; i < steps.length; i++) await page.evaluate(`window.__demoCardReveal(${i})`);
        await hold(500); await frame('');
        await page.evaluate(`window.__demoCard('')`);
        return;
      }
      // One line for the whole list (short separate lines each start with a clipped onset).
      const said = `${intro} ${listLine(steps)}`;
      await d.caption(said, 0);
      const dur = (lines.get(said)?.dur ?? steps.length) * 1000;
      const introShare = intro.length / said.length;
      for (let i = 0; i < steps.length; i++) {
        const at = dur * (introShare + (1 - introShare) * (i / steps.length));
        await hold(Math.max(0, i === 0 ? at : dur * (1 - introShare) / steps.length));
        await page.evaluate(`window.__demoCardReveal(${i})`);
      }
      if (busyUntil > Date.now()) await hold(busyUntil - Date.now());
      await hold(500);
      await page.evaluate(`window.__demoCard('')`);
    },
    async waitLine() { if (busyUntil > Date.now()) await hold(busyUntil - Date.now()); },
    async cutStart() {
      // Let the current line finish first, or the cut would chop it and overlap the next one.
      if (busyUntil > Date.now()) await hold(busyUntil - Date.now());
      cutFrom = (Date.now() - t0) / 1000;
    },
    cutEnd() {
      const [a, b] = [cutFrom + 0.3, (Date.now() - t0) / 1000 - 0.2];
      if (b - a > 0.5) cuts.push([a, b]); // nothing to cut if loading finished while the line played
    },
    async docsReady() {
      await page.waitForFunction(
        "document.querySelectorAll('.tabs button').length > 0 && document.querySelectorAll('.tabs button.loading').length === 0",
        null, { timeout: 60000 });
    },
  };

  async function frame(label: string) {
    const img = `${String(board.length + 1).padStart(2, '0')}.png`;
    await page.waitForTimeout(350);
    await page.screenshot({ path: join(boardDir, img) });
    board.push({ img, step: currentStep, label, line: currentLine });
  }

  let failed: unknown = null;
  try {
    await page.goto(DEMO_URL, { waitUntil: 'networkidle' }); // scripted agent, no saved state: repeatable takes
    await page.mouse.move(pos.x, pos.y);
    await hold(600);
    await page.evaluate(`(() => { const f = document.createElement('div'); f.id = 'demo-flash'; f.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#f0f'; document.body.appendChild(f); return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); })()`);
    flashAt = (Date.now() - t0) / 1000;
    await hold(500);
    await page.evaluate(`document.getElementById('demo-flash').remove()`);
    await script(d);
    if (busyUntil > Date.now()) await hold(busyUntil - Date.now());
    await hold(900); // don't end on the last syllable
    await d.caption('', 300);
    if (errors.length) throw new Error('page errors: ' + errors.join(' | '));
  } catch (e) {
    failed = e;
    await page.screenshot({ path: join(OUT, `${name}.failed.png`) }).catch(() => {});
  }
  await context.close();
  await browser.close();
  if (failed) throw failed;
  if (storyboard) { writeStoryboard(name, board, boardDir); return; }

  const webm = join(tmp, readdirSync(tmp).find((f) => f.endsWith('.webm'))!);
  renameSync(webm, join(OUT, `${name}.webm`));
  rmSync(tmp, { recursive: true, force: true });
  const lag = flashTime(join(OUT, `${name}.webm`)) - flashAt; // the video's clock against ours
  console.log(`video clock is off by ${(lag * 1000) | 0} ms`);
  for (const c of cuts) { c[0] = c[0] === 0 ? 0 : c[0] + lag; c[1] += lag; }
  for (const s of spokenAt) s.t += lag;
  encode(name, cuts);
  if (spokenAt.length) mixNarration(name, cuts, spokenAt);
  console.log(`recorded ${name}${cuts.length ? ` (cut ${cuts.map(([a, b]) => (b - a).toFixed(1) + 's').join(', ')})` : ''}`);
}

/** When the magenta flash first shows in the raw recording, in seconds. */
function flashTime(webm: string) {
  const fps = 50, raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-t', '12', '-i', webm, '-vf', `fps=${fps},scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 });
  for (let i = 0; i < raw.length / 3; i++) if (raw[i * 3] > 180 && raw[i * 3 + 1] < 90 && raw[i * 3 + 2] > 180) return i / fps;
  throw new Error('no sync flash in the recording');
}

function encode(name: string, cuts: [number, number][] = []) {
  const src = join(OUT, `${name}.webm`);
  const keep = cuts.length
    ? `select='not(${cuts.map(([a, b]) => `between(t,${a.toFixed(2)},${b.toFixed(2)})`).join('+')})',setpts=N/FRAME_RATE/TB,`
    : '';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-vf', `${keep}fps=25`, '-c:v', 'libx264', '-crf', '26', '-preset', 'slow',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(OUT, `${name}.mp4`)]);
  // A short preview for the README: the opening only, small enough to load with the page
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '3.5', '-t', '15', '-i', join(OUT, `${name}.mp4`), '-vf',
    'fps=8,scale=640:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
    join(OUT, `${name}.gif`)]);
  rmSync(src);
}

/** Place each line at its time in the edited video (shifted by the cuts before it) and mix it in. */
function mixNarration(name: string, cuts: [number, number][], at: { t: number; wav: string }[]) {
  const edited = (t: number) => t - cuts.reduce((sum, [a, b]) => sum + (t > a ? Math.min(t, b) - a : 0), 0);
  const mp4 = join(OUT, `${name}.mp4`);
  const tmp = join(OUT, `${name}.narrated.mp4`);
  const inputs = at.flatMap(({ wav }) => ['-i', wav]);
  const delays = at.map(({ t }, i) => `[${i + 1}:a]adelay=${Math.round(edited(t) * 1000)}:all=1[a${i}]`).join(';');
  // Mix first, then apply one fixed gain. A dynamic normalizer (loudnorm) ramps up after each
  // silence and swallows the first syllable of every line.
  const wav = join(OUT, `${name}.narration.wav`);
  const mix = `${delays};${at.map((_, i) => `[a${i}]`).join('')}amix=inputs=${at.length}:normalize=0[aout]`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', mix.replace(/\[(\d+):a\]/g, (_, n) => `[${Number(n) - 1}:a]`), '-map', '[aout]', wav]);
  const peak = Number(/max_volume: (-?[\d.]+) dB/.exec(execFileSync('ffmpeg', ['-i', wav, '-af', 'volumedetect', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString()
    + '')?.[1] ?? NaN);
  const gain = Number.isFinite(peak) ? -1.5 - peak : 0;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp4, '-i', wav, '-filter_complex', `[1:a]volume=${gain.toFixed(2)}dB[aout]`,
    '-map', '0:v', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', tmp]);
  rmSync(wav);
  renameSync(tmp, mp4);
}

/** One page to review shots before recording: frame, step, highlight label, narration, estimated time. */
function writeStoryboard(name: string, board: { img: string; step: string; label: string; line: string }[], dir: string) {
  const esc = (t: string) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
  const secs = (t: string) => (t.split(/\s+/).filter(Boolean).length / (135 * SPEED)) * 60;
  const seen = new Set<string>();
  let total = 0;
  const rows = board.map((b, i) => {
    const newLine = b.line && !seen.has(b.line);
    if (newLine) { seen.add(b.line); total += secs(b.line) + GAP_MS / 1000; }
    return `<section><div class="n">${i + 1}</div><img src="${b.img}"><div class="meta"><div class="step">${esc(b.step)}</div>`
      + `${b.label ? `<div class="label">강조: “${esc(b.label)}”</div>` : '<div class="label none">강조 표시 없음</div>'}`
      + `<p class="line">${newLine ? `“${esc(b.line)}” <span>약 ${secs(b.line).toFixed(1)}초</span>` : '<em>(같은 대사가 이어짐)</em>'}</p></div></section>`;
  }).join('\n');
  writeFileSync(join(dir, 'index.html'), `<!doctype html><meta charset="utf-8"><title>스토리보드</title>
<style>body{font:15px/1.5 -apple-system,system-ui,sans-serif;margin:32px;color:#18181b;background:#fafafa}h1{font-size:22px;margin:0 0 4px}
.sub{color:#71717a;margin:0 0 24px}section{display:grid;grid-template-columns:40px 640px 1fr;gap:18px;align-items:start;background:#fff;border:1px solid #ebebed;border-radius:12px;padding:16px;margin-bottom:14px}
.n{font-weight:600;color:#7a5d14;font-size:20px}img{width:640px;border:1px solid #ebebed;border-radius:6px}.step{font-weight:600}.label{color:#123e6b;margin:6px 0}.label.none{color:#a1a1aa}
.line{margin:8px 0 0}.line span{color:#71717a;font-size:13px}em{color:#a1a1aa}</style>
<h1>Printmaking 소개 영상 스토리보드</h1><p class="sub">장면 ${board.length}개. 대사만 약 ${Math.round(total)}초이고, 화면 동작 시간이 조금 더 붙어. 대사는 영어, 네 목소리로 들어가.</p>
${rows}`);
  console.log(`storyboard: ${join(dir, 'index.html')}`);
}
