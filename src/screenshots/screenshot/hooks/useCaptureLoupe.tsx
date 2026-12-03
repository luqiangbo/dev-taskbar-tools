import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Card, Tag } from "antd";
import { MousePointer2 } from "lucide-react";
import { calculatePickerPosition } from "../components/pickerGeometry";
import { PICKER_LENS_SIZE } from "../components/pickerState";
import { pickerPixel } from "../components/captureInteraction";
import {
  formatPickerColor,
  type ColorCopyFormat,
  type PickerSample,
} from "../components/pickerColor";

const UNIFIED_LOUPE_BOUNDS = { width: 256, height: 220 };

interface Options {
  enabled: boolean;
  initialPoint?: { x: number; y: number };
  generation: number;
  image: HTMLImageElement | null;
  format: ColorCopyFormat;
  grid?: boolean;
  magnification?: number;
  hints?: boolean;
  allowArrowNudge?: boolean;
  copy: (sample: PickerSample) => Promise<void>;
  changeFormat: (format: ColorCopyFormat) => void;
  onError: (message: string) => void;
}

/** Samples the frozen source, never the dimmed overlay or a cropped editor canvas. */
export function useCaptureLoupe(options: Options) {
  const latest = useRef(options);
  latest.current = options;
  const [sample, setSample] = useState<PickerSample | null>(null);
  const [copied, setCopied] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sampleRef = useRef<PickerSample | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const request = useRef(0);
  useEffect(() => {
    const track = (event: PointerEvent) => {
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
    };
    window.addEventListener("pointermove", track, { capture: true, passive: true });
    return () => window.removeEventListener("pointermove", track, true);
  }, []);
  useEffect(() => {
    let frame = 0,
      timer = 0,
      shiftOnly = false,
      buttons = 0;
    let point: { x: number; y: number } | null =
      lastPointerRef.current ?? options.initialPoint ?? null;
    let pixelPoint: { x: number; y: number } | null = null;
    let disposed = false;
    sampleRef.current = null;
    setSample(null);
    setCopied(false);
    const sampler = document.createElement("canvas");
    sampler.width = sampler.height = 1;
    const context = sampler.getContext("2d", { willReadFrequently: true });
    const flush = () => {
      frame = 0;
      const current = latest.current;
      if (!current.enabled || !current.image || !context || (!point && !pixelPoint)) return;
      const imageWidth = current.image.naturalWidth;
      const imageHeight = current.image.naturalHeight;
      if (imageWidth <= 0 || imageHeight <= 0) return;
      const pixel =
        pixelPoint ??
        pickerPixel(
          point!.x,
          point!.y,
          imageWidth,
          imageHeight,
          window.innerWidth,
          window.innerHeight,
        );
      pixelPoint = pixel;
      const anchor = point ?? {
        x: ((pixel.x + 0.5) * window.innerWidth) / imageWidth,
        y: ((pixel.y + 0.5) * window.innerHeight) / imageHeight,
      };
      try {
        context.clearRect(0, 0, 1, 1);
        context.drawImage(current.image, pixel.x, pixel.y, 1, 1, 0, 0, 1, 1);
        const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
        const value: PickerSample = {
          red,
          green,
          blue,
          imageX: pixel.x,
          imageY: pixel.y,
          hex: [red, green, blue]
            .map((v) => v.toString(16).padStart(2, "0"))
            .join("")
            .toUpperCase(),
          ...calculatePickerPosition(
            anchor.x,
            anchor.y,
            window.innerWidth,
            window.innerHeight,
            UNIFIED_LOUPE_BOUNDS,
          ),
        };
        sampleRef.current = value;
        setSample(value);
      } catch (error) {
        current.onError(`像素读取失败：${String(error)}`);
      }
    };
    const move = (event: PointerEvent) => {
      buttons = event.buttons;
      if (buttons) shiftOnly = false;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(".wx-toolbar, .tool-options, .ant-popover, .ant-dropdown, input, textarea")
      )
        return;
      point = { x: event.clientX, y: event.clientY };
      pixelPoint = null;
      if (!frame) frame = requestAnimationFrame(flush);
    };
    const keydown = (event: KeyboardEvent) => {
      const current = latest.current;
      if (
        !current.enabled ||
        event.isComposing ||
        event.key === "Process" ||
        event.defaultPrevented ||
        (event.target instanceof Element &&
          event.target.closest(
            'input, textarea, [contenteditable="true"], [role="dialog"], [role="menu"]',
          ))
      )
        return;
      if (
        event.key === "Shift" &&
        !event.repeat &&
        !buttons &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey
      )
        shiftOnly = true;
      else if (event.key !== "Shift") shiftOnly = false;
      if (
        current.allowArrowNudge &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey &&
        (event.key === "ArrowUp" ||
          event.key === "ArrowDown" ||
          event.key === "ArrowLeft" ||
          event.key === "ArrowRight")
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const step = event.shiftKey ? 10 : 1;
        const image = current.image;
        if (!image || image.naturalWidth <= 0 || image.naturalHeight <= 0) return;
        const baseLogical = point ?? lastPointerRef.current;
        const basePixel =
          pixelPoint ??
          (baseLogical
            ? pickerPixel(
                baseLogical.x,
                baseLogical.y,
                image.naturalWidth,
                image.naturalHeight,
                window.innerWidth,
                window.innerHeight,
              )
            : null);
        if (!basePixel) return;
        const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
        const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
        pixelPoint = {
          x: Math.max(0, Math.min(image.naturalWidth - 1, basePixel.x + dx)),
          y: Math.max(0, Math.min(image.naturalHeight - 1, basePixel.y + dy)),
        };
        point = {
          x: ((pixelPoint.x + 0.5) * window.innerWidth) / image.naturalWidth,
          y: ((pixelPoint.y + 0.5) * window.innerHeight) / image.naturalHeight,
        };
        lastPointerRef.current = point;
        flush();
        return;
      }
      if (
        event.key.toLowerCase() !== "c" ||
        event.shiftKey ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey
      )
        return;
      flush();
      const value = sampleRef.current;
      if (!value || event.repeat) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const id = ++request.current;
      void current
        .copy(value)
        .then(() => {
          if (disposed || id !== request.current) return;
          setCopied(true);
          window.clearTimeout(timer);
          timer = window.setTimeout(() => {
            if (!disposed) setCopied(false);
          }, 900);
        })
        .catch((error) => {
          if (!disposed && id === request.current)
            current.onError(`颜色复制失败：${String(error)}`);
        });
    };
    const keyup = (event: KeyboardEvent) => {
      if (event.key !== "Shift") return;
      if (
        event.isComposing ||
        (event.target instanceof Element &&
          event.target.closest('input,textarea,[contenteditable="true"]'))
      ) {
        shiftOnly = false;
        return;
      }
      if (shiftOnly && !buttons && !event.ctrlKey && !event.altKey && !event.metaKey) {
        const formats: ColorCopyFormat[] = ["hex", "rgb", "hsl", "hsv", "css"];
        latest.current.changeFormat(
          formats[(formats.indexOf(latest.current.format) + 1) % formats.length],
        );
      }
      shiftOnly = false;
    };
    const blur = () => {
      shiftOnly = false;
      buttons = 0;
    };
    const down = (event: PointerEvent) => {
      buttons = event.buttons;
      shiftOnly = false;
    };
    const up = (event: PointerEvent) => {
      buttons = event.buttons;
    };
    if (options.enabled) {
      if (point) frame = requestAnimationFrame(flush);
      window.addEventListener("pointermove", move, true);
      window.addEventListener("pointerdown", down, true);
      window.addEventListener("pointerup", up, true);
      window.addEventListener("keydown", keydown, true);
      window.addEventListener("keyup", keyup, true);
      window.addEventListener("blur", blur);
    }
    return () => {
      disposed = true;
      request.current++;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("keydown", keydown, true);
      window.removeEventListener("keyup", keyup, true);
      window.removeEventListener("blur", blur);
    };
  }, [options.enabled, options.generation]);

  useLayoutEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context || !sample || !options.image) return;
    const size = PICKER_LENS_SIZE;
    const count = Math.max(7, Math.round(size / (options.magnification ?? 10))) | 1;
    const left = sample.imageX - Math.floor(count / 2),
      top = sample.imageY - Math.floor(count / 2);
    context.clearRect(0, 0, size, size);
    context.imageSmoothingEnabled = false;
    context.drawImage(options.image, left, top, count, count, 0, 0, size, size);
    if (options.grid !== false) {
      context.strokeStyle = "rgba(128,128,128,.35)";
      context.lineWidth = 0.5;
      context.beginPath();
      for (let i = 0; i <= count; i++) {
        const p = (i * size) / count;
        context.moveTo(p, 0);
        context.lineTo(p, size);
        context.moveTo(0, p);
        context.lineTo(size, p);
      }
      context.stroke();
    }
    const cell = size / count;
    const center = (size - cell) / 2;
    context.strokeStyle = "#ffffff";
    context.lineWidth = 2;
    context.strokeRect(center, center, cell, cell);
    context.strokeStyle = "#171717";
    context.lineWidth = 1;
    context.strokeRect(center - 1, center - 1, cell + 2, cell + 2);
  }, [sample, options.image, options.grid, options.magnification]);

  return options.enabled && sample ? (
    <div
      className="picker-panel-host"
      style={{
        position: "fixed",
        left: sample.left,
        top: sample.top,
        zIndex: 45,
        pointerEvents: "none",
      }}
    >
      <Card
        size="small"
        className="picker-panel"
        title={
          <span className="picker-panel__title">
            <MousePointer2 size={14} />
            像素取色
          </span>
        }
        extra={<Tag bordered={false}>{copied ? "已复制" : "跟随"}</Tag>}
      >
        <div className="picker-panel__workspace">
          <div className="picker-panel__lens">
            <canvas ref={canvas} width={PICKER_LENS_SIZE} height={PICKER_LENS_SIZE} />
          </div>
          <div className="picker-panel__tools">
            <div className="picker-panel__coordinates" aria-label="像素坐标">
              <span>
                <em>X</em>
                {sample.imageX}
              </span>
              <span>
                <em>Y</em>
                {sample.imageY}
              </span>
            </div>
            <div className="picker-panel__rgb" aria-label="RGB 通道值">
              <span>R {sample.red}</span>
              <span>G {sample.green}</span>
              <span>B {sample.blue}</span>
            </div>
          </div>
        </div>
        <div className="picker-panel__readout">
          <div className="picker-panel__color">
            <span style={{ backgroundColor: `#${sample.hex}` }} />
            <code>{copied ? "已复制" : formatPickerColor(sample, options.format)}</code>
          </div>
        </div>
        <div className="picker-panel__hint">C 复制 · Shift 切换格式 · 方向键微调</div>
      </Card>
    </div>
  ) : null;
}
