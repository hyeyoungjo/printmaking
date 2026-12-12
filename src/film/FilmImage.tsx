import { useEffect, useMemo, useRef } from "react";
import Konva from "konva";
import { Image as KImage } from "react-konva";
import { PT_PER_IN, type PhotoLayer } from "./types";
import { DRAW_CELL, halftoneVisible, makeToneFilter } from "./processing";

/** One photo on the sheet, with its halftone or solid black and white drawn at screen resolution. */
export default function FilmImage({ layer: l, image, pixelRatio }: {
  layer: PhotoLayer; image: HTMLCanvasElement; pixelRatio: number;
}) {
  const ref = useRef<Konva.Image>(null);
  const { tones } = l.look;
  const filter = useMemo(() => makeToneFilter(tones, l.width / PT_PER_IN), [tones, l.width]);

  // Draw dots larger than the screen needs and let them scale down; leave them gray when too fine to see.
  const draw = tones.tone === "halftone" && halftoneVisible(tones, pixelRatio * PT_PER_IN)
    ? Math.max(pixelRatio, (DRAW_CELL * tones.halftone.lpi) / PT_PER_IN) : pixelRatio;

  useEffect(() => {
    const n = ref.current!;
    n.clearCache();
    if (tones.tone !== "continuous") {
      n.cache({ x: 0, y: 0, width: l.width, height: l.height, pixelRatio: Math.min(draw, 3000 / Math.max(l.width, l.height)) });
      n.filters([filter as unknown as Konva.Filter]);
    }
    n.getLayer()?.batchDraw();
  }, [image, filter, tones.tone, l.width, l.height, draw]);

  return <KImage ref={ref} image={image} x={l.x} y={l.y} width={l.width} height={l.height} rotation={l.rotation} />;
}
