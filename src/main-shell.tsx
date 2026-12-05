import { App as AntApp, ConfigProvider, theme as antdTheme } from "antd";
import App from "./App";
import { ThemeProvider, useTheme } from "./ThemeContext";
import "./styles/themes.css";
import "./global.scss";
import { accentColors, resolveDesignTokens, resolveThemePalette } from "./themePalette";

function ThemedApp() {
  const { accentColor, preset, resolved, fontFamily } = useTheme();
  const palette = resolveThemePalette(preset, resolved);
  const accent = accentColors(accentColor, resolved, preset);
  const tokens = resolveDesignTokens(preset, resolved, accentColor);

  return (
    <ConfigProvider
      componentSize="middle"
      theme={{
        algorithm: resolved === "dark" ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: tokens.colorPrimary,
          colorInfo: tokens.colorPrimary,
          colorSuccess: palette["status-success"],
          colorWarning: palette["warning"],
          colorError: palette["danger"],
          colorLink: accent.foreground,
          colorLinkHover: accent.foreground,
          colorLinkActive: accent.foreground,
          borderRadius: 6,
          borderRadiusLG: tokens.radiusCard,
          controlHeight: 32,
          fontSize: 14,
          fontFamily: fontFamily || tokens.fontSans,
          fontFamilyCode: tokens.fontMono,
          motionDurationFast: "0.12s",
          motionDurationMid: "0.15s",
          motionDurationSlow: "0.18s",
          colorText: tokens.colorText,
          colorTextSecondary: tokens.colorTextSecondary,
          colorBgBase: tokens.colorSurface,
          colorBgLayout: tokens.colorBg,
          colorBgContainer: tokens.colorSurface,
          colorBgElevated: tokens.colorSurface,
          colorBgSpotlight: tokens.colorSider,
          colorFillAlter: palette["surface-muted"],
          colorFillSecondary: palette["surface-muted"],
          colorFillTertiary: palette["surface-muted"],
          colorFillQuaternary: palette["glass-control-hover"],
          colorBorder: tokens.colorBorder,
          colorBorderSecondary: tokens.colorBorder,
          colorSplit: tokens.colorBorder,
          colorTextHeading: tokens.colorText,
          colorTextLabel: tokens.colorText,
          colorTextDescription: tokens.colorTextSecondary,
          colorTextPlaceholder: palette["text-tertiary"],
          colorTextTertiary: palette["text-tertiary"],
          colorTextQuaternary: palette["text-tertiary"],
          colorTextDisabled: palette["text-tertiary"],
          colorBgContainerDisabled: palette["surface-muted"],
          controlItemBgHover: palette["glass-control-hover"],
          controlItemBgActive: accent.soft,
          controlItemBgActiveHover: accent.soft,
          boxShadowTertiary: tokens.shadowCard,
        },
        components: {
          Layout: {
            bodyBg: "transparent",
            headerBg: tokens.colorSider,
            siderBg: tokens.colorSider,
          },
          Card: {
            colorBgContainer: tokens.colorSurface,
            headerBg: "transparent",
            colorTextHeading: tokens.colorText,
            colorBorderSecondary: tokens.colorBorder,
          },
          Collapse: {
            headerBg: palette["surface-muted"],
            contentBg: tokens.colorSurface,
            colorTextHeading: tokens.colorText,
            colorBorder: tokens.colorBorder,
          },
          Alert: {
            colorInfoBg: accent.soft,
            colorInfoBorder: tokens.colorBorder,
            colorText: tokens.colorText,
            colorTextHeading: tokens.colorText,
          },
          Tag: {
            defaultBg: palette["surface-muted"],
            defaultColor: tokens.colorText,
            colorBorder: tokens.colorBorder,
          },
          Modal: {
            contentBg: tokens.colorSurface,
            headerBg: tokens.colorSider,
            footerBg: tokens.colorSurface,
            titleColor: tokens.colorText,
          },
          Tooltip: {
            colorBgSpotlight: resolved === "dark" ? tokens.colorSider : tokens.colorText,
            colorTextLightSolid: resolved === "dark" ? tokens.colorText : tokens.colorSurface,
          },
          Switch: {
            colorPrimary: tokens.colorPrimary,
            colorPrimaryHover: tokens.colorPrimary,
            colorTextQuaternary: tokens.colorBorder,
            colorTextTertiary: palette["text-tertiary"],
          },
          Menu: {
            itemBg: "transparent",
            itemColor: tokens.colorTextSecondary,
            itemHoverColor: tokens.colorText,
            itemHoverBg: palette["glass-control-hover"],
            itemSelectedBg: accent.soft,
            itemSelectedColor: accent.foreground,
          },
          Tabs: {
            itemColor: tokens.colorTextSecondary,
            itemHoverColor: tokens.colorText,
            itemSelectedColor: accent.foreground,
            inkBarColor: tokens.colorPrimary,
            cardBg: palette["surface-muted"],
          },
          Typography: {
            colorText: tokens.colorText,
            colorTextHeading: tokens.colorText,
            colorTextDescription: tokens.colorTextSecondary,
          },
          Segmented: {
            trackBg: resolved === "dark" ? tokens.colorBg : tokens.colorSider,
            trackPadding: 3,
            itemSelectedBg: tokens.colorSurface,
            itemSelectedColor: accent.foreground,
            itemColor: tokens.colorTextSecondary,
            itemHoverColor: tokens.colorText,
            itemHoverBg: palette["glass-control-hover"],
          },
          Table: {
            headerBg: palette["surface-muted"],
            headerColor: tokens.colorTextSecondary,
            rowHoverBg: palette["glass-control-hover"],
            borderColor: tokens.colorBorder,
            colorBgContainer: tokens.colorSurface,
          },
          Drawer: {
            colorBgElevated: tokens.colorSurface,
          },
          Input: {
            colorBgContainer: palette["glass-control"],
            activeBorderColor: tokens.colorPrimary,
            hoverBorderColor: tokens.colorPrimary,
            colorText: tokens.colorText,
            colorBorder: tokens.colorBorder,
          },
          InputNumber: {
            colorBgContainer: palette["glass-control"],
            activeBorderColor: tokens.colorPrimary,
            hoverBorderColor: tokens.colorPrimary,
            colorText: tokens.colorText,
            colorBorder: tokens.colorBorder,
          },
          Select: {
            colorBgContainer: palette["glass-control"],
            colorBgElevated: tokens.colorSurface,
            optionSelectedBg: accent.soft,
            optionActiveBg: palette["glass-control-hover"],
            colorBorder: tokens.colorBorder,
            colorText: tokens.colorText,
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
