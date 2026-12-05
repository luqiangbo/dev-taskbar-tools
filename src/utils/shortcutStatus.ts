import type { ScreenshotConfig, ShortcutRuntimeStatus } from "../types";

export interface ShortcutStatusDisplay {
  label: "检测中" | "已注册" | "未设置" | "冲突";
  color?: "success" | "error";
  detail: string | null;
}

export function shortcutStatusDisplay(
  status: ShortcutRuntimeStatus | undefined,
): ShortcutStatusDisplay {
  if (!status) return { label: "检测中", detail: null };
  if (!status.shortcut.trim()) return { label: "未设置", detail: null };
  if (status.registered) return { label: "已注册", color: "success", detail: null };
  return {
    label: "冲突",
    color: "error",
    detail: status.error || "快捷键未能注册",
  };
}

export const LOW_CONFLICT_SCREENSHOT_SHORTCUTS = {
  shortcut: "Control+Alt+A",
  pin_shortcut: "Control+Alt+S",
  toggle_pin_shortcut: "Control+Alt+P",
  history_shortcut: "",
  save_path_shortcut: "",
  markdown_shortcut: "",
  quick_ocr_shortcut: "",
} as const;

export function applyLowConflictShortcuts(config: ScreenshotConfig): ScreenshotConfig {
  return {
    ...config,
    ...LOW_CONFLICT_SCREENSHOT_SHORTCUTS,
  };
}

export function conflictingShortcuts(
  statuses: readonly ShortcutRuntimeStatus[],
): ShortcutRuntimeStatus[] {
  return statuses.filter((status) => !status.registered && status.shortcut.trim() !== "");
}

export async function resetShortcutConfig(
  current: ScreenshotConfig,
  request: () => Promise<ScreenshotConfig>,
): Promise<{ config: ScreenshotConfig; error: unknown | null }> {
  try {
    return { config: await request(), error: null };
  } catch (error) {
    return { config: current, error };
  }
}
