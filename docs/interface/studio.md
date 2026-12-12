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
