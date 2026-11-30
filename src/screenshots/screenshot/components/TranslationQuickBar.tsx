import { CopyOutlined } from "@ant-design/icons";
import { Button, Divider, Segmented } from "antd";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { TargetLanguage } from "../../../api/translation";

const QUICK_TARGET_OPTIONS: Array<{ value: TargetLanguage; label: string }> = [
  { value: "zh", label: "中" },
  { value: "en", label: "英" },
  { value: "ja", label: "日" },
  { value: "ko", label: "韩" },
];

export interface TranslationQuickBarProps {
  target: TargetLanguage;
  running: boolean;
  canCopyAll: boolean;
  anchorCenterX: number;
  top: number;
  onTargetChange: (target: TargetLanguage) => void;
  onCopyAll: () => void;
  style?: CSSProperties;
}

export function TranslationQuickBar({
  target,
  running,
  canCopyAll,
  anchorCenterX,
  top,
  onTargetChange,
  onCopyAll,
  style,
}: TranslationQuickBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState<number | null>(null);

  useLayoutEffect(() => {
    const update = () => {
      const width = barRef.current?.offsetWidth ?? 0;
      if (width <= 0) return;
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
      const clamped = Math.max(8, Math.min(anchorCenterX - width / 2, viewportWidth - width - 8));
      setLeft(Math.round(clamped));
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [anchorCenterX]);

  return (
    <div
      ref={barRef}
      className="tool-options translation-quick-bar"
      data-screenshot-ui="true"
      style={{
        position: "fixed",
        zIndex: 42,
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "4px 8px",
        top,
        left: left ?? anchorCenterX,
        transform: left === null ? "translateX(-50%)" : undefined,
        ...style,
      }}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <span className="tool-options__label">译为</span>
      <Segmented<TargetLanguage>
        size="small"
        value={target}
        disabled={running}
        options={QUICK_TARGET_OPTIONS}
        onChange={onTargetChange}
        aria-label="临时切换目标语言"
      />
      <Divider type="vertical" style={{ margin: "0 2px" }} />
      <Button
        size="small"
        type="text"
        icon={<CopyOutlined />}
        disabled={running || !canCopyAll}
        onClick={onCopyAll}
        title="复制全部译文 (Ctrl+Shift+C)"
      >
        复制全文
      </Button>
    </div>
  );
}
