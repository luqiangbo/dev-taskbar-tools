export type TrayMenuActionId =
  | "show"
  | "capture"
  | "quick_ocr"
  | "delayed_capture"
  | "screenshot_history"
  | "pin_recent"
  | "toggle_latest_pin"
  | "toggle_all_pins"
  | "restore_pin_interaction"
  | "close_all_pins"
  | "toggle_mapping"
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
  { id: "screenshot_history", label: "截图历史" },
  { id: "pin_recent", label: "贴最近图" },
  { id: "toggle_all_pins", label: "显隐贴图" },
  { id: "toggle_mapping", label: "按键映射" },
  { id: "show", label: "主界面" },
] as const;

export const TRAY_PIN_UTILITY_ACTIONS: readonly TrayMenuTileItem[] = [
  { id: "toggle_latest_pin", label: "最近贴图" },
  { id: "restore_pin_interaction", label: "取消穿透" },
  { id: "close_all_pins", label: "关闭贴图" },
] as const;
