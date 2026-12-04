import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { listen } from "@tauri-apps/api/event";
import { invokeCommand, type RegionCaptureStatus } from "./api/ipc";

function RegionCaptureFrame() {
  const [status, setStatus] = useState<RegionCaptureStatus | null>(null);

  useEffect(() => {
    let active = true;
    void invokeCommand("get_region_capture_status")
      .then((next) => {
        if (active) setStatus(next);
      })
      .catch(() => {});

    let unlisten: (() => void) | undefined;
    void listen<RegionCaptureStatus>("region-capture-status", (event) => {
      if (active) setStatus(event.payload);
    }).then((off) => {
      if (active) unlisten = off;
      else off();
    });

    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  const mode = status?.mode ?? "long_screenshot";
  const phase = status?.phase ?? "ready";
  const isLong = mode === "long_screenshot";

  const borderColor =
    phase === "running"
      ? isLong
        ? "#3fb950"
        : "#f85149"
      : phase === "paused"
        ? "#d29922"
        : "#2f81f7";
  const borderStyle = phase === "ready" || phase === "paused" ? "dashed" : "solid";

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        boxSizing: "border-box",
        border: `2px ${borderStyle} ${borderColor}`,
        borderRadius: 4,
        background: "transparent",
        pointerEvents: "none",
      }}
    />
  );
}

const root = document.getElementById("root");
if (root) {
  document.documentElement.style.background = "transparent";
  document.body.style.margin = "0";
  document.body.style.background = "transparent";
  document.body.style.overflow = "hidden";
  createRoot(root).render(<RegionCaptureFrame />);
}
