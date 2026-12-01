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
} {
  const entries: GlossaryEntry[] = [];
  const indexByKey = new Map<string, number>();
  const invalidLines: number[] = [];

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
      entries[existing] = { source, target };
    } else if (entries.length < MAX_GLOSSARY_ENTRIES) {
      indexByKey.set(key, entries.length);
      entries.push({ source, target });
    }
  });

  return { entries, invalidLines };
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
