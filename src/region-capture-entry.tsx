import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button, ConfigProvider, Segmented, Spin, Tooltip, theme } from "antd";
import { listen } from "@tauri-apps/api/event";
import {
  Camera,
  Check,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Pause,
  Pin,
  Play,
  RotateCcw,
  Save,
  X,
} from "lucide-react";
import { invokeCommand, type RegionCaptureStatus } from "./api/ipc";
import "./region-capture.scss";

function formatElapsed(ms: number): string {
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toFixed(1).padStart(4, "0");
  return `${String(mins).padStart(2, "0")}:${secs}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function RegionCaptureBar() {
  const [status, setStatus] = useState<RegionCaptureStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void invokeCommand("get_region_capture_status")
      .then((next) => {
        if (active) setStatus(next);
      })
      .catch((err) => {
        if (active) setActionError(String(err));
      });

    let unlisten: (() => void) | undefined;
    void listen<RegionCaptureStatus>("region-capture-status", (event) => {
      if (active) {
        setStatus(event.payload);
        setActionError(null);
      }
    }).then((off) => {
      if (active) unlisten = off;
      else off();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        void invokeCommand("cancel_region_capture").catch((err) => {
          if (active) setActionError(String(err));
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      active = false;
      unlisten?.();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  // Reset preview drawer on every new session so a previous finished capture never leaves a stray bar above the toolbar.
  useEffect(() => {
    setPreviewOpen(false);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [status?.sessionId]);

  // Automatically open preview when encoding finishes so users can inspect before saving.
  useEffect(() => {
    if (status?.phase === "done") {
      setPreviewOpen(true);
    } else if (status?.phase === "ready" || status?.phase === "idle") {
      setPreviewOpen(false);
    }
  }, [status?.phase]);

  // Resize native bar window whenever preview panel opens or closes.
  useEffect(() => {
    if (!status) return;
    void invokeCommand("set_region_capture_preview_open", { open: previewOpen }).catch(() => {});
  }, [previewOpen, status?.sessionId]);

  // Fetch live binary PNG / animated GIF preview when preview panel is open.
  useEffect(() => {
    if (!previewOpen || !status) {
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }
    let disposed = false;
    const mime =
      status.mode === "gif_record" && status.phase === "done" ? "image/gif" : "image/png";
    void invokeCommand("get_region_capture_preview")
      .then((buf) => {
        if (disposed || !buf || buf.byteLength === 0) return;
        const url = URL.createObjectURL(new Blob([buf], { type: mime }));
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      })
      .catch(() => {});
    return () => {
      disposed = true;
    };
  }, [previewOpen, status?.previewRevision, status?.phase, status?.mode]);

  const runAction = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(String(err));
    } finally {
      setBusy(false);
    }
  }, []);

  const mode = status?.mode ?? "long_screenshot";
  const phase = status?.phase ?? "ready";
  const isLong = mode === "long_screenshot";
  const canPreview =
    phase === "done" || (isLong && (status?.frameCount ?? 0) > 0 && phase !== "idle");

  const dotClass =
    phase === "running"
      ? isLong
        ? "rc-dot is-scrolling"
        : "rc-dot is-recording"
      : phase === "paused"
        ? "rc-dot is-paused"
        : phase === "done"
          ? "rc-dot is-done"
          : "rc-dot";

  const title = isLong
    ? phase === "done"
      ? "长截图已就绪"
      : phase === "encoding"
        ? "正在生成长图…"
        : "长截图 · 请手动滚动"
    : phase === "ready"
      ? "GIF 录屏 · 待命"
      : phase === "running"
        ? "正在录制 GIF"
        : phase === "paused"
          ? "GIF 已暂停"
          : phase === "encoding"
            ? "正在编码 GIF…"
            : phase === "done"
              ? "GIF 预览已就绪"
              : "GIF 录屏";

  const detail =
    actionError ??
    status?.error ??
    status?.notice ??
    (status
      ? isLong
        ? `${status.width}×${status.height} px · ${status.frameCount} 段${
            status.byteSize ? ` · ${formatBytes(status.byteSize)}` : ""
          }`
        : `${formatElapsed(status.elapsedMs)} · ${status.frameCount} 帧${
            status.byteSize ? ` · ${formatBytes(status.byteSize)}` : ""
          }`
      : "初始化中…");

  return (
    <ConfigProvider theme={{ algorithm: theme.darkAlgorithm }}>
      <div className="rc-shell" onContextMenu={(e) => e.preventDefault()}>
        {previewOpen && canPreview && (
          <div className="rc-preview">
            {previewUrl ? (
              <img src={previewUrl} alt={isLong ? "长截图实时预览" : "GIF 动画预览"} />
            ) : (
              <Spin size="small" />
            )}
          </div>
        )}
        <div className="rc-bar">
          <span className="rc-drag" data-tauri-drag-region title="拖动控制条">
            <GripVertical size={14} />
          </span>
          <span className={dotClass} />
          <div className="rc-meta" data-tauri-drag-region>
            <span className="rc-title">{title}</span>
            <span className={`rc-sub${actionError || status?.error ? " is-error" : ""}`}>
              {detail}
            </span>
          </div>

          <div className="rc-actions">
            {phase === "encoding" && <Spin size="small" />}

            {canPreview && (
              <Tooltip title={previewOpen ? "收起预览" : "展开实时预览"}>
                <Button
                  size="small"
                  type={previewOpen ? "primary" : "default"}
                  ghost={previewOpen}
                  icon={previewOpen ? <EyeOff size={13} /> : <Eye size={13} />}
                  onClick={() => setPreviewOpen((v) => !v)}
                />
              </Tooltip>
            )}

            {isLong && (phase === "running" || phase === "paused") && (
              <>
                <Tooltip title="手动拍一屏并拼接">
                  <Button
                    size="small"
                    icon={<Camera size={13} />}
                    disabled={busy}
                    onClick={() => void runAction(() => invokeCommand("capture_region_step"))}
                  >
                    拍一屏
                  </Button>
                </Tooltip>
                {phase === "running" ? (
                  <Tooltip title="暂停自动跟随滚动">
                    <Button
                      size="small"
                      icon={<Pause size={13} />}
                      disabled={busy}
                      onClick={() => void runAction(() => invokeCommand("pause_region_capture"))}
                    />
                  </Tooltip>
                ) : (
                  <Tooltip title="继续自动跟随滚动">
                    <Button
                      size="small"
                      icon={<Play size={13} />}
                      disabled={busy}
                      onClick={() => void runAction(() => invokeCommand("start_region_capture"))}
                    />
                  </Tooltip>
                )}
              </>
            )}

            {!isLong && phase === "ready" && (
              <>
                <Segmented
                  size="small"
                  value={status?.fps ?? 10}
                  options={[
                    { label: "8fps", value: 8 },
                    { label: "12fps", value: 12 },
                  ]}
                  onChange={(fps) =>
                    void runAction(() =>
                      invokeCommand("set_region_capture_fps", { fps: Number(fps) }),
                    )
                  }
                />
                <Button
                  type="primary"
                  size="small"
                  icon={<Play size={13} />}
                  disabled={busy}
                  onClick={() => void runAction(() => invokeCommand("start_region_capture"))}
                >
                  开始录制
                </Button>
              </>
            )}

            {!isLong && phase === "running" && (
              <Tooltip title="暂停录制">
                <Button
                  size="small"
                  icon={<Pause size={13} />}
                  disabled={busy}
                  onClick={() => void runAction(() => invokeCommand("pause_region_capture"))}
                />
              </Tooltip>
            )}

            {!isLong && phase === "paused" && (
              <Tooltip title="继续录制">
                <Button
                  size="small"
                  icon={<Play size={13} />}
                  disabled={busy}
                  onClick={() => void runAction(() => invokeCommand("start_region_capture"))}
                />
              </Tooltip>
            )}

            {(phase === "running" || phase === "paused") && (
              <>
                <Tooltip title={isLong ? "重新开始拼接" : "重新录制"}>
                  <Button
                    size="small"
                    icon={<RotateCcw size={13} />}
                    disabled={busy}
                    onClick={() => void runAction(() => invokeCommand("reset_region_capture"))}
                  />
                </Tooltip>
                <Button
                  type="primary"
                  size="small"
                  icon={<Check size={13} />}
                  disabled={busy || (!isLong && (status?.frameCount ?? 0) === 0)}
                  onClick={() => void runAction(() => invokeCommand("finish_region_capture"))}
                >
                  完成
                </Button>
              </>
            )}

            {phase === "done" && isLong && (
              <>
                <Button
                  type="primary"
                  size="small"
                  icon={<Copy size={13} />}
                  disabled={busy}
                  onClick={() => void runAction(() => invokeCommand("copy_region_capture"))}
                >
                  复制
                </Button>
                <Tooltip title="贴到桌面">
                  <Button
                    size="small"
                    icon={<Pin size={13} />}
                    disabled={busy}
                    onClick={() => void runAction(() => invokeCommand("pin_region_capture"))}
                  />
                </Tooltip>
                <Button
                  size="small"
                  icon={<Save size={13} />}
                  disabled={busy}
                  onClick={() => void runAction(() => invokeCommand("save_region_capture"))}
                >
                  另存为
                </Button>
              </>
            )}

            {phase === "done" && !isLong && (
              <>
                <Button
                  type="primary"
                  size="small"
                  icon={<Save size={13} />}
                  disabled={busy}
                  onClick={() => void runAction(() => invokeCommand("save_region_capture"))}
                >
                  另存为
                </Button>
                <Tooltip title="重新录制">
                  <Button
                    size="small"
                    icon={<RotateCcw size={13} />}
                    disabled={busy}
                    onClick={() => void runAction(() => invokeCommand("reset_region_capture"))}
                  />
                </Tooltip>
              </>
            )}

            {phase === "error" && (
              <Button
                size="small"
                icon={<RotateCcw size={13} />}
                disabled={busy}
                onClick={() => void runAction(() => invokeCommand("reset_region_capture"))}
              >
                重试
              </Button>
            )}

            <Tooltip title={phase === "done" ? "放弃并关闭" : "取消 (Esc)"}>
              <Button
                size="small"
                danger
                type="text"
                icon={<X size={14} />}
                disabled={busy}
                onClick={() => void runAction(() => invokeCommand("cancel_region_capture"))}
              />
            </Tooltip>
          </div>
        </div>
      </div>
    </ConfigProvider>
  );
}

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(<RegionCaptureBar />);
}
