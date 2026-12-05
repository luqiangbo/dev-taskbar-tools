import { useCallback, useEffect, useRef, useState } from "react";
import { usePageActive } from "./PageActivity";
import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { isEnabled as isAutostartEnabled } from "@tauri-apps/plugin-autostart";
import SoftwareUpdate from "./SoftwareUpdate";
import UiFontSettings from "./UiFontSettings";
import ResetSettings from "./ResetSettings";

import {
  App as AntApp,
  Button,
  Card,
  ColorPicker,
  Form,
  Segmented,
  Spin,
  Space,
  Switch,
  Typography,
} from "antd";
import { Moon, Sun } from "lucide-react";

import { useTheme } from "../ThemeContext";
import {
  DARK_THEME_PRESETS,
  LIGHT_THEME_PRESETS,
  getThemePreset,
  THEME_PRESETS,
  type ThemePresetDefinition,
} from "../themePalette";
import styles from "./components.module.scss";
import { errorMessage, generalSettingsApi } from "../api/commands";

const { Text } = Typography;
const REPOSITORY_URL = "https://github.com/luqiangbo/dock-mapper";

export default function GeneralSettings() {
  const active = usePageActive();
  const readRevision = useRef({ autoStart: 0, minimize: 0 });
  const writing = useRef({ autoStart: false, minimize: false });
  const [form] = Form.useForm<{
    autoStart: boolean;
    minimizeToTray: boolean;
    accentColor: string;
  }>();
  const [autoStart, setAutoStart] = useState(false);
  const [autoStartLoading, setAutoStartLoading] = useState(true);
  const [minimizeToTray, setMinimizeToTray] = useState(true);
  const [minimizeLoading, setMinimizeLoading] = useState(true);

  const [exportingDiagnostics, setExportingDiagnostics] = useState(false);
  const [version, setVersion] = useState("读取版本…");
  const { accentColor, mode, preset, resolved, setAccentColor, setMode, setPreset } = useTheme();
  const activePreset = getThemePreset(preset);
  const { notification } = AntApp.useApp();

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    const autoRevision = ++readRevision.current.autoStart;
    const minimizeRevision = ++readRevision.current.minimize;
    const autoCurrent = () => !disposed && autoRevision === readRevision.current.autoStart;
    const minimizeCurrent = () => !disposed && minimizeRevision === readRevision.current.minimize;
    if (!writing.current.autoStart)
      void isAutostartEnabled()
        .then((value) => {
          if (!autoCurrent()) return;
          setAutoStart(value);
          form.setFieldValue("autoStart", value);
        })
        .catch((error) => {
          if (autoCurrent())
            notification.error({
              message: "读取开机启动状态失败",
              description: errorMessage(error),
            });
        })
        .finally(() => {
          if (autoCurrent()) setAutoStartLoading(false);
        });
    if (!writing.current.minimize)
      void generalSettingsApi
        .minimizeToTray()
        .then((value) => {
          if (!minimizeCurrent()) return;
          setMinimizeToTray(value);
          form.setFieldValue("minimizeToTray", value);
        })
        .catch((error) => {
          if (minimizeCurrent())
            notification.error({ message: "读取托盘设置失败", description: errorMessage(error) });
        })
        .finally(() => {
          if (minimizeCurrent()) setMinimizeLoading(false);
        });
    // Cargo's local package baseline is not a published release version.
    if (__DOCKMAPPER_BUILD__.releaseVersion)
      void getVersion()
        .then((value) => {
          if (!value?.trim()) throw new Error("应用未返回版本号");
          if (!disposed) setVersion(`v${value}`);
        })
        .catch((error) => {
          if (disposed) return;
          setVersion("版本未知");
          notification.error({ message: "读取版本失败", description: errorMessage(error) });
        });
    return () => {
      disposed = true;
    };
  }, [active, form, notification]);

  useEffect(() => {
    form.setFieldValue("accentColor", accentColor);
  }, [accentColor, form]);

  const changeAutostart = useCallback(
    async (checked: boolean) => {
      writing.current.autoStart = true;
      readRevision.current.autoStart += 1;
      setAutoStartLoading(true);
      try {
        await generalSettingsApi.setAutostart(checked);
        setAutoStart(checked);
        form.setFieldValue("autoStart", checked);
      } catch (error) {
        form.setFieldValue("autoStart", autoStart);
        notification.error({ message: "操作失败", description: errorMessage(error) });
      } finally {
        writing.current.autoStart = false;
        setAutoStartLoading(false);
      }
    },
    [autoStart, form, notification],
  );

  const changeMinimize = useCallback(
    async (checked: boolean) => {
      writing.current.minimize = true;
      readRevision.current.minimize += 1;
      setMinimizeLoading(true);
      try {
        await generalSettingsApi.setMinimizeToTray(checked);
        setMinimizeToTray(checked);
        form.setFieldValue("minimizeToTray", checked);
      } catch (error) {
        form.setFieldValue("minimizeToTray", minimizeToTray);
        notification.error({ message: "操作失败", description: errorMessage(error) });
      } finally {
        writing.current.minimize = false;
        setMinimizeLoading(false);
      }
    },
    [minimizeToTray, form, notification],
  );

  const exportDiagnostics = async () => {
    setExportingDiagnostics(true);
    try {
      const path = await generalSettingsApi.exportDiagnostics();
      if (path) notification.success({ message: "诊断信息已导出", description: path });
    } catch (error) {
      notification.error({ message: "导出诊断信息失败", description: errorMessage(error) });
    } finally {
      setExportingDiagnostics(false);
    }
  };

  return (
    <div className={styles.page}>
      <Form form={form} layout="vertical" className={styles.settingsForm}>
        <div className={styles.settingsFlexGrid}>
          <div className={styles.settingsHalf}>
            <Card className={`${styles.surfaceCard} ${styles.settingsGridCard}`} title="通用">
              <div className={styles.settingsGroup}>
                <div className={styles.settingRow}>
                  <div className={styles.settingCopy}>
                    <Text strong>开机自动启动</Text>
                    <span className={styles.description}>登录 Windows 后自动运行</span>
                  </div>
                  {autoStartLoading ? (
                    <Spin size="small" />
                  ) : (
                    <Form.Item noStyle name="autoStart" valuePropName="checked">
                      <Switch onChange={(value) => void changeAutostart(value)} />
                    </Form.Item>
                  )}
                </div>
                <div className={styles.settingRow}>
                  <div className={styles.settingCopy}>
                    <Text strong>关闭时最小化到托盘</Text>
                    <span className={styles.description}>关闭主窗口时继续保持挂件与映射运行</span>
                  </div>
                  {minimizeLoading ? (
                    <Spin size="small" />
                  ) : (
                    <Form.Item noStyle name="minimizeToTray" valuePropName="checked">
                      <Switch onChange={(value) => void changeMinimize(value)} />
                    </Form.Item>
                  )}
                </div>
                <div className={styles.settingRow}>
                  <div className={styles.settingCopy}>
                    <Text strong>诊断信息</Text>
                    <span className={styles.description}>
                      导出脱敏配置和最近日志，不包含截图、OCR 文本或完整文件路径。
                    </span>
                  </div>
                  <Button loading={exportingDiagnostics} onClick={() => void exportDiagnostics()}>
                    导出诊断信息
                  </Button>
                </div>
              </div>
            </Card>
          </div>

          <div className={styles.settingsHalf}>
            <Card className={`${styles.surfaceCard} ${styles.settingsGridCard}`} title="字体与显示">
              <UiFontSettings />
            </Card>
          </div>

          <div className={styles.settingsFull}>
            <Card
              className={`${styles.surfaceCard} ${styles.settingsGridCard}`}
              title="主题与整体配色"
              extra={
                <Segmented
                  size="small"
                  aria-label="外观模式"
                  value={mode}
                  onChange={(next) => setMode(next as "system" | "light" | "dark")}
                  options={[
                    { value: "system", label: "跟随系统" },
                    { value: "light", label: "浅色" },
                    { value: "dark", label: "深色" },
                  ]}
                />
              }
            >
              <div className={styles.settingsGroup}>
                {(
                  [
                    {
                      title: "亮色主题",
                      icon: <Sun size={14} />,
                      appearance: "light" as const,
                      list: LIGHT_THEME_PRESETS,
                    },
                    {
                      title: "暗色主题",
                      icon: <Moon size={14} />,
                      appearance: "dark" as const,
                      list: DARK_THEME_PRESETS,
                    },
                  ] as const
                ).map((section) => (
                  <div className={styles.themeSection} key={section.appearance}>
                    <div className={styles.themeSectionTitle}>
                      {section.icon}
                      <Text strong>{section.title}</Text>
                      <span className={styles.description}>
                        点击即刻切换至对应{section.appearance === "light" ? "浅色" : "深色"}方案
                      </span>
                    </div>
                    <div className={styles.themePreviewGrid}>
                      {section.list.map((item: ThemePresetDefinition) => {
                        const selected =
                          item.id === preset && resolved === section.appearance;
                        const preview = item.palettes[section.appearance];
                        return (
                          <button
                            key={item.id}
                            type="button"
                            aria-label={`应用${section.title} ${item.name}`}
                            aria-pressed={selected}
                            className={`${styles.themePreviewCard} ${
                              selected ? styles.themePreviewCardSelected : ""
                            }`}
                            onClick={() => setPreset(item.id, section.appearance)}
                            style={{
                              borderColor: selected ? item.accent : preview["glass-border"],
                              background: preview["window-bg"],
                              color: preview["text-primary"],
                            }}
                          >
                            <div
                              className={styles.themeMiniApp}
                              style={{
                                background: `${preview["ambient-glow"]}, ${preview["window-bg"]}`,
                                borderColor: preview["glass-border"],
                              }}
                            >
                              <div
                                className={styles.themeMiniSider}
                                style={{
                                  background: preview["sider-bg"],
                                  borderRightColor: preview["glass-border"],
                                }}
                              >
                                <span
                                  className={styles.themeMiniNavActive}
                                  style={{ background: item.accent }}
                                />
                                <span
                                  className={styles.themeMiniNavItem}
                                  style={{ background: preview["text-tertiary"] }}
                                />
                                <span
                                  className={styles.themeMiniNavItem}
                                  style={{ background: preview["text-tertiary"] }}
                                />
                              </div>
                              <div className={styles.themeMiniMain}>
                                <div
                                  className={styles.themeMiniCard}
                                  style={{
                                    background: preview["surface-base"],
                                    borderColor: preview["glass-border"],
                                  }}
                                >
                                  <span
                                    className={styles.themeMiniPill}
                                    style={{ background: item.accent }}
                                  />
                                  <span
                                    className={styles.themeMiniDot}
                                    style={{ background: preview["chart-secondary"] }}
                                  />
                                </div>
                                <div
                                  className={styles.themeMiniCard}
                                  style={{
                                    background: preview["surface-base"],
                                    borderColor: preview["glass-border"],
                                  }}
                                >
                                  <span
                                    className={styles.themeMiniLine}
                                    style={{ background: preview["text-secondary"] }}
                                  />
                                </div>
                              </div>
                            </div>
                            <div className={styles.themePreviewMeta}>
                              <span className={styles.themePreviewName}>{item.name}</span>
                              {selected && (
                                <span
                                  className={styles.themePreviewBadge}
                                  style={{ color: item.accent }}
                                >
                                  使用中
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <div className={`${styles.settingRow} ${styles.settingDividerTop}`}>
                  <div className={styles.settingCopy}>
                    <Text strong>微调强调色</Text>
                    <span className={styles.description}>
                      在当前配色方案基础上自定义按钮与高亮色
                    </span>
                  </div>
                  <Space wrap size={8}>
                    <ColorPicker
                      value={accentColor}
                      showText
                      presets={[
                        {
                          label: "主题配色强调色",
                          colors: THEME_PRESETS.map((item) => item.accent),
                        },
                      ]}
                      onChangeComplete={(color) => setAccentColor(color.toHexString())}
                    />
                    <Button
                      disabled={accentColor.toLowerCase() === activePreset.accent.toLowerCase()}
                      onClick={() => setAccentColor(activePreset.accent)}
                    >
                      恢复方案默认色
                    </Button>
                  </Space>
                </div>
              </div>
            </Card>
          </div>

          <div className={styles.settingsHalf}>
            <Card className={`${styles.surfaceCard} ${styles.settingsGridCard}`} title="恢复设置">
              <ResetSettings />
            </Card>
          </div>
          <div className={styles.settingsHalf}>
            <Card className={`${styles.surfaceCard} ${styles.settingsGridCard}`} title="更新与关于">
              <SoftwareUpdate>
                <div className={styles.aboutIdentity}>
                  <Text strong>DockMapper</Text>
                  <Text type="secondary">
                    {__DOCKMAPPER_BUILD__.releaseVersion ? version : "开发版"}
                  </Text>
                </div>
                <Button
                  onClick={() =>
                    void openUrl(REPOSITORY_URL).catch((error) =>
                      notification.error({
                        message: "打开 GitHub 失败",
                        description: errorMessage(error),
                      }),
                    )
                  }
                >
                  GitHub
                </Button>
              </SoftwareUpdate>
            </Card>
          </div>
        </div>
      </Form>
    </div>
  );
}
