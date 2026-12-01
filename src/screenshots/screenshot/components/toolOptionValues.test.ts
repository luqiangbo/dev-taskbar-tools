import { describe, expect, it } from "vitest";
import {
  autoContrastBackdropColor,
  autoContrastOutlineColor,
  normalizeHexColor,
  selectNumber,
  defaultFirst,
  defaultOptionValue,
} from "./toolOptionValues";

describe("Ant Design tool option adapters", () => {
  it("固定默认项排在第一，箭头两端使用各自默认值", () => {
    const options = [1, 2, 3, 4, 6, 8, 12].map((value) => ({ value }));
    expect(
      defaultFirst(options, defaultOptionValue("arrow-width")).map((option) => option.value),
    ).toEqual([6, 1, 2, 3, 4, 8, 12]);
    expect(defaultOptionValue("frame-roughness")).toBe(2);
    expect(defaultOptionValue("arrow-start")).toBe("none");
    expect(defaultOptionValue("arrow-end")).toBe("arrow");
    expect(defaultOptionValue("highlight-opacity")).toBe(32);
  });
  it("normalizes colors and numeric Select values", () => {
    expect(normalizeHexColor("#AbC")).toBe("#aabbcc");
    expect(normalizeHexColor("#12ABef")).toBe("#12abef");
    expect(selectNumber("32")).toBe(32);
  });
  it("文字工具把 1 px 描边标为默认，仍可选无描边或更粗的描边", () => {
    const options = [0, 0.5, 1, 2, 4].map((value) => ({ value }));
    expect(
      defaultFirst(options, defaultOptionValue("text-outline-width")).map(({ value }) => value),
    ).toEqual([1, 0, 0.5, 2, 4]);
  });
  it("按文字亮度自动匹配黑白反色描边与半透明底色胶囊", () => {
    expect(autoContrastOutlineColor("#ffffff")).toBe("#171717");
    expect(autoContrastOutlineColor("#e03131")).toBe("#ffffff");
    expect(autoContrastOutlineColor("#171717")).toBe("#ffffff");
    expect(autoContrastBackdropColor("#ffffff").background).toContain("18, 22, 28");
    expect(autoContrastBackdropColor("#e03131").background).toContain("255, 255, 255");
  });
});
