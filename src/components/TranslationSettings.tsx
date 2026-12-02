import { TranslationServicePicker } from "./TranslationServicePicker";
import { CustomGlossaryEditor } from "./CustomGlossaryEditor";
import {
  saveTranslationSettingsPatch,
  translationConfigured,
  discardCredentialEdits,
} from "./translationSettingsSave";
import { resolveTranslationGuide } from "./translationGuides";
import styles from "./TranslationSettings.module.scss";
import {
  CopyOutlined,
  CheckOutlined,
  TranslationOutlined,
  ExportOutlined,
  QuestionCircleOutlined,
} from "@ant-design/icons";
import {
  DEFAULT_TRIAL_TEXT,
  TRIAL_TEXT_PRESETS,
  TranslationTrial,
  EMPTY_TRIAL,
  trialValidation,
} from "./translationTrial";
import { useEffect, useRef, useState } from "react";
import { Alert, App, Button, Card, Form, Input, Modal, Select, Spin, Tag } from "antd";
import { openUrl } from "@tauri-apps/plugin-opener";
import { usePageActive } from "./PageActivity";
import { useQueuedAutosave } from "../hooks/useQueuedAutosave";
import { takeDetachedAutosaveError, waitForPendingAutosave } from "../hooks/queuedAutosave";
import {
  translationApi,
  settingsDraft,
  translationSettingsError,
  translationProviderLabel,
  OPENAI_PRESETS,
  SOURCE_LANGUAGES,
  TARGET_LANGUAGES,
  type TranslationSettings as Settings,
  type TranslationSettingsDraft,
} from "../api/translation";

export default function TranslationSettings() {
  const active = usePageActive();
  const { notification } = App.useApp();
  const [saved, setSaved] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<TranslationSettingsDraft | null>(null);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [editing, setEditing] = useState(false);
  const [credentialSaving, setCredentialSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [credentialError, setCredentialError] = useState("");
  const [guideOpen, setGuideOpen] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const drafts = useRef<
    Partial<Record<TranslationSettingsDraft["provider"], TranslationSettingsDraft>>
  >({});
  const operationPending = useRef(false);
  const [linkError, setLinkError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [testText, setTestText] = useState(DEFAULT_TRIAL_TEXT);
  const [trialTarget, setTrialTarget] = useState<TranslationSettingsDraft["target"] | null>(null);
  const [trialState, setTrialState] = useState(EMPTY_TRIAL);
  const trialRef = useRef<TranslationTrial | null>(null);
  if (!trialRef.current) trialRef.current = new TranslationTrial(setTrialState);
  const trial = trialRef.current;
  const { schedule } = useQueuedAutosave({
    key: "translation-settings",
    delayMs: 600,
    save: (patch: Partial<TranslationSettingsDraft>) => saveTranslationSettingsPatch(patch),
    onSavingChange: setSaving,
    onSuccess: (result, { latest }) => {
      setSaved(result);
      if (latest) {
        setDirty(false);
        setSaveError("");
      }
    },
    onError: (error, { latest }) => {
      if (latest) setSaveError(String(error));
    },
    onDetachedError: (error) =>
      notification.error({ message: "翻译设置未保存", description: String(error) }),
  });
  useEffect(() => {
    if (!active || saved) return;
    let disposed = false;
    setLoadError("");
    void (async () => {
      await waitForPendingAutosave("translation-settings");
      const error = takeDetachedAutosaveError("translation-settings");
      const result = await translationApi.settings();
      if (disposed) return;
      setSaved(result);
      setDraft(settingsDraft(result));
      setTrialTarget(null);
      setEditing(!translationConfigured(result));
      if (error) setSaveError(`上次翻译设置未保存：${String(error)}`);
    })().catch((error) => {
      if (!disposed) setLoadError(String(error));
    });
    return () => {
      disposed = true;
    };
  }, [active, saved, attempt]);
  useEffect(() => () => trial.dispose(), [trial]);
  useEffect(() => {
    if (!active) trial.invalidate();
  }, [active, trial]);
  const change = (patch: Partial<TranslationSettingsDraft>) => {
    if (!draft) return;
    const next = { ...draft, ...patch };
    trial.invalidate();
    setDraft(next);
    const isPreferencePatch =
      patch.source !== undefined ||
      patch.target !== undefined;
    if (isPreferencePatch) {
      setDirty(true);
      setSaveError("");
      schedule(
        {
          source: next.source,
          target: next.target,
        },
      );
    } else {
      setCredentialError("");
    }
  };
  const saveCredentials = async () => {
    if (!draft || operationPending.current) return;
    operationPending.current = true;
    setCredentialSaving(true);
    setCredentialError("");
    try {
      const patch =
        draft.provider === "baidu"
          ? { baiduAppId: draft.baiduAppId, baiduKey: draft.baiduKey }
          : draft.provider === "openai"
            ? {
                openaiBaseUrl: draft.openaiBaseUrl,
                openaiModel: draft.openaiModel,
                openaiKey: draft.openaiKey,
              }
            : { deeplFree: draft.deeplFree, deeplKey: draft.deeplKey };
      const result = await saveTranslationSettingsPatch({ ...patch, provider: draft.provider });
      setSaved(result);
      setDraft((current) => {
        if (!current) return current;
        const next = { ...current, baiduKey: null, deeplKey: null, openaiKey: null };
        drafts.current[current.provider] = next;
        return next;
      });
      setEditing(false);
    } catch (error) {
      setCredentialError(String(error));
    } finally {
      operationPending.current = false;
      setCredentialSaving(false);
    }
  };
  const resetTranslationConfig = async () => {
    if (operationPending.current) return;
    operationPending.current = true;
    setResetting(true);
    setCredentialError("");
    setSaveError("");
    trial.invalidate();
    try {
      const result = await translationApi.reset();
      drafts.current = {};
      setSaved(result);
      setDraft(settingsDraft(result));
      setTrialTarget(null);
      setEditing(true);
      notification.success({ message: "翻译配置已重置", description: "可重新选择模型并填写 Key。" });
    } catch (error) {
      setCredentialError(`重置翻译配置失败：${String(error)}`);
    } finally {
      operationPending.current = false;
      setResetting(false);
    }
  };
  const cancelEdit = () => {
    if (!saved) return;
    trial.invalidate();
    setDraft(
      (current) =>
        current && { ...discardCredentialEdits(saved, current), provider: current.provider },
    );
    setCredentialError("");
    setEditing(false);
  };
  const switchService = async (provider: TranslationSettingsDraft["provider"]) => {
    if (!draft || !saved || operationPending.current || provider === draft.provider) return;
    drafts.current[draft.provider] = draft;
    trial.invalidate();
    const baseNext = {
      ...settingsDraft(saved),
      ...drafts.current[provider],
      provider,
      source: draft.source,
      target: draft.target,
      customGlossary: draft.customGlossary,
    };
    // Auto-select the top recommended preset when switching to OpenAI for the first time.
    const next =
      provider === "openai" && !baseNext.openaiBaseUrl.trim() && !baseNext.openaiModel.trim()
        ? {
            ...baseNext,
            openaiBaseUrl: OPENAI_PRESETS[0].baseUrl,
            openaiModel: OPENAI_PRESETS[0].model,
          }
        : baseNext;
    setDraft(next);
    const nextConfigured =
      provider === "baidu"
        ? saved.baiduKeyConfigured
        : provider === "openai"
          ? Boolean(
              saved.openaiBaseUrl?.trim() &&
                saved.openaiModel?.trim() &&
                saved.openaiKeyConfigured,
            )
          : saved.deeplKeyConfigured;
    setEditing(!nextConfigured);
    setCredentialError("");
    setLinkError("");
    const verified =
      provider === "baidu"
        ? saved.baiduVerified
        : provider === "openai"
          ? saved.openaiVerified
          : saved.deeplVerified;
    const unchanged =
      provider === "baidu"
        ? next.baiduKey === null && next.baiduAppId === saved.baiduAppId
        : provider === "openai"
          ? next.openaiKey === null &&
            next.openaiBaseUrl === (saved.openaiBaseUrl ?? "") &&
            next.openaiModel === (saved.openaiModel ?? "")
          : next.deeplKey === null && next.deeplFree === saved.deeplFree;
    if (!verified || !unchanged) return;
    operationPending.current = true;
    setCredentialSaving(true);
    try {
      setSaved(await saveTranslationSettingsPatch({ provider }));
    } catch (error) {
      setCredentialError(String(error));
    } finally {
      operationPending.current = false;
      setCredentialSaving(false);
    }
  };
  const test = () => {
    if (draft && !operationPending.current)
      trial.run(
        { ...draft, source: "auto", target: trialTarget ?? draft.target },
        testText,
        translationApi.test,
      );
  };
  const savedTrial = useRef<unknown>(null);
  useEffect(() => {
    if (!trialState.result || savedTrial.current === trialState.result) return;
    savedTrial.current = trialState.result;
    void saveCredentials();
  }, [trialState.result]);
  const link = (url: string) => {
    setLinkError("");
    void openUrl(url).catch((error) => setLinkError(String(error)));
  };
  const copyGuideValue = (field: string, value: string, label: string) => {
    void translationApi
      .copy(value)
      .then((ok) => {
        if (!ok) throw new Error("剪贴板未接受内容");
        setCopiedField(field);
        window.setTimeout(() => {
          setCopiedField((current) => (current === field ? null : current));
        }, 1400);
      })
      .catch((error) =>
        notification.error({ message: `复制${label}失败`, description: String(error) }),
      );
  };
  if (loadError)
    return (
      <Alert
        type="error"
        showIcon
        message="读取翻译设置失败"
        description={loadError}
        action={<Button onClick={() => setAttempt(attempt + 1)}>重试</Button>}
      />
    );
  if (!draft || !saved)
    return (
      <Spin tip="正在读取翻译设置…">
        <div style={{ minHeight: 100 }} />
      </Spin>
    );
  const baidu = draft.provider === "baidu";
  const openai = draft.provider === "openai";
  const keyField = baidu ? "baiduKey" : openai ? "openaiKey" : "deeplKey";
  const configured = baidu
    ? saved.baiduKeyConfigured
    : openai
      ? Boolean(saved.openaiKeyConfigured)
      : saved.deeplKeyConfigured;
  const keyReady = draft[keyField] === null ? configured : Boolean(draft[keyField]?.trim());
  const credentialReady =
    keyReady &&
    (!baidu || Boolean(draft.baiduAppId.trim())) &&
    (!openai || Boolean(draft.openaiBaseUrl.trim() && draft.openaiModel.trim()));
  const providerVerified = baidu
    ? saved.baiduVerified
    : openai
      ? saved.openaiVerified
      : saved.deeplVerified;
  const providerConfigured = baidu
    ? saved.baiduKeyConfigured
    : openai
      ? Boolean(
          saved.openaiBaseUrl?.trim() && saved.openaiModel?.trim() && saved.openaiKeyConfigured,
        )
      : saved.deeplKeyConfigured;
  const activeTarget = trialTarget ?? draft.target;
  const settingsError = translationSettingsError(draft);
  const testError = trialValidation({ ...draft, source: "auto", target: activeTarget }, testText);
  const guide = resolveTranslationGuide(draft);
  const changeTrialTarget = (target: TranslationSettingsDraft["target"]) => {
    trial.invalidate();
    setTrialTarget(target);
  };
  const presetOptions = (
    [
      ["en", "英语"],
      ["zh", "中文"],
      ["ja", "日语"],
      ["ko", "韩语"],
    ] as const
  ).map(([language, label]) => ({
    label,
    options: TRIAL_TEXT_PRESETS.filter((item) => item.language === language).map((item) => ({
      value: item.id,
      label: item.label,
    })),
  }));
  const savedLabel = saving
    ? "正在保存…"
    : saveError
      ? "保存失败"
      : dirty
        ? "等待保存…"
        : "已自动保存";
  const applyUrl = guide.keyUrl;
  return (
    <div className={styles.page}>
      {saved.formatWarning && (
        <Alert
          type="warning"
          showIcon
          message="发现旧版本或不兼容的翻译配置"
          description={saved.formatWarning}
          action={
            <Button
              size="small"
              type="primary"
              danger
              loading={resetting}
              disabled={credentialSaving}
              onClick={() => void resetTranslationConfig()}
            >
              一键重置
            </Button>
          }
        />
      )}
      <Card
        size="small"
        className={`${styles.card} ${styles.trial}`}
        title="翻译测试"
        aria-label="翻译测试"
        extra={
          <Button
            size="small"
            type="primary"
            icon={<TranslationOutlined />}
            loading={trialState.pending}
            disabled={
              Boolean(testError || settingsError) ||
              !credentialReady ||
              credentialSaving ||
              resetting
            }
            onClick={test}
          >
            {trialState.error ? "重试翻译" : "测试翻译"}
          </Button>
        }
      >
        <div className={styles.workspace}>
          <div className={styles.pane}>
            <div className={styles.paneHeader}>
              <span>原文</span>
              <div className={styles.paneActions}>
                <Select
                  aria-label="选择测试示例"
                  size="small"
                  className={styles.presetSelect}
                  popupMatchSelectWidth={false}
                  placeholder="切换示例"
                  value={TRIAL_TEXT_PRESETS.find((item) => item.text === testText)?.id}
                  options={presetOptions}
                  onChange={(presetId) => {
                    const matched = TRIAL_TEXT_PRESETS.find((item) => item.id === presetId);
                    if (!matched) return;
                    trial.invalidate();
                    setTestText(matched.text);
                  }}
                />
                <Button
                  size="small"
                  type="text"
                  onClick={() => {
                    trial.invalidate();
                    setTestText(testText ? "" : DEFAULT_TRIAL_TEXT);
                  }}
                >
                  {testText ? "清空" : "填入示例"}
                </Button>
              </div>
            </div>
            <Input.TextArea
              aria-label="测试原文"
              value={testText}
              rows={4}
              className={styles.editor}
              placeholder="输入或粘贴需要翻译的文字"
              onChange={(event) => {
                trial.invalidate();
                setTestText(event.target.value);
              }}
            />
            <div className={styles.paneFooter} data-error={Boolean(testError)}>
              <span>{testError || "支持中、英、日、韩"}</span>
              <span>{Array.from(testText).length.toLocaleString()} / 5,000</span>
            </div>
          </div>
          <div className={`${styles.pane} ${styles.output}`}>
            <div className={styles.paneHeader}>
              <span>
                译文 <Select size="small" aria-label="试译目标语言" value={activeTarget}
                  options={TARGET_LANGUAGES} onChange={changeTrialTarget} />
              </span>
              <Button
                size="small"
                type="text"
                disabled={!trialState.result || trialState.pending}
                icon={trialState.copy === "copied" ? <CheckOutlined /> : <CopyOutlined />}
                onClick={() => void trial.copy(translationApi.copy)}
              >
                {trialState.copy === "copied" ? "已复制" : "复制"}
              </Button>
            </div>
            <div className={styles.outputBody} aria-live="polite" aria-busy={trialState.pending}>
              <Input.TextArea
                aria-label="测试译文"
                readOnly
                value={trialState.result?.text ?? ""}
                rows={4}
                className={styles.editor}
                placeholder={trialState.pending || trialState.error ? "" : "译文会显示在这里"}
              />
              {trialState.pending && (
                <div className={styles.pending} role="status">
                  <Spin size="small" />
                  <span>正在翻译…</span>
                </div>
              )}
              {trialState.error && (
                <div className={styles.resultError}>
                  <Alert type="error" showIcon message="翻译失败" description={trialState.error} />
                </div>
              )}
            </div>
            <div className={styles.paneFooter} data-error={trialState.copy === "failed"}>
              <span>
                {trialState.copy === "failed"
                  ? "复制失败，请重试"
                  : `${trialState.result ? "本次试译成功 · " : ""}${translationProviderLabel(trialState.result?.provider ?? draft.provider)}`}
              </span>
              <span>
                {trialState.result ? `${(trialState.result.elapsedMs / 1000).toFixed(2)} 秒` : ""}
              </span>
            </div>
          </div>
        </div>
        <p className={styles.privacyNote}>
          仅向所选服务发送文字，不上传截图；测试原文与译文不写入历史。
        </p>
      </Card>
      <div className={styles.topGrid}>
        <Card
          size="small"
          className={`${styles.card} ${styles.serviceConfig}`}
          title={
            <span className={styles.cardTitleGroup}>
              <span>翻译服务</span>
              <Tag color={providerVerified ? "success" : "default"} className={styles.statusTag}>
                {providerVerified
                  ? saved.provider === draft.provider
                    ? "已启用"
                    : "测试通过"
                  : providerConfigured
                    ? "待测试"
                    : "未配置"}
              </Tag>
            </span>
          }
          aria-label="翻译服务设置"
          extra={
            <div className={styles.headerActions}>
              <Button
                type="text"
                size="small"
                icon={<QuestionCircleOutlined />}
                onClick={() => setGuideOpen(true)}
              >
                配置教程
              </Button>
              {editing ? (
                <div className={styles.editActions}>
                  <Button size="small" disabled={credentialSaving} onClick={cancelEdit}>
                    取消
                  </Button>
                  <Button
                    size="small"
                    type="primary"
                    loading={credentialSaving}
                    disabled={
                      trialState.pending ||
                      credentialSaving ||
                      resetting ||
                      ((!configured || draft[keyField] !== "") && !credentialReady) ||
                      Boolean(settingsError)
                    }
                    onClick={() => void saveCredentials()}
                  >
                    保存
                  </Button>
                </div>
              ) : (
                <Button
                  size="small"
                  disabled={credentialSaving || resetting}
                  onClick={() => {
                    setEditing(true);
                    setCredentialError("");
                  }}
                >
                  编辑配置
                </Button>
              )}
            </div>
          }
        >
          <div className={styles.serviceBody}>
            <div className={styles.serviceTopBar}>
              <TranslationServicePicker
                value={draft.provider}
                busy={credentialSaving || resetting}
                className={styles.providerSelect}
                onSwitch={(provider) => void switchService(provider)}
              />
              <span className={styles.serviceMeta}>
                {baidu
                  ? saved.baiduAppId
                    ? `App ID：${saved.baiduAppId}`
                    : "需填写 App ID 与密钥"
                  : openai
                    ? saved.openaiModel
                      ? `当前模型：${saved.openaiModel}`
                      : "选择推荐模型并填入 API Key"
                    : saved.deeplFree
                      ? "API Free 套餐"
                      : "API Pro 套餐"}
              </span>
              {credentialSaving ? (
                <span className={styles.operationStatus} role="status">
                  <Spin size="small" />
                  正在保存…
                </span>
              ) : (
                <Button
                  type="link"
                  size="small"
                  icon={<ExportOutlined />}
                  className={styles.applyLink}
                  onClick={() => link(applyUrl)}
                >
                  获取 Key
                </Button>
              )}
            </div>

            {openai && editing && (
              <div className={styles.presetGrid} role="radiogroup" aria-label="推荐大模型">
                {OPENAI_PRESETS.map((preset) => {
                  const selected =
                    draft.openaiBaseUrl === preset.baseUrl && draft.openaiModel === preset.model;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={credentialSaving || resetting}
                      className={styles.presetCard}
                      data-selected={selected}
                      onClick={() =>
                        change({ openaiBaseUrl: preset.baseUrl, openaiModel: preset.model })
                      }
                    >
                      <span className={styles.presetCardHead}>
                        <strong>{preset.label}</strong>
                        <Tag color={preset.tagColor} className={styles.presetTag}>
                          {preset.tag}
                        </Tag>
                      </span>
                      <span className={styles.presetCardSub}>{preset.summary}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {(!openai || !editing) && <p className={styles.briefLine}>{guide.brief}</p>}

            {editing && (
              <Form
                layout="vertical"
                size="small"
                disabled={credentialSaving || resetting}
                className={styles.credentialForm}
              >
                <fieldset disabled={credentialSaving} className={styles.credentialFields}>
                  <div
                    className={
                      baidu
                        ? styles.baiduCredentials
                        : openai
                          ? styles.openaiCredentials
                          : styles.deeplCredentials
                    }
                  >
                    {baidu && (
                      <Form.Item
                        label="App ID"
                        required
                        validateStatus={settingsError ? "error" : undefined}
                        help={settingsError || undefined}
                      >
                        <Input
                          aria-label="百度 App ID"
                          maxLength={64}
                          autoComplete="off"
                          value={draft.baiduAppId}
                          placeholder="百度开放平台的纯数字 App ID"
                          onChange={(event) => change({ baiduAppId: event.target.value })}
                        />
                      </Form.Item>
                    )}
                    <Form.Item
                      label={baidu ? "密钥" : "API Key"}
                      required
                      className={openai ? styles.openaiSpan : undefined}
                    >
                      <div className={styles.keyRow}>
                        <Input.Password
                          aria-label={
                            baidu ? "百度密钥" : openai ? "大模型 API Key" : "DeepL API Key"
                          }
                          autoComplete="new-password"
                          value={draft[keyField] ?? ""}
                          placeholder={configured ? "已保存，留空保留原 Key" : "粘贴服务商提供的 Key"}
                          onChange={(event) => change({ [keyField]: event.target.value || null })}
                        />
                        <Button
                          type="text"
                          disabled={!configured && draft[keyField] === null}
                          onClick={() => change({ [keyField]: "" })}
                        >
                          清除
                        </Button>
                      </div>
                    </Form.Item>
                    {openai && (
                      <>
                        <Form.Item
                          label="接口地址（Base URL）"
                          required
                          validateStatus={settingsError ? "error" : undefined}
                          help={settingsError || undefined}
                        >
                          <Input
                            aria-label="大模型接口地址"
                            maxLength={512}
                            autoComplete="off"
                            value={draft.openaiBaseUrl}
                            placeholder="https://api.deepseek.com/v1"
                            onChange={(event) => change({ openaiBaseUrl: event.target.value })}
                          />
                        </Form.Item>
                        <Form.Item label="模型名称（Model）" required>
                          <Input
                            aria-label="大模型名称"
                            maxLength={256}
                            autoComplete="off"
                            value={draft.openaiModel}
                            placeholder="deepseek-chat / openrouter/free"
                            onChange={(event) => change({ openaiModel: event.target.value })}
                          />
                        </Form.Item>
                      </>
                    )}
                    {!baidu && !openai && (
                      <Form.Item label="API 套餐">
                        <Select
                          aria-label="DeepL API 套餐"
                          value={draft.deeplFree ? "free" : "pro"}
                          options={[
                            { value: "free", label: "API Free" },
                            { value: "pro", label: "API Pro" },
                          ]}
                          onChange={(value) => change({ deeplFree: value === "free" })}
                        />
                      </Form.Item>
                    )}
                  </div>
                </fieldset>
              </Form>
            )}
            {editing && (
              <p className={styles.configurationNote}>
                {draft[keyField] === ""
                  ? "保存后将清除当前服务的 Key。"
                  : openai
                    ? "凭据仅保存在本机配置中；点击上方「测试翻译」通过后自动启用。"
                    : baidu
                      ? "凭据仅保存在本机配置中，需在百度控制台开通通用文本翻译 API。"
                      : "凭据仅保存在本机配置中，API Free 套餐同样需要申请独立 Key。"}
              </p>
            )}
            {credentialError && (
              <Alert
                type="error"
                showIcon
                message="配置未保存"
                description={credentialError}
                action={
                  <Button
                    size="small"
                    disabled={credentialSaving || Boolean(settingsError)}
                    onClick={() => void saveCredentials()}
                  >
                    重试
                  </Button>
                }
              />
            )}
            {linkError && (
              <Alert
                type="error"
                showIcon
                message="无法打开申请页面"
                description={linkError}
                action={
                  <Button
                    size="small"
                    onClick={() => copyGuideValue("applyUrl", applyUrl, "链接")}
                  >
                    复制链接
                  </Button>
                }
              />
            )}
          </div>
        </Card>
        <Card
          size="small"
          className={`${styles.card} ${styles.languageConfig}`}
          title="默认语言与术语表"
          aria-label="默认语言设置"
          extra={
            <span className={styles.saveStatus} role="status" data-error={Boolean(saveError)}>
              {savedLabel}
            </span>
          }
        >
          <Form layout="horizontal" size="small" className={styles.form}>
            <div className={styles.languageGrid}>
              <Form.Item label="源语言">
                <Select
                  aria-label="默认源语言"
                  value={draft.source}
                  options={SOURCE_LANGUAGES}
                  onChange={(source) => change({ source })}
                />
              </Form.Item>
              <Form.Item label="目标语言">
                <Select
                  aria-label="默认目标语言"
                  value={draft.target}
                  options={TARGET_LANGUAGES}
                  onChange={(target) => change({ target })}
                />
              </Form.Item>
            </div>
            <Form.Item
              label="自定义术语表"
              style={{ marginTop: 10, marginBottom: 0 }}
            >
              <CustomGlossaryEditor
                value={saved.customGlossary ?? ""}
                onSave={async customGlossary => {
                  const result = await saveTranslationSettingsPatch({customGlossary});
                  trial.invalidate();
                  setSaved(result);
                  setDraft(current => current && ({...current, customGlossary: result.customGlossary}));
                }}
              />
            </Form.Item>
          </Form>
          {saveError && (
            <Alert
              type="error"
              showIcon
              message="设置未保存"
              description={saveError}
              action={
                <Button
                  size="small"
                  onClick={() =>
                    schedule(
                      {
                        source: draft.source,
                        target: draft.target,
                      },
                      0,
                    )
                  }
                >
                  重试
                </Button>
              }
            />
          )}
        </Card>
      </div>
      <Modal
        open={active && guideOpen}
        onCancel={() => setGuideOpen(false)}
        footer={null}
        width={480}
        destroyOnHidden
        title={
          <span className={styles.modelBriefText}>
            <span>{guide.title} · 配置教程</span>
            {guide.tag && (
              <Tag color={guide.tagColor} className={styles.presetTag}>
                {guide.tag}
              </Tag>
            )}
          </span>
        }
      >
        <div className={styles.guideModal}>
          <p className={styles.guideLead}>{guide.brief}</p>
          <p className={styles.guidePricing}>{guide.pricingNote}</p>
          <ol className={styles.guideSteps}>
            {guide.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {(guide.baseUrl || guide.model) && (
            <div className={styles.guideCopyList}>
              {guide.baseUrl && (
                <div className={styles.guideCopyItem}>
                  <span className={styles.guideCopyLabel}>接口地址</span>
                  <code>{guide.baseUrl}</code>
                  <Button
                    size="small"
                    type="text"
                    icon={copiedField === "baseUrl" ? <CheckOutlined /> : <CopyOutlined />}
                    onClick={() => copyGuideValue("baseUrl", guide.baseUrl!, "接口地址")}
                  >
                    {copiedField === "baseUrl" ? "已复制" : "复制"}
                  </Button>
                </div>
              )}
              {guide.model && (
                <div className={styles.guideCopyItem}>
                  <span className={styles.guideCopyLabel}>模型名称</span>
                  <code>{guide.model}</code>
                  <Button
                    size="small"
                    type="text"
                    icon={copiedField === "model" ? <CheckOutlined /> : <CopyOutlined />}
                    onClick={() => copyGuideValue("model", guide.model!, "模型名称")}
                  >
                    {copiedField === "model" ? "已复制" : "复制"}
                  </Button>
                </div>
              )}
            </div>
          )}
          {guide.tip && <p className={styles.guideTip}>提示：{guide.tip}</p>}
          <div className={styles.guideActions}>
            <Button
              type="primary"
              size="small"
              icon={<ExportOutlined />}
              onClick={() => link(guide.keyUrl)}
            >
              {guide.keyUrlLabel}
            </Button>
            <Button
              size="small"
              icon={copiedField === "keyUrl" ? <CheckOutlined /> : <CopyOutlined />}
              onClick={() => copyGuideValue("keyUrl", guide.keyUrl, "申请链接")}
            >
              {copiedField === "keyUrl" ? "已复制链接" : "复制 Key 网址"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
