import { describe, expect, it } from "vitest";
import { cloneAnnotationStyles, DEFAULT_ANNOTATION_STYLES } from "./annotationStyleDefaults";
import type { ScreenshotAnnotationStyles } from "../../../types";

describe("文字描边配置", () => {
  it("首次使用默认白色 1 px，调粗和关闭后重新读取保留用户选择", () => {
    const styles = cloneAnnotationStyles(DEFAULT_ANNOTATION_STYLES);
    expect(styles.text).toMatchObject({
      outline_enabled: true,
      outline_color: "#ffffff",
      outline_width: 1,
    });
    styles.text.outline_width = 4;
    const reopened = cloneAnnotationStyles(JSON.parse(JSON.stringify(styles)));
    expect(reopened.text).toMatchObject({ outline_enabled: true, outline_width: 4 });
    reopened.text.outline_enabled = false;
    expect(cloneAnnotationStyles(JSON.parse(JSON.stringify(reopened))).text).toMatchObject({
      outline_enabled: false,
      outline_width: 4,
    });
    expect(reopened.shape.outline_width).toBe(1);
  });
});

describe("马赛克样式读取", () => {
  it("随机像素块可保存恢复，也能切回原来的像素块", () => {
    const styles = cloneAnnotationStyles(DEFAULT_ANNOTATION_STYLES);
    styles.mosaic.mosaic_effect = "random_pixelate";
    styles.mosaic.block_size = 24;
    const restored = cloneAnnotationStyles(JSON.parse(JSON.stringify(styles)));
    expect(restored.mosaic.mosaic_effect).toBe("random_pixelate");
    restored.mosaic.mosaic_effect = "pixelate";
    expect(cloneAnnotationStyles(restored).mosaic).toMatchObject({
      mosaic_effect: "pixelate",
      block_size: 24,
    });
  });
  it("旧配置保留颗粒大小并默认使用像素块", () => {
    const old = structuredClone(DEFAULT_ANNOTATION_STYLES) as unknown as Record<
      string,
      Record<string, unknown>
    >;
    for (const value of Object.values(old)) {
      delete value.mosaic_effect;
      delete value.blur_radius;
    }
    old.mosaic.block_size = 24;
    const restored = cloneAnnotationStyles(old as unknown as ScreenshotAnnotationStyles);
    expect(restored.mosaic).toMatchObject({
      block_size: 24,
      mosaic_effect: "pixelate",
      blur_radius: 12,
    });
  });
  it("效果和强度往返后仍保留各自值", () => {
    const styles = cloneAnnotationStyles(DEFAULT_ANNOTATION_STYLES);
    styles.mosaic = { ...styles.mosaic, mosaic_effect: "blur", blur_radius: 16, block_size: 24 };
    expect(cloneAnnotationStyles(JSON.parse(JSON.stringify(styles))).mosaic).toMatchObject({
      mosaic_effect: "blur",
      blur_radius: 16,
      block_size: 24,
    });
  });
});
