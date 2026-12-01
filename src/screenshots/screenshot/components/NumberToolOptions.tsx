import { ColorPicker, Select, Space, Tooltip } from "antd";
import type { NumberStyle } from "./annotationTypes";
export function NumberToolOptions({
  style,
  change,
  popup,
}: {
  style: NumberStyle;
  change: (style: NumberStyle) => void;
  popup: (key: string, open: boolean) => void;
}) {
  const sizes = [...new Set([20, 24, 28, 32, 40, 48, 64, style.size])].sort((a, b) => a - b);
  return (
    <Space size={8} align="center" className="number-tool-options">
      <ColorPicker
        size="small"
        value={style.backgroundColor}
        disabledAlpha
        arrow={false}
        placement="bottomLeft"
        presets={[
          {
            label: "常用颜色",
            colors: ["#e03131", "#f08c00", "#2f9e44", "#1971c2", "#7048e8", "#1e1e1e"],
          },
        ]}
        onOpenChange={(open) => popup("number-color", open)}
        onChangeComplete={(color) =>
          change({
            ...style,
            appearance: "flat",
            palette: "custom",
            backgroundColor: color.toHexString(),
            textColor: "#ffffff",
          })
        }
      />
      <Tooltip title="序号大小" placement="top" mouseEnterDelay={0.35}>
        <Select
          size="small"
          aria-label="序号大小"
          value={style.size}
          style={{ width: 72 }}
          options={sizes.map((value) => ({ value, label: value + " px" }))}
          onOpenChange={(open) => popup("number-size", open)}
          onChange={(size) => change({ ...style, size })}
        />
      </Tooltip>
    </Space>
  );
}
