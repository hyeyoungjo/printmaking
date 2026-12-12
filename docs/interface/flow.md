# Flow — printmaking.hyeyoungjo.com

## 0. Arrival `/`
- The editor opens at once, empty. There is no start page. **About** (top left) explains what the app is, shows both ways through (photo, negative, cyanotype; photo, positive, screen print)
  with one artwork, and opens that artwork as an editable project. Saved work is under **Open**.

## 1. Photo → Film `/film`
One editor screen. Canvas = the sheet of paper. (Squoosh layout, Photopea layers.)

### 1a. Empty state
- Sees: blank sheet, drop zone "Drop photos (JPG, PNG, HEIC)".
- Does: drop/choose photos → 1b.

### 1b. Editor
Workbench = the film being made. Preview = what that film prints. Export saves the workbench exactly as it looks.
The settings panel shows the settings of the selected layer, and nothing else. No fixed order of steps.
The lines between panels drag to resize them (remembered; double-click resets). Film and Transform are one line each. The other tools fold, only when clicked, and show their value when closed. Cutout starts open, the rest closed, so nothing scrolls at first.
- **Top bar**: project name, save state, **About**, **New**, **Open**, **Save project** (to edit again), **Export image** (to print). One project is one sheet of paper.
  Work saves itself in this browser. **Save project** makes one `.printmaking` file with the photos and every setting, to edit again anywhere.
- **Left: Layers**: photos front to back, **Paper** always at the bottom. Show/hide, reorder, remove, add.
  Photos land in a grid by default (paper direction and columns chosen so they print largest);
  placing one by hand stops that, and **Arrange in a grid** brings it back.
- **Workbench**: drag to move, corners to scale, round handle to rotate, brush. Zoom: pinch or ⌘/Ctrl + wheel around the pointer, − / + buttons, Fit.
- **Preview** (live, never changes the work, same gray as the workbench): two stages, one above the other.
  **Film**: the sheet on transparency, see-through where it is white. **Print**: what that film makes as a **Cyanotype** or a
  **Screen print**, in Prussian blue with a brushed, slightly bled look taken from real prints (preview only), hung to dry; or flat in the screen frame, where a squeegee pours and pulls the ink on each new color and can be dragged. Paper color for both, six ink pots and a mixer for screen print only (green at first: the film is black, the ink is any color). Says when photos will print inverted or a screen print
  still has grays, with a warning icon, a one-click fix and **Ignore**; warnings never block export. One zoom for both, top right like the workbench's.
- **Settings, photo selected**: **Film** (positive / negative, per photo), Transform (flip, rotate 90°), Cutout (edge, softness, fix by hand with + Keep / − Erase), Halftone per photo (off / dots / lines / solid, shown on the workbench), Contrast
  (levels, Auto, texture), Saturation (and how light each color prints).
- **+ Pattern** (goes behind the photos): eight ornaments drawn from formulas, no borrowed artwork. Size, thickness, Shuffle for a new variation. **Cut to shape** with scissors (trace, the inside stays) or the keep / erase brush.
  **Make your own**: draw one tile, or repeat a photo with its cutout; grid, brick or mirrored.
- **+ Draw** (goes on top): pen, dots, leaves and lace brushes, black or white ink, size, symmetry (vertical, horizontal) or kaleidoscope (4, 6, 8, 12), each shown as a picture, undo.
  Both are vector, cover the sheet until moved by hand, and stay out of the photo grid and its warnings.
- **Settings, Paper selected** (or click empty paper): size (Letter, A4, A5, Legal, Tabloid, A3), direction, background (white or black film).
- States: cutout model first download (progress, size shown, cached after); processing spinner on the layer; error "Cutout failed — retry"; unsupported file message.
- Editing earlier choices: every setting stays live; select any layer to change it again (non-destructive).

## 2. Export (dialog)
- Sees: a picture of the workbench, which is exactly what is saved. **PDF | PNG**, 300 / 600 dpi.
  Off by default: mirror, exposure test strip, registration marks.
- Does: download, or send to the printer.
- Borrows: Cyanotype Effect (print width, DPI, step wedge).

## Loupe
- Where the preview is too small to draw halftone dots or lines, a printer's loupe beside the print shows them enlarged. It follows the pointer.
- Film and print zoom and move together, so both always show the same spot.

## Adding
- A photo goes straight onto the sheet. HEIC becomes JPG on the way in, so a project opens in every browser.
- A video opens **Pick a frame**: scrub, step by one frame, **Use this frame**. Only that frame is kept.

## Small screens
- One bar (name, **Menu**, **Export image**), the workbench, and three tabs at the bottom.
- **Layers** and **Edit** rise under the workbench, so changes show as they are made. **Preview** fills the middle. Tapping an open tab closes it.
