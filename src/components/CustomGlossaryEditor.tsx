import { PlusOutlined } from "@ant-design/icons";
import { Button, Input, Segmented, Space, Tag, Typography } from "antd";
import { useMemo, useState } from "react";
import {
  GLOSSARY_PRESETS,
  MAX_GLOSSARY_ENTRIES,
  mergeGlossaryPreset,
  parseGlossaryLines,
  removeGlossaryEntry,
  serializeGlossaryEntries,
  upsertGlossaryEntry,
} from "./translationGlossaryEditor";

interface Props {
  value: string;
  onChange: (next: string) => void;
}

export function CustomGlossaryEditor({ value, onChange }: Props) {
  const [mode, setMode] = useState<"list" | "text">("list");
  const [sourceDraft, setSourceDraft] = useState("");
  const [targetDraft, setTargetDraft] = useState("");

  const { entries, invalidLines } = useMemo(() => parseGlossaryLines(value), [value]);

  const handleAdd = () => {
    const src = sourceDraft.trim();
    const dst = targetDraft.trim();
    if (!src || !dst) return;
    const next = upsertGlossaryEntry(entries, src, dst);
    onChange(serializeGlossaryEntries(next));
    setSourceDraft("");
    setTargetDraft("");
  };

  const handleRemove = (source: string) => {
    const next = removeGlossaryEntry(entries, source);
    onChange(serializeGlossaryEntries(next));
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = GLOSSARY_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    const next = mergeGlossaryPreset(entries, preset.entries);
    onChange(serializeGlossaryEntries(next));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 6,
        }}
      >
        <Space size={6} wrap>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            已生效 {entries.length} / {MAX_GLOSSARY_ENTRIES} 条
          </Typography.Text>
          {GLOSSARY_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              size="small"
              type="dashed"
              onClick={() => handleApplyPreset(preset.id)}
            >
              + {preset.label}
            </Button>
          ))}
          {entries.length > 0 && (
            <Button size="small" type="link" danger onClick={() => onChange("")}>
              清空
            </Button>
          )}
        </Space>
        <Segmented<"list" | "text">
          size="small"
          aria-label="术语表编辑模式"
          value={mode}
          onChange={setMode}
          options={[
            { value: "list", label: "列表" },
            { value: "text", label: "批量文本" },
          ]}
        />
      </div>

      {mode === "list" ? (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) auto",
              gap: 6,
              width: "100%",
              alignItems: "center",
            }}
          >
            <Input
              size="small"
              aria-label="术语原文"
              placeholder="原文，如 Worktree"
              value={sourceDraft}
              onChange={(event) => setSourceDraft(event.target.value)}
              onPressEnter={handleAdd}
            />
            <Input
              size="small"
              aria-label="术语译文"
              placeholder="译文，如 工作树"
              value={targetDraft}
              onChange={(event) => setTargetDraft(event.target.value)}
              onPressEnter={handleAdd}
            />
            <Button
              size="small"
              type="primary"
              icon={<PlusOutlined />}
              disabled={
                !sourceDraft.trim() ||
                !targetDraft.trim() ||
                entries.length >= MAX_GLOSSARY_ENTRIES
              }
              onClick={handleAdd}
            >
              添加
            </Button>
          </div>

          {entries.length > 0 ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, paddingTop: 2 }}>
              {entries.map((entry) => (
                <Tag
                  key={entry.source.toLowerCase()}
                  closable
                  onClose={(event) => {
                    event.preventDefault();
                    handleRemove(entry.source);
                  }}
                  style={{ marginInlineEnd: 0 }}
                >
                  {entry.source} → {entry.target}
                </Tag>
              ))}
            </div>
          ) : (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              暂无自定义术语，可上方输入添加，或点选常用模板一键填入。
            </Typography.Text>
          )}
        </>
      ) : (
        <>
          <Input.TextArea
            aria-label="自定义术语表"
            autoSize={{ minRows: 3, maxRows: 6 }}
            maxLength={4000}
            value={value}
            placeholder={"每行一条，格式：原文 = 译文，例如：\nWorktree = 工作树\nCommit = 提交\nPR = PR"}
            onChange={(event) => onChange(event.target.value)}
          />
          {invalidLines.length > 0 && (
            <Typography.Text type="warning" style={{ fontSize: 12 }}>
              第 {invalidLines.slice(0, 5).join("、")}
              {invalidLines.length > 5 ? "…" : ""} 行格式未识别（需包含 = 或 -&gt;），已自动忽略。
            </Typography.Text>
          )}
        </>
      )}
    </div>
  );
}
