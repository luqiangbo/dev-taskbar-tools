import type { ScreenshotConfig } from "../types";
import { duplicateShortcutFields, parseShortcut } from "../utils/shortcut";

export type ScreenshotShortcutField =
  | "save_path_shortcut"
  | "markdown_shortcut"
  | "quick_ocr_shortcut"
  | "shortcut"
  | "pin_shortcut"
  | "history_shortcut"
  | "toggle_pin_shortcut";

export const CORE_SHORTCUT_FIELDS: readonly ScreenshotShortcutField[] = [
  "shortcut",
  "pin_shortcut",
  "toggle_pin_shortcut",
];

export const OPTIONAL_SHORTCUT_FIELDS: readonly ScreenshotShortcutField[] = [
  "quick_ocr_shortcut",
  "history_shortcut",
  "save_path_shortcut",
  "markdown_shortcut",
];

export const SCREENSHOT_SHORTCUT_FIELDS: readonly ScreenshotShortcutField[] = [
  ...CORE_SHORTCUT_FIELDS,
  ...OPTIONAL_SHORTCUT_FIELDS,
];

const OPTIONAL_SET = new Set<ScreenshotShortcutField>(OPTIONAL_SHORTCUT_FIELDS);

export function validateScreenshotShortcutDraft(config: ScreenshotConfig): {
  invalid: ScreenshotShortcutField[];
  duplicates: ScreenshotShortcutField[];
} {
  return {
    invalid: SCREENSHOT_SHORTCUT_FIELDS.filter((name) => {
      const value = (config[name] ?? "").trim();
      if (!value && OPTIONAL_SET.has(name)) return false;
      return !parseShortcut(value);
    }),
    duplicates: duplicateShortcutFields(config, SCREENSHOT_SHORTCUT_FIELDS),
  };
}

export function isLatestSaveRevision(requestRevision: number, currentRevision: number): boolean {
  return requestRevision === currentRevision;
}
