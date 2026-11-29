import { describe, expect, it } from "vitest";
import { resolveTranslationGuide } from "./translationGuides";

describe("翻译模型简介与辅助教程", () => {
  it("为 DeepSeek、通义千问与 OpenRouter 免费模型返回推荐标签与可复制地址", () => {
    const deepseek = resolveTranslationGuide({
      provider: "openai",
      openaiBaseUrl: "https://api.deepseek.com/v1",
      openaiModel: "deepseek-chat",
    });
    expect(deepseek.tag).toBe("性价比推荐");
    expect(deepseek.keyUrl).toContain("deepseek.com");
    expect(deepseek.baseUrl).toBe("https://api.deepseek.com/v1");
    expect(deepseek.steps).toHaveLength(3);

    const qwen = resolveTranslationGuide({
      provider: "openai",
      openaiBaseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      openaiModel: "qwen-turbo",
    });
    expect(qwen.tag).toBe("极速推荐");
    expect(qwen.keyUrl).toContain("bailian.console.aliyun.com");

    const openrouter = resolveTranslationGuide({
      provider: "openai",
      openaiBaseUrl: "https://openrouter.ai/api/v1",
      openaiModel: "openrouter/free",
    });
    expect(openrouter.tag).toBe("免费");
    expect(openrouter.keyUrl).toBe("https://openrouter.ai/keys");

    const zhipu = resolveTranslationGuide({
      provider: "openai",
      openaiBaseUrl: "https://open.bigmodel.cn/api/paas/v4",
      openaiModel: "glm-4-flash",
    });
    expect(zhipu.tag).toBe("国内免费");
    expect(zhipu.keyUrl).toContain("open.bigmodel.cn");

    const siliconflow = resolveTranslationGuide({
      provider: "openai",
      openaiBaseUrl: "https://api.siliconflow.cn/v1",
      openaiModel: "Qwen/Qwen2.5-7B-Instruct",
    });
    expect(siliconflow.tag).toBe("免费可用");
    expect(siliconflow.keyUrl).toContain("siliconflow.cn");

    const gemini = resolveTranslationGuide({
      provider: "openai",
      openaiBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      openaiModel: "gemini-2.5-flash-lite",
    });
    expect(gemini.tag).toBe("海外推荐");
    expect(gemini.keyUrl).toBe("https://aistudio.google.com/apikey");
  });

  it("为百度翻译、DeepL 和自定义 HTTPS 大模型提供对应简介与教程", () => {
    const baidu = resolveTranslationGuide({
      provider: "baidu",
      openaiBaseUrl: "",
      openaiModel: "",
    });
    expect(baidu.keyUrl).toContain("fanyi-api.baidu.com");

    const deepl = resolveTranslationGuide({
      provider: "deepl",
      openaiBaseUrl: "",
      openaiModel: "",
    });
    expect(deepl.keyUrl).toContain("deepl.com");

    const custom = resolveTranslationGuide({
      provider: "openai",
      openaiBaseUrl: "https://api.example.com/v1",
      openaiModel: "custom-model",
    });
    expect(custom.id).toBe("custom-openai");
    expect(custom.baseUrl).toBe("https://api.example.com/v1");
    expect(custom.model).toBe("custom-model");
  });
});
