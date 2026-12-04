import { App as AntApp, ConfigProvider, theme as antdTheme } from "antd";
import App from "./App";
import { ThemeProvider, useTheme } from "./ThemeContext";
import "./global.scss";
import { accentColors, resolveThemePalette } from "./themePalette";

function ThemedApp() {
  const { accentColor, preset, resolved, fontFamily } = useTheme();
  const palette = resolveThemePalette(preset, resolved);
  const accent = accentColors(accentColor, resolved, preset);

  return (
    <ConfigProvider
      componentSize="middle"
      theme={{
        algorithm: resolved === "dark" ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: accent.solid,
          colorInfo: accent.solid,
          colorSuccess: palette["status-success"],
          colorWarning: palette["warning"],
          colorError: palette["danger"],
          colorLink: accent.foreground,
          colorLinkHover: accent.foreground,
          colorLinkActive: accent.foreground,
          borderRadius: 6,
          controlHeight: 32,
          fontSize: 14,
          fontFamily,
          colorText: palette["text-primary"],
          colorTextSecondary: palette["text-secondary"],
          colorBgBase: palette["surface-base"],
          colorBgLayout: palette["window-bg"],
          colorBgContainer: palette["surface-base"],
          colorBgElevated: palette["glass-surface"],
          colorFillSecondary: palette["surface-muted"],
          colorFillTertiary: palette["surface-muted"],
          colorBorder: palette["glass-border"],
          colorBorderSecondary: palette["glass-border"],
          colorSplit: palette["glass-border"],
          colorTextDisabled: palette["text-tertiary"],
          colorBgContainerDisabled: palette["surface-muted"],
        },
        components: {
          Layout: {
            bodyBg: "transparent",
            headerBg: palette["surface-base"],
            siderBg: palette["surface-base"],
          },
          Card: {
            colorBgContainer: palette["surface-base"],
            headerBg: "transparent",
          },
          Segmented: {
            trackBg: palette["surface-muted"],
            itemSelectedBg: palette["surface-base"],
            itemSelectedColor: palette["text-primary"],
            itemColor: palette["text-secondary"],
          },
          Table: {
            headerBg: palette["surface-muted"],
            headerColor: palette["text-secondary"],
            rowHoverBg: palette["glass-control-hover"],
            borderColor: palette["glass-border"],
          },
          Drawer: {
            colorBgElevated: palette["surface-base"],
          },
          Input: {
            colorBgContainer: palette["glass-control"],
          },
          Select: {
            colorBgContainer: palette["glass-control"],
          },
          Button: {
            borderRadius: 6,
            primaryShadow: "none",
            defaultBg: palette["glass-control"],
            defaultBorderColor: palette["glass-border"],
            defaultColor: palette["text-primary"],
            defaultHoverBg: palette["glass-control-hover"],
            defaultHoverBorderColor: palette["glass-border"],
            defaultHoverColor: palette["text-primary"],
            defaultActiveBg: palette["glass-control-active"],
            defaultActiveBorderColor: palette["glass-border"],
            defaultActiveColor: palette["text-primary"],
          },
        },
      }}
    >
      <AntApp>
        <App />
      </AntApp>
    </ConfigProvider>
  );
}

export default function MainShell() {
  return (
    <ThemeProvider>
      <ThemedApp />
    </ThemeProvider>
  );
}
