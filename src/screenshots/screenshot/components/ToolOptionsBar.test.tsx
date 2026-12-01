import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_NUMBER_STYLE, DEFAULT_TEXT_STYLE, type ToolSettings } from "./annotationTypes";
import ToolOptionsBar from "./ToolOptionsBar";

type MockColor = { toHexString: () => string };
const { pickers, choices } = vi.hoisted(() => ({
  pickers: new Map<
    string,
    {
      onChange: (color: MockColor) => void;
      onChangeComplete: (color: MockColor) => void;
    }
  >(),
  choices: new Map<string, (value: string | number) => void>(),
}));

// Check the toolbar markup and the callbacks passed to Ant Design. Popup focus
// and positioning still belong to the live WebView.
vi.mock("antd", async (importOriginal) => ({
  ...(await importOriginal<typeof import("antd")>()),
  ColorPicker: ({
    value,
    children,
    onChange,
    onChangeComplete,
  }: {
    value: string;
    children: ReactNode;
    onChange: (color: MockColor) => void;
    onChangeComplete: (color: MockColor) => void;
  }) => {
    pickers.set(value, { onChange, onChangeComplete });
    return children;
  },
  Select: ({
    "aria-label": label,
    value,
    onChange,
  }: {
    "aria-label": string;
    value: string | number;
    onChange: (value: string | number) => void;
  }) => {
    choices.set(label, onChange);
    return <span aria-label={label}>{value}</span>;
  },
}));

const settings: ToolSettings = {
  strokeColor: "#e03131",
  outline: { color: "#ffffff", enabled: true, width: 1 },
  strokeWidth: 6,
  shapeKind: "rect",
  lineStyle: "solid",
  fillStyle: "none",
  fillColor: "#e03131",
  roughness: 2,
  roundness: "sharp",
  opacity: 100,
  arrowStyle: "sharp",
  startArrowhead: "none",
  endArrowhead: "arrow",
  penWidth: 6,
  penPressure: true,
  highlightWidth: 24,
  highlightOpacity: 0.32,
  mosaicBlock: 12,
  mosaicEffect: "pixelate",
  blurRadius: 12,
  pickerFormat: "hex",
  textStyle: DEFAULT_TEXT_STYLE,
  numberStyle: DEFAULT_NUMBER_STYLE,
};

describe("截图文字工具栏", () => {
  it("先显示文字颜色和字号，再以竖线隔开最后的描边颜色和粗细", () => {
    const markup = renderToStaticMarkup(
      <ToolOptionsBar
        tool="text"
        settings={settings}
        onChange={vi.fn()}
        onPopupOpenChange={vi.fn()}
      />,
    );
    const controls = [
      'aria-label="文字颜色：#e03131"',
      'aria-label="字号"',
      "tool-options__style-divider",
      'aria-label="描边颜色：#ffffff"',
      'aria-label="描边粗细"',
      'aria-label="自动反色描边"',
      'aria-label="文字底色胶囊"',
    ];
    const positions = controls.map((control) => markup.indexOf(control));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("颜色和大小按各自字段提交，选择描边颜色时保留粗细及关闭状态", () => {
    const onChange = vi.fn();
    const onPreviewChange = vi.fn();
    const outline = { ...settings.outline, enabled: false };
    renderToStaticMarkup(
      <ToolOptionsBar
        tool="text"
        settings={{ ...settings, outline }}
        onChange={onChange}
        onPreviewChange={onPreviewChange}
        onPopupOpenChange={vi.fn()}
      />,
    );
    const blue = { toHexString: () => "#2244dd" };
    pickers.get(settings.strokeColor)!.onChangeComplete(blue);
    expect(onChange).toHaveBeenLastCalledWith({ strokeColor: "#2244dd" });
    pickers.get(outline.color)!.onChange(blue);
    expect(onPreviewChange).toHaveBeenLastCalledWith({ outline: { ...outline, color: "#2244dd" } });
    pickers.get(outline.color)!.onChangeComplete(blue);
    expect(onChange).toHaveBeenLastCalledWith({ outline: { ...outline, color: "#2244dd" } });
    choices.get("字号")!(32);
    expect(onChange).toHaveBeenLastCalledWith({
      textStyle: { ...settings.textStyle, fontSize: 32 },
    });
    choices.get("描边粗细")!(3);
    expect(onChange).toHaveBeenLastCalledWith({ outline: { ...outline, enabled: true, width: 3 } });
  });
});
