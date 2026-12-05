import { describe, expect, it, vi } from "vitest";
import {
  DARK_THEME_PRESETS,
  LIGHT_THEME_PRESETS,
  THEME_PRESETS,
  accentColors,
  applyTheme,
  contrastRatio,
  DEFAULT_ACCENT_COLOR,
  DEFAULT_THEME_PRESET,
  parseAccent,
  parseThemeMode,
  parseThemePreset,
  resolveDesignTokens,
  resolveTheme,
  resolveThemePalette,
  themePalettes,
} from "./themePalette";

describe("主题颜色", () => {
  it("切换主题后，页面变量使用与组件主题相同的颜色", () => {
    const properties = new Map<string, string>();
    const root = {
      dataset: {} as { theme?: string },
      style: {
        colorScheme: "",
        setProperty: (key: string, value: string) => properties.set(key, value),
      },
    };
    vi.stubGlobal("document", {
      documentElement: root,
      body: { setAttribute: vi.fn(), removeAttribute: vi.fn() },
    });
    try {
      applyTheme("dark", "#8878d8");
      expect(properties.get("--surface-base")).toBe(themePalettes.dark["surface-base"]);
      applyTheme("light", "#8878d8");
      expect(root.dataset.theme).toBe("light");
      expect(properties.get("--surface-base")).toBe(themePalettes.light["surface-base"]);
      expect(properties.get("--color-surface")).toBe(themePalettes.light["surface-base"]);
      expect(properties.get("--color-bg")).toBe(themePalettes.light["window-bg"]);
      expect(properties.get("--color-text")).toBe(themePalettes.light["text-primary"]);
      expect(properties.get("--color-text-secondary")).toBe(themePalettes.light["text-secondary"]);
      expect(properties.get("--motion-fast")).toBe("150ms");
      expect(properties.get("--text-primary")).toBe(themePalettes.light["text-primary"]);
      expect(properties.get("--accent-ink")).toBe(accentColors("#8878d8", "light").foreground);
      expect(properties.get("--accent-soft")).toBe(accentColors("#8878d8", "light").soft);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("未设置主题色时使用默认主题色，所有完整配色方案均可解析且保留自定义颜色", () => {
    expect(parseAccent(null)).toBe(DEFAULT_ACCENT_COLOR);
    expect(parseAccent("invalid")).toBe(DEFAULT_ACCENT_COLOR);
    expect(parseAccent("#8878d8")).toBe("#8878d8");
    expect(accentColors("#8878d8", "dark").solid).toBe("#8878d8");
    expect(parseThemePreset(null)).toBe(DEFAULT_THEME_PRESET);
    expect(parseThemePreset("unknown")).toBe(DEFAULT_THEME_PRESET);
    expect(parseThemePreset("vscode")).toBe("linear-carbon");
    expect(parseThemePreset("github")).toBe("crisp-daylight");
    expect(LIGHT_THEME_PRESETS.length).toBe(5);
    expect(DARK_THEME_PRESETS.length).toBe(6);
    expect(THEME_PRESETS.length).toBe(11);
    for (const preset of THEME_PRESETS) {
      expect(parseAccent(preset.accent)).toBe(preset.accent);
      expect(parseThemePreset(preset.id)).toBe(preset.id);
      for (const mode of ["light", "dark"] as const) {
        const pal = resolveThemePalette(preset.id, mode);
        for (const value of Object.values(pal)) expect(value).not.toContain("var(");
      }
    }
  });
  it("浅深主题使用同色系的可读文字，不改写按钮色", () => {
    expect(accentColors("#526d87", "light").foreground).toBe("#526d87");
    expect(accentColors("#526d87", "dark").foreground).not.toBe("#526d87");
    expect(accentColors("#000000", "dark").foreground).not.toBe("#000000");
    expect(accentColors("#ffffff", "light").foreground).not.toBe("#ffffff");
    expect(accentColors("#526d87", "dark").soft).toBe("rgb(82 109 135 / 18%)");
  });
  it("手动浅色覆盖系统深色，切回系统后跟随系统", () => {
    expect(resolveTheme(parseThemeMode("light"), true)).toBe("light");
    expect(resolveTheme(parseThemeMode("system"), true)).toBe("dark");
    expect(resolveTheme(parseThemeMode("invalid"), false)).toBe("light");
  });
  it("组件主题颜色可被颜色计算直接解析，浅色面板不使用深色底", () => {
    for (const palette of Object.values(themePalettes))
      for (const value of Object.values(palette)) expect(value).not.toContain("var(");
    expect(themePalettes.light["surface-base"]).toBe("#ffffff");
    expect(themePalettes.light["surface-muted"]).toBe("#e2eaf3");
    expect(themePalettes.dark["surface-base"]).toBe("#162432");
  });
  it("所有亮色与暗色主题的正文及次要文字对比度均满足 WCAG AA (>= 4.5:1)", () => {
    expect(DEFAULT_THEME_PRESET).toBe("cool-mist");
    for (const preset of THEME_PRESETS) {
      const mode = preset.appearance;
      const tokens = resolveDesignTokens(preset.id, mode, preset.accent);
      expect(contrastRatio(tokens.colorText, tokens.colorSurface)).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(tokens.colorTextSecondary, tokens.colorSurface),
      ).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tokens.colorText, tokens.colorBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tokens.colorText, tokens.colorSider)).toBeGreaterThanOrEqual(4.5);
      // 3-layer tonal depth: canvas != sider != card surface
      expect(tokens.colorBg).not.toBe(tokens.colorSurface);
      expect(tokens.colorSider).not.toBe(tokens.colorSurface);
    }
  });
});
