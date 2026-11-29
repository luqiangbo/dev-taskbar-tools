import { describe, expect, it } from "vitest";
import {
  OPENAI_PRESETS,
  settingsDraft,
  TRANSLATION_PROVIDERS,
  translationSettingsError,
} from "./translation";

describe("官方翻译服务配置", () => {
  it("提供百度、DeepL 与 OpenAI 兼容大模型，推荐预设含标签且不包含本地 Ollama", () => {
    expect(TRANSLATION_PROVIDERS.map((item) => item.value)).toEqual(["baidu", "deepl", "openai"]);
    expect(OPENAI_PRESETS.map((item) => item.id)).toEqual([
      "deepseek",
      "qwen",
      "zhipu",
      "siliconflow",
      "gemini",
      "openrouter",
    ]);
    expect(OPENAI_PRESETS.every((item) => Boolean(item.tag && item.baseUrl.startsWith("https://")))).toBe(
      true,
    );

    const draft = settingsDraft({
      provider: "baidu",
      source: "auto",
      target: "zh",
      deeplFree: true,
      baiduAppId: "123456",
      openaiBaseUrl: "https://api.deepseek.com/v1",
      openaiModel: "deepseek-chat",
      baiduKeyConfigured: true,
      deeplKeyConfigured: true,
      openaiKeyConfigured: true,
      formatWarning: "检测到旧版本配置",
    });
    expect(draft.baiduKey).toBeNull();
    expect(draft.deeplKey).toBeNull();
    expect(draft.openaiKey).toBeNull();
    expect(draft.baiduAppId).toBe("123456");
    expect(draft.openaiModel).toBe("deepseek-chat");
    expect(draft).not.toHaveProperty("baiduKeyConfigured");
    expect(draft).not.toHaveProperty("openaiKeyConfigured");
    expect(draft).not.toHaveProperty("formatWarning");
    expect(translationSettingsError(draft)).toBe("");
    expect(translationSettingsError({ ...draft, baiduAppId: "bad id" })).toContain("App ID");
    expect(
      translationSettingsError({ ...draft, provider: "deepl", baiduAppId: "unfinished id" }),
    ).toBe("");
    expect(
      translationSettingsError({
        ...draft,
        provider: "openai",
        openaiBaseUrl: "http://localhost:11434/v1",
      }),
    ).toContain("https://");
    expect(
      translationSettingsError({
        ...draft,
        provider: "openai",
        openaiBaseUrl: "https://openrouter.ai/api/v1",
      }),
    ).toBe("");
  });
});
