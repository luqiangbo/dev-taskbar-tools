import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { afterEach, describe, expect, it, vi } from "vitest";
import { captureAnnotationCanvas } from "./captureAnnotationCanvas";

const { exportToCanvas, getCommonBounds } = vi.hoisted(() => ({
  exportToCanvas: vi.fn(),
  getCommonBounds: vi.fn(),
}));
vi.mock("@excalidraw/excalidraw", () => ({ exportToCanvas, getCommonBounds }));

afterEach(() => vi.unstubAllGlobals());

describe("截图文字描边导出", () => {
  it.each([
    [1, 1],
    [4, 2],
    [0, 0],
    [undefined, 0],
  ])("描边宽度 %s 保留边缘像素，原文字位置保持一致", async (width, padding) => {
    const drawImage = vi.fn();
    const base = { width: 180, height: 100 } as HTMLCanvasElement;
    const annotations = {};
    const canvas = { getContext: () => ({ drawImage }) };
    const element = {
      type: "text",
      locked: false,
      customData:
        width === undefined ? undefined : { dockmapperTextOutline: { color: "#ffffff", width } },
    };
    const api = {
      getSceneElements: () => [element],
      getAppState: () => ({}),
      getFiles: () => ({}),
    } as unknown as ExcalidrawImperativeAPI;
    getCommonBounds.mockReturnValue([10, 20, 50, 80]);
    exportToCanvas.mockResolvedValue(annotations);
    vi.stubGlobal("document", { createElement: () => canvas });

    expect(await captureAnnotationCanvas(api, base, 2, 3)).toBe(canvas);
    expect(exportToCanvas).toHaveBeenLastCalledWith(
      expect.objectContaining({
        elements: [element],
        exportPadding: padding,
      }),
    );
    expect(drawImage).toHaveBeenCalledWith(annotations, 8 - padding, 17 - padding);
  });
});
