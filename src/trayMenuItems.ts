export type TrayMenuActionId =
  | "show"
  | "capture"
  | "quick_ocr"
  | "delayed_capture"
  | "clipboard_history"
  | "pin_recent"
  | "quit";

export interface TrayMenuTileItem {
  id: TrayMenuActionId;
  label: string;
  hint?: string;
}

export const TRAY_PRIMARY_TILES: readonly TrayMenuTileItem[] = [
  { id: "capture", label: "截屏" },
  { id: "quick_ocr", label: "快速 OCR" },
  { id: "delayed_capture", label: "延时 3 秒" },
  { id: "pin_recent", label: "贴最近图" },
  { id: "clipboard_history", label: "剪贴板" },
  { id: "show", label: "主界面" },
] as const;

export const TRAY_PIN_UTILITY_ACTIONS: readonly TrayMenuTileItem[] = [] as const;
