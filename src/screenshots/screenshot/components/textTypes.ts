import type { TextStyle } from "./annotationTypes";
import { SYSTEM_FONTS } from "./systemFonts";

export function readTextOutline(customData?: Record<string, unknown>): {
  color: string;
  width: number;
} {
  const outline = customData?.dockmapperTextOutline as
    | { color?: unknown; width?: unknown }
    | undefined;
  return {
    color: typeof outline?.color === "string" ? outline.color : "#ffffff",
    width:
      typeof outline?.width === "number" && Number.isFinite(outline.width)
        ? Math.max(0, Math.min(8, outline.width))
        : 0,
  };
}

export function readTextBackdrop(customData?: Record<string, unknown>): {
  enabled: boolean;
  background: string;
  border: string;
} {
  const backdrop = customData?.dockmapperTextBackdrop as
    | { enabled?: unknown; background?: unknown; border?: unknown }
    | undefined;
  return {
    enabled: Boolean(backdrop?.enabled),
    background:
      typeof backdrop?.background === "string" ? backdrop.background : "rgba(18, 22, 28, 0.82)",
    border:
      typeof backdrop?.border === "string" ? backdrop.border : "rgba(255, 255, 255, 0.16)",
  };
}

export const TEXT_SIZES = [14, 16, 20, 24, 32, 40, 48] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

export interface TextEditorState extends TextStyle {
  id?: string;
  canvasX: number;
  canvasY: number;
  left: number;
  top: number;
  width: number;
  height: number;
  scale: number;
  transformScale: number;
  containerId?: string | null;
}

export interface TextObject extends TextStyle {
  id: string;
  text: string;
  canvasX: number;
  canvasY: number;
  width: number;
  height: number;
  scale: number;
  transformScale: number;
  angle?: number;
  groupId?: string | null;
  version?: number;
  seed?: number;
  containerId?: string | null;
}

const FONT_FAMILIES: Record<TextStyle["font"], string> = {
  virgil: "'Virgil', 'Microsoft YaHei', cursive",
  helvetica: "Helvetica, 'Liberation Sans', 'Microsoft YaHei', sans-serif",
  cascadia: "'Cascadia Code', 'Microsoft YaHei', monospace",
  excalifont: "'Excalifont', 'Microsoft YaHei', cursive",
  nunito: "'Nunito', 'Microsoft YaHei', sans-serif",
  lilita: "'Lilita One', 'Microsoft YaHei', sans-serif",
  "comic-shanns": "'Comic Shanns', 'Microsoft YaHei', cursive",
  "liberation-sans": "'Liberation Sans', 'Microsoft YaHei', sans-serif",
  sans: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, SFMono-Regular, Consolas, monospace",
};

export function fontFamily(font: TextStyle["font"]): string {
  const system = SYSTEM_FONTS.find((entry) => entry.key === font);
  return system
    ? `'${system.family}', 'Microsoft YaHei', sans-serif`
    : (FONT_FAMILIES[font] ?? "'Microsoft YaHei', sans-serif");
}
