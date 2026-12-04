import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Empty,
  Input,
  Popconfirm,
  Space,
  Tag,
  Typography,
} from "antd";
import { CloseOutlined, EyeInvisibleOutlined, EyeOutlined, PlusOutlined } from "@ant-design/icons";
import type { PinGroup } from "../types";
import { errorMessage, MAIN_EVENTS, pinGroupApi } from "../api/commands";
import { usePageActive } from "./PageActivity";
import styles from "./components.module.scss";

const { Text } = Typography;
const GROUP_COLORS = ["#1677ff", "#52c41a", "#fa8c16", "#eb2f96", "#722ed1", "#13c2c2"];

export default function PinGroupsCard() {
  const active = usePageActive();
  const { notification } = AntApp.useApp();
  const [groups, setGroups] = useState<PinGroup[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setGroups(await pinGroupApi.list());
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    void load();
    let disposed = false;
    let off: (() => void) | undefined;
    void listen(MAIN_EVENTS.pinGroupsChanged, () => {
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

  const createGroup = async () => {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      const color = GROUP_COLORS[groups.length % GROUP_COLORS.length];
      await pinGroupApi.create(trimmed, color);
      setName("");
      await load();
    } catch (cause) {
      notification.error({ message: "创建贴图分组失败", description: errorMessage(cause) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className={styles.surfaceCard} title="贴图分组">
      <Space orientation="vertical" size="small" style={{ width: "100%" }}>
        <Text type="secondary">
          将多张贴图归入不同分组，可按组一键显隐或关闭，并在贴图右键菜单中随时切换分组。
        </Text>
        <Space.Compact style={{ width: "100%", maxWidth: 360 }}>
          <Input
            aria-label="新建贴图分组名称"
            placeholder="输入分组名称（如：设计稿、报错对比）"
            maxLength={24}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onPressEnter={() => void createGroup()}
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            loading={busy}
            disabled={!name.trim()}
            onClick={() => void createGroup()}
          >
            新建分组
          </Button>
        </Space.Compact>
        {error && <Alert type="error" showIcon title="读取贴图分组失败" description={error} />}
        {groups.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无贴图分组" />
        ) : (
          <Space orientation="vertical" size={6} style={{ width: "100%" }}>
            {groups.map((group) => (
              <div
                key={group.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "6px 10px",
                  borderRadius: 6,
                  border: "1px solid var(--glass-border)",
                }}
              >
                <Space size={8}>
                  <Tag color={group.color}>{group.name}</Tag>
                  <Text type="secondary">{group.member_pin_ids.length} 张贴图</Text>
                </Space>
                <Space size={4}>
                  <Button
                    size="small"
                    type="text"
                    icon={<EyeOutlined />}
                    onClick={() =>
                      void pinGroupApi
                        .setVisibility(group.id, true)
                        .catch((cause) =>
                          notification.error({
                            message: "显示分组贴图失败",
                            description: errorMessage(cause),
                          }),
                        )
                    }
                  >
                    显示
                  </Button>
                  <Button
                    size="small"
                    type="text"
                    icon={<EyeInvisibleOutlined />}
                    onClick={() =>
                      void pinGroupApi
                        .setVisibility(group.id, false)
                        .catch((cause) =>
                          notification.error({
                            message: "隐藏分组贴图失败",
                            description: errorMessage(cause),
                          }),
                        )
                    }
                  >
                    隐藏
                  </Button>
                  <Button
                    size="small"
                    type="text"
                    icon={<CloseOutlined />}
                    onClick={() =>
                      void pinGroupApi
                        .closeGroup(group.id)
                        .catch((cause) =>
                          notification.error({
                            message: "关闭分组贴图失败",
                            description: errorMessage(cause),
                          }),
                        )
                    }
                  >
                    关闭组内贴图
                  </Button>
                  <Popconfirm
                    title={`删除分组「${group.name}」？`}
                    okText="删除"
                    okButtonProps={{ danger: true }}
                    cancelText="取消"
                    onConfirm={() =>
                      void pinGroupApi
                        .delete(group.id)
                        .then(() => load())
                        .catch((cause) =>
                          notification.error({
                            message: "删除分组失败",
                            description: errorMessage(cause),
                          }),
                        )
                    }
                  >
                    <Button size="small" type="text" danger>
                      删除
                    </Button>
                  </Popconfirm>
                </Space>
              </div>
            ))}
          </Space>
        )}
      </Space>
    </Card>
  );
}
