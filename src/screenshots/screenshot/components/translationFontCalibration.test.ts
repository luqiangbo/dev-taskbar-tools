import { afterEach, expect, it, vi } from "vitest";
import { createFontCalibration, sourceFontFamilies, sourceMask } from "./translationFontCalibration";

// Deterministic glyph masks exercise candidate selection. The live browser
// smoke check covers Windows font rasterization separately.
afterEach(() => vi.unstubAllGlobals());
it.each([1, 1.5, 2])("按原文字形推算中文字高，缩放 %s", (scale) => {
  const w = 20 * scale,
    h = 10 * scale;
  const pixels = new Uint8ClampedArray(w * h * 4);
  const stroke = (x: number, y: number) =>
    Math.floor(x / scale) % 4 < 2 || Math.floor(y / scale) % 5 === 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      pixels.fill(stroke(x, y) ? 0 : 255, p, p + 3);
      pixels[p + 3] = 255;
    }
  const ctx = {
    font: "",
    clearRect: vi.fn(),
    fillText: vi.fn(),
    measureText(text: string) {
      const size = Number(this.font.match(/([\d.]+)px/)?.[1]);
      const chinese = text === "国";
      return {
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: chinese ? size : size * 2,
        actualBoundingBoxAscent: chinese ? size * 0.8 : text === "x" ? size * 0.6 : size,
        actualBoundingBoxDescent: 0,
      };
    },
    getImageData(_x: number, _y: number, width: number, height: number) {
      const data = new Uint8ClampedArray(width * height * 4);
      for (let y = 2; y < height - 2; y++)
        for (let x = 2; x < width - 2; x++) {
          if (stroke(x - 2, y - 2)) data[(y * width + x) * 4 + 3] = 255;
        }
      return { data };
    },
  };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ctx }) });
  const calibrate = createFontCalibration(
    { width: w, height: h, data: pixels } as ImageData,
    "Microsoft YaHei",
    scale,
  )!;
  const sample = {
    text: "Settings",
    rect: { x: 0, y: 0, width: w, height: h },
    background: [255, 255, 255],
  };
  const result = calibrate([sample], h, 400);
  expect(result?.size).toBeCloseTo((h * (0.6 + 1)) / 2 / 0.8, 5);
  expect(result?.matches(sample)).toBe(true);
  for (const text of ["Settings", "経路を設定", "경로 설정"]) {
    expect(calibrate([{ ...sample, text }], h, 400, false)?.size).toBeCloseTo(h);
  }
  expect(calibrate([{ ...sample, text: "II" }], h, 400)).toBeUndefined();
  expect(calibrate([sample], h * 3, 400)).toBeUndefined();
});

it("日文和韩文正文使用对应字体，纯汉字继承源语言，内联路径不改变正文语言", () => {
  expect(sourceFontFamilies("ここで /static/path を選択")[0]).toBe("Yu Gothic UI");
  expect(sourceFontFamilies("경로 `/dashboard` 설정")[0]).toBe("Malgun Gothic");
  expect(sourceFontFamilies("設定", "ja")[0]).toBe("Yu Gothic UI");
  expect(sourceFontFamilies("設定", "ko")[0]).toBe("Malgun Gothic");
});

it("代码底色和分离的列表圆点不计入正文笔画高度", () => {
  const width = 140, height = 20;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const chip = x >= 55 && x < 108 && y >= 1 && y < 19;
      const bullet = x >= 2 && x < 7 && y >= 2 && y < 7;
      const text = x >= 25 && x < 125 && x % 5 < 2 && y >= 6 && y < 15;
      const value = bullet || text ? 255 : chip ? 130 : 0;
      data.set([value, value, value, 255], (y * width + x) * 4);
    }
  }
  const ink = sourceMask({ width, height, data } as ImageData, {
    text: "A static path", rect: {x: 0, y: 0, width, height}, background: [0,0,0],
  });
  expect(ink?.height).toBe(9);
  expect(ink?.width).toBe(97);
});
