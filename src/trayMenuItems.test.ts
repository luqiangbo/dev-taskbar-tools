import { describe, expect, it } from "vitest";
import { TRAY_PIN_UTILITY_ACTIONS, TRAY_PRIMARY_TILES } from "./trayMenuItems";

describe("托盘右键两列功能块", () => {
  it("精简后的常用功能块为偶数两列布局且不重复", () => {
    expect(TRAY_PRIMARY_TILES.length).toBe(6);
    expect(TRAY_PRIMARY_TILES.length % 2).toBe(0);
    expect(TRAY_PIN_UTILITY_ACTIONS.length).toBe(0);
    const ids = TRAY_PRIMARY_TILES.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("覆盖截屏、快速 OCR、延时截图、贴最近图、剪贴板与主界面高频入口", () => {
    const primaryIds = TRAY_PRIMARY_TILES.map((item) => item.id);
    expect(primaryIds).toContain("capture");
    expect(primaryIds).toContain("quick_ocr");
    expect(primaryIds).toContain("delayed_capture");
    expect(primaryIds).toContain("pin_recent");
    expect(primaryIds).toContain("clipboard_history");
    expect(primaryIds).toContain("show");
  });
});
