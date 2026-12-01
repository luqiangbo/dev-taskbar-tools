import { exportToCanvas, getCommonBounds } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { readTextBackdrop, readTextOutline } from "./textTypes";

/** Render screen-anchored annotations into the current crop, clipping outside objects. */
export async function captureAnnotationCanvas(
  api: ExcalidrawImperativeAPI,
  base: HTMLCanvasElement,
  x: number,
  y: number,
) {
  const canvas = document.createElement("canvas");
  canvas.width = base.width;
  canvas.height = base.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("标注合成画布不可用");
  const elements = api.getSceneElements().filter((element) => !element.locked);
  if (!elements.length) return canvas;
  const bounds = getCommonBounds(elements);
  const exportPadding = elements.reduce(
    (padding, element) =>
      element.type === "text"
        ? Math.max(padding, Math.ceil(readTextOutline(element.customData).width / 2))
        : padding,
    0,
  );
  // Paint rounded translucent text capsules behind text annotations that opted in.
  for (const element of elements) {
    if (element.type !== "text") continue;
    const backdrop = readTextBackdrop(element.customData);
    if (!backdrop.enabled) continue;
    const padX = 6;
    const padY = 3;
    const bx = element.x - x - padX;
    const by = element.y - y - padY;
    const bw = element.width + padX * 2;
    const bh = element.height + padY * 2;
    const radius = Math.min(6, bh * 0.3, bw * 0.25);
    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(bx, by, bw, bh, radius);
    } else {
      ctx.rect(bx, by, bw, bh);
    }
    ctx.fillStyle = backdrop.background;
    if (typeof ctx.fill === "function") ctx.fill();
    else ctx.fillRect(bx, by, bw, bh);
    if (typeof ctx.stroke === "function") {
      ctx.lineWidth = 1;
      ctx.strokeStyle = backdrop.border;
      ctx.stroke();
    }
    ctx.restore();
  }
  const annotations = await exportToCanvas({
    elements,
    files: api.getFiles(),
    appState: {
      ...api.getAppState(),
      exportBackground: false,
      exportWithDarkMode: false,
      exportScale: 1,
    },
    exportPadding,
  });
  ctx.drawImage(annotations, bounds[0] - x - exportPadding, bounds[1] - y - exportPadding);
  return canvas;
}
