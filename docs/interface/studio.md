# Virtual studio

Printmaking becomes a studio you walk through in first person. The image editor is one of its stations: the film
you design there is the film you print with here. Branch `studio`; route `#/studio` (or `#/studio/<project id>`).

Reference: [pet-the-cat](https://pet-the-cat.pages.dev/). Borrow: one scene fills the screen, the material answers
the gesture, almost no text, sound. Add: a first-person room, and a print at the end that shows how you worked.

## What real printmakers do (research, 2026-12-11)

### Cyanotype
| Step | Real practice | In the studio |
|---|---|---|
| Mix | Equal parts A (ferric ammonium citrate, ~25 g/100 ml, green) and B (potassium ferricyanide, ~10 g/100 ml, orange-red), under dim tungsten light, gloves and apron | pour A, pour B into the cup |
| Coat | hake or foam brush, quick even strokes, paper taped down; the solution is yellow-green | drag the brush; it runs dry and streaks, dip again |
| Dry | flat or hanging in the dark, 30-60 min (a hair dryer shortens it) | drying drawer, clock runs 40 min in seconds |
| Expose | contact frame: paper, negative, glass. Sun 5-20 min, UV unit 3-7 min. Judged by color: yellow-green → green → blue-gray → bronzed slate when done | open the blind, 1 s = 1 min, watch the margin |
| Wash | running water about 5 min, until no yellow runs off. Too long erodes the image | tray under the tap; move the water over the print |
| Oxidize | deepens over 24 h while drying; a dip in 3% hydrogen peroxide does it at once | optional peroxide tray |
| Dry | on a line | clips, drips, next day |

### Screen print
| Step | Real practice | In the studio |
|---|---|---|
| Coat the screen | degreased mesh; photo emulsion drawn up both sides with a scoop coater, under yellow safelight | one pull up each side |
| Dry | flat in the dark, 1 h or more (cabinet: ~30 min) | cabinet, clock |
| Expose | film positive against the mesh, UV unit, start around 5 min (step test) | lid down, timer |
| Wash out | unexposed emulsion stays water-soluble: wet both sides, then spray until the image opens | spray hose at the sink |
| Print | hinge clamps, small off-contact gap; flood stroke to fill the mesh, then one firm print stroke with the squeegee at 60-75° | pour ink, flood, pull |
| Rack | prints dry on a rack; wash the screen before the ink dries in it | rack |

## Direction (2026-12-12, from the user's own classes)
- **Four processes, the ones the user has learned**: cyanotype, screen print, monotype from a plexiglass plate (found
  objects such as plants and plastic, oil-based ink, etching press), monotype from a gel plate (magazine transfer,
  acrylic paint, rubbed by hand). A new one is added each time the user learns it.
- **Modular.** The floor plan is data: a station has a kind, a place and a direction. A process is a list of steps,
  each naming the station it needs, so stations are shared (rack, sinks, UV unit) and a new process adds only its
  own steps and any station that is missing. Moving furniture never touches a process.
- **It explains itself, like a good first-person game.** No dialogs, no paragraphs. The next thing to use stands out
  in the room, tools snap to where they go, materials answer at once, and a short gesture is shown only when someone
  is stuck. Text is the last resort.
- **The room**: a closed darkroom (door, red safelight, fan, its own rack, UV unit for paper and screens); a large
  central table under glass, kept clean; an etching press; a wide shallow sink for soaking paper and washing
  cyanotypes, a clean sink, a dirty sink with orange hand cleaner; towels and cloths in reach everywhere. Cleaning up
  is the last step of each inky process.
- Dressed from the start: apron and gloves on.
- **Look**: a small print studio, warm but modern, kept spotless. Light birch and white cabinets, steel, glass; slim linear
  LED lights. Nothing rusty, antique, ornamental or ink-splattered. Sinks and tables are closed with cabinets below.
- **Plan**: the user's own sketch of their class studio (2026-12-12): worktops and sinks along the walls, a towel table
  between the two sinks for blotting paper, the press, six tables in the middle, racks and the UV unit by the curtain
  door, and a darkroom behind it. Three of the six middle tables are left empty for processes not learned yet.
- **Paper is made, not given**: sheets come out of the flat drawers under the tables and are torn to size against a
  ruler, which leaves the soft deckle edge of printmaking paper. It is the first step of every process, and the torn
  edge stays on the finished print.
- Coating can be done with a hake brush (streaks, rough edge) or a foam brush (smooth, thin).
- Simple tools are modelled in code from the user's photos (`src/studio/props/`); complex ones come from Tripo.
- Models come from pictures the user has approved, one object per picture (`studio-props/`, not in git).

## How it is built
- `src/studio/`, its own chunk: the editor downloads none of it. three.js, WebGL2. No model or sound files: geometry,
  textures and sound are made in code.
- One state map per sheet (RGBA, 512 px): coat, wetness, light dose, unwashed stain. Brush, sun and water write into
  it on the GPU; one function turns it into the color seen on the table, under water and on the line.
- Rendering stops when nothing moves. Resolution follows the frame time. Shadows are drawn once.
- Walk: click to look around (pointer lock), WASD or arrows, click or E to use. Touch: left thumb walks, right thumb
  looks, tap to use. At a station the view settles over the work and the pointer becomes the tool.

## Progress
(kept up to date while building)
- 2026-12-11: room, walking, apron, HUD. Cyanotype works end to end: print film, mix, coat (brush runs dry), dry in the
  drawers, contact frame and blind, wash tray with tap, peroxide, line, saved picture. Checked by `demos/studio-walk.ts`,
  which plays the whole process and saves a picture of each step.
- 2026-12-11: screen print works end to end: scoop coater, drying drawer, exposure unit, spray washout, press with ink
  pots and squeegee (flood stroke, print stroke), drying rack, saved picture. Checked by `demos/studio-silk.ts`.
- Measured: 60 fps at 1.5x on an M4; without a graphics card (SwiftShader) the resolution steps down to 0.8x and it
  holds about 54 fps. 25-70 draw calls, about 1,200 triangles, the studio chunk is 165 kB gzipped. Touch (thumb stick,
  drag to look, tap) and real mouse input were driven through Playwright.
- Previews: `docs/demos/studio-cyanotype.mp4`, `docs/demos/studio-screenprint.mp4` (the test walks, recorded; no sound),
  and the two prints they made: `studio-cyanotype-print.jpg`, `studio-screenprint-print.jpg`.
- Try it: `npx vite --port 5179`, then open `http://localhost:5179/#/studio`. The editor has a **Studio** button.
- The branch is not merged: `main` deploys to the public site, so that waits for a yes.
- Prep is part of it: apron, then gloves (the thumb you see on what you carry turns glove-blue). Stations pull the eye
  back on narrow screens so every tool is in view. A bell rings at the usual exposure time (12 min sun, 5 min UV).
- Not done: nothing is remembered after a reload; washing the ink out of the screen; more than one color on a print;
  hands; a phone has not been tried for real.
- 2026-12-12: **the new room** (`src/studio/room/`), next to the old one until the processes have moved in: open
  `http://localhost:5179/?room#/studio` on the dev server. `plan.ts` is the floor plan as data; the walls, closed cabinets, sinks,
  glass-topped tables, racks and lamps are built from it and merged by material. Corner shade is ray-cast once at the
  start, and steel reflects a capture of this room. A curtain opens as you come near; behind it the light turns red.
  A mirror by the aprons shows the whole of you, and your own eyes see the same body without its head.
  Shaped objects are model files kept outside the repository for now; a missing one is skipped. Pictures:
  `demos/room-look.ts`. Measured on an M4: 2 s to load, 35 draw calls, about 145,000 triangles, 60 fps, also at the mirror.
- 2026-12-12: **cyanotype works end to end in the new room** (`?room`). The steps are the ones written for the first
  studio; each station now asks a `Zone` where it stands (`cyano.ts`), so another room can move it without touching
  the step (`room/steps/cyano.ts`). New: paper is torn to size against a ruler first (`room/steps/paper.ts`) and keeps
  its deckle edge; coating is under an amber lamp in the darkroom; drying on the dark rack; exposure under a UV lamp
  (about 5 minutes); washing in the wide shallow sink; drying on the rack, whose trays lift. The room also has opening
  drawers and doors, a press whose wheel carries the bed and whose felts fold back over the roller, a recorded walk on
  the user's own body, light kept to its room, light bounced between walls, and a view of the Flatirons.
  Checked by `demos/room-cyano.ts` (plays every step, the tearing with the real mouse) and, for the first studio,
  `demos/studio-walk.ts` and `demos/studio-silk.ts`, which still pass.
- Not done in the new room: screen print, plexiglass monotype, gel plate monotype; first-person hands (the body is
  there, the hands that hold a brush are not); remembering anything after a reload; a real phone.
- 2026-12-12 (later): **all four processes work in the new room**: cyanotype, screen print (`demos/room-silk.ts`),
  monotype on plexiglass through the press and monotype on a gel plate rubbed with a baren (`room/steps/mono.ts`,
  `demos/room-mono.ts`). The monotypes share the torn paper with the cyanotype, take ink from ten jars or six tubes,
  and print whatever lies on the plate: leaves, lace, a magazine page. Coating can be done with the hake or the foam
  brush. Your own right arm holds the tool at each station (`room/hands.ts`: the forearm and hand of the body model,
  closed in a grip, reaching from the shoulder with a bent elbow; hidden when the tool is out of reach).
  Measured: opens in about 5 s on an M4 and holds 60 fps; without a graphics card it opens in about 28 s (the bounced
  light is skipped there) at about 20 fps.
- Not done: remembering anything after a reload; damp paper for the press; cleaning up as a step; a second colour
  on one screen print; sound checked by ear; a real phone. The Steps list in the top bar still names only two processes.
- 2026-12-12 (night): ink is a material now (`room/steps/mono.ts`). It is dabbed on a glass slab, rolled out there
  until it is an even pebbled skin, and only then rolled onto the plate. Roller and surface exchange ink toward the
  same film thickness; thickness is kept apart from colour, so a dab is a pile and a rolled film is thin; colours mix
  as pigments (geometric mean), on the slab and on the plate, and the roller carries what it rolled through. The
  plate keeps a ghost after printing until it is wiped; paper for the press is misted and blotted first.
  Also: the cyanotype is exposed on the UV unit itself (no separate lamp); pouring comes from the bottle's mouth; the
  brush can be put down and paper put back; the film you printed is in your left hand; a map appears once a process
  is chosen in Steps, marks where to go next, and a click on it puts you at that table at once; the corner text is
  gone; finished prints are kept in the browser and lie on the second rack after a reload; the view from the windows
  has ground and sky beyond the picture.
- Not done: a second colour on a screen print (it needs a second film from the editor: one stencil per colour);
  washing the screen after printing; sound checked by ear; a real phone.
- 2026-12-12 (late): **a screen print in two colours.** In the image editor each layer of a screen print can be given
  colour 1 or 2 (the round button on its row); the export dialog then makes one film per colour, with registration
  marks on by default. In the studio the first colour is printed and racked, the screen is taken out, washed back to
  bare mesh, coated and exposed again with the second film, and the dried print goes back under it for the second
  ink, which lets a little of the first show through. `TWO=1 npx tsx demos/room-silk.ts` plays it (`?two` makes a
  second film from the front layer for trying it). The editor does not yet preview the two inks together.
