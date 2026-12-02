import { invokeCommand } from "./ipc";

export type TranslationProvider = "baidu" | "deepl" | "openai";
export type TranslationLanguage = "auto" | "zh" | "en" | "ja" | "ko";
export type TargetLanguage = Exclude<TranslationLanguage, "auto">;
export interface TranslationSettings {
  provider: TranslationProvider;
  source: TranslationLanguage;
  target: TargetLanguage;
  deeplFree: boolean;
  baiduAppId: string;
  openaiBaseUrl?: string;
  openaiModel?: string;
  customGlossary?: string;
  baiduKeyConfigured: boolean;
  deeplKeyConfigured: boolean;
  openaiKeyConfigured?: boolean;
  formatWarning?: string | null;
  baiduVerified?: boolean;
  deeplVerified?: boolean;
  openaiVerified?: boolean;
}
export interface TranslationSettingsDraft extends Omit<
  TranslationSettings,
  | "baiduKeyConfigured"
  | "deeplKeyConfigured"
  | "openaiKeyConfigured"
  | "formatWarning"
  | "baiduVerified"
  | "deeplVerified"
  | "openaiVerified"
> {
  reset?: boolean;
  openaiBaseUrl: string;
  openaiModel: string;
  customGlossary?: string;
  /** null keeps the saved key, an empty string explicitly clears it. */
  baiduKey: string | null;
  deeplKey: string | null;
  openaiKey: string | null;
}
export interface TranslationRequest {
  text: string;
  provider: TranslationProvider;
  source: TranslationLanguage;
  target: TargetLanguage;
}
export interface TranslationBlock {
  id: number;
  text: string;
  fixedSource?: string;
}
export interface BlockTranslationRequest extends Omit<TranslationRequest, "text"> {
  blocks: TranslationBlock[];
}
export const TRANSLATION_PROVIDERS = [
  { value: "baidu", label: "百度翻译" },
  { value: "deepl", label: "DeepL" },
  { value: "openai", label: "大模型 (OpenAI 兼容)" },
];
export const OPENAI_PRESETS = [
  {
    id: "deepseek",
    label: "DeepSeek",
    tag: "性价比推荐",
    tagColor: "blue",
    summary: "deepseek-chat · 英文文档最准",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
    applyUrl: "https://platform.deepseek.com/api_keys",
  },
  {
    id: "qwen",
    label: "通义千问",
    tag: "极速推荐",
    tagColor: "cyan",
    summary: "qwen-turbo · 国内极速低价",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-turbo",
    applyUrl: "https://bailian.console.aliyun.com/?apiKey=1",
  },
  {
    id: "zhipu",
    label: "智谱 BigModel",
    tag: "国内免费",
    tagColor: "green",
    summary: "glm-4-flash · 国内直连免费",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    model: "glm-4-flash",
    applyUrl: "https://open.bigmodel.cn/usercenter/apikeys",
  },
  {
    id: "siliconflow",
    label: "硅基流动",
    tag: "免费可用",
    tagColor: "purple",
    summary: "Qwen2.5-7B · 国内多模型聚合",
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "Qwen/Qwen2.5-7B-Instruct",
    applyUrl: "https://cloud.siliconflow.cn/account/ak",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    tag: "海外推荐",
    tagColor: "geekblue",
    summary: "gemini-2.5-flash-lite · 免费高速",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.5-flash-lite",
    applyUrl: "https://aistudio.google.com/apikey",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    tag: "免费",
    tagColor: "green",
    summary: "openrouter/free · 零成本体验",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openrouter/free",
    applyUrl: "https://openrouter.ai/keys",
  },
] as const;
export const TARGET_LANGUAGES = [
  { value: "zh", label: "简体中文" },
  { value: "en", label: "英语" },
  { value: "ja", label: "日语" },
  { value: "ko", label: "韩语" },
];
export const SOURCE_LANGUAGES = [{ value: "auto", label: "自动检测" }, ...TARGET_LANGUAGES];
export function translationSettingsError(draft: TranslationSettingsDraft) {
  if (draft.provider === "baidu") {
    return draft.baiduAppId && !/^\d{1,64}$/.test(draft.baiduAppId.trim())
      ? "百度 App ID 应为数字"
      : "";
  }
  if (draft.provider === "openai") {
    const baseUrl = draft.openaiBaseUrl.trim();
    if (baseUrl) {
      if (baseUrl.length > 512 || /\s/.test(baseUrl)) return "接口地址格式无效";
      if (!/^https:\/\/\S+$/i.test(baseUrl)) {
        return "接口地址须以 https:// 开头";
      }
    }
    if (draft.openaiModel.trim().length > 256) return "模型名称过长";
  }
  if (Array.from(draft.customGlossary ?? "").length > 4000) {
    return "自定义术语表不能超过 4,000 字符";
  }
  return "";
}
export function translationProviderLabel(provider: TranslationProvider) {
  if (provider === "baidu") return "百度翻译";
  if (provider === "deepl") return "DeepL";
  return "大模型 (OpenAI 兼容)";
}
export function settingsDraft(settings: TranslationSettings): TranslationSettingsDraft {
  const {
    baiduKeyConfigured: _baidu,
    deeplKeyConfigured: _deepl,
    openaiKeyConfigured: _openai,
    formatWarning: _warning,
    baiduVerified: _baiduVerified,
    deeplVerified: _deeplVerified,
    openaiVerified: _openaiVerified,
    ...values
  } = settings;
  return {
    ...values,
    openaiBaseUrl: settings.openaiBaseUrl ?? "",
    openaiModel: settings.openaiModel ?? "",
    customGlossary: settings.customGlossary ?? "",
    baiduKey: null,
    deeplKey: null,
    openaiKey: null,
  };
}
export const translationApi = {
  settings: () => invokeCommand("get_translation_settings"),
  save: (draft: TranslationSettingsDraft) =>
    invokeCommand("update_translation_settings", { draft }),
  reset: () =>
    invokeCommand("update_translation_settings", {
      draft: {
        reset: true,
        provider: "baidu",
        source: "auto",
        target: "zh",
        deeplFree: true,
        baiduAppId: "",
        openaiBaseUrl: "",
        openaiModel: "",
        customGlossary: "",
        baiduKey: null,
        deeplKey: null,
        openaiKey: null,
      },
    }),
  test: (draft: TranslationSettingsDraft, text: string) =>
    invokeCommand("test_translation_service", { draft, text }),
  copy: (text: string) => invokeCommand("copy_text", { value: text }),
  translate: (request: TranslationRequest) => invokeCommand("translate_text", { request }),
  translateBlocks: (request: BlockTranslationRequest) =>
    invokeCommand("translate_ocr_blocks", { request }),
};
