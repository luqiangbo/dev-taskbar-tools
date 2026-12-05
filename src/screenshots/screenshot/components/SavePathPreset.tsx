import { useEffect, useRef, useState } from "react";
import { Button, Space, Spin } from "antd";
import { invokeCommand } from "../../../api/ipc";
import CaptureNotice from "./CaptureNotice";
import { saveAndCopyPath } from "./saveAndCopyPath";

export function SavePathPreset({
  generation,
  exportPng,
  isCurrent,
  close,
}: {
  generation: number;
  exportPng: () => Promise<Uint8Array>;
  isCurrent: () => boolean;
  close: () => void;
}) {
  const saved = useRef<{ path: string | null }>({ path: null });
  const inputs = useRef({ exportPng, isCurrent, close });
  inputs.current = { exportPng, isCurrent, close };
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ message: string; status: "info" | "success" | "error" }>({
    message: "正在保存 PNG…",
    status: "info",
  });

  useEffect(() => {
    let active = true;
    let closeTimer: number | null = null;
    const current = () => active && inputs.current.isCurrent();

    const save = async () => {
      const png = await inputs.current.exportPng();
      if (!current()) throw new Error("截图已结束");
      const imageId = await window.api.uploadImage(png);
      if (!current()) {
        await window.api.releaseImage(imageId);
        throw new Error("截图已结束");
      }
      return invokeCommand("save_preset_png", { imageId, generation });
    };

    void saveAndCopyPath(saved.current, save, window.api.copyText, current)
      .then((path) => {
        if (!current() || !path) return;
        setState({ status: "success", message: `PNG 已保存并复制路径：${path}` });
        closeTimer = window.setTimeout(() => {
          if (current()) inputs.current.close();
        }, 1400);
      })
      .catch((error) => {
        if (current()) setState({ status: "error", message: String(error) });
      });

    return () => {
      active = false;
      if (closeTimer !== null) window.clearTimeout(closeTimer);
    };
  }, [attempt, generation]);

  return (
    <CaptureNotice progress={state.status === "info"} error={state.status === "error"}>
      <Space size="small" align="center">
        {state.status === "info" && <Spin size="small" />}
        <span>{state.message}</span>
        {state.status === "error" && (
          <Button
            size="small"
            onClick={() => {
              setState({
                status: "info",
                message: saved.current.path ? "正在复制已保存文件的路径…" : "正在保存 PNG…",
              });
              setAttempt((n) => n + 1);
            }}
          >
            {saved.current.path ? "重试复制" : "重试保存"}
          </Button>
        )}
        {state.status !== "info" && (
          <Button size="small" onClick={close}>
            关闭
          </Button>
        )}
      </Space>
    </CaptureNotice>
  );
}
