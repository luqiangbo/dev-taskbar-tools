import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Drawer,
  Empty,
  Grid,
  Input,
  InputNumber,
  Popconfirm,
  Segmented,
  Space,
  Spin,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  Code,
  Copy,
  FileImage,
  FileText,
  LayoutGrid,
  ScanText,
  Search,
  Settings,
  Star,
  Table2,
  Trash2,
} from "lucide-react";
import type { ClipboardConfig, ClipboardItem } from "../types";
import { clipboardApi, errorMessage, MAIN_EVENTS } from "../api/commands";
import { invokeCommand } from "../api/ipc";
import ShortcutSelect from "./ShortcutSelect";
import { usePageActive } from "./PageActivity";
import styles from "./components.module.scss";

const { Text } = Typography;

type FilterKey = "all" | "text" | "image" | "code" | "ocr" | "favorite";
type ViewMode = "masonry" | "table";

const VIEW_MODE_KEY = "dock-mapper:clipboard-view-mode";

function loadViewMode(): ViewMode {
  try {
    return window.localStorage.getItem(VIEW_MODE_KEY) === "table" ? "table" : "masonry";
  } catch {
    return "masonry";
  }
}

const FILTER_OPTIONS: { value: FilterKey; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "text", label: "文本" },
  { value: "image", label: "图片" },
  { value: "code", label: "代码片段" },
  { value: "ocr", label: "OCR 结果" },
  { value: "favorite", label: "收藏" },
];

function kindTag(item: ClipboardItem) {
  if (item.kind === "code") {
    return (
      <Tag color="geekblue" icon={<Code size={14} />}>
        {item.language ?? "代码"}
      </Tag>
    );
  }
  if (item.kind === "image") {
    return (
      <Tag color="purple" icon={<FileImage size={14} />}>
        图片{item.width && item.height ? ` ${item.width}×${item.height}` : ""}
      </Tag>
    );
  }
  if (item.kind === "ocr") {
    return (
      <Tag color="cyan" icon={<ScanText size={12} style={{ verticalAlign: "-2px" }} />}>
        OCR
      </Tag>
    );
  }
  return <Tag icon={<FileText size={14} />}>文本</Tag>;
}

function ClipboardImagePreview({ id, compact = false }: { id: string; compact?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let disposed = false;
    let objectUrl: string | null = null;
    void clipboardApi
      .thumbnail(id)
      .then((buffer) => {
        if (disposed) return;
        objectUrl = URL.createObjectURL(new Blob([buffer], { type: "image/png" }));
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });
    return () => {
      disposed = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  if (failed) return <Text type="secondary">缩略图加载失败</Text>;
  if (!url) return <Spin size="small" />;
  return (
    <img
      src={url}
      alt="剪贴板图片预览"
      style={{
        maxWidth: compact ? 88 : "100%",
        maxHeight: compact ? 48 : 220,
        borderRadius: 6,
        objectFit: "contain",
        display: "block",
      }}
    />
  );
}

export default function ClipboardHistory() {
  const active = usePageActive();
  const screens = Grid.useBreakpoint();
  const { message, notification } = AntApp.useApp();
  const [filter, setFilter] = useState<FilterKey>("all");
  const [viewMode, setViewMode] = useState<ViewMode>(loadViewMode);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<ClipboardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [config, setConfig] = useState<ClipboardConfig | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [shortcutError, setShortcutError] = useState<string | null>(null);
  const readRevision = useRef(0);

  const load = useCallback(async () => {
    const rev = ++readRevision.current;
    setLoading(true);
    setLoadError(null);
    try {
      const [list, cfg, shortcutStatus] = await Promise.all([
        clipboardApi.list(filter, query),
        clipboardApi.config(),
        invokeCommand("quick_paste_status"),
      ]);
      if (rev !== readRevision.current) return;
      setItems(list);
      setConfig(cfg);
      setShortcutError(shortcutStatus);
    } catch (error) {
      if (rev === readRevision.current) setLoadError(errorMessage(error));
    } finally {
      if (rev === readRevision.current) setLoading(false);
    }
  }, [filter, query]);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(
      () => {
        void load();
      },
      query ? 180 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [active, load, query]);

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let off: (() => void) | undefined;
    void listen(MAIN_EVENTS.clipboardHistoryChanged, () => {
      if (!disposed) void load();
    }).then((stop) => {
      if (disposed) stop();
      else off = stop;
    });
    return () => {
      disposed = true;
      off?.();
    };
  }, [active, load]);

  const handleCopy = async (id: string) => {
    try {
      await clipboardApi.copy(id);
      void message.success("已复制到剪贴板");
    } catch (error) {
      notification.error({ message: "复制失败", description: errorMessage(error) });
    }
  };

  const handleToggleFavorite = async (id: string) => {
    try {
      const fav = await clipboardApi.toggleFavorite(id);
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, favorite: fav } : item)));
    } catch (error) {
      notification.error({ message: "更新收藏失败", description: errorMessage(error) });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await clipboardApi.delete(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (error) {
      notification.error({ message: "删除失败", description: errorMessage(error) });
    }
  };

  const handleClear = async () => {
    try {
      const count = await clipboardApi.clearUnfavorited();
      void message.success(`已清理 ${count} 条未收藏记录`);
      void load();
    } catch (error) {
      notification.error({ message: "清理失败", description: errorMessage(error) });
    }
  };

  const saveConfig = async (patch: Partial<ClipboardConfig>) => {
    if (!config) return;
    const next = { ...config, ...patch };
    setSavingConfig(true);
    try {
      const saved = await clipboardApi.updateConfig(next);
      setConfig(saved);
      if (patch.shortcut) setShortcutError(null);
    } catch (error) {
      notification.error({ message: "保存剪贴板设置失败", description: errorMessage(error) });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleViewModeChange = (next: ViewMode) => {
    setViewMode(next);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, next);
    } catch {
      // Ignore storage quota errors for non-critical layout preference.
    }
  };

  const tableColumns: ColumnsType<ClipboardItem> = [
    {
      title: "类型",
      dataIndex: "kind",
      width: 116,
      render: (_value, item) => kindTag(item),
    },
    {
      title: "内容",
      dataIndex: "preview",
      render: (_value, item) =>
        item.kind === "image" ? (
          <ClipboardImagePreview id={item.id} compact />
        ) : item.kind === "code" ? (
          <code
            style={{
              display: "block",
              maxHeight: 56,
              overflow: "hidden",
              fontSize: 12,
              lineHeight: 1.45,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {item.preview}
          </code>
        ) : (
          <Text ellipsis={{ tooltip: item.preview }} style={{ maxWidth: 420 }}>
            {item.preview}
          </Text>
        ),
    },
    {
      title: "时间",
      dataIndex: "updated_at",
      width: 156,
      render: (timestamp: number) => (
        <Text type="secondary" style={{ fontSize: 12 }}>
          {new Date(timestamp).toLocaleString()}
        </Text>
      ),
    },
    {
      title: "操作",
      key: "actions",
      width: 132,
      render: (_value, item) => (
        <Space size={2}>
          <Tooltip title="复制到剪贴板">
            <Button
              size="small"
              type="text"
              icon={<Copy size={14} />}
              aria-label="复制该记录"
              onClick={() => void handleCopy(item.id)}
            />
          </Tooltip>
          <Tooltip title={item.favorite ? "取消收藏" : "收藏"}>
            <Button
              size="small"
              type="text"
              aria-label={item.favorite ? "取消收藏" : "收藏"}
              icon={
                item.favorite ? (
                  <Star size={14} fill="#faad14" color="#faad14" />
                ) : (
                  <Star size={14} />
                )
              }
              onClick={() => void handleToggleFavorite(item.id)}
            />
          </Tooltip>
          <Tooltip title="删除">
            <Button
              size="small"
              type="text"
              danger
              aria-label="删除该记录"
              icon={<Trash2 size={14} />}
              onClick={() => void handleDelete(item.id)}
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  const masonryColumns = screens.xl ? 3 : screens.md ? 2 : 1;

  return (
    <div className={styles.page}>
      <Card className={styles.surfaceCard}>
        <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <Segmented
              value={filter}
              options={FILTER_OPTIONS}
              onChange={(value) => setFilter(value as FilterKey)}
            />
            <Space wrap size={8}>
              <Segmented
                size="small"
                aria-label="切换剪贴板视图"
                value={viewMode}
                options={[
                  { value: "masonry", label: "瀑布流", icon: <LayoutGrid size={14} /> },
                  { value: "table", label: "表格", icon: <Table2 size={14} /> },
                ]}
                onChange={(value) => handleViewModeChange(value as ViewMode)}
              />
              <Popconfirm
                title="清空所有未收藏的剪贴板记录？"
                okText="清空"
                okButtonProps={{ danger: true }}
                cancelText="取消"
                onConfirm={() => void handleClear()}
              >
                <Button size="small" danger icon={<Trash2 size={14} />}>
                  清空未收藏
                </Button>
              </Popconfirm>
              <Button
                size="small"
                icon={<Settings size={14} />}
                onClick={() => setSettingsOpen(true)}
              >
                设置
              </Button>
            </Space>
          </div>
          <Input
            allowClear
            prefix={<Search size={14} />}
            aria-label="搜索剪贴板历史"
            placeholder="搜索文本、中文片段、代码、来源应用或类型（支持空格多关键词）…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {shortcutError && (
            <Alert
              type="warning"
              showIcon
              title="快速粘贴快捷键不可用"
              description={shortcutError}
            />
          )}
          {config && !config.enabled && (
            <Alert
              type="warning"
              showIcon
              title="剪贴板历史记录已暂停"
              description="可在右上角设置中重新开启自动记录。"
            />
          )}
          {loadError && (
            <Alert
              type="error"
              showIcon
              title="读取剪贴板历史失败"
              description={loadError}
              action={<Button onClick={() => void load()}>重试</Button>}
            />
          )}
          {loading ? (
            <div className={styles.centerState}>
              <Spin tip="读取剪贴板历史…" />
            </div>
          ) : items.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                query ? "没有匹配的剪贴板记录" : "暂无剪贴板记录，复制文本、代码或图片后会自动保存"
              }
            />
          ) : viewMode === "table" ? (
            <Table
              rowKey="id"
              size="small"
              columns={tableColumns}
              dataSource={items}
              pagination={{ pageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
            />
          ) : (
            <div style={{ columnCount: masonryColumns, columnGap: 12 }}>
              {items.map((item) => (
                <div key={item.id} style={{ breakInside: "avoid", marginBottom: 12 }}>
                  <Card
                    size="small"
                    title={
                      <Space size={6} wrap>
                        {kindTag(item)}
                      </Space>
                    }
                    extra={
                      <Space size={2}>
                        <Tooltip title="复制到剪贴板">
                          <Button
                            size="small"
                            type="text"
                            icon={<Copy size={14} />}
                            aria-label="复制该记录"
                            onClick={() => void handleCopy(item.id)}
                          />
                        </Tooltip>
                        <Tooltip title={item.favorite ? "取消收藏" : "收藏"}>
                          <Button
                            size="small"
                            type="text"
                            aria-label={item.favorite ? "取消收藏" : "收藏"}
                            icon={
                              item.favorite ? (
                                <Star size={14} fill="#faad14" color="#faad14" />
                              ) : (
                                <Star size={14} />
                              )
                            }
                            onClick={() => void handleToggleFavorite(item.id)}
                          />
                        </Tooltip>
                        <Tooltip title="删除">
                          <Button
                            size="small"
                            type="text"
                            danger
                            aria-label="删除该记录"
                            icon={<Trash2 size={14} />}
                            onClick={() => void handleDelete(item.id)}
                          />
                        </Tooltip>
                      </Space>
                    }
                  >
                    {item.kind === "image" ? (
                      <ClipboardImagePreview id={item.id} />
                    ) : item.kind === "code" ? (
                      <pre
                        style={{
                          margin: 0,
                          padding: "8px 10px",
                          borderRadius: 6,
                          background: "var(--surface-muted)",
                          maxHeight: 180,
                          overflow: "auto",
                          fontSize: 12,
                          lineHeight: 1.5,
                          whiteSpace: "pre-wrap",
                          wordBreak: "break-word",
                        }}
                      >
                        {item.preview}
                      </pre>
                    ) : (
                      <Text style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                        {item.preview}
                      </Text>
                    )}
                    <div
                      style={{
                        marginTop: 8,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        {new Date(item.updated_at).toLocaleString()}
                      </Text>
                      {item.source_app && (
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          {item.source_app}
                        </Text>
                      )}
                    </div>
                  </Card>
                </div>
              ))}
            </div>
          )}
        </Space>
      </Card>

      <Drawer
        title="剪贴板历史设置"
        open={active && settingsOpen}
        onClose={() => setSettingsOpen(false)}
        size={400}
      >
        {config && (
          <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>快速粘贴快捷键</span>
              <ShortcutSelect
                value={config.shortcut}
                disabled={savingConfig}
                aria-label="快速粘贴快捷键"
                onChange={(shortcut) => void saveConfig({ shortcut })}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>启用自动记录</span>
              <Switch
                loading={savingConfig}
                checked={config.enabled}
                onChange={(enabled) => void saveConfig({ enabled })}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>记录剪贴板图片</span>
              <Switch
                loading={savingConfig}
                checked={config.record_images}
                onChange={(record_images) => void saveConfig({ record_images })}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>最大未收藏条数</span>
              <InputNumber
                min={20}
                max={5000}
                disabled={savingConfig}
                value={config.max_items}
                onChange={(value) => {
                  if (value !== null) void saveConfig({ max_items: value });
                }}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>保留天数</span>
              <InputNumber
                min={1}
                max={365}
                disabled={savingConfig}
                value={config.max_age_days}
                onChange={(value) => {
                  if (value !== null) void saveConfig({ max_age_days: value });
                }}
              />
            </div>
          </Space>
        )}
      </Drawer>
    </div>
  );
}
