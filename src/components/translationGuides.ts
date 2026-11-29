import type { TranslationSettingsDraft } from "../api/translation";

export interface TranslationModelGuide {
  id: string;
  title: string;
  tag?: string;
  tagColor?: string;
  brief: string;
  pricingNote: string;
  keyUrl: string;
  keyUrlLabel: string;
  baseUrl?: string;
  model?: string;
  steps: string[];
  tip?: string;
}

export function resolveTranslationGuide(draft: Pick<
  TranslationSettingsDraft,
  "provider" | "openaiBaseUrl" | "openaiModel"
>): TranslationModelGuide {
  if (draft.provider === "baidu") {
    return {
      id: "baidu",
      title: "百度通用文本翻译",
      brief: "国内直连稳定，提供免费基础字符额度，适合日常轻量短句翻译。",
      pricingNote: "标准版/高级版均有每月免费额度，需在控制台开通「通用文本翻译 API」。",
      keyUrl: "https://fanyi-api.baidu.com/manage/developer",
      keyUrlLabel: "打开百度翻译开放平台",
      steps: [
        "登录百度翻译开放平台，进入「开发者信息」并开通「通用文本翻译」。",
        "分别复制页面中的 App ID（纯数字）与密钥，粘贴到下方输入框。",
        "点击右上角「测试翻译」，通过后会自动保存并启用。",
      ],
    };
  }
  if (draft.provider === "deepl") {
    return {
      id: "deepl",
      title: "DeepL API",
      brief: "传统机翻中英文长句流畅度极高，支持 API Free（每月 50 万字符免费）与 Pro。",
      pricingNote: "API Free 密钥末尾通常带 :fx，套餐选择需与密钥类型一致。",
      keyUrl: "https://www.deepl.com/pro-api",
      keyUrlLabel: "打开 DeepL API 官网",
      steps: [
        "在 DeepL 账户中开通 API Free 或 API Pro，并复制认证 Key。",
        "根据密钥类型选择「API Free」或「API Pro」，粘贴 API Key。",
        "点击右上角「测试翻译」，验证通过后即可使用。",
      ],
    };
  }

  const base = draft.openaiBaseUrl.trim().toLowerCase();
  if (base.includes("deepseek")) {
    return {
      id: "deepseek",
      title: "DeepSeek（deepseek-chat）",
      tag: "性价比推荐",
      tagColor: "blue",
      brief: "英文技术文档、GitHub 清单与软件菜单译文最地道，自动纠偏 OCR 空格与大小写，国内直连稳定。",
      pricingNote: "输入约 1–2 元 / 百万 Token，单次截图仅几百 Token，充 10 元可用很久。",
      keyUrl: "https://platform.deepseek.com/api_keys",
      keyUrlLabel: "打开 DeepSeek API Keys",
      baseUrl: "https://api.deepseek.com/v1",
      model: "deepseek-chat",
      steps: [
        "打开 DeepSeek 开放平台，点击「创建 API Key」并复制保存（只显示一次）。",
        "点击快捷预设「DeepSeek」自动填入接口地址与模型名，或手动核对下方地址。",
        "粘贴 API Key 后点击「测试翻译」，通过即自动保存并启用。",
      ],
    };
  }
  if (base.includes("dashscope")) {
    return {
      id: "qwen",
      title: "通义千问（qwen-turbo）",
      tag: "极速推荐",
      tagColor: "cyan",
      brief: "阿里云百炼国内直连，响应速度最快（约 0.4–0.8 秒），单价极低，适合高频即点即译。",
      pricingNote: "新账号通常赠送百万级免费 Token，后续按量计费单价极低。",
      keyUrl: "https://bailian.console.aliyun.com/?apiKey=1",
      keyUrlLabel: "打开阿里云百炼 API Key 页",
      baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      model: "qwen-turbo",
      steps: [
        "登录阿里云百炼控制台，进入 API-KEY 管理页创建并复制 Key。",
        "确认接口地址为阿里云百炼兼容模式地址（含 /compatible-mode/v1），模型填 qwen-turbo。",
        "粘贴 API Key 后点击「测试翻译」，验证通过后自动生效。",
      ],
    };
  }
  if (base.includes("open.bigmodel.cn")) {
    return {
      id: "zhipu",
      title: "智谱 BigModel（glm-4-flash）",
      tag: "国内免费",
      tagColor: "green",
      brief: "国内直连稳定、无需代理，glm-4-flash 长期免费调用，适合作为国内零成本主力。",
      pricingNote: "glm-4-flash 官方免费开放，响应稳定，不易出现海外免费通道的排队限流。",
      keyUrl: "https://open.bigmodel.cn/usercenter/apikeys",
      keyUrlLabel: "打开智谱 API Keys 页",
      baseUrl: "https://open.bigmodel.cn/api/paas/v4",
      model: "glm-4-flash",
      steps: [
        "登录智谱开放平台，进入「API 密钥」页面新建并复制 Key。",
        "接口地址保持 https://open.bigmodel.cn/api/paas/v4，模型名称为 glm-4-flash。",
        "粘贴 API Key 后点击「测试翻译」，通过即自动保存启用。",
      ],
    };
  }
  if (base.includes("siliconflow.cn")) {
    return {
      id: "siliconflow",
      title: "硅基流动 SiliconFlow",
      tag: "免费可用",
      tagColor: "purple",
      brief: "国内多模型聚合平台，支持免费 Qwen2.5-7B，也可随时切换 DeepSeek-V3 等旗舰模型。",
      pricingNote: "7B 开源小模型免费调用，新账号通常附赠体验金，按量付费单价也很低。",
      keyUrl: "https://cloud.siliconflow.cn/account/ak",
      keyUrlLabel: "打开硅基流动 API 密钥页",
      baseUrl: "https://api.siliconflow.cn/v1",
      model: "Qwen/Qwen2.5-7B-Instruct",
      steps: [
        "登录硅基流动控制台，进入「API 密钥」页新建并复制 Key。",
        "接口地址保持 https://api.siliconflow.cn/v1，默认填入免费模型 Qwen/Qwen2.5-7B-Instruct。",
        "粘贴 API Key 后点击「测试翻译」，通过即可使用。",
      ],
      tip: "如需更高质量译文，可将模型名称改为 deepseek-ai/DeepSeek-V3（按量计费）。",
    };
  }
  if (base.includes("generativelanguage.googleapis.com")) {
    return {
      id: "gemini",
      title: "Google Gemini（OpenAI 兼容）",
      tag: "海外推荐",
      tagColor: "geekblue",
      brief: "Google AI Studio 官方 OpenAI 兼容端点，速度快、英文文档理解与 OCR 纠偏表现出色。",
      pricingNote: "Google AI Studio 提供每日免费额度（需稳定海外网络环境）。",
      keyUrl: "https://aistudio.google.com/apikey",
      keyUrlLabel: "打开 Google AI Studio Key 页",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      model: "gemini-2.5-flash-lite",
      steps: [
        "打开 Google AI Studio 的 API Keys 页面，点击 Create API key 并复制。",
        "接口地址保持 https://generativelanguage.googleapis.com/v1beta/openai，模型默认 gemini-2.5-flash-lite。",
        "粘贴 API Key 后点击「测试翻译」，验证通过后自动生效。",
      ],
      tip: "也可以将模型名称改为 gemini-2.5-flash 获得更强语境理解能力。",
    };
  }
  if (base.includes("openrouter")) {
    return {
      id: "openrouter",
      title: "OpenRouter 免费通道",
      tag: "免费",
      tagColor: "green",
      brief: "零成本即可体验大模型翻译与 OCR 原文纠偏；默认自动路由可用免费模型，也可自选指定 :free 模型。",
      pricingNote: "免费额度每日有限流，高峰期可能需等待 2–5 秒或偶发 429 限流。",
      keyUrl: "https://openrouter.ai/keys",
      keyUrlLabel: "打开 OpenRouter Keys",
      baseUrl: "https://openrouter.ai/api/v1",
      model: "openrouter/free",
      steps: [
        "登录 OpenRouter 进入 Keys 页面，点击 Create Key 生成并复制（sk-or-v1-...）。",
        "接口地址保持 https://openrouter.ai/api/v1，模型默认 openrouter/free（也可改成任意 :free 模型 ID）。",
        "粘贴 API Key 后点击「测试翻译」，通过即自动保存启用。",
      ],
      tip: "若想固定某个免费模型，直接在「模型名称」里填入完整 ID（例如 qwen/...:free 或 deepseek/...:free）。",
    };
  }

  return {
    id: "custom-openai",
    title: "自定义 OpenAI 兼容接口",
    brief: "支持任何兼容 /chat/completions 的 HTTPS 云端大模型服务，自动恢复英文 OCR 空格并逐行翻译。",
    pricingNote: "推荐优先点击上方「DeepSeek」「通义千问」或「OpenRouter 免费」快捷预设。",
    keyUrl: "https://platform.deepseek.com/api_keys",
    keyUrlLabel: "前往 DeepSeek 获取 Key",
    baseUrl: draft.openaiBaseUrl.trim() || "https://api.deepseek.com/v1",
    model: draft.openaiModel.trim() || "deepseek-chat",
    steps: [
      "在目标大模型平台创建 API Key 并确认其 OpenAI 兼容 Base URL（须以 https:// 开头）。",
      "依次填入接口地址（通常以 /v1 结尾）、模型名称（Model）和 API Key。",
      "点击「测试翻译」，通过后即可在截图浮层中自动启用。",
    ],
  };
}
