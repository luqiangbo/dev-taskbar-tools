export interface GlossaryEntry {
  source: string;
  target: string;
}

export const MAX_GLOSSARY_ENTRIES = 100;

export const GLOSSARY_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  entries: readonly GlossaryEntry[];
}> = [
  {
    id: "dev",
    label: "开发 / Git",
    entries: [
      { source: "Worktree", target: "工作树" },
      { source: "Commit", target: "提交" },
      { source: "PR", target: "PR" },
      { source: "Branch", target: "分支" },
      { source: "Merge", target: "合并" },
      { source: "Diff", target: "差异" },
      { source: "Token", target: "Token" },
    ],
  },
  {
    id: "ai",
    label: "AI / 大模型",
    entries: [
      { source: "Prompt", target: "提示词" },
      { source: "Agent", target: "智能体" },
      { source: "Context", target: "上下文" },
      { source: "Fine-tune", target: "微调" },
      { source: "RAG", target: "检索增强" },
      { source: "Hallucination", target: "幻觉" },
    ],
  },
];

export function parseGlossaryLines(raw: string): {
  entries: GlossaryEntry[];
  invalidLines: number[];
  duplicateLines: number[];
  lineNumbers: number[];
  overflow: boolean;
} {
  const entries: GlossaryEntry[] = [];
  const indexByKey = new Map<string, number>();
  const invalidLines: number[] = [];
  const duplicateLines: number[] = [];
  const lineNumbers: number[] = [];
  let overflow = false;

  const lines = raw.split(/\r?\n/);
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const match = trimmed.match(/^(.+?)(?:=|＝|->|→)(.+)$/u);
    if (!match) {
      invalidLines.push(idx + 1);
      return;
    }
    const source = match[1].trim().replace(/\s+/g, " ");
    const target = match[2].trim();
    if (!source || !target) {
      invalidLines.push(idx + 1);
      return;
    }
    const key = source.toLowerCase();
    const existing = indexByKey.get(key);
    if (existing !== undefined) {
      duplicateLines.push(idx + 1);
      entries[existing] = { source, target };
    } else if (entries.length < MAX_GLOSSARY_ENTRIES) {
      indexByKey.set(key, entries.length);
      entries.push({ source, target });
      lineNumbers.push(idx + 1);
    } else overflow = true;
  });

  return { entries, invalidLines, duplicateLines, lineNumbers, overflow };
}

export const MAX_GLOSSARY_CHARS = 4000;

export function glossaryDraftValidation(raw: string): {
  parsed: ReturnType<typeof parseGlossaryLines>;
  charCount: number;
  message: string;
} {
  const parsed = parseGlossaryLines(raw);
  const charCount = Array.from(raw).length;
  const message = [
    parsed.invalidLines.length ? `第 ${parsed.invalidLines.join("、")} 行格式有误` : "",
    parsed.duplicateLines.length ? `第 ${parsed.duplicateLines.join("、")} 行原文重复` : "",
    parsed.overflow ? `最多可保存 ${MAX_GLOSSARY_ENTRIES} 条术语` : "",
    charCount > MAX_GLOSSARY_CHARS ? "术语表超过 4,000 字符" : "",
  ]
    .filter(Boolean)
    .join("；");
  return { parsed, charCount, message };
}

export async function saveGlossaryDraft(
  raw: string,
  onSave: (next: string) => Promise<void>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { message } = glossaryDraftValidation(raw);
  if (message) return { ok: false, error: message };
  try {
    await onSave(raw);
    return { ok: true };
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.message : String(cause) };
  }
}

export function serializeGlossaryEntries(entries: readonly GlossaryEntry[]): string {
  return entries.map((entry) => `${entry.source} = ${entry.target}`).join("\n");
}

export function upsertGlossaryEntry(
  entries: readonly GlossaryEntry[],
  rawSource: string,
  rawTarget: string,
): GlossaryEntry[] {
  const source = rawSource.trim().replace(/\s+/g, " ");
  const target = rawTarget.trim();
  if (!source || !target) return [...entries];
  const key = source.toLowerCase();
  const next = [...entries];
  const idx = next.findIndex((item) => item.source.toLowerCase() === key);
  if (idx >= 0) {
    next[idx] = { source, target };
    return next;
  }
  if (next.length >= MAX_GLOSSARY_ENTRIES) return next;
  next.push({ source, target });
  return next;
}

export function removeGlossaryEntry(
  entries: readonly GlossaryEntry[],
  source: string,
): GlossaryEntry[] {
  const key = source.trim().toLowerCase();
  return entries.filter((item) => item.source.toLowerCase() !== key);
}

export function mergeGlossaryPreset(
  entries: readonly GlossaryEntry[],
  preset: readonly GlossaryEntry[],
): GlossaryEntry[] {
  const existing = new Set(entries.map((item) => item.source.toLowerCase()));
  const next = [...entries];
  for (const item of preset) {
    if (next.length >= MAX_GLOSSARY_ENTRIES) break;
    const key = item.source.toLowerCase();
    if (!existing.has(key)) {
      existing.add(key);
      next.push(item);
    }
  }
  return next;
}
