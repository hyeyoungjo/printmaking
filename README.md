# Printmaking

Turn photos into film for cyanotype and screen printing, in your browser.

**[printmaking.hyeyoungjo.com](https://printmaking.hyeyoungjo.com)**

![One photo as a collage on film, then as a cyanotype and a screen print](public/cover.png)

[![Watch the image editor video](docs/demos/image-editor.gif)](docs/demos/image-editor.mp4)

[Watch the video with sound](docs/demos/image-editor.mp4) (1.5 min)

Your images stay in your browser. Nothing is uploaded.

## What it does

- **Film**: positive or negative, per photo. The preview shows the film and the print it will make, as a cyanotype or a screen print in any ink.
- **Cutout**: removes the background automatically, then lets you fix it with a brush.
- **Contrast, halftone, saturation**: levels, dots, lines or solid black and white, and how light each color prints.
- **Patterns**: eight ornaments drawn from formulas, or make your own from one tile or a photo. Cut them to any shape.
- **Draw**: pen, dots, leaves and lace, with symmetry and a kaleidoscope.
- **Add**: JPG, PNG, iPhone photos (HEIC, converted to JPG in the browser), or one frame picked from a video.
- **Export image**: PDF or PNG at the paper's real size, 300 or 600 dpi. Optional mirroring, exposure test strip and registration marks.

Work saves itself in your browser. **Save project** makes one `.printmaking` file you can open again on any computer.

Print the PDF on transparency film at **100% scale**.

## Run it yourself

Needs [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run dev
```

`npm run build` writes a static site to `dist/`. Every push to `main` deploys it to GitHub Pages.

## How the cutout works

The first cutout downloads a model (88 MB) from Hugging Face and keeps it in the browser. It then runs on your own processor. Only the model is downloaded; nothing is uploaded.

## Credits

- Cutout model: [IS-Net](https://github.com/xuebinqin/DIS), in the [ONNX version by IMG.LY](https://huggingface.co/imgly/isnet-general-onnx) (MIT)
- [ONNX Runtime Web](https://onnxruntime.ai) (MIT), [Konva](https://konvajs.org) (MIT), [React](https://react.dev) (MIT)
- HEIC photos: [libheif](https://github.com/strukturag/libheif), through [libheif-js](https://github.com/catdad-experiments/libheif-js) (LGPL 3.0), loaded only when a HEIC is added
- Lettering: [Shantell Sans](https://shantellsans.com) (SIL Open Font License 1.1)

## License

The code is [MIT](LICENSE). The photo and artwork in `public/samples` and the pictures above are © Hye-Young Jo and are not covered by that license.
