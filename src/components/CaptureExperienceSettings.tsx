import { Collapse, InputNumber, Select, Switch } from "antd";
import {
  DEFAULT_CAPTURE_EXPERIENCE,
  type CaptureExperience,
} from "../screenshots/screenshot/components/captureExperience";
import styles from "./components.module.scss";

const CORE_TOGGLES = [
  ["hide_main_window", "截图前隐藏主窗口"],
  ["restore_pins", "启动时恢复未关闭贴图"],
  ["auto_translate_after_ocr", "OCR 识别后自动翻译"],
  ["remember_tool", "记住上次标注工具"],
  ["shared_color", "标注工具共用颜色"],
] as const;

const ASSIST_TOGGLES = [
  ["grid", "放大镜像素网格"],
  ["hints", "显示操作提示"],
  ["guides", "显示十字辅助线"],
  ["ruler", "选区边缘尺寸标尺"],
] as const;

export default function CaptureExperienceSettings({
  value,
  onChange,
}: {
  value?: CaptureExperience;
  onChange?: (value: CaptureExperience) => void;
}) {
  const settings = { ...DEFAULT_CAPTURE_EXPERIENCE, ...value };
  const patch = (changes: Partial<CaptureExperience>) =>
    onChange?.({
      ...settings,
      number_start: 1,
      number_format: "decimal",
      number_renumber: true,
      ...changes,
    });

  return (
    <div className={styles.captureExperience}>
      <div className={styles.captureToggles}>
        {CORE_TOGGLES.map(([key, label]) => (
          <label key={key} className={styles.captureToggle}>
            <Switch
              size="small"
              aria-label={label}
              checked={settings[key]}
              onChange={(checked) => patch({ [key]: checked })}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>

      <Collapse
        ghost
        size="small"
        style={{ width: "100%" }}
        items={[
          {
            key: "advanced-capture",
            label: "高级辅助、框选检测与导出美化（圆角 / 边框 / 阴影）",
            children: (
              <div className={styles.captureExperience}>
                <div className={styles.captureToggles}>
                  {ASSIST_TOGGLES.map(([key, label]) => (
                    <label key={key} className={styles.captureToggle}>
                      <Switch
                        size="small"
                        aria-label={label}
                        checked={settings[key]}
                        onChange={(checked) => patch({ [key]: checked })}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
                <div className={styles.settingsFieldGrid}>
                  <label className={styles.settingsField}>
                    <span>框选检测方式</span>
                    <Select
                      aria-label="截图检测方式"
                      value={settings.detection}
                      onChange={(detection) => patch({ detection })}
                      options={[
                        { value: "windows", label: "仅检测窗口（推荐）" },
                        { value: "elements", label: "检测 UI 元素（实验）" },
                        { value: "manual", label: "手动框选" },
                      ]}
                    />
                  </label>
                  <label className={styles.settingsField}>
                    <span>放大倍数</span>
                    <InputNumber
                      min={4}
                      max={24}
                      value={settings.zoom}
                      onChange={(v) => {
                        if (v !== null) patch({ zoom: v });
                      }}
                    />
                  </label>
                  <label className={styles.settingsField}>
                    <span>已关闭贴图记录</span>
                    <InputNumber
                      min={0}
                      max={100}
                      value={settings.pin_history_limit}
                      onChange={(v) => {
                        if (v !== null) patch({ pin_history_limit: v });
                      }}
                    />
                  </label>
                  <label className={styles.settingsField}>
                    <span>历史区域上限</span>
                    <InputNumber
                      min={0}
                      max={100}
                      value={settings.region_limit}
                      onChange={(v) => {
                        if (v !== null)
                          patch({ region_limit: v, regions: settings.regions.slice(0, v) });
                      }}
                    />
                  </label>
                </div>
                <div className={styles.settingsFieldGrid}>
                  <label className={styles.settingsField}>
                    <span>导出圆角</span>
                    <InputNumber
                      min={0}
                      max={200}
                      suffix="px"
                      value={settings.radius}
                      onChange={(v) => {
                        if (v !== null) patch({ radius: v });
                      }}
                    />
                  </label>
                  <label className={styles.settingsField}>
                    <span>导出边框</span>
                    <InputNumber
                      min={0}
                      max={32}
                      suffix="px"
                      value={settings.border}
                      onChange={(v) => {
                        if (v !== null) patch({ border: v });
                      }}
                    />
                  </label>
                  <label className={styles.settingsField}>
                    <span>导出阴影</span>
                    <InputNumber
                      min={0}
                      max={64}
                      suffix="px"
                      value={settings.shadow}
                      onChange={(v) => {
                        if (v !== null) patch({ shadow: v });
                      }}
                    />
                  </label>
                </div>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
