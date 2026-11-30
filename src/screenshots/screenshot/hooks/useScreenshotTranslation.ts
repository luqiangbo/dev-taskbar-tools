import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { translationApi, type TargetLanguage } from "../../../api/translation";
import type { OcrPanelState } from "./useOcr";
import { TranslationTask, EMPTY_TRANSLATION } from "./translationTask";
import {
  buildTranslationAppearance,
  type TranslationAppearance,
} from "../components/translationAppearance";
import { selectedOcrText } from "../components/OcrSelectionLayer";

export function useScreenshotTranslation(
  scope: string | null,
  ocr: OcrPanelState,
  base: HTMLCanvasElement | null,
  recognize: () => void,
) {
  const [state, setState] = useState(EMPTY_TRANSLATION);
  const task = useRef<TranslationTask | null>(null);
  if (!task.current) task.current = new TranslationTask(setState);
  const controller = task.current;
  const previous = useRef({ scope, source: ocr.result });
  const [appearance, setAppearance] = useState<TranslationAppearance | null>(null);
  const [peekingOriginal, setPeekingOriginal] = useState(false);
  const [copyNotice, setCopyNotice] = useState<{ text: string; error: boolean } | null>(null);
  const copyNoticeTimer = useRef<number | null>(null);
  const copyGeneration = useRef(0);
  const clearCopyNotice = () => {
    if (copyNoticeTimer.current !== null) {
      window.clearTimeout(copyNoticeTimer.current);
      copyNoticeTimer.current = null;
    }
    setCopyNotice(null);
  };
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = { scope, source: ocr.result };
    if (old.scope !== scope || (old.source && old.source !== ocr.result)) {
      copyGeneration.current += 1;
      clearCopyNotice();
      setPeekingOriginal(false);
      controller.reset();
      setAppearance(null);
    }
  }, [scope, ocr.result, controller]);
  useLayoutEffect(() => {
    if (!scope || state.phase !== "waiting-ocr") return;
    if (ocr.error) controller.fail(`识别失败：${ocr.error}`);
    else if (ocr.result) {
      let imagePixels: { width: number; height: number; data: Uint8ClampedArray } | null = null;
      if (base && base.width > 0 && base.height > 0) {
        try {
          const ctx = base.getContext("2d");
          if (ctx) imagePixels = ctx.getImageData(0, 0, base.width, base.height);
        } catch {
          imagePixels = null;
        }
      }
      controller.start(
        ocr.result,
        translationApi.settings,
        translationApi.translateBlocks,
        imagePixels,
      );
    }
  }, [scope, state.phase, ocr.result, ocr.error, base, controller]);
  useLayoutEffect(() => {
    if (!state.blocks || !state.source || state.source !== ocr.result || !scope) {
      setAppearance(null);
      return;
    }
    if (!base) {
      controller.fail("截图底图尚未就绪，请重试");
      return;
    }
    try {
      const scale = typeof window !== "undefined" ? Math.max(1, window.devicePixelRatio || 1) : 1;
      setAppearance(
        buildTranslationAppearance(
          base,
          state.source,
          state.blocks,
          state.paragraphs ?? undefined,
          scale,
          state.target === "zh",
          state.sourceLanguage,
        ),
      );
    } catch (error) {
      controller.fail(String(error));
    }
  }, [state.blocks, state.paragraphs, state.source, state.sourceLanguage, state.target, ocr.result, base, scope, controller]);
  useEffect(() => {
    let disposed = false;
    let off: (() => void) | undefined;
    void listen("translation-settings-changed", () => controller.reset())
      .then((unlisten) => {
        if (disposed) unlisten();
        else off = unlisten;
      })
      .catch(() => {
        if (!disposed) controller.fail("无法同步翻译设置，请重新截图后重试");
      });
    return () => {
      disposed = true;
      copyGeneration.current += 1;
      if (copyNoticeTimer.current !== null) {
        window.clearTimeout(copyNoticeTimer.current);
        copyNoticeTimer.current = null;
      }
      off?.();
      controller.cancel();
    };
  }, [controller]);
  const visible =
    state.visible && state.source === ocr.result && Boolean(scope) && Boolean(appearance);
  const showingTranslated = visible && !peekingOriginal;
  useLayoutEffect(() => {
    if (!visible) {
      copyGeneration.current += 1;
      clearCopyNotice();
      setPeekingOriginal(false);
    }
    if (selectedOcrText()) window.getSelection()?.removeAllRanges();
  }, [visible]);
  const copyHoveredPair = (
    text: string,
    kind: "translated" | "original",
    copyText: (value: string) => Promise<boolean>,
  ) => {
    if (!text.trim()) return;
    const generation = ++copyGeneration.current;
    const label = kind === "translated" ? "译文" : "原文";
    void copyText(text)
      .then((copied) => {
        if (generation !== copyGeneration.current) return;
        if (!copied) throw new Error("剪贴板未接受文字");
        setCopyNotice({ text: `已复制当前${label}`, error: false });
        if (copyNoticeTimer.current !== null) window.clearTimeout(copyNoticeTimer.current);
        copyNoticeTimer.current = window.setTimeout(() => {
          if (generation === copyGeneration.current) setCopyNotice(null);
        }, 1500);
      })
      .catch((error) => {
        if (generation !== copyGeneration.current) return;
        setCopyNotice({ text: `复制${label}失败：${String(error)}`, error: true });
        if (copyNoticeTimer.current !== null) window.clearTimeout(copyNoticeTimer.current);
        copyNoticeTimer.current = window.setTimeout(() => {
          if (generation === copyGeneration.current) setCopyNotice(null);
        }, 2800);
      });
  };
  const copyAllTranslated = (copyText: (value: string) => Promise<boolean>) => {
    const lines = (state.blocks ?? []).map((block) => block.text.trim()).filter(Boolean);
    if (!lines.length) {
      setCopyNotice({ text: "暂无可复制的译文", error: true });
      if (copyNoticeTimer.current !== null) window.clearTimeout(copyNoticeTimer.current);
      copyNoticeTimer.current = window.setTimeout(() => setCopyNotice(null), 2000);
      return;
    }
    const generation = ++copyGeneration.current;
    void copyText(lines.join("\n"))
      .then((copied) => {
        if (generation !== copyGeneration.current) return;
        if (!copied) throw new Error("剪贴板未接受文字");
        setCopyNotice({ text: `已复制全部译文（${lines.length} 段）`, error: false });
        if (copyNoticeTimer.current !== null) window.clearTimeout(copyNoticeTimer.current);
        copyNoticeTimer.current = window.setTimeout(() => {
          if (generation === copyGeneration.current) setCopyNotice(null);
        }, 1800);
      })
      .catch((error) => {
        if (generation !== copyGeneration.current) return;
        setCopyNotice({ text: `复制全部译文失败：${String(error)}`, error: true });
        if (copyNoticeTimer.current !== null) window.clearTimeout(copyNoticeTimer.current);
        copyNoticeTimer.current = window.setTimeout(() => {
          if (generation === copyGeneration.current) setCopyNotice(null);
        }, 2800);
      });
  };
  const switchTarget = (nextTarget: TargetLanguage) => {
    if (!scope) return;
    setPeekingOriginal(false);
    if (ocr.error) {
      controller.reset();
      recognize();
    }
    controller.setTarget(nextTarget);
    if (!ocr.result && !ocr.pending && !ocr.error) recognize();
  };
  const toggle = () => {
    if (!scope) return;
    if (ocr.error) {
      controller.reset();
      recognize();
    }
    controller.toggle();
    if (!ocr.result && !ocr.pending && !ocr.error) recognize();
  };
  const hide = () => {
    setPeekingOriginal(false);
    controller.hide();
  };
  const running = state.phase === "waiting-ocr" || state.phase === "pending";
  const feedback = copyNotice
    ? copyNotice.text
    : peekingOriginal && visible
      ? "按住空格透视原图 · 松开恢复译文"
      : state.phase === "waiting-ocr"
        ? "识别中…"
        : state.phase === "pending"
          ? "翻译中…"
          : state.phase === "error"
            ? state.error
            : state.phase === "empty"
              ? "未发现可翻译的文字"
              : state.phase === "ready"
                ? visible
                  ? "已显示译文 · 按住空格看原文 · C 单块 / Ctrl+Shift+C 全文复制"
                  : "已显示原文 · 再次点击恢复译文"
                : "";
  return {
    toggle,
    hide,
    switchTarget,
    target: (state.target ?? "zh") as TargetLanguage,
    peekingOriginal,
    setPeekingOriginal,
    copyHoveredPair,
    copyAllTranslated,
    hasTranslatedBlocks: Boolean(state.blocks?.length),
    running,
    visible,
    showingTranslated,
    appearance: showingTranslated ? appearance : null,
    exportAppearance: visible ? appearance : null,
    feedback,
    failed: state.phase === "error" || Boolean(copyNotice?.error),
  };
}
