import { describe, expect, it, vi } from "vitest";
import { TranslationTask } from "./translationTask";
import type { OcrResult } from "../../../api/screenshotTypes";
import type { TranslationBlock, TranslationSettings } from "../../../api/translation";

const source: OcrResult = {
  engine: "onnx",
  text: "Hello world",
  blocks: [
    { text: "Hello", confidence: 1, x: 0, y: 0, width: 80, height: 20 },
    { text: "world", confidence: 1, x: 0, y: 24, width: 80, height: 20 },
  ],
};
const settings = () =>
  Promise.resolve<TranslationSettings>({
    provider: "baidu",
    source: "auto",
    target: "zh",
    deeplFree: true,
    baiduAppId: "123456",
    formatWarning: null,
    deeplKeyConfigured: false,
    baiduKeyConfigured: false,
  });
const translated = [
  { id: 1, text: "世界" },
  { id: 0, text: "你好" },
];
const settle = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

describe("原文和译文切换", () => {
  it("点击后等待 OCR，识别完成后才发送完整文字块", async () => {
    const task = new TranslationTask(vi.fn()),
      execute = vi.fn().mockResolvedValue(translated);
    task.toggle();
    expect(task.state.phase).toBe("waiting-ocr");
    expect(execute).not.toHaveBeenCalled();
    task.start(source, settings, execute);
    await settle();
    expect(execute.mock.calls[0][0].blocks).toEqual([
      { id: 0, text: "Hello" },
      { id: 1, text: "world" },
    ]);
    expect(task.state.visible).toBe(true);
    expect(task.state.blocks).toEqual([...translated].reverse());
  });
  it("原文与译文反复切换使用缓存，不再次请求也不改变源 OCR", async () => {
    const task = new TranslationTask(vi.fn()),
      execute = vi.fn().mockResolvedValue(translated);
    task.toggle();
    task.start(source, settings, execute);
    await settle();
    task.toggle();
    expect(task.state.visible).toBe(false);
    task.toggle();
    expect(task.state.visible).toBe(true);
    task.start(source, settings, execute);
    expect(execute).toHaveBeenCalledOnce();
    expect(source.blocks[0].text).toBe("Hello");
  });
  it("翻译中重复点击不重复请求，切换截图或设置后丢弃旧译文", async () => {
    let finish!: (result: TranslationBlock[]) => void;
    const execute = vi.fn(
      () =>
        new Promise<TranslationBlock[]>((resolve) => {
          finish = resolve;
        }),
    );
    const task = new TranslationTask(vi.fn());
    task.toggle();
    task.start(source, settings, execute);
    task.toggle();
    task.start(source, settings, execute);
    await settle();
    expect(execute).toHaveBeenCalledOnce();
    task.reset();
    finish(translated);
    await settle();
    expect(task.state.phase).toBe("idle");
    expect(task.state.visible).toBe(false);
  });
  it("全部译文返回才显示，缺失块时保留原文并允许重试", async () => {
    const task = new TranslationTask(vi.fn());
    const execute = vi
      .fn()
      .mockResolvedValueOnce([{ id: 0, text: "你好" }])
      .mockResolvedValueOnce(translated);
    task.toggle();
    task.start(source, settings, execute);
    await settle();
    expect(task.state.phase).toBe("error");
    expect(task.state.visible).toBe(false);
    task.toggle();
    task.start(source, settings, execute);
    await settle();
    expect(task.state.visible).toBe(true);
    expect(task.state.blocks).toHaveLength(2);
  });
  it("无文字或超出字符上限不会发送请求", async () => {
    const task = new TranslationTask(vi.fn()),
      execute = vi.fn();
    task.toggle();
    task.start({ ...source, blocks: [] }, settings, execute);
    expect(task.state.phase).toBe("empty");
    task.toggle();
    task.start(
      { ...source, blocks: [{ ...source.blocks[0], text: "字".repeat(5001) }] },
      settings,
      execute,
    );
    await settle();
    expect(execute).not.toHaveBeenCalled();
    expect(task.state.error).toContain("5,000");
  });
  it("切换其他工具时 hide 隐藏已就绪译文并保留缓存，同时可取消进行中的翻译", async () => {
    const task = new TranslationTask(vi.fn());
    const execute = vi.fn().mockResolvedValue(translated);
    task.toggle();
    task.start(source, settings, execute);
    await settle();
    expect(task.state.visible).toBe(true);
    task.hide();
    expect(task.state.phase).toBe("ready");
    expect(task.state.visible).toBe(false);
    expect(task.state.blocks).toHaveLength(2);

    const pendingTask = new TranslationTask(vi.fn());
    pendingTask.toggle();
    expect(pendingTask.state.phase).toBe("waiting-ocr");
    pendingTask.hide();
    expect(pendingTask.state.phase).toBe("idle");
    expect(pendingTask.state.visible).toBe(false);
  });
  it("英文软件菜单命中本地词典时不发远端请求，混合场景仅请求未命中块并按原序合并", async () => {
    const menuOnly: OcrResult = {
      engine: "onnx",
      text: "File\nView\nRun",
      blocks: [
        { text: "File", confidence: 1, x: 0, y: 0, width: 40, height: 18 },
        { text: "View", confidence: 1, x: 0, y: 24, width: 40, height: 18 },
        { text: "Run", confidence: 1, x: 0, y: 48, width: 40, height: 18 },
      ],
    };
    const executeMenu = vi.fn();
    const menuTask = new TranslationTask(vi.fn());
    menuTask.toggle();
    menuTask.start(menuOnly, settings, executeMenu);
    await settle();
    expect(executeMenu).not.toHaveBeenCalled();
    expect(menuTask.state.phase).toBe("ready");
    expect(menuTask.state.blocks).toEqual([
      { id: 0, text: "文件" },
      { id: 1, text: "视图" },
      { id: 2, text: "运行" },
    ]);

    const mixed: OcrResult = {
      engine: "onnx",
      text: "Save As...\nCustom action",
      blocks: [
        { text: "Save As...", confidence: 1, x: 0, y: 0, width: 70, height: 18 },
        { text: "Custom action", confidence: 1, x: 0, y: 36, width: 120, height: 18 },
      ],
    };
    const executeMixed = vi.fn().mockResolvedValue([{ id: 1, text: "自定义操作" }]);
    const mixedTask = new TranslationTask(vi.fn());
    mixedTask.toggle();
    mixedTask.start(mixed, settings, executeMixed);
    await settle();
    expect(executeMixed).toHaveBeenCalledOnce();
    expect(executeMixed.mock.calls[0][0].blocks).toEqual([{ id: 1, text: "Custom action" }]);
    expect(mixedTask.state.blocks).toEqual([
      { id: 0, text: "另存为…" },
      { id: 1, text: "自定义操作" },
    ]);
  });
  it("透传大模型返回的 fixedSource 原文纠偏结果", async () => {
    const messy: OcrResult = {
      engine: "onnx",
      text: "Ihavereadtheguidelines",
      blocks: [
        { text: "Ihavereadtheguidelines", confidence: 0.9, x: 40, y: 10, width: 220, height: 18 },
      ],
    };
    const openaiSettings = () =>
      Promise.resolve<TranslationSettings>({
        provider: "openai",
        source: "auto",
        target: "zh",
        deeplFree: true,
        baiduAppId: "",
        openaiBaseUrl: "https://openrouter.ai/api/v1",
        openaiModel: "openrouter/free",
        formatWarning: null,
        deeplKeyConfigured: false,
        baiduKeyConfigured: false,
        openaiKeyConfigured: true,
      });
    const execute = vi.fn().mockResolvedValue([
      {
        id: 0,
        text: "我已阅读贡献指南",
        fixedSource: "I have read the guidelines",
      },
    ]);
    const task = new TranslationTask(vi.fn());
    task.toggle();
    task.start(messy, openaiSettings, execute);
    await settle();
    expect(task.state.blocks).toEqual([
      {
        id: 0,
        text: "我已阅读贡献指南",
        fixedSource: "I have read the guidelines",
      },
    ]);
  });
  it("浮层内临时切换目标语言时使用新目标语言重新翻译且不改动默认配置", async () => {
    const execute = vi
      .fn()
      .mockResolvedValueOnce(translated)
      .mockResolvedValueOnce([
        { id: 0, text: "こんにちは" },
        { id: 1, text: "世界" },
      ]);
    const task = new TranslationTask(vi.fn());
    task.toggle();
    task.start(source, settings, execute);
    await settle();
    expect(task.state.target).toBe("zh");

    task.setTarget("ja");
    expect(task.state.phase).toBe("waiting-ocr");
    task.start(source, settings, execute);
    await settle();
    expect(execute).toHaveBeenCalledTimes(2);
    expect(execute.mock.calls[1][0].target).toBe("ja");
    expect(task.state.target).toBe("ja");
    expect(task.state.blocks?.[0].text).toBe("こんにちは");
  });
});
