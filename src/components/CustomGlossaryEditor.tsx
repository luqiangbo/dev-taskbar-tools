import { Alert, App, Button, Drawer, Empty, Input, Segmented, Select, Space, Table, Typography } from "antd";
import { useState } from "react";
import { usePageActive } from "./PageActivity";
import {
  GLOSSARY_PRESETS,
  MAX_GLOSSARY_CHARS,
  MAX_GLOSSARY_ENTRIES,
  glossaryDraftValidation,
  parseGlossaryLines,
  saveGlossaryDraft,
  serializeGlossaryEntries,
  type GlossaryEntry,
} from "./translationGlossaryEditor";

interface Props {
  value: string;
  onSave: (next: string) => Promise<void>;
}

export function CustomGlossaryEditor({ value, onSave }: Props) {
  const active = usePageActive();
  const { modal, message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState("");
  const [initial, setInitial] = useState("");
  const [mode, setMode] = useState<"列表" | "批量文本">("列表");
  const [query, setQuery] = useState("");
  const [edit, setEdit] = useState<(GlossaryEntry & { line: number }) | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { parsed, charCount: count, message: validation } = glossaryDraftValidation(raw);
  const change = (text: string) => { setRaw(text); setError(""); };
  const lines = raw.split(/\r?\n/);
  const rows = parsed.entries.map((entry, index) => ({ ...entry, line: parsed.lineNumbers[index] }))
    .filter(row => [row.source, row.target].some(text => text.toLowerCase().includes(query.trim().toLowerCase())));
  if (edit?.line === 0) rows.unshift(edit);
  const commitRow = () => {
    if (!edit) return;
    const source = edit.source.trim().replace(/\s+/g, " "), target = edit.target.trim();
    if (!source || !target || /(?:=|＝|->|→)/u.test(source) || source.startsWith("#")) {
      setError("请填写原文和译文，原文不能以 # 开头或包含分隔符。");
      return;
    }
    if (parsed.entries.some((item, i) => parsed.lineNumbers[i] !== edit.line && item.source.toLowerCase() === source.toLowerCase())) {
      setError("该原文已存在，请编辑已有词条。"); return;
    }
    const text = serializeGlossaryEntries([{ source, target }]);
    const nextRaw = edit.line
      ? lines.map((line, index) => (index === edit.line - 1 ? text : line)).join("\n")
      : raw + (raw && !raw.endsWith("\n") ? "\n" : "") + text;
    if (Array.from(nextRaw).length > MAX_GLOSSARY_CHARS) {
      setError("术语表超过 4,000 字符，请精简后再保存。");
      return;
    }
    change(nextRaw);
    setEdit(null);
  };
  const close = () => {
    if (saving) return;
    if (raw === initial && !edit) setOpen(false);
    else modal.confirm({ title: "放弃未保存的术语修改？", okText: "放弃修改", cancelText: "继续编辑", onOk: () => setOpen(false) });
  };
  const save = async () => {
    if (saving || validation || edit) return;
    setSaving(true);
    try {
      const result = await saveGlossaryDraft(raw, onSave);
      if (result.ok) setOpen(false);
      else setError(result.error);
    } finally {
      setSaving(false);
    }
  };
  return <>
    <Space>
      <Typography.Text type="secondary">已保存 {parseGlossaryLines(value).entries.length} 条</Typography.Text>
      <Button onClick={() => {
        setRaw(value); setInitial(value); setQuery(""); setEdit(null); setError("");
        setMode("列表"); setOpen(true);
      }}>管理术语</Button>
    </Space>
    <Drawer title="自定义术语表" open={active && open} onClose={close} size={640}
      footer={<Space><Button disabled={saving} onClick={close}>关闭</Button>
        <Button type="primary" loading={saving} disabled={!!validation || !!edit || raw === initial} onClick={() => void save()}>保存术语</Button>
      </Space>}>
      <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
        <Space wrap>
          <Segmented options={["列表", "批量文本"]} value={mode} disabled={!!edit || saving} onChange={setMode} />
          <Typography.Text type="secondary">{parsed.entries.length} / 100 条 · {count} / 4,000 字符</Typography.Text>
        </Space>
        {mode === "批量文本" ? <Input.TextArea aria-label="批量术语文本" disabled={saving}
          placeholder={"每行一条，例如 Worktree = 工作树"} autoSize={{minRows: 9, maxRows: 21}}
          value={raw} onChange={event => change(event.target.value)} /> : <>
          <Input.Search aria-label="搜索术语" placeholder="搜索原文或译文" allowClear value={query}
            disabled={!!edit || saving} onChange={event => setQuery(event.target.value)} />
          <Space wrap>
            <Button disabled={!!edit || saving || !!validation || parsed.entries.length >= MAX_GLOSSARY_ENTRIES}
              onClick={() => { setQuery(""); setEdit({line: 0, source: "", target: ""}); }}>添加术语</Button>
            <Select placeholder="添加模板" aria-label="添加术语模板" value={null} disabled={!!edit || saving || !!validation}
              options={GLOSSARY_PRESETS.map(p => ({value:p.id,label:p.label}))}
              onChange={id => {
                const preset = GLOSSARY_PRESETS.find(p => p.id === id);
                const keys = new Set(parsed.entries.map(e => e.source.toLowerCase()));
                const additions = preset?.entries.filter(e => !keys.has(e.source.toLowerCase())) ?? [];
                if (parsed.entries.length + additions.length > MAX_GLOSSARY_ENTRIES) { setError("添加模板后超过 100 条"); return; }
                if (!additions.length) {
                  void message.info("该模板中的术语已全部存在");
                  return;
                }
                const nextRaw = raw + (raw && !raw.endsWith("\n") ? "\n" : "") + serializeGlossaryEntries(additions);
                if (Array.from(nextRaw).length > MAX_GLOSSARY_CHARS) {
                  setError("添加模板后超过 4,000 字符");
                  return;
                }
                change(nextRaw);
              }} />
          </Space>
          <Table size="small" rowKey="line" pagination={false} dataSource={rows} locale={{emptyText:
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={query ? "没有匹配的术语" : "还没有自定义术语"} />}}
            columns={[
              ...(["source","target"] as const).map(key => ({
                title: key === "source" ? "原文" : "译文", dataIndex: key,
                render: (text: string, row: typeof rows[number]) => edit && row.line === edit.line
                  ? <Input aria-label={key === "source" ? "术语原文" : "术语译文"} value={edit[key]}
                      onPressEnter={commitRow} onChange={event => setEdit({...edit,[key]:event.target.value})} />
                  : text,
              })),
              { title: "操作", width: 114, render: (_, row) => edit?.line === row.line ? <Space size={0}>
                <Button size="small" type="link" onClick={commitRow}>确定</Button>
                <Button size="small" type="link" onClick={() => {setEdit(null); setError("");}}>取消</Button>
              </Space> : <Space size={0}>
                <Button size="small" type="link" disabled={!!edit || saving || !!validation} onClick={() => setEdit(row)}>编辑</Button>
                <Button size="small" type="link" danger disabled={!!edit || saving}
                  onClick={() => {lines.splice(row.line - 1, 1); change(lines.join("\n"));}}>删除</Button>
              </Space> },
            ]} />
        </>}
        {validation && <Alert type="warning" showIcon title={validation} description="可在批量文本中修改对应行。" />}
        {error && <Alert type="error" showIcon title={error} />}
      </Space>
    </Drawer>
  </>;
}
