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
  language: TargetLanguage;
  id: string;
  label: string;
  text: string;
}

export const TRIAL_TEXT_PRESETS: readonly TrialTextPreset[] = [
  {
    id: "dev-ui",
    language: "en",
    label: "英语 · 开发文档与菜单",
    text: [
      "Before committing changes, run the linter to catch unused variables and formatting issues.",
      'Toggle "Word Wrap" under View > Appearance, or press Ctrl+Shift+P to open the Command Palette.',
      "When rate limits are reached, the client falls back to exponential backoff without dropping queued requests.",
    ].join("\n"),
  },
  {
    id: "error-diag",
    language: "en",
    label: "英语 · 报错与弹窗提示",
    text: [
      "Failed to bind local port 5173: another process is already listening on this address.",
      "Check your firewall rules or run the application as Administrator, then click Retry.",
      "Configuration file C:\\Users\\dev\\config.json could not be parsed; previous settings were preserved.",
    ].join("\n"),
  },
  {
    id: "academic",
    language: "en",
    label: "英语 · 论文长难句",
    text: [
      "Although lightweight optical character recognition models achieve low latency on edge devices, they frequently omit inter-word spaces in dense dark-mode interfaces.",
      "By combining layout-aware line grouping with context-sensitive neural translation, our pipeline preserves visual hierarchy while substantially improving terminological consistency.",
    ].join("\n"),
  },
  {
    id: "zh-interface",
    language: "zh",
    label: "中文 · 界面与操作提示",
    text: [
      "文件已保存。你可以在设置中更改默认的截图快捷键，或启用保存后自动复制图片。",
      "检测到当前端口已被其他进程占用，请关闭冲突程序后点击重试。",
    ].join("\n"),
  },
  {
    id: "zh-changelog",
    language: "zh",
    label: "中文 · 更新日志与说明",
    text: [
      "本次更新引入原子 JSON 写入机制、更快的窗口缩放响应，以及悬停对比双语卡片。",
      "注意：旧版按键映射不会自动写入系统注册表，请在核对草稿后手动授权应用。",
    ].join("\n"),
  },
  {
    id: "zh-tech",
    language: "zh",
    label: "中文 · 技术文档段落",
    text: [
      "在边缘设备上部署轻量级文字识别模型可以显著降低延迟，但在高密度深色界面中仍需结合版面聚类与术语表约束，以保持译文风格与专有名词一致。",
    ].join("\n"),
  },
  {
    id: "ja-interface",
    language: "ja",
    label: "日语 · 界面与设置提示",
    text: [
      "ファイルを保存しました。設定画面でスクリーンショットのショートカットを変更できます。",
      "変更内容はまだシステムに反映されていません。再起動後に有効になります。",
    ].join("\n"),
  },
  {
    id: "ja-error",
    language: "ja",
    label: "日语 · 报错与故障排查",
    text: [
      "ローカルポート 5173 のバインドに失敗しました。別のプロセスが同じアドレスを使用しています。",
      "ファイアウォール設定を確認するか、管理者として実行してから再試行してください。",
    ].join("\n"),
  },
  {
    id: "ja-release",
    language: "ja",
    label: "日语 · 更新说明与公告",
    text: [
      "今回のアップデートでは、設定の原子的保存とタスクバーウィジェットの自動復帰に対応しました。",
      "既存の用語集はそのまま引き継がれ、ドロワーから一括編集できます。",
    ].join("\n"),
  },
  {
    id: "ko-interface",
    language: "ko",
    label: "韩语 · 界面与设置提示",
    text: [
      "파일을 저장했습니다. 설정에서 스크린샷 단축키를 변경할 수 있습니다.",
      "변경 사항은 아직 시스템에 적용되지 않았으며 Windows를 다시 시작한 후 반영됩니다.",
    ].join("\n"),
  },
  {
    id: "ko-error",
    language: "ko",
    label: "韩语 · 报错与故障排查",
    text: [
      "로컬 포트 5173에 바인딩하지 못했습니다. 다른 프로세스가 이미 해당 주소를 사용 중입니다.",
      "방화벽 규칙을 확인하거나 관리자 권한으로 실행한 뒤 다시 시도하세요.",
    ].join("\n"),
  },
  {
    id: "ko-release",
    language: "ko",
    label: "韩语 · 更新说明与公告",
    text: [
      "이번 업데이트에서는 원자적 설정 저장과 전체 화면 종료 후 작업 표시줄 위젯 자동 복구 기능이 추가되었습니다.",
      "기존 사용자 용어집은 그대로 유지되며 서랍 창에서 일괄 편집할 수 있습니다.",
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
