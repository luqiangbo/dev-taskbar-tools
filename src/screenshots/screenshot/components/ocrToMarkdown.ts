import type { OcrTextBlock, OcrResult } from "../../../api/screenshotTypes";

interface LineGroup {
  top: number;
  height: number;
  blocks: OcrTextBlock[];
}

function groupIntoLines(blocks: readonly OcrTextBlock[]): LineGroup[] {
  const sorted = [...blocks]
    .filter((b) => b.text.trim().length > 0)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: LineGroup[] = [];
  for (const block of sorted) {
    const existing = lines.find(
      (line) => Math.abs(block.y - line.top) <= Math.max(8, Math.min(line.height, block.height) * 0.55),
    );
    if (existing) {
      existing.blocks.push(block);
      existing.height = Math.max(existing.height, block.height);
    } else {
      lines.push({ top: block.y, height: block.height, blocks: [block] });
    }
  }
  for (const line of lines) {
    line.blocks.sort((a, b) => a.x - b.x);
  }
  return lines;
}

function isLikelyCodeLine(text: string): boolean {
  const t = text.trim();
  return (
    /^(?:const|let|var|fn|pub fn|function|import|export|class|def|SELECT|INSERT|CREATE)\b/.test(t) ||
    /[;{}]$/.test(t) ||
    /=>|::|\(\)\s*\{/.test(t)
  );
}

/** Convert OCR blocks with layout geometry into clean GitHub-Flavored Markdown. */
export function ocrResultToMarkdown(result: Pick<OcrResult, "text" | "blocks">): string {
  if (!result.blocks?.length) return result.text.trim();
  const lines = groupIntoLines(result.blocks);
  if (!lines.length) return result.text.trim();

  const heights = lines.map((l) => l.height).sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] || 16;

  const output: string[] = [];
  let index = 0;
  while (index < lines.length) {
    // Detect consecutive multi-column aligned rows as a GFM table.
    if (lines[index].blocks.length >= 2) {
      let end = index;
      const colCount = lines[index].blocks.length;
      while (end < lines.length && lines[end].blocks.length === colCount) {
        end += 1;
      }
      if (end - index >= 2) {
        const tableRows = lines.slice(index, end);
        const formatRow = (row: LineGroup) =>
          `| ${row.blocks.map((b) => b.text.trim().replace(/\|/g, "\\|")).join(" | ")} |`;
        output.push(formatRow(tableRows[0]));
        output.push(`| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`);
        for (const row of tableRows.slice(1)) {
          output.push(formatRow(row));
        }
        output.push("");
        index = end;
        continue;
      }
    }

    const joined = lines[index].blocks.map((b) => b.text.trim()).join(" ").trim();

    // Detect consecutive code lines.
    if (isLikelyCodeLine(joined)) {
      const codeLines: string[] = [];
      while (index < lines.length) {
        const text = lines[index].blocks.map((b) => b.text.trim()).join(" ").trim();
        if (!isLikelyCodeLine(text) && codeLines.length > 0) break;
        codeLines.push(text);
        index += 1;
      }
      output.push("```");
      output.push(...codeLines);
      output.push("```");
      output.push("");
      continue;
    }

    // Detect headings by significantly larger line height on single-block lines.
    if (lines[index].blocks.length === 1 && lines[index].height >= medianHeight * 1.45 && joined.length <= 80) {
      const level = lines[index].height >= medianHeight * 1.8 ? "#" : "##";
      output.push(`${level} ${joined}`);
      output.push("");
      index += 1;
      continue;
    }

    // Normalize bullet list prefixes.
    if (/^[•·▪◦]\s*/.test(joined)) {
      output.push(`- ${joined.replace(/^[•·▪◦]\s*/, "")}`);
      index += 1;
      continue;
    }

    output.push(joined);
    index += 1;
  }

  return output.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
