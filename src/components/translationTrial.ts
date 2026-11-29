import {
  translationSettingsError,
  type TranslationSettingsDraft,
  type TranslationProvider,
  type TranslationLanguage,
  type TargetLanguage,
} from "../api/translation";

export interface TranslationTrialResult {
  text: string;
  provider: TranslationProvider;
  source: TranslationLanguage;
  target: TargetLanguage;
  elapsedMs: number;
}
export interface TranslationTrialState {
  pending: boolean;
  result: TranslationTrialResult | null;
  error: string;
  copy: "idle" | "copied" | "failed";
}
export interface TrialTextPreset {
  id: string;
  label: string;
  text: string;
}

export const TRIAL_TEXT_PRESETS: readonly TrialTextPreset[] = [
  {
    id: "dev-ui",
    label: "开发文档与菜单",
    text: [
      "Before committing changes, run the linter to catch unused variables and formatting issues.",
      'Toggle "Word Wrap" under View > Appearance, or press Ctrl+Shift+P to open the Command Palette.',
      "When rate limits are reached, the client falls back to exponential backoff without dropping queued requests.",
      "Ensure the link is not a duplicate of an existing entry and follows the contribution guidelines.",
    ].join("\n"),
  },
  {
    id: "error-diag",
    label: "报错与弹窗提示",
    text: [
      "Failed to bind local port 5173: another process is already listening on this address.",
      "Check your firewall rules or run the application as Administrator, then click Retry.",
      "Configuration file C:\\Users\\dev\\config.json could not be parsed; previous settings were preserved.",
    ].join("\n"),
  },
  {
    id: "academic",
    label: "论文长难句",
    text: [
      "Although lightweight optical character recognition models achieve low latency on edge devices, they frequently omit inter-word spaces in dense dark-mode interfaces.",
      "By combining layout-aware line grouping with context-sensitive neural translation, our pipeline preserves visual hierarchy while substantially improving terminological consistency.",
    ].join("\n"),
  },
  {
    id: "changelog",
    label: "更新日志与邮件",
    text: [
      "Release v2.4.0 introduces atomic JSON persistence, faster window resizing, and hover-to-peek bilingual cards.",
      "Breaking change: legacy encrypted credentials are no longer migrated automatically; please reset and re-enter your API key.",
      "Thanks for the thorough review—I have addressed all comments and updated the regression tests accordingly.",
    ].join("\n"),
  },
  {
    id: "ocr-glued",
    label: "OCR 无空格纠偏",
    text: [
      "Ihavereadthecontributionguidelines",
      "ThetoolisAI-relatedandusefulfordevelopers",
      "Ihaveaddedashort,cleardescriptionofthetool",
      "Thetitleofthelinkisproperlycapitalized",
    ].join("\n"),
  },
];

export const DEFAULT_TRIAL_TEXT = TRIAL_TEXT_PRESETS[0].text;

export const EMPTY_TRIAL: TranslationTrialState = {
  pending: false,
  result: null,
  error: "",
  copy: "idle",
};

export function trialValidation(draft: TranslationSettingsDraft, text: string) {
  if (translationSettingsError(draft)) return translationSettingsError(draft);
  if (!text.trim()) return "请输入需要测试的文字";
  if (Array.from(text).length > 5000) return "测试文本超过 5,000 字符，请缩短后重试";
  return "";
}

/** Trial text/credentials never enter persisted settings, logs or result metadata. */
export class TranslationTrial {
  private revision = 0;
  state = EMPTY_TRIAL;
  constructor(
    private update: (state: TranslationTrialState) => void,
    private now = () => performance.now(),
  ) {}
  private publish(state: TranslationTrialState) {
    this.state = state;
    this.update(state);
  }
  dispose() {
    this.revision++;
  }
  invalidate() {
    this.dispose();
    this.publish(EMPTY_TRIAL);
  }
  run(
    draft: TranslationSettingsDraft,
    text: string,
    execute: (draft: TranslationSettingsDraft, text: string) => Promise<string>,
  ) {
    if (this.state.pending) return;
    const error = trialValidation(draft, text);
    if (error) {
      this.publish({ ...EMPTY_TRIAL, error });
      return;
    }
    const revision = ++this.revision;
    const snapshot = { ...draft };
    const started = this.now();
    this.publish({ ...EMPTY_TRIAL, pending: true });
    void Promise.resolve().then(async () => {
      if (revision !== this.revision) return;
      try {
        const translated = await execute(snapshot, text);
        if (revision !== this.revision) return;
        if (!translated.trim()) throw new Error("翻译服务返回了空译文，请重试");
        this.publish({
          ...EMPTY_TRIAL,
          result: {
            text: translated,
            provider: snapshot.provider,
            source: snapshot.source,
            target: snapshot.target,
            elapsedMs: Math.max(0, Math.round(this.now() - started)),
          },
        });
      } catch (error) {
        if (revision === this.revision) this.publish({ ...EMPTY_TRIAL, error: String(error) });
      }
    });
  }
  async copy(execute: (text: string) => Promise<boolean>) {
    const result = this.state.result;
    if (!result) return;
    const revision = this.revision;
    try {
      if (!(await execute(result.text))) throw new Error("剪贴板未接受译文");
      if (revision === this.revision) this.publish({ ...this.state, copy: "copied" });
    } catch {
      if (revision === this.revision) this.publish({ ...this.state, copy: "failed" });
    }
  }
}
