import type { ThemeMode } from "./types";

export const THEME_KEY = "dock-mapper:theme";
export const ACCENT_COLOR_KEY = "dock-mapper:accent-color";
export const THEME_PRESET_KEY = "dock-mapper:theme-preset";
export const THEME_CHANGED = "app-theme-changed";

export type ThemePresetId =
  | "github"
  | "vscode"
  | "catppuccin"
  | "tokyo-night"
  | "nord"
  | "one-dark"
  | "gruvbox"
  | "rose-pine";

export const DEFAULT_THEME_PRESET: ThemePresetId = "github";
export const DEFAULT_ACCENT_COLOR = "#0969da";

export interface ThemeSurfacePalette {
  "window-bg": string;
  "app-surface": string;
  "glass-panel": string;
  "glass-surface": string;
  "glass-control": string;
  "glass-border": string;
  "glass-control-hover": string;
  "glass-control-active": string;
  "text-primary": string;
  "text-secondary": string;
  "text-tertiary": string;
  "surface-base": string;
  "surface-muted": string;
  danger: string;
  "status-success": string;
  "status-muted": string;
  warning: string;
  "warning-soft": string;
  "preview-surface": string;
  "chart-secondary": string;
  "chart-warm": string;
}

export interface ThemePresetDefinition {
  id: ThemePresetId;
  name: string;
  description: string;
  accent: string;
  palettes: {
    light: ThemeSurfacePalette;
    dark: ThemeSurfacePalette;
  };
}

export const THEME_PRESETS: readonly ThemePresetDefinition[] = [
  {
    id: "github",
    name: "GitHub",
    description: "Primer 清爽灰白与午夜深蓝黑",
    accent: "#0969da",
    palettes: {
      light: {
        "window-bg": "#f6f8fa",
        "app-surface": "rgb(246 248 250 / 92%)",
        "glass-panel": "rgb(255 255 255 / 86%)",
        "glass-surface": "#ffffff",
        "glass-control": "#ffffff",
        "glass-border": "#d0d7de",
        "glass-control-hover": "#f3f4f6",
        "glass-control-active": "#eaeef2",
        "text-primary": "#1f2328",
        "text-secondary": "#59636e",
        "text-tertiary": "#6e7781",
        "surface-base": "#ffffff",
        "surface-muted": "#f0f3f6",
        danger: "#cf222e",
        "status-success": "#1a7f37",
        "status-muted": "#6e7781",
        warning: "#9a6700",
        "warning-soft": "#fff8c5",
        "preview-surface": "rgb(246 248 250 / 74%)",
        "chart-secondary": "#1f883d",
        "chart-warm": "#bf8700",
      },
      dark: {
        "window-bg": "#0d1117",
        "app-surface": "rgb(13 17 23 / 95%)",
        "glass-panel": "rgb(22 27 34 / 88%)",
        "glass-surface": "#161b22",
        "glass-control": "#21262d",
        "glass-border": "#30363d",
        "glass-control-hover": "#292f37",
        "glass-control-active": "#323942",
        "text-primary": "#e6edf3",
        "text-secondary": "#9198a1",
        "text-tertiary": "#7d8590",
        "surface-base": "#161b22",
        "surface-muted": "#21262d",
        danger: "#f85149",
        "status-success": "#3fb950",
        "status-muted": "#7d8590",
        warning: "#d29922",
        "warning-soft": "#2e2618",
        "preview-surface": "rgb(13 17 23 / 74%)",
        "chart-secondary": "#3fb950",
        "chart-warm": "#d29922",
      },
    },
  },
  {
    id: "vscode",
    name: "VS Code",
    description: "经典编辑器 Modern 浅灰与 Dark+",
    accent: "#007acc",
    palettes: {
      light: {
        "window-bg": "#f3f3f3",
        "app-surface": "rgb(243 243 243 / 92%)",
        "glass-panel": "rgb(255 255 255 / 88%)",
        "glass-surface": "#ffffff",
        "glass-control": "#ffffff",
        "glass-border": "#dcdcdc",
        "glass-control-hover": "#efefef",
        "glass-control-active": "#e4e6f1",
        "text-primary": "#242424",
        "text-secondary": "#5c5c5c",
        "text-tertiary": "#767676",
        "surface-base": "#ffffff",
        "surface-muted": "#ededed",
        danger: "#c72e2e",
        "status-success": "#16825d",
        "status-muted": "#767676",
        warning: "#b06d00",
        "warning-soft": "#fff4d9",
        "preview-surface": "rgb(243 243 243 / 74%)",
        "chart-secondary": "#16825d",
        "chart-warm": "#c47c18",
      },
      dark: {
        "window-bg": "#1e1e1e",
        "app-surface": "rgb(30 30 30 / 95%)",
        "glass-panel": "rgb(37 37 38 / 90%)",
        "glass-surface": "#252526",
        "glass-control": "#2d2d30",
        "glass-border": "#3e3e42",
        "glass-control-hover": "#37373d",
        "glass-control-active": "#42424a",
        "text-primary": "#cccccc",
        "text-secondary": "#9d9d9d",
        "text-tertiary": "#808080",
        "surface-base": "#252526",
        "surface-muted": "#2d2d30",
        danger: "#f14c4c",
        "status-success": "#4ec9b0",
        "status-muted": "#808080",
        warning: "#cca700",
        "warning-soft": "#332e1a",
        "preview-surface": "rgb(30 30 30 / 74%)",
        "chart-secondary": "#4ec9b0",
        "chart-warm": "#dcdcaa",
      },
    },
  },
  {
    id: "catppuccin",
    name: "Catppuccin",
    description: "柔和薰衣草粉彩 Latte / Mocha",
    accent: "#8839ef",
    palettes: {
      light: {
        "window-bg": "#eff1f5",
        "app-surface": "rgb(239 241 245 / 92%)",
        "glass-panel": "rgb(255 255 255 / 86%)",
        "glass-surface": "#ffffff",
        "glass-control": "#f5f7fa",
        "glass-border": "#ccd0da",
        "glass-control-hover": "#e6e9ef",
        "glass-control-active": "#dce0e8",
        "text-primary": "#4c4f69",
        "text-secondary": "#5c5f77",
        "text-tertiary": "#7c7f93",
        "surface-base": "#ffffff",
        "surface-muted": "#e6e9ef",
        danger: "#d20f39",
        "status-success": "#40a02b",
        "status-muted": "#7c7f93",
        warning: "#df8e1d",
        "warning-soft": "#fdf2df",
        "preview-surface": "rgb(239 241 245 / 74%)",
        "chart-secondary": "#179299",
        "chart-warm": "#fe640b",
      },
      dark: {
        "window-bg": "#1e1e2e",
        "app-surface": "rgb(30 30 46 / 95%)",
        "glass-panel": "rgb(36 39 58 / 88%)",
        "glass-surface": "#24273a",
        "glass-control": "#313244",
        "glass-border": "#45475a",
        "glass-control-hover": "#3b3d52",
        "glass-control-active": "#494d64",
        "text-primary": "#cdd6f4",
        "text-secondary": "#bac2de",
        "text-tertiary": "#9399b2",
        "surface-base": "#24273a",
        "surface-muted": "#313244",
        danger: "#f38ba8",
        "status-success": "#a6e3a1",
        "status-muted": "#9399b2",
        warning: "#f9e2af",
        "warning-soft": "#3a3529",
        "preview-surface": "rgb(30 30 46 / 74%)",
        "chart-secondary": "#94e2d5",
        "chart-warm": "#fab387",
      },
    },
  },
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    description: "东京夜色靛蓝与霓虹冷光",
    accent: "#3d59a1",
    palettes: {
      light: {
        "window-bg": "#e1e2e7",
        "app-surface": "rgb(225 226 231 / 92%)",
        "glass-panel": "rgb(245 246 250 / 88%)",
        "glass-surface": "#f5f6fa",
        "glass-control": "#ffffff",
        "glass-border": "#c4c8da",
        "glass-control-hover": "#e9eaf2",
        "glass-control-active": "#dfe2ee",
        "text-primary": "#343b58",
        "text-secondary": "#565a6e",
        "text-tertiary": "#737aa2",
        "surface-base": "#ffffff",
        "surface-muted": "#e9eaf2",
        danger: "#c64343",
        "status-success": "#387068",
        "status-muted": "#737aa2",
        warning: "#8f5e15",
        "warning-soft": "#f7efe0",
        "preview-surface": "rgb(225 226 231 / 74%)",
        "chart-secondary": "#007197",
        "chart-warm": "#b15c00",
      },
      dark: {
        "window-bg": "#1a1b26",
        "app-surface": "rgb(26 27 38 / 95%)",
        "glass-panel": "rgb(36 40 59 / 88%)",
        "glass-surface": "#24283b",
        "glass-control": "#292e42",
        "glass-border": "#3b4261",
        "glass-control-hover": "#323850",
        "glass-control-active": "#3d4563",
        "text-primary": "#c0caf5",
        "text-secondary": "#a9b1d6",
        "text-tertiary": "#787c99",
        "surface-base": "#24283b",
        "surface-muted": "#292e42",
        danger: "#f7768e",
        "status-success": "#9ece6a",
        "status-muted": "#787c99",
        warning: "#e0af68",
        "warning-soft": "#342d23",
        "preview-surface": "rgb(26 27 38 / 74%)",
        "chart-secondary": "#7dcfff",
        "chart-warm": "#ff9e64",
      },
    },
  },
  {
    id: "nord",
    name: "Nord",
    description: "北欧极光冷灰蓝，低饱和耐看",
    accent: "#5e81ac",
    palettes: {
      light: {
        "window-bg": "#eceff4",
        "app-surface": "rgb(236 239 244 / 92%)",
        "glass-panel": "rgb(248 250 252 / 88%)",
        "glass-surface": "#f8fafc",
        "glass-control": "#ffffff",
        "glass-border": "#d8dee9",
        "glass-control-hover": "#edf1f7",
        "glass-control-active": "#e2e8f0",
        "text-primary": "#2e3440",
        "text-secondary": "#4c566a",
        "text-tertiary": "#69758c",
        "surface-base": "#ffffff",
        "surface-muted": "#e5e9f0",
        danger: "#bf616a",
        "status-success": "#5b8a72",
        "status-muted": "#69758c",
        warning: "#b57f32",
        "warning-soft": "#fbf4e6",
        "preview-surface": "rgb(236 239 244 / 74%)",
        "chart-secondary": "#5c9ead",
        "chart-warm": "#d08770",
      },
      dark: {
        "window-bg": "#2e3440",
        "app-surface": "rgb(46 52 64 / 95%)",
        "glass-panel": "rgb(59 66 82 / 88%)",
        "glass-surface": "#3b4252",
        "glass-control": "#434c5e",
        "glass-border": "#4c566a",
        "glass-control-hover": "#4a5468",
        "glass-control-active": "#525e75",
        "text-primary": "#eceff4",
        "text-secondary": "#d8dee9",
        "text-tertiary": "#9aa5b8",
        "surface-base": "#3b4252",
        "surface-muted": "#434c5e",
        danger: "#bf616a",
        "status-success": "#a3be8c",
        "status-muted": "#9aa5b8",
        warning: "#ebcb8b",
        "warning-soft": "#403b31",
        "preview-surface": "rgb(46 52 64 / 74%)",
        "chart-secondary": "#88c0d0",
        "chart-warm": "#d08770",
      },
    },
  },
  {
    id: "one-dark",
    name: "One Dark",
    description: "Atom 经典暗色与清爽浅灰",
    accent: "#4078f2",
    palettes: {
      light: {
        "window-bg": "#fafafa",
        "app-surface": "rgb(250 250 250 / 92%)",
        "glass-panel": "rgb(255 255 255 / 88%)",
        "glass-surface": "#ffffff",
        "glass-control": "#ffffff",
        "glass-border": "#dbdbdc",
        "glass-control-hover": "#f0f0f1",
        "glass-control-active": "#e5e5e6",
        "text-primary": "#383a42",
        "text-secondary": "#696c77",
        "text-tertiary": "#878a94",
        "surface-base": "#ffffff",
        "surface-muted": "#f0f0f1",
        danger: "#e45649",
        "status-success": "#50a14f",
        "status-muted": "#878a94",
        warning: "#c18401",
        "warning-soft": "#fdf6e3",
        "preview-surface": "rgb(250 250 250 / 74%)",
        "chart-secondary": "#0184bc",
        "chart-warm": "#c18401",
      },
      dark: {
        "window-bg": "#282c34",
        "app-surface": "rgb(40 44 52 / 95%)",
        "glass-panel": "rgb(33 37 43 / 90%)",
        "glass-surface": "#21252b",
        "glass-control": "#2c313c",
        "glass-border": "#3e4451",
        "glass-control-hover": "#353b45",
        "glass-control-active": "#3f4654",
        "text-primary": "#abb2bf",
        "text-secondary": "#9099a8",
        "text-tertiary": "#6e7787",
        "surface-base": "#21252b",
        "surface-muted": "#2c313c",
        danger: "#e06c75",
        "status-success": "#98c379",
        "status-muted": "#6e7787",
        warning: "#e5c07b",
        "warning-soft": "#3a3529",
        "preview-surface": "rgb(40 44 52 / 74%)",
        "chart-secondary": "#56b6c2",
        "chart-warm": "#e5c07b",
      },
    },
  },
  {
    id: "gruvbox",
    name: "Gruvbox",
    description: "复古暖纸与暖炭黑，琥珀暖调",
    accent: "#b57614",
    palettes: {
      light: {
        "window-bg": "#fbf1c7",
        "app-surface": "rgb(251 241 199 / 94%)",
        "glass-panel": "rgb(249 245 215 / 90%)",
        "glass-surface": "#f9f5d7",
        "glass-control": "#fbf1c7",
        "glass-border": "#d5c4a1",
        "glass-control-hover": "#f2e5bc",
        "glass-control-active": "#ebdbb2",
        "text-primary": "#3c3836",
        "text-secondary": "#665c54",
        "text-tertiary": "#7c6f64",
        "surface-base": "#f9f5d7",
        "surface-muted": "#ebdbb2",
        danger: "#9d0006",
        "status-success": "#79740e",
        "status-muted": "#7c6f64",
        warning: "#b57614",
        "warning-soft": "#f5e8c2",
        "preview-surface": "rgb(251 241 199 / 76%)",
        "chart-secondary": "#427b58",
        "chart-warm": "#af3a03",
      },
      dark: {
        "window-bg": "#282828",
        "app-surface": "rgb(40 40 40 / 95%)",
        "glass-panel": "rgb(50 48 47 / 90%)",
        "glass-surface": "#32302f",
        "glass-control": "#3c3836",
        "glass-border": "#504945",
        "glass-control-hover": "#47423f",
        "glass-control-active": "#554e49",
        "text-primary": "#ebdbb2",
        "text-secondary": "#d5c4a1",
        "text-tertiary": "#a89984",
        "surface-base": "#32302f",
        "surface-muted": "#3c3836",
        danger: "#fb4934",
        "status-success": "#b8bb26",
        "status-muted": "#a89984",
        warning: "#fabd2f",
        "warning-soft": "#403724",
        "preview-surface": "rgb(40 40 40 / 74%)",
        "chart-secondary": "#8ec07c",
        "chart-warm": "#fe8019",
      },
    },
  },
  {
    id: "rose-pine",
    name: "Rosé Pine",
    description: "晨雾暖粉与静谧紫黑松木",
    accent: "#b4637a",
    palettes: {
      light: {
        "window-bg": "#faf4ed",
        "app-surface": "rgb(250 244 237 / 94%)",
        "glass-panel": "rgb(255 250 243 / 90%)",
        "glass-surface": "#fffaf3",
        "glass-control": "#fffaf3",
        "glass-border": "#dfdad9",
        "glass-control-hover": "#f4ede8",
        "glass-control-active": "#ede4dc",
        "text-primary": "#575279",
        "text-secondary": "#797593",
        "text-tertiary": "#9893a5",
        "surface-base": "#fffaf3",
        "surface-muted": "#f2e9e1",
        danger: "#b4637a",
        "status-success": "#286983",
        "status-muted": "#9893a5",
        warning: "#ea9d34",
        "warning-soft": "#fcf0de",
        "preview-surface": "rgb(250 244 237 / 76%)",
        "chart-secondary": "#56949f",
        "chart-warm": "#d7827e",
      },
      dark: {
        "window-bg": "#191724",
        "app-surface": "rgb(25 23 36 / 95%)",
        "glass-panel": "rgb(31 29 46 / 90%)",
        "glass-surface": "#1f1d2e",
        "glass-control": "#26233a",
        "glass-border": "#403d52",
        "glass-control-hover": "#2f2b45",
        "glass-control-active": "#393552",
        "text-primary": "#e0def4",
        "text-secondary": "#908caa",
        "text-tertiary": "#6e6a86",
        "surface-base": "#1f1d2e",
        "surface-muted": "#26233a",
        danger: "#eb6f92",
        "status-success": "#9ccfd8",
        "status-muted": "#6e6a86",
        warning: "#f6c177",
        "warning-soft": "#3a3228",
        "preview-surface": "rgb(25 23 36 / 74%)",
        "chart-secondary": "#9ccfd8",
        "chart-warm": "#f6c177",
      },
    },
  },
] as const;

export const themePalettes = THEME_PRESETS[0].palettes;

export function parseThemePreset(value: string | null): ThemePresetId {
  if (value && THEME_PRESETS.some((item) => item.id === value)) {
    return value as ThemePresetId;
  }
  return DEFAULT_THEME_PRESET;
}

export function getThemePreset(presetId: ThemePresetId): ThemePresetDefinition {
  return THEME_PRESETS.find((item) => item.id === presetId) ?? THEME_PRESETS[0];
}

export function resolveThemePalette(
  presetId: ThemePresetId,
  resolved: "light" | "dark",
): ThemeSurfacePalette {
  return getThemePreset(presetId).palettes[resolved];
}

export function parseThemeMode(value: string | null): ThemeMode {
  return value === "dark" || value === "light" ? value : "system";
}
export function parseAccent(value: string | null, fallback = DEFAULT_ACCENT_COLOR) {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}
export function resolveTheme(mode: ThemeMode, systemDark: boolean): "light" | "dark" {
  return mode === "system" ? (systemDark ? "dark" : "light") : mode;
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#292d33";
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16),
  ];
}

function luminance(channels: number[]) {
  const values = channels.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}

/** Keep the saved button color; derive a legible ink from the same hue. */
export function accentColors(
  accent: string,
  resolved: "light" | "dark",
  presetId: ThemePresetId = DEFAULT_THEME_PRESET,
) {
  const solid = parseAccent(accent, getThemePreset(presetId).accent);
  const channels = parseHexColor(solid);
  const palette = resolveThemePalette(presetId, resolved);
  const background = parseHexColor(palette["surface-base"]);
  const baseLuminance = luminance(background);
  const target = resolved === "dark" ? 255 : 0;
  let ink: number[] = channels;
  for (let step = 0; step <= 10; step++) {
    ink = channels.map((channel) => Math.round(channel + ((target - channel) * step) / 10));
    const inkLuminance = luminance(ink);
    const contrast =
      (Math.max(inkLuminance, baseLuminance) + 0.05) /
      (Math.min(inkLuminance, baseLuminance) + 0.05);
    if (contrast >= 4.5) break;
  }
  return {
    solid,
    foreground: `#${ink.map((value) => value.toString(16).padStart(2, "0")).join("")}`,
    soft: `rgb(${channels.join(" ")} / ${resolved === "dark" ? 18 : 10}%)`,
  };
}

export function applyTheme(
  resolved: "light" | "dark",
  accent: string,
  presetId: ThemePresetId = DEFAULT_THEME_PRESET,
) {
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themePreset = presetId;
  root.style.colorScheme = resolved;
  const palette = resolveThemePalette(presetId, resolved);
  for (const [name, value] of Object.entries(palette)) root.style.setProperty(`--${name}`, value);
  const colors = accentColors(accent, resolved, presetId);
  root.style.setProperty("--accent", colors.solid);
  root.style.setProperty("--accent-ink", colors.foreground);
  root.style.setProperty("--button-accent", colors.solid);
  root.style.setProperty("--accent-soft", colors.soft);
  if (resolved === "dark") document.body.setAttribute("theme-mode", "dark");
  else document.body.removeAttribute("theme-mode");
}
