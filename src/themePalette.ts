import type { ThemeMode } from "./types";

export const THEME_KEY = "dock-mapper:theme";
export const ACCENT_COLOR_KEY = "dock-mapper:accent-color";
export const THEME_PRESET_KEY = "dock-mapper:theme-preset";
export const THEME_CHANGED = "app-theme-changed";

export type ThemePresetId =
  | "crisp-daylight"
  | "warm-paper"
  | "matcha-mist"
  | "rose-dawn"
  | "nord-snow"
  | "cool-mist"
  | "linear-carbon"
  | "tokyo-night"
  | "dracula-velvet"
  | "matrix-terminal"
  | "gruvbox-espresso";

export const DEFAULT_THEME_PRESET: ThemePresetId = "cool-mist";
export const DEFAULT_ACCENT_COLOR = "#2563eb";

export interface ThemeSurfacePalette {
  "window-bg": string;
  "app-surface": string;
  "sider-bg": string;
  "ambient-glow": string;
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
  englishName: string;
  appearance: "light" | "dark";
  description: string;
  accent: string;
  palettes: {
    light: ThemeSurfacePalette;
    dark: ThemeSurfacePalette;
  };
}

const DEFAULT_LIGHT_PALETTE: ThemeSurfacePalette = {
  "window-bg": "#e6edf5",
  "app-surface": "#e6edf5",
  "sider-bg": "#d8e3f0",
  "ambient-glow": "radial-gradient(ellipse 75% 48% at 18% 0%, rgb(37 99 235 / 14%), transparent 72%)",
  "glass-panel": "#ffffff",
  "glass-surface": "#ffffff",
  "glass-control": "#f8fafc",
  "glass-border": "#c2d0e0",
  "glass-control-hover": "#e4ecf5",
  "glass-control-active": "#d6e2f0",
  "text-primary": "#0f172a",
  "text-secondary": "#42526b",
  "text-tertiary": "#61728a",
  "surface-base": "#ffffff",
  "surface-muted": "#e2eaf3",
  danger: "#dc2626",
  "status-success": "#15803d",
  "status-muted": "#61728a",
  warning: "#a16207",
  "warning-soft": "#fef9c3",
  "preview-surface": "#e6edf5",
  "chart-secondary": "#0f766e",
  "chart-warm": "#b45309",
};

const DEFAULT_DARK_PALETTE: ThemeSurfacePalette = {
  "window-bg": "#0a1017",
  "app-surface": "#0a1017",
  "sider-bg": "#101b26",
  "ambient-glow": "radial-gradient(ellipse 72% 48% at 22% 0%, rgb(56 189 248 / 18%), transparent 72%)",
  "glass-panel": "#162432",
  "glass-surface": "#162432",
  "glass-control": "#1d2f40",
  "glass-border": "#2a4054",
  "glass-control-hover": "#24394d",
  "glass-control-active": "#2d455c",
  "text-primary": "#e6f1fa",
  "text-secondary": "#95aec2",
  "text-tertiary": "#738fa6",
  "surface-base": "#162432",
  "surface-muted": "#1d2f40",
  danger: "#f87171",
  "status-success": "#34d399",
  "status-muted": "#738fa6",
  warning: "#fbbf24",
  "warning-soft": "#2c2414",
  "preview-surface": "#0a1017",
  "chart-secondary": "#34d399",
  "chart-warm": "#fbbf24",
};

export const THEME_PRESETS: readonly ThemePresetDefinition[] = [
  // ── 亮色主题 (5) ──
  {
    id: "crisp-daylight",
    name: "极简专业",
    englishName: "Crisp Daylight",
    appearance: "light",
    description: "默认亮色：冷雾蓝灰画布、雾蓝侧栏与纯白卡片",
    accent: "#2563eb",
    palettes: {
      light: DEFAULT_LIGHT_PALETTE,
      dark: DEFAULT_DARK_PALETTE,
    },
  },
  {
    id: "warm-paper",
    name: "暖调纸感",
    englishName: "Warm Paper",
    appearance: "light",
    description: "明显羊皮宣纸底色、暖棕墨色文字与焦糖棕点缀",
    accent: "#b45309",
    palettes: {
      light: {
        "window-bg": "#e8dcc5",
        "app-surface": "#e8dcc5",
        "sider-bg": "#ddd0b4",
        "ambient-glow": "radial-gradient(ellipse 75% 48% at 18% 0%, rgb(180 83 9 / 14%), transparent 72%)",
        "glass-panel": "#f5eedc",
        "glass-surface": "#f5eedc",
        "glass-control": "#faf5e8",
        "glass-border": "#ccb999",
        "glass-control-hover": "#e7d9bf",
        "glass-control-active": "#dcc9a8",
        "text-primary": "#3b2a1a",
        "text-secondary": "#634c36",
        "text-tertiary": "#7d644c",
        "surface-base": "#f5eedc",
        "surface-muted": "#e5d7be",
        danger: "#b8322a",
        "status-success": "#2e6f40",
        "status-muted": "#7d644c",
        warning: "#9a5d11",
        "warning-soft": "#f7ebd4",
        "preview-surface": "#e8dcc5",
        "chart-secondary": "#2e6f40",
        "chart-warm": "#b45309",
      },
      dark: {
        "window-bg": "#17110d",
        "app-surface": "#17110d",
        "sider-bg": "#221913",
        "ambient-glow": "radial-gradient(ellipse 72% 48% at 22% 0%, rgb(245 158 11 / 17%), transparent 72%)",
        "glass-panel": "#2e2219",
        "glass-surface": "#2e2219",
        "glass-control": "#3a2b20",
        "glass-border": "#523d2e",
        "glass-control-hover": "#463427",
        "glass-control-active": "#543f30",
        "text-primary": "#fae9d3",
        "text-secondary": "#ccb193",
        "text-tertiary": "#a18568",
        "surface-base": "#2e2219",
        "surface-muted": "#3a2b20",
        danger: "#f07167",
        "status-success": "#81b29a",
        "status-muted": "#a18568",
        warning: "#f59e0b",
        "warning-soft": "#342a18",
        "preview-surface": "#17110d",
        "chart-secondary": "#81b29a",
        "chart-warm": "#f59e0b",
      },
    },
  },
  {
    id: "matcha-mist",
    name: "森系治愈",
    englishName: "Matcha Mist",
    appearance: "light",
    description: "柔雾鼠尾草绿画布、浅抹茶卡片与深林绿文字",
    accent: "#15803d",
    palettes: {
      light: {
        "window-bg": "#d4e6da",
        "app-surface": "#d4e6da",
        "sider-bg": "#c2dccb",
        "ambient-glow": "radial-gradient(ellipse 75% 48% at 18% 0%, rgb(21 128 61 / 14%), transparent 72%)",
        "glass-panel": "#ecf5ef",
        "glass-surface": "#ecf5ef",
        "glass-control": "#f5faf6",
        "glass-border": "#a4c7b1",
        "glass-control-hover": "#d4e8db",
        "glass-control-active": "#c2decc",
        "text-primary": "#123524",
        "text-secondary": "#325b46",
        "text-tertiary": "#4f7561",
        "surface-base": "#ecf5ef",
        "surface-muted": "#d2e6d9",
        danger: "#c93b3b",
        "status-success": "#15803d",
        "status-muted": "#4f7561",
        warning: "#9a6b18",
        "warning-soft": "#f7f0dc",
        "preview-surface": "#d4e6da",
        "chart-secondary": "#0f766e",
        "chart-warm": "#b0712c",
      },
      dark: {
        "window-bg": "#0b1711",
        "app-surface": "#0b1711",
        "sider-bg": "#12241b",
        "ambient-glow": "radial-gradient(ellipse 72% 48% at 22% 0%, rgb(82 183 136 / 18%), transparent 72%)",
        "glass-panel": "#193024",
        "glass-surface": "#193024",
        "glass-control": "#223f30",
        "glass-border": "#305743",
        "glass-control-hover": "#294b39",
        "glass-control-active": "#335c47",
        "text-primary": "#e2f5ea",
        "text-secondary": "#9bc2ac",
        "text-tertiary": "#779e88",
        "surface-base": "#193024",
        "surface-muted": "#223f30",
        danger: "#f28482",
        "status-success": "#52b788",
        "status-muted": "#779e88",
        warning: "#e9c46a",
        "warning-soft": "#2d281b",
        "preview-surface": "#0b1711",
        "chart-secondary": "#52b788",
        "chart-warm": "#e9c46a",
      },
    },
  },
  {
    id: "rose-dawn",
    name: "晨曦玫瑰",
    englishName: "Rosé Dawn",
    appearance: "light",
    description: "柔粉玫瑰画布、浅樱花卡片与深梅红文字",
    accent: "#be185d",
    palettes: {
      light: {
        "window-bg": "#ebd9de",
        "app-surface": "#ebd9de",
        "sider-bg": "#e0c6ce",
        "ambient-glow": "radial-gradient(ellipse 75% 48% at 18% 0%, rgb(190 24 93 / 14%), transparent 72%)",
        "glass-panel": "#f9eff2",
        "glass-surface": "#f9eff2",
        "glass-control": "#fdf6f8",
        "glass-border": "#d4b0bc",
        "glass-control-hover": "#edd8df",
        "glass-control-active": "#e2c5cf",
        "text-primary": "#3d1726",
        "text-secondary": "#6b394d",
        "text-tertiary": "#87576a",
        "surface-base": "#f9eff2",
        "surface-muted": "#ebd7dd",
        danger: "#be123c",
        "status-success": "#1f7a5c",
        "status-muted": "#87576a",
        warning: "#a16207",
        "warning-soft": "#fdf2df",
        "preview-surface": "#ebd9de",
        "chart-secondary": "#0f766e",
        "chart-warm": "#c2410c",
      },
      dark: {
        "window-bg": "#1a1118",
        "app-surface": "#1a1118",
        "sider-bg": "#261823",
        "ambient-glow": "radial-gradient(ellipse 72% 48% at 22% 0%, rgb(244 114 182 / 18%), transparent 72%)",
        "glass-panel": "#33202f",
        "glass-surface": "#33202f",
        "glass-control": "#40283b",
        "glass-border": "#593952",
        "glass-control-hover": "#4c3046",
        "glass-control-active": "#5c3a55",
        "text-primary": "#fcebf4",
        "text-secondary": "#cfa8be",
        "text-tertiary": "#a67e94",
        "surface-base": "#33202f",
        "surface-muted": "#40283b",
        danger: "#fb7185",
        "status-success": "#5eead4",
        "status-muted": "#a67e94",
        warning: "#fbbf24",
        "warning-soft": "#34281d",
        "preview-surface": "#1a1118",
        "chart-secondary": "#5eead4",
        "chart-warm": "#f472b6",
      },
    },
  },
  {
    id: "nord-snow",
    name: "北欧冰川",
    englishName: "Nord Snow",
    appearance: "light",
    description: "冰川浅蓝画布、霜蓝卡片与深海蓝文字",
    accent: "#0369a1",
    palettes: {
      light: {
        "window-bg": "#d5e2f0",
        "app-surface": "#d5e2f0",
        "sider-bg": "#c3d6ea",
        "ambient-glow": "radial-gradient(ellipse 75% 48% at 18% 0%, rgb(3 105 161 / 15%), transparent 72%)",
        "glass-panel": "#edf4fb",
        "glass-surface": "#edf4fb",
        "glass-control": "#f6fafe",
        "glass-border": "#a7c0db",
        "glass-control-hover": "#d4e3f2",
        "glass-control-active": "#c2d6eb",
        "text-primary": "#102845",
        "text-secondary": "#335173",
        "text-tertiary": "#527091",
        "surface-base": "#edf4fb",
        "surface-muted": "#d4e2f0",
        danger: "#c93b3b",
        "status-success": "#0f766e",
        "status-muted": "#527091",
        warning: "#a16207",
        "warning-soft": "#fef3c7",
        "preview-surface": "#d5e2f0",
        "chart-secondary": "#0f766e",
        "chart-warm": "#d97706",
      },
      dark: DEFAULT_DARK_PALETTE,
    },
  },

  // ── 暗色主题 (6) ──
  {
    id: "cool-mist",
    name: "冷雾青灰",
    englishName: "Cool Mist",
    appearance: "dark",
    description: "默认深色：深青石画布、冷雾侧栏与冰川青高光",
    accent: "#38bdf8",
    palettes: {
      light: DEFAULT_LIGHT_PALETTE,
      dark: DEFAULT_DARK_PALETTE,
    },
  },
  {
    id: "linear-carbon",
    name: "线性曜黑",
    englishName: "Linear Carbon",
    appearance: "dark",
    description: "Linear / Raycast 极客曜黑与靛蓝微光",
    accent: "#818cf8",
    palettes: {
      light: DEFAULT_LIGHT_PALETTE,
      dark: {
        "window-bg": "#07080c",
        "app-surface": "#07080c",
        "sider-bg": "#0e1018",
        "ambient-glow": "radial-gradient(ellipse 72% 48% at 22% 0%, rgb(129 140 248 / 20%), transparent 72%)",
        "glass-panel": "#141724",
        "glass-surface": "#141724",
        "glass-control": "#1c2033",
        "glass-border": "#2a314a",
        "glass-control-hover": "#232940",
        "glass-control-active": "#2c3452",
        "text-primary": "#eef0ff",
        "text-secondary": "#9da7c9",
        "text-tertiary": "#737da1",
        "surface-base": "#141724",
        "surface-muted": "#1c2033",
        danger: "#fb7185",
        "status-success": "#34d399",
        "status-muted": "#737da1",
        warning: "#fbbf24",
        "warning-soft": "#2c2416",
        "preview-surface": "#07080c",
        "chart-secondary": "#34d399",
        "chart-warm": "#f59e0b",
      },
    },
  },
  {
    id: "tokyo-night",
    name: "东京夜色",
    englishName: "Tokyo Night",
    appearance: "dark",
    description: "深靛蓝夜空、暮蓝卡片与霓虹天蓝点缀",
    accent: "#7aa2f7",
    palettes: {
      light: DEFAULT_LIGHT_PALETTE,
      dark: {
        "window-bg": "#0f1326",
        "app-surface": "#0f1326",
        "sider-bg": "#171d38",
        "ambient-glow": "radial-gradient(ellipse 72% 48% at 22% 0%, rgb(122 162 247 / 22%), transparent 72%)",
        "glass-panel": "#1f274a",
        "glass-surface": "#1f274a",
        "glass-control": "#28325e",
        "glass-border": "#3b4982",
        "glass-control-hover": "#313d70",
        "glass-control-active": "#3a4985",
        "text-primary": "#dce6ff",
        "text-secondary": "#a4b5e6",
        "text-tertiary": "#7b8ec2",
        "surface-base": "#1f274a",
        "surface-muted": "#28325e",
        danger: "#f7768e",
        "status-success": "#73daca",
        "status-muted": "#7b8ec2",
        warning: "#e0af68",
        "warning-soft": "#30281d",
        "preview-surface": "#0f1326",
        "chart-secondary": "#73daca",
        "chart-warm": "#e0af68",
      },
    },
  },
  {
    id: "dracula-velvet",
    name: "德古拉紫",
    englishName: "Dracula Velvet",
    appearance: "dark",
    description: "浓郁丝绒紫黑底色、薰衣草文字与紫罗兰高光",
    accent: "#c084fc",
    palettes: {
      light: DEFAULT_LIGHT_PALETTE,
      dark: {
        "window-bg": "#151024",
        "app-surface": "#151024",
        "sider-bg": "#1e1733",
        "ambient-glow": "radial-gradient(ellipse 72% 48% at 22% 0%, rgb(192 132 252 / 22%), transparent 72%)",
        "glass-panel": "#281f42",
        "glass-surface": "#281f42",
        "glass-control": "#332854",
        "glass-border": "#4a3b75",
        "glass-control-hover": "#3d3063",
        "glass-control-active": "#493a75",
        "text-primary": "#f2ebff",
        "text-secondary": "#bfaee0",
        "text-tertiary": "#9583b8",
        "surface-base": "#281f42",
        "surface-muted": "#332854",
        danger: "#ff6e8a",
        "status-success": "#50fa7b",
        "status-muted": "#9583b8",
        warning: "#f1fa8c",
        "warning-soft": "#333121",
        "preview-surface": "#151024",
        "chart-secondary": "#8be9fd",
        "chart-warm": "#ffb86c",
      },
    },
  },
  {
    id: "matrix-terminal",
    name: "松林终端",
    englishName: "Matrix Terminal",
    appearance: "dark",
    description: "极暗墨绿终端氛围、荧光薄荷文字与矩阵绿高光",
    accent: "#22c55e",
    palettes: {
      light: DEFAULT_LIGHT_PALETTE,
      dark: {
        "window-bg": "#050d08",
        "app-surface": "#050d08",
        "sider-bg": "#0a1a10",
        "ambient-glow": "radial-gradient(ellipse 72% 48% at 22% 0%, rgb(34 197 94 / 20%), transparent 72%)",
        "glass-panel": "#102619",
        "glass-surface": "#102619",
        "glass-control": "#173624",
        "glass-border": "#245237",
        "glass-control-hover": "#1e442d",
        "glass-control-active": "#265438",
        "text-primary": "#d8fce4",
        "text-secondary": "#8ec7a4",
        "text-tertiary": "#639c7a",
        "surface-base": "#102619",
        "surface-muted": "#173624",
        danger: "#f87171",
        "status-success": "#22c55e",
        "status-muted": "#639c7a",
        warning: "#eab308",
        "warning-soft": "#262210",
        "preview-surface": "#050d08",
        "chart-secondary": "#2dd4bf",
        "chart-warm": "#facc15",
      },
    },
  },
  {
    id: "gruvbox-espresso",
    name: "焦糖暗木",
    englishName: "Gruvbox Espresso",
    appearance: "dark",
    description: "暖棕咖啡暗调、奶油文字与琥珀橙高光",
    accent: "#f59e0b",
    palettes: {
      light: DEFAULT_LIGHT_PALETTE,
      dark: {
        "window-bg": "#17110d",
        "app-surface": "#17110d",
        "sider-bg": "#221913",
        "ambient-glow": "radial-gradient(ellipse 72% 48% at 22% 0%, rgb(245 158 11 / 18%), transparent 72%)",
        "glass-panel": "#2e2219",
        "glass-surface": "#2e2219",
        "glass-control": "#3a2b20",
        "glass-border": "#523d2e",
        "glass-control-hover": "#463427",
        "glass-control-active": "#543f30",
        "text-primary": "#fae9d3",
        "text-secondary": "#ccb193",
        "text-tertiary": "#a18568",
        "surface-base": "#2e2219",
        "surface-muted": "#3a2b20",
        danger: "#fb7185",
        "status-success": "#84cc16",
        "status-muted": "#a18568",
        warning: "#f59e0b",
        "warning-soft": "#342a18",
        "preview-surface": "#17110d",
        "chart-secondary": "#84cc16",
        "chart-warm": "#fb923c",
      },
    },
  },
] as const;

export const LIGHT_THEME_PRESETS = THEME_PRESETS.filter((item) => item.appearance === "light");
export const DARK_THEME_PRESETS = THEME_PRESETS.filter((item) => item.appearance === "dark");

export const themePalettes = {
  light: DEFAULT_LIGHT_PALETTE,
  dark: DEFAULT_DARK_PALETTE,
};

const LEGACY_PRESET_MAP: Record<string, ThemePresetId> = {
  github: "crisp-daylight",
  vscode: "linear-carbon",
  catppuccin: "dracula-velvet",
  nord: "nord-snow",
  "one-dark": "cool-mist",
  gruvbox: "gruvbox-espresso",
  "rose-pine": "rose-dawn",
  healing: "matcha-mist",
  paper: "warm-paper",
  terminal: "matrix-terminal",
  neon: "dracula-velvet",
};

export function parseThemePreset(value: string | null): ThemePresetId {
  if (!value) return DEFAULT_THEME_PRESET;
  if (THEME_PRESETS.some((item) => item.id === value)) {
    return value as ThemePresetId;
  }
  if (value in LEGACY_PRESET_MAP) {
    return LEGACY_PRESET_MAP[value];
  }
  return DEFAULT_THEME_PRESET;
}

export function getThemePreset(presetId: ThemePresetId): ThemePresetDefinition {
  return THEME_PRESETS.find((item) => item.id === presetId) ?? THEME_PRESETS[5];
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
    soft: `rgb(${channels.join(" ")} / ${resolved === "dark" ? 18 : 12}%)`,
  };
}

export interface DesignTokens {
  colorBg: string;
  colorSider: string;
  colorSurface: string;
  colorBorder: string;
  colorPrimary: string;
  colorText: string;
  colorTextSecondary: string;
  ambientGlow: string;
  radiusCard: number;
  shadowCard: string;
  fontSans: string;
  fontMono: string;
  motionFast: string;
}

export function resolveDesignTokens(
  presetId: ThemePresetId,
  resolved: "light" | "dark",
  accent: string,
): DesignTokens {
  const palette = resolveThemePalette(presetId, resolved);
  const accentColor = accentColors(accent, resolved, presetId);
  return {
    colorBg: palette["window-bg"],
    colorSider: palette["sider-bg"],
    colorSurface: palette["surface-base"],
    colorBorder: palette["glass-border"],
    colorPrimary: accentColor.solid,
    colorText: palette["text-primary"],
    colorTextSecondary: palette["text-secondary"],
    ambientGlow: palette["ambient-glow"],
    radiusCard: 10,
    shadowCard:
      resolved === "dark"
        ? "0 1px 2px rgb(0 0 0 / 34%), 0 6px 18px rgb(0 0 0 / 26%)"
        : "0 1px 2px rgb(15 23 42 / 5%), 0 4px 12px rgb(15 23 42 / 4%)",
    fontSans: '"Segoe UI Variable", "Segoe UI", "Microsoft YaHei UI", sans-serif',
    fontMono: '"Cascadia Code", "JetBrains Mono", Consolas, monospace',
    motionFast: "150ms",
  };
}

export function contrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = luminance(parseHexColor(foregroundHex));
  const l2 = luminance(parseHexColor(backgroundHex));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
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
  const tokens = resolveDesignTokens(presetId, resolved, accent);
  root.style.setProperty("--color-bg", tokens.colorBg);
  root.style.setProperty("--color-sider", tokens.colorSider);
  root.style.setProperty("--color-surface", tokens.colorSurface);
  root.style.setProperty("--color-border", tokens.colorBorder);
  root.style.setProperty("--color-primary", tokens.colorPrimary);
  root.style.setProperty("--color-text", tokens.colorText);
  root.style.setProperty("--color-text-secondary", tokens.colorTextSecondary);
  root.style.setProperty("--color-ambient-glow", tokens.ambientGlow);
  root.style.setProperty("--radius-card", `${tokens.radiusCard}px`);
  root.style.setProperty("--shadow-card", tokens.shadowCard);
  root.style.setProperty("--font-sans", tokens.fontSans);
  root.style.setProperty("--font-mono", tokens.fontMono);
  root.style.setProperty("--motion-fast", tokens.motionFast);
  root.style.setProperty("--accent", colors.solid);
  root.style.setProperty("--accent-ink", colors.foreground);
  root.style.setProperty("--button-accent", colors.solid);
  root.style.setProperty("--accent-soft", colors.soft);
  if (resolved === "dark") document.body.setAttribute("theme-mode", "dark");
  else document.body.removeAttribute("theme-mode");
}
