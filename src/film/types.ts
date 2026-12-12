import type { Art } from "../art/art";

export type Process = "cyanotype" | "screen";
/** How bright each color turns in black and white, -1..1 per channel. Neutrals never change. */
export interface Mix { r: number; g: number; b: number }

/** Hand correction of a cutout. Points and size are fractions of the photo's width, unflipped. */
export interface Stroke { mode: "keep" | "erase"; size: number; points: [number, number][]; inside?: boolean } // inside: the whole traced shape
export interface Brush { mode: Stroke["mode"] | "scissors"; size: number } // size = diameter in screen px

/** How grays become black and clear on the film. */
export interface ToneLook {
  tone: "continuous" | "threshold" | "halftone";
  threshold: number;
  halftone: { lpi: number; angle: number; shape: "dot" | "line" };
}

export interface LayerLook {
  tones: ToneLook;
  saturation: number; // 0..1, on the workbench and the film; a print has one ink
  mix: Mix;
  levels: { black: number; mid: number; white: number }; // mid = 0..1 position between black and white
  localContrast: number; // 0..1
  cutout: { on: boolean; edge: number; soft: number; strokes: Stroke[] }; // edge: -20 shrink .. +20 expand
}

export interface PhotoLayer {
  id: string;
  name: string;
  src: string;
  maskSrc: string | null; // null = cutout not available (prototype: own uploads)
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  flipX: boolean;
  negative: boolean;
  visible: boolean;
  ink?: 1 | 2; // a screen print in two colours needs a film for each: which one this layer goes on (1 when absent)
  look: LayerLook;
  art?: Art; // a pattern or a drawing; src is the picture made from it
}

export type Orientation = "portrait" | "landscape";

export interface Sheet {
  id: string;
  orientation: Orientation;
  auto: boolean; // laid out in a grid until a photo is placed by hand
  layers: PhotoLayer[];
}

/** How the preview turns film into a print. Never changes the film. */
export interface PrintLook {
  process: Process;
  inkColor: string;
  paperColor: string;
}

export type Warning = "inverted" | "grays";

export interface Settings extends PrintLook {
  paper: Paper;
  background: "white" | "black"; // the film where no photo is
  mirror: boolean;
  ignored?: Warning[]; // warnings the user chose to live with
}

export type Paper = "letter" | "a4" | "a5" | "legal" | "tabloid" | "a3";
export const PAPER_IN: Record<Paper, readonly [number, number]> = {
  letter: [8.5, 11], a4: [8.27, 11.69], a5: [5.83, 8.27], legal: [8.5, 14], tabloid: [11, 17], a3: [11.69, 16.54],
};
export const PAPER_NAME: Record<Paper, string> = {
  letter: "Letter", a4: "A4", a5: "A5", legal: "Legal", tabloid: "Tabloid", a3: "A3",
};
export const PT_PER_IN = 72; // sheet coordinates are in points

/** Ink for screen print. The film is always black; its black areas wash open on the screen and let any ink through. */
export const INKS: [string, string][] = [
  ["Green", "#1F8A4C"], ["Red", "#D8432B"], ["Yellow", "#F2B51D"], ["Blue", "#2459B8"], ["Pink", "#E8628F"], ["Black", "#1A1A1A"],
];
export const PRUSSIAN = "#123E6B"; // the only color a cyanotype makes

export const DEFAULT_LOOK: LayerLook = {
  tones: { tone: "continuous", threshold: 128, halftone: { lpi: 18, angle: 22.5, shape: "dot" } },
  saturation: 1,
  mix: { r: 0, g: 0, b: 0 },
  levels: { black: 0, mid: 0.5, white: 255 },
  localContrast: 0,
  cutout: { on: false, edge: 0, soft: 1, strokes: [] },
};
