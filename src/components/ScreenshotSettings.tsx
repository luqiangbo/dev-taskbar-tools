import TranslationSettings from "./TranslationSettings";
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { captureStartup } from "./captureStartupRuntime";
import { captureStarting } from "./captureStartup";
import { listen } from "@tauri-apps/api/event";
import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Col,
  Form,
  Input,
  Row,
  Select,
  Space,
  Spin,
  Tabs,
  Tag,
  Typography,
} from "antd";
import { Layers, MousePointerClick, Move } from "lucide-react";
import { useMediaQuery } from "../hooks/useMediaQuery";
import type { ScreenshotConfig, ShortcutRuntimeStatus } from "../types";
import type { ScreenshotTabKey } from "../utils/navigationPreferences";
import styles from "./components.module.scss";
import ScreenshotHistory from "./ScreenshotHistory";
import PinGroupsCard from "./PinGroupsCard";
import ShortcutSelect from "./ShortcutSelect";
import CaptureExperienceSettings from "./CaptureExperienceSettings";
import ScreenshotToolbarSettings from "./ScreenshotToolbarSettings";
import {
  SYSTEM_FONTS,
  DEFAULT_FONT_FAVORITES,
} from "../screenshots/screenshot/components/systemFonts";
import { errorMessage, MAIN_EVENTS, screenshotSettingsApi } from "../api/commands";
import { invokeCommand } from "../api/ipc";
import {
  applyLowConflictShortcuts,
  resetShortcutConfig,
  shortcutStatusDisplay,
} from "../utils/shortcutStatus";
import {
  SCREENSHOT_SHORTCUT_FIELDS,
  validateScreenshotShortcutDraft,
  type ScreenshotShortcutField,
} from "./screenshotSettingsSave";
import { useQueuedAutosave } from "../hooks/useQueuedAutosave";
import { PageScope, usePageActive, usePageReadGuard, usePageRefresh } from "./PageActivity";
import { takeDetachedAutosaveError, waitForPendingAutosave } from "../hooks/queuedAutosave";

const { Text } = Typography;
interface ScreenshotSettingsProps {
  activeTab: ScreenshotTabKey;
  onActiveTabChange: (tab: ScreenshotTabKey) => void;
}
type ShortcutFieldMeta = [
  ScreenshotShortcutField,
  string,
  string,
  ShortcutRuntimeStatus["actionId"],
];

const coreShortcutFields: ShortcutFieldMeta[] = [
  ["shortcut", "区域截图", "唤起截图浮层并选择截图区域", "capture"],
  ["pin_shortcut", "最近截图贴图", "将最近一次确认的截图置顶到屏幕", "pin_recent"],
  [
    "toggle_pin_shortcut",
    "显隐贴图 / 解除穿透",
    "存在鼠标穿透贴图时优先一键解除穿透，否则切换显隐",
    "toggle_latest_pin",
  ],
];

const shortcutFields: ShortcutFieldMeta[] = coreShortcutFields;
const shortcutNames = SCREENSHOT_SHORTCUT_FIELDS;

function ScreenshotSettings({ activeTab, onActiveTabChange }: ScreenshotSettingsProps) {
  const captureSnapshot = useSyncExternalStore(
    captureStartup.subscribe,
    captureStartup.getSnapshot,
  );
  const active = usePageActive();
  const reads = usePageReadGuard();
  const statusReads = usePageReadGuard();
  const loaded = useRef(false);
  const { notification } = AntApp.useApp();
  const isLg = useMediaQuery("(min-width: 992px)");
  const [form] = Form.useForm<ScreenshotConfig>();
  const [saved, setSaved] = useState<ScreenshotConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const restoringPin = useRef(false);
  const [restorePinBusy, setRestorePinBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [shortcutStatuses, setShortcutStatuses] = useState<ShortcutRuntimeStatus[]>([]);
  const values = Form.useWatch([], form);

  const refreshStatuses = useCallback(async () => {
    if (!active) return;
    const request = statusReads.begin();
    try {
      const statuses = await screenshotSettingsApi.shortcutStatuses();
      if (statusReads.isCurrent(request)) setShortcutStatuses(statuses);
    } catch (error) {
      if (!statusReads.isCurrent(request)) return;
      setShortcutStatuses([]);
      notification.error({
        message: "读取快捷键状态失败",
        description: errorMessage(error),
      });
    }
  }, [notification, active, statusReads]);

  const {
    schedule: queueSave,
    invalidate: invalidateSave,
    isCurrent: isSaveCurrent,
  } = useQueuedAutosave(
    {
      key: "screenshot-settings",
      delayMs: 0,
      save: screenshotSettingsApi.update,
      onSavingChange: setSaving,
      onSuccess: async (config, { latest }) => {
        setSaved(config);
        if (!latest) return;
        form.setFieldsValue(config);
        setSaveError(null);
        await refreshStatuses();
      },
      onError: (error, { latest }) => {
        if (latest) setSaveError(errorMessage(error));
      },
      onDetachedError: (error) =>
        notification.error({
          message: "截图设置未保存",
          description: errorMessage(error),
        }),
    },
    activeTab === "settings",
  );

  const load = useCallback(async () => {
    const request = reads.begin();
    const statusRequest = statusReads.begin();
    const revision = invalidateSave();
    if (!loaded.current) setLoading(true);
    setSaveError(null);
    try {
      await waitForPendingAutosave("screenshot-settings");
      const [config, statuses] = await Promise.all([
        screenshotSettingsApi.get(),
        screenshotSettingsApi.shortcutStatuses(),
      ]);
      if (!reads.isCurrent(request) || !isSaveCurrent(revision)) return;
      loaded.current = true;
      const pendingError = takeDetachedAutosaveError("screenshot-settings");
      if (pendingError) setSaveError(errorMessage(pendingError));
      setSaved(config);
      form.setFieldsValue(config);
      if (statusReads.isCurrent(statusRequest)) setShortcutStatuses(statuses);
    } catch (error) {
      if (reads.isCurrent(request) && isSaveCurrent(revision)) setSaveError(errorMessage(error));
    } finally {
      if (reads.isCurrent(request)) setLoading(false);
    }
  }, [form, invalidateSave, isSaveCurrent, reads, statusReads]);

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let off: (() => void) | undefined;
    void listen(MAIN_EVENTS.shortcutStatusChanged, () => void refreshStatuses())
      .then((value) => {
        if (disposed) value();
        else off = value;
      })
      .catch((error) =>
        notification.error({ message: "监听截图快捷键失败", description: errorMessage(error) }),
      );
    return () => {
      disposed = true;
      off?.();
    };
  }, [notification, refreshStatuses, active]);

  const dirty = useMemo(
    () => !!saved && !!values && JSON.stringify(values) !== JSON.stringify(saved),
    [saved, values],
  );
  usePageRefresh(load, dirty || saving || (!!saved && !!saveError));
  usePageRefresh(refreshStatuses);

  const validateShortcuts = useCallback(
    (next: ScreenshotConfig): boolean => {
      form.setFields(shortcutNames.map((name) => ({ name, errors: [] })));
      const { invalid, duplicates } = validateScreenshotShortcutDraft(next);
      if (invalid.length > 0) {
        form.setFields(
          invalid.map((name) => ({ name, errors: ["请选择一个或两个修饰键，并指定受支持的主键"] })),
        );
        setSaveError("快捷键格式无效，请重新选择标记的快捷键");
        return false;
      }
      if (duplicates.length > 0) {
        form.setFields(
          duplicates.map((name) => ({ name, errors: ["快捷键不能与其他截图操作重复"] })),
        );
        setSaveError("快捷键重复，请为标记的操作选择不同组合");
        return false;
      }
      return true;
    },
    [form],
  );

  const scheduleSave = useCallback(
    (next: ScreenshotConfig, delay = 0) => {
      invalidateSave();
      setSaveError(null);
      if (
        next.text_font_favorites &&
        (next.text_font_favorites.length === 0 || next.text_font_favorites.length > 10)
      ) {
        setSaveError("请保留 1～10 个常用字体");
        return;
      }
      if (!validateShortcuts(next)) return;
      queueSave(next, delay);
    },
    [invalidateSave, queueSave, validateShortcuts],
  );

  const resetShortcuts = async () => {
    if (!saved) return;
    invalidateSave();
    setSaving(true);
    setSaveError(null);
    try {
      const result = await resetShortcutConfig(saved, screenshotSettingsApi.resetShortcuts);
      setSaved(result.config);
      form.setFieldsValue(result.config);
      form.setFields(shortcutFields.map(([name]) => ({ name, errors: [] })));
      await refreshStatuses();
      if (result.error) throw result.error;
      notification.success({ message: "已恢复默认截图快捷键" });
    } catch (error) {
      notification.error({ message: "恢复默认快捷键失败", description: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  };
  const chooseDirectory = async () => {
    try {
      const directory = await screenshotSettingsApi.chooseSaveDirectory();
      if (directory) {
        const next = { ...form.getFieldsValue(true), save_directory: directory };
        form.setFieldsValue(next);
        scheduleSave(next);
      }
    } catch (error) {
      notification.error({ message: "选择目录失败", description: errorMessage(error) });
    }
  };

  const status = (id: ShortcutRuntimeStatus["actionId"]) => {
    const display = shortcutStatusDisplay(shortcutStatuses.find((item) => item.actionId === id));
    return (
      <span className={styles.shortcutStatus}>
        <Tag color={display.color}>{display.label}</Tag>
        {display.detail && <span className={styles.shortcutError}>{display.detail}</span>}
      </span>
    );
  };
  const settings = loading ? (
    <div className={styles.centerState}>
      <Spin tip="读取截图设置…" />
    </div>
  ) : !saved ? (
    <Alert
      type="error"
      showIcon
      message="截图设置读取失败"
      description={saveError}
      action={<Button onClick={() => void load()}>重试</Button>}
    />
  ) : (
    <Form
      form={form}
      layout="vertical"
      className={styles.settingsForm}
      onValuesChange={(changed, next) =>
        scheduleSave(next, "filename_prefix" in changed || "experience" in changed ? 400 : 0)
      }
    >
      <Card className={styles.surfaceCard} title="触发与快捷键">
        <div className={styles.settingsGroup}>
          <div className={styles.settingRow}>
            <div className={styles.settingCopy}>
              <Text strong>立即截图</Text>
              <span className={styles.description}>
                截取鼠标所在显示器，支持选区、标注、OCR、复制、保存和置顶。
              </span>
            </div>
            <Space wrap size={8}>
              <Button
                type="primary"
                loading={captureStarting(captureSnapshot)}
                onClick={() =>
                  void screenshotSettingsApi.start().catch((error) =>
                    notification.error({
                      message: "启动截图失败",
                      description: errorMessage(error),
                    }),
                  )
                }
              >
                开始截图
              </Button>
              <Button
                onClick={() =>
                  void invokeCommand("start_delayed_screenshot", { delaySecs: 3 })
                    .then(() =>
                      notification.info({
                        message: "已开始 3 秒延时截图",
                        description: "请切换到目标窗口，3 秒后将自动捕获。",
                      }),
                    )
                    .catch((error) =>
                      notification.error({
                        message: "启动延时截图失败",
                        description: errorMessage(error),
                      }),
                    )
                }
              >
                延时 3 秒截图
              </Button>
            </Space>
          </div>
          <div className={`${styles.settingRow} ${styles.shortcutSection}`}>
            <Row className={styles.shortcutHeader} gutter={[12, 8]} align="middle">
              <Col flex="auto">
                <div className={styles.settingCopy}>
                  <Text strong>全局快捷键</Text>
                  <span className={styles.description}>
                    仅保留截图与贴图 3 项核心全局热键，减少记忆与冲突；其余操作直接在贴图或截图内按键即可。
                  </span>
                </div>
              </Col>
              <Col>
                <Space wrap size={8}>
                  <Button
                    disabled={saving}
                    onClick={() => {
                      const next = applyLowConflictShortcuts(form.getFieldsValue(true));
                      form.setFieldsValue(next);
                      scheduleSave(next);
                    }}
                  >
                    推荐低冲突组合
                  </Button>
                  <Button loading={saving} onClick={() => void resetShortcuts()}>
                    恢复默认
                  </Button>
                </Space>
              </Col>
            </Row>
            <div className={styles.shortcutList}>
              {coreShortcutFields.map(([name, label, detail, id]) => (
                <div className={styles.shortcutItem} key={name}>
                  <div className={styles.shortcutCopy}>
                    <div className={styles.shortcutName}>
                      <Text>{label}</Text>
                      {status(id)}
                    </div>
                    <span className={styles.description}>{detail}</span>
                  </div>
                  <div className={styles.shortcutBinding}>
                    <Form.Item
                      className={styles.shortcutFormItem}
                      name={name}
                      rules={[{ required: true, message: "请选择快捷键" }]}
                    >
                      <ShortcutSelect aria-label={label} />
                    </Form.Item>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card className={styles.surfaceCard} title="捕获与输出">
        <div className={styles.settingsGroup}>
          <Form.Item name="experience" style={{ marginBottom: 4 }}>
            <CaptureExperienceSettings />
          </Form.Item>
          <Form.Item name="save_directory" label="默认保存目录">
            <Input
              readOnly
              placeholder="未设置时默认保存到系统图片目录"
              addonAfter={
                <Button type="link" size="small" onClick={() => void chooseDirectory()}>
                  选择目录
                </Button>
              }
            />
          </Form.Item>
          <Row gutter={isLg ? 14 : 10}>
            <Col xs={24} md={8}>
              <Form.Item name="filename_prefix" label="文件名前缀">
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="color_copy_format" label="取色复制格式">
                <Select
                  options={["hex", "rgb", "hsl", "hsv", "css"].map((value) => ({
                    value,
                    label: value.toUpperCase(),
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="capture_size_unit" label="截图尺寸单位">
                <Select
                  options={[
                    { value: "px", label: "PX（导出像素）" },
                    { value: "dip", label: "DIP（逻辑尺寸）" },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
        </div>
      </Card>

      <Card className={styles.surfaceCard} title="标注与外观">
        <div className={styles.settingsGroup}>
          <Form.Item name="toolbar_tools" className={styles.screenshotToolbarField}>
            <ScreenshotToolbarSettings />
          </Form.Item>
          <Form.Item
            name="text_font_favorites"
            label={
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <span>截图常用字体（最多 10 个）</span>
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, height: "auto" }}
                  onClick={() => {
                    const next = [...DEFAULT_FONT_FAVORITES];
                    form.setFieldValue("text_font_favorites", next);
                    scheduleSave({ ...form.getFieldsValue(true), text_font_favorites: next });
                  }}
                >
                  恢复默认
                </Button>
              </span>
            }
            initialValue={DEFAULT_FONT_FAVORITES}
            extra="优先使用本机已安装字体；未安装的字体会由系统回退显示。"
          >
            <Select
              mode="multiple"
              maxCount={10}
              optionFilterProp="label"
              options={SYSTEM_FONTS.map((font) => ({ value: font.key, label: font.label }))}
            />
          </Form.Item>
          {saveError && (
            <Alert
              type="error"
              showIcon
              message="截图设置未保存"
              description={saveError}
              action={
                <Button size="small" onClick={() => scheduleSave(form.getFieldsValue(true))}>
                  重试保存
                </Button>
              }
            />
          )}
          <div className={styles.autoSaveFooter}>
            <Text type="secondary">
              {saveError
                ? "保存失败"
                : saving
                  ? "正在自动保存…"
                  : dirty
                    ? "等待自动保存…"
                    : "已自动保存"}
            </Text>
            <Button
              disabled={!dirty || saving}
              onClick={() => {
                if (saved) {
                  invalidateSave();
                  form.setFieldsValue(saved);
                  form.setFields(shortcutNames.map((name) => ({ name, errors: [] })));
                  setSaveError(null);
                }
              }}
            >
              撤销修改
            </Button>
          </div>
        </div>
      </Card>
    </Form>
  );
  const pinsPanel = (
    <div className={styles.page}>
      <Card className={styles.surfaceCard} title="贴图快捷操作">
        <div className={styles.settingRow}>
          <div className={styles.settingCopy}>
            <Text strong>恢复最近关闭的贴图</Text>
            <span className={styles.description}>
              中键或 Esc 关闭的贴图会自动归档，可一键恢复到桌面原位置。
            </span>
          </div>
          <Button
            type="primary"
            loading={restorePinBusy}
            onClick={() => {
              if (restoringPin.current) return;
              restoringPin.current = true;
              setRestorePinBusy(true);
              void invokeCommand("restore_closed_pin")
                .catch((error) =>
                  notification.error({
                    message: "恢复关闭的贴图失败",
                    description: errorMessage(error),
                  }),
                )
                .finally(() => {
                  restoringPin.current = false;
                  setRestorePinBusy(false);
                });
            }}
          >
            恢复关闭的贴图
          </Button>
        </div>
      </Card>

      <PinGroupsCard />

      <Card className={styles.surfaceCard} title="贴图操作速查">
        <div className={styles.pinCheatGroups}>
          {[
            {
              title: "鼠标操作",
              icon: <MousePointerClick size={14} />,
              items: [
                { action: "移动贴图", keys: ["拖拽"] },
                { action: "缩放大小", keys: ["滚轮"] },
                { action: "调节透明度", keys: ["Ctrl", "滚轮"] },
                { action: "折叠 / 展开缩略图", keys: ["双击"] },
                { action: "归档关闭（可恢复）", keys: ["中键"] },
                { action: "完整菜单与分组", keys: ["右键"] },
              ],
            },
            {
              title: "微调与变换",
              icon: <Move size={14} />,
              items: [
                { action: "1px 精细对齐", keys: ["↑↓←→"] },
                { action: "10px 快速移动", keys: ["Shift", "↑↓←→"] },
                { action: "逆 / 顺时针旋转 90°", keys: ["1", "2"] },
                { action: "水平 / 垂直翻转", keys: ["3", "4"] },
                { action: "重置 100% 视图", keys: ["0"] },
                { action: "按住临时透视", keys: ["Space"] },
              ],
            },
            {
              title: "状态与输出",
              icon: <Layers size={14} />,
              items: [
                { action: "锁定 / 解锁位置", keys: ["L"] },
                { action: "鼠标穿透（Alt+点图标解除）", keys: ["T"] },
                { action: "复制贴图图片", keys: ["Ctrl", "C"] },
                { action: "识别文字 (OCR)", keys: ["Ctrl", "O"] },
                { action: "另存为 PNG", keys: ["Ctrl", "S"] },
                { action: "归档关闭 / 彻底销毁", keys: ["Esc", "Del"] },
              ],
            },
          ].map((group) => (
            <div className={styles.pinCheatGroup} key={group.title}>
              <div className={styles.pinCheatGroupTitle}>
                {group.icon}
                <Text strong>{group.title}</Text>
              </div>
              <div className={styles.pinCheatList}>
                {group.items.map((item) => (
                  <div className={styles.pinCheatRow} key={item.action}>
                    <span className={styles.pinCheatDesc}>{item.action}</span>
                    <span className={styles.pinCheatKeys}>
                      {item.keys.map((k) => (
                        <kbd className={styles.pinKbd} key={k}>
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
  return (
    <div className={styles.page}>
      <Tabs
        destroyOnHidden={false}
        activeKey={activeTab}
        onChange={(key) => onActiveTabChange(key as ScreenshotTabKey)}
        items={[
          {
            key: "history",
            label: "截图历史",
            children: (
              <PageScope active={activeTab === "history"}>
                <ScreenshotHistory />
              </PageScope>
            ),
          },
          {
            key: "settings",
            label: "截图设置",
            children: <PageScope active={activeTab === "settings"}>{settings}</PageScope>,
          },
          {
            key: "pins",
            label: "贴图管理",
            children: <PageScope active={activeTab === "pins"}>{pinsPanel}</PageScope>,
          },
          {
            key: "translation",
            label: "翻译设置",
            children: (
              <PageScope active={activeTab === "translation"}>
                <TranslationSettings />
              </PageScope>
            ),
          },
        ]}
      />
    </div>
  );
}

export default memo(ScreenshotSettings);
