import { useEffect, useRef, useState } from "react";
import { Alert, Button, Modal, Space, Spin } from "antd";
import { Excalidraw, exportToBlob } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { useTheme } from "../ThemeContext";
import { invokeCommand } from "../api/ipc";
import { copyBinaryPayload } from "../screenshots/screenshot/utils/binaryPayload";
import { parseDraft, saveDraft, type ScreenshotDraft } from "./screenshotDraft";
import "@excalidraw/excalidraw/index.css";

declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string;
  }
}

if (typeof window !== "undefined" && !window.EXCALIDRAW_ASSET_PATH) {
  window.EXCALIDRAW_ASSET_PATH = "/excalidraw/";
}

export default function ScreenshotDraftEditor({
  id,
  close,
  saved,
}: {
  id: string;
  close: () => void;
  saved: () => void;
}) {
  const { resolved } = useTheme();
  const api = useRef<ExcalidrawImperativeAPI | null>(null);
  const [draft, setDraft] = useState<ScreenshotDraft | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let disposed = false;
    setError("");
    void invokeCommand("get_screenshot_draft", { id })
      .then((bytes) => {
        const result = parseDraft(new Uint8Array(copyBinaryPayload(bytes)));
        if (!disposed) setDraft(result);
      })
      .catch((cause) => {
        if (!disposed) setError(String(cause));
      });
    return () => {
      disposed = true;
    };
  }, [id, attempt]);

  const save = async () => {
    const editor = api.current;
    if (!editor || busy) return;
    setBusy(true);
    setError("");
    setSuccess(false);
    try {
      const elements = editor.getSceneElements();
      const files = editor.getFiles();
      const blob = await exportToBlob({
        elements,
        files,
        appState: { exportEmbedScene: false, exportBackground: false },
        exportPadding: 0,
      });
      await saveDraft(
        new Uint8Array(await blob.arrayBuffer()),
        new TextEncoder().encode(JSON.stringify({ version: 1, elements, files })),
      );
      setSuccess(true);
      saved();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title="继续编辑截图草稿"
      width="95vw"
      onCancel={close}
      maskClosable={false}
      closable={!busy}
      keyboard={!busy}
      footer={
        <Space>
          <Button disabled={busy} onClick={close}>
            关闭
          </Button>
          <Button type="primary" disabled={!draft} loading={busy} onClick={() => void save()}>
            保存新历史版本
          </Button>
        </Space>
      }
    >
      {error && (
        <Alert
          type="error"
          showIcon
          title="草稿操作失败"
          description={error}
          action={
            !draft ? <Button onClick={() => setAttempt((x) => x + 1)}>重试</Button> : undefined
          }
          style={{ marginBottom: 12 }}
        />
      )}
      {success && (
        <Alert
          type="success"
          showIcon
          title="已保存新历史版本，可从历史复制或保存合成图片"
          style={{ marginBottom: 12 }}
        />
      )}
      {draft ? (
        <div style={{ height: "72vh" }}>
          <Excalidraw
            theme={resolved}
            initialData={{
              elements: draft.elements,
              files: draft.files,
              appState: { viewBackgroundColor: "transparent" },
              scrollToContent: true,
            }}
            UIOptions={{
              canvasActions: { export: false, saveToActiveFile: false, loadScene: false },
            }}
            excalidrawAPI={(value) => {
              api.current = value;
            }}
          />
        </div>
      ) : (
        !error && (
          <Spin tip="读取草稿…">
            <div style={{ height: 200 }} />
          </Spin>
        )
      )}
    </Modal>
  );
}
