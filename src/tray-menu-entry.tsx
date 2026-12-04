import { useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Alert, Button, ConfigProvider, theme } from "antd";
import {
  AppWindow,
  Camera,
  ClipboardList,
  Pin,
  Power,
  ScanText,
  Timer,
} from "lucide-react";
import appIcon from "./assets/app-icon.png";
import { invokeCommand } from "./api/ipc";
import { TRAY_PRIMARY_TILES, type TrayMenuActionId } from "./trayMenuItems";
import "./tray-menu.scss";

const TILE_ICONS: Record<TrayMenuActionId, ReactNode> = {
  capture: <Camera size={15} />,
  quick_ocr: <ScanText size={15} />,
  delayed_capture: <Timer size={15} />,
  pin_recent: <Pin size={15} />,
  clipboard_history: <ClipboardList size={15} />,
  show: <AppWindow size={15} />,
  quit: <Power size={13} />,
};

function TrayMenuApp() {
  const [error, setError] = useState("");
  const [busyAction, setBusyAction] = useState<TrayMenuActionId | null>(null);

  useEffect(() => {
    let active = true;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        void invokeCommand("hide_tray_menu").catch((err) => {
          if (active) setError(`关闭菜单失败：${String(err)}`);
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      active = false;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const trigger = async (action: TrayMenuActionId) => {
    if (busyAction) return;
    setBusyAction(action);
    setError("");
    try {
      await invokeCommand("run_tray_menu_action", { action });
    } catch (err) {
      setError(`操作失败：${String(err)}`);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <ConfigProvider theme={{ algorithm: theme.darkAlgorithm }}>
      <div className="tray-menu-shell" onContextMenu={(e) => e.preventDefault()}>
        <div className="tray-menu-panel">
          <div className="tray-menu-header">
            <span className="tray-menu-brand">
              <img src={appIcon} alt="" />
              <span>DockMapper</span>
            </span>
          </div>

          {error && <Alert type="error" showIcon message={error} />}

          <div className="tray-menu-grid">
            {TRAY_PRIMARY_TILES.map((item) => (
              <Button
                key={item.id}
                type="text"
                className="tray-tile-btn"
                disabled={busyAction !== null}
                onClick={() => void trigger(item.id)}
              >
                <span className="tray-tile-icon">{TILE_ICONS[item.id]}</span>
                <span className="tray-tile-text">
                  <span className="tray-tile-label">{item.label}</span>
                </span>
              </Button>
            ))}
          </div>

          <Button
            type="text"
            block
            className="tray-quit-btn"
            disabled={busyAction !== null}
            onClick={() => void trigger("quit")}
          >
            {TILE_ICONS.quit}
            <span>退出应用</span>
          </Button>
        </div>
      </div>
    </ConfigProvider>
  );
}

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(<TrayMenuApp />);
}
