# Interface decisions

Approved 2026-12-11. Reopen only with a reason that is not listed here.

## Kept
- **Workbench = the film being made. Preview = what it becomes. Export = the workbench exactly as it looks.**
  The preview never changes the work. Film and print are shown separately, one above the other.
- **The settings panel shows the selected layer's settings only.** Paper is the bottom layer and owns size, direction and background.
- **Film, cutout, contrast, halftone, saturation and transform belong to each photo**, so one sheet can mix negatives and positives.
- One project is one sheet. New and Open replace sheets. Work saves itself in the browser; a `.printmaking` file carries it elsewhere.
- Photos land in a grid until one is placed by hand.
- Tools fold only when clicked. Panel edges drag. Workbench and preview share one gray, so tones are judged fairly.
- Warnings have an icon, a one-click fix and Ignore. They never block export.
- Look: a print studio. Marker lettering (Shantell Sans), masking-tape labels, press-bed grid (one square = one inch),
  drying line for cyanotype, wooden screen and squeegee for screen print.
- Everything runs in the browser, on any computer. No account, no upload.
- **Film and print are shown at one scale.** They touch when exposed, so the picture is the same size on both and only the paper is larger.
- **Film keeps what the photo tools did, color included.** Black and white is the Saturation tool's job, not a separate film setting.

## Rejected
- A start page: people come to use the tool, so it opens right away. The introduction is behind **About**.
- Fixed steps (arrange, adjust, film): collage goes back and forth.
- One canvas switching between color, print and negative: workbench and preview became impossible to tell apart.
- Side by side and Fill buttons: the grid already does both.
- Tools that fold by themselves.
- Choosing the blue of a cyanotype: chemistry decides it.
- Green cutting mat: belongs to a craft room, not a print studio.
- BiRefNet lite and BEN2 for cutouts: sharper, but 7 to 10 GB of memory. IS-Net (MIT, 88 MB) runs everywhere; the brush fixes its mistakes.
