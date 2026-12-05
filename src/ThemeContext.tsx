import { createContext, useContext, useMemo, type PropsWithChildren } from "react";
import { emit } from "@tauri-apps/api/event";
import type { ThemeMode } from "./types";
import { useWindowTheme } from "./hooks/useWindowTheme";
import {
  THEME_KEY,
  THEME_PRESET_KEY,
  ACCENT_COLOR_KEY,
  THEME_CHANGED,
  getThemePreset,
  parseAccent,
  parseThemePreset,
  type ThemePresetId,
} from "./themePalette";
interface ThemeContextValue {
  uiFont: string;
  fontFamily: string;
  fontError: string | null;
  fontLoading: boolean;
  retryFont: () => void;
  mode: ThemeMode;
  preset: ThemePresetId;
  resolved: "light" | "dark";
  accentColor: string;
  setMode: (mode: ThemeMode) => void;
  setPreset: (preset: ThemePresetId, mode?: ThemeMode) => void;
  setAccentColor: (color: string) => void;
}
const ThemeContext = createContext<ThemeContextValue | null>(null);
function notifyTheme() {
  window.dispatchEvent(new Event(THEME_CHANGED));
  void emit(THEME_CHANGED).catch((error) => console.error("主题同步失败", error));
}
export function ThemeProvider({ children }: PropsWithChildren) {
  const state = useWindowTheme();
  const value = useMemo<ThemeContextValue>(
    () => ({
      ...state,
      setMode: (mode) => {
        localStorage.setItem(THEME_KEY, mode);
        const currentPreset = getThemePreset(
          parseThemePreset(localStorage.getItem(THEME_PRESET_KEY)),
        );
        if (mode === "light" && currentPreset.appearance !== "light") {
          localStorage.setItem(THEME_PRESET_KEY, "crisp-daylight");
          localStorage.setItem(ACCENT_COLOR_KEY, getThemePreset("crisp-daylight").accent);
        } else if (mode === "dark" && currentPreset.appearance !== "dark") {
          localStorage.setItem(THEME_PRESET_KEY, "cool-mist");
          localStorage.setItem(ACCENT_COLOR_KEY, getThemePreset("cool-mist").accent);
        }
        notifyTheme();
      },
      setPreset: (preset, nextMode) => {
        const nextPreset = parseThemePreset(preset);
        if (nextMode) {
          localStorage.setItem(THEME_KEY, nextMode);
        }
        localStorage.setItem(THEME_PRESET_KEY, nextPreset);
        localStorage.setItem(ACCENT_COLOR_KEY, getThemePreset(nextPreset).accent);
        notifyTheme();
      },
      setAccentColor: (color) => {
        localStorage.setItem(ACCENT_COLOR_KEY, parseAccent(color));
        notifyTheme();
      },
    }),
    [
      state.mode,
      state.preset,
      state.resolved,
      state.accentColor,
      state.uiFont,
      state.fontFamily,
      state.fontError,
      state.fontLoading,
      state.retryFont,
    ],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme 必须在 ThemeProvider 内使用");
  return context;
}
