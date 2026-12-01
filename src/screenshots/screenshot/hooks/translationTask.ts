import type { OcrResult } from "../../../api/screenshotTypes";
import type {
  BlockTranslationRequest,
  TargetLanguage,
  TranslationBlock,
  TranslationSettings,
} from "../../../api/translation";
import {
  mergeTranslationParagraphs,
  type ParagraphImagePixels,
  type TranslationParagraph,
} from "../components/translationParagraphs";
import { partitionGlossaryBlocks } from "../components/translationGlossary";
import { shouldSkipTranslation, stripEmojiAndUiIcons } from "../components/translationTextFilter";

export interface InlineTranslationState {
  target?: TranslationSettings["target"];
  sourceLanguage?: TranslationSettings["source"];
  phase: "idle" | "waiting-ocr" | "pending" | "ready" | "error" | "empty";
  visible: boolean;
  error: string;
  blocks: TranslationBlock[] | null;
  paragraphs: TranslationParagraph[] | null;
  source: OcrResult | null;
}
export const EMPTY_TRANSLATION: InlineTranslationState = {
  phase: "idle",
  visible: false,
  error: "",
  blocks: null,
  paragraphs: null,
  source: null,
};

export class TranslationTask {
  private generation = 0;
  private targetOverride?: TargetLanguage;
  state: InlineTranslationState = EMPTY_TRANSLATION;
  constructor(private update: (state: InlineTranslationState) => void) {}
  private publish(state: InlineTranslationState) {
    this.state = state;
    this.update(state);
  }
  cancel() {
    this.generation++;
  }
  reset() {
    this.targetOverride = undefined;
    this.cancel();
    this.publish(EMPTY_TRANSLATION);
  }
  fail(error: string) {
    this.cancel();
    this.publish({ ...EMPTY_TRANSLATION, phase: "error", error });
  }
  setTarget(target: TargetLanguage) {
    if (this.state.phase === "ready" && this.state.target === target) {
      if (!this.state.visible) this.publish({ ...this.state, visible: true });
      return;
    }
    this.targetOverride = target;
    this.cancel();
    this.publish({ ...EMPTY_TRANSLATION, phase: "waiting-ocr", target });
  }
  toggle() {
    if (this.state.phase === "pending" || this.state.phase === "waiting-ocr") return;
    if (this.state.phase === "ready") {
      this.publish({ ...this.state, visible: !this.state.visible });
      return;
    }
    this.publish({ ...EMPTY_TRANSLATION, phase: "waiting-ocr" });
  }
  hide() {
    if (this.state.phase === "ready") {
      if (this.state.visible) this.publish({ ...this.state, visible: false });
      return;
    }
    if (this.state.phase === "waiting-ocr" || this.state.phase === "pending") {
      this.reset();
    }
  }
  start(
    source: OcrResult,
    settings: () => Promise<TranslationSettings>,
    execute: (request: BlockTranslationRequest) => Promise<TranslationBlock[]>,
    image?: ParagraphImagePixels | null,
  ) {
    if (this.state.phase !== "waiting-ocr") return;
    const paragraphs = mergeTranslationParagraphs(source.blocks, image)
      .filter((paragraph) => !shouldSkipTranslation(paragraph.text))
      .map((paragraph, id) => ({ ...paragraph, id }));
    const blocks = paragraphs.map((paragraph) => ({ id: paragraph.id, text: paragraph.text }));
    if (!blocks.length) {
      this.publish({ ...EMPTY_TRANSLATION, phase: "empty" });
      return;
    }
    if (blocks.reduce((count, block) => count + Array.from(block.text).length, 0) > 5000) {
      this.fail("文字超过 5,000 字符，请缩小选区");
      return;
    }
    const generation = ++this.generation;
    this.publish({
      ...EMPTY_TRANSLATION,
      phase: "pending",
      target: this.targetOverride ?? this.state.target,
      source,
      paragraphs,
    });
    void Promise.resolve().then(async () => {
      if (generation !== this.generation) return;
      try {
        const config = await settings();
        if (generation !== this.generation) return;
        const target = this.targetOverride ?? config.target;
        const { resolved, pending } = partitionGlossaryBlocks(
          blocks,
          target,
          config.customGlossary,
        );
        const remote =
          pending.length > 0
            ? await execute({
                blocks: pending,
                provider: config.provider,
                source: config.source,
                target,
              })
            : [];
        if (generation !== this.generation) return;
        const mapped = new Map<number, TranslationBlock>();
        for (const block of resolved) mapped.set(block.id, block);
        for (const block of remote) mapped.set(block.id, block);
        if (
          remote.length !== pending.length ||
          mapped.size !== blocks.length ||
          blocks.some((block) => !mapped.get(block.id)?.text.trim())
        ) {
          throw new Error("译文文字块不完整，请重试");
        }
        this.publish({
          phase: "ready",
          target,
          sourceLanguage: config.source,
          visible: true,
          error: "",
          source,
          paragraphs,
          blocks: blocks.map((block) => {
            const entry = mapped.get(block.id)!;
            const cleanedText = stripEmojiAndUiIcons(entry.text) || entry.text.trim();
            return entry.fixedSource?.trim()
              ? { id: block.id, text: cleanedText, fixedSource: entry.fixedSource.trim() }
              : { id: block.id, text: cleanedText };
          }),
        });
      } catch (error) {
        if (generation === this.generation) this.fail(String(error));
      }
    });
  }
}
