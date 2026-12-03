use crate::{
    admin, config,
    legacy_key_mapping::{self, Preview},
    scancode_mapper, AppState, KeyMapping, SupportedKey,
};
use serde::{Deserialize, Serialize};
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Emitter, Manager, State};

// Private administrator-helper response; no public system-write API.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ScancodeMapState {
    NotApplied,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScancodeMapStatus {
    pub state: ScancodeMapState,
    pub backup_available: bool,
}
#[derive(Clone, Serialize)]
pub struct MappingStatus {
    pub state: &'static str,
    pub enabled: bool,
    pub rule_count: usize,
    pub error: Option<String>,
    pub legacy: Option<Preview>,
    pub registry_applied: bool,
    pub pending_restart: bool,
    pub pending_write: bool,
    pub draft_value: String,
}
#[tauri::command]
pub fn get_supported_keys() -> Vec<SupportedKey> {
    crate::supported_keys()
        .into_iter()
        .filter(|key| scancode_mapper::scan_code(key.code).is_some())
        .collect()
}
#[tauri::command]
pub fn get_key_mappings(state: State<'_, AppState>) -> Result<Vec<KeyMapping>, String> {
    Ok(state
        .config
        .lock()
        .map_err(|_| "配置状态已损坏")?
        .key_mappings
        .clone())
}
fn owns_scancode_map(config: &config::AppConfig, legacy: &Preview) -> bool {
    match (&config.applied_scancode_map, &legacy.value) {
        (Some(applied), Some(current)) => applied == current,
        (None, None) => true,
        _ => false,
    }
}
fn draft_bytes(config: &config::AppConfig) -> Result<Vec<u8>, String> {
    scancode_mapper::encode(if config.key_mapping_enabled { &config.key_mappings } else { &[] })
}

fn draft_pending(config: &config::AppConfig, preview: &Preview) -> Result<bool, String> {
    let encoded = draft_bytes(config)?;
    if !preview.present && encoded == scancode_mapper::encode(&[])? {
        return Ok(false);
    }
    Ok(scancode_mapper::backup_encode(Some(&encoded)) != preview.value)
}
fn sync_mapping_toggle_with(
    config: &std::sync::Mutex<config::AppConfig>,
    sync: impl FnOnce(bool),
) -> Result<(), String> {
    let enabled = config
        .lock()
        .map_err(|_| "配置状态已损坏")?
        .key_mapping_enabled;
    // Tauri menu updates synchronously wait for the main thread, whose widget
    // refresh also reads config. Release the guard before crossing that boundary.
    sync(enabled);
    Ok(())
}

pub fn notify(app: &AppHandle) {
    legacy_key_mapping::invalidate_preview();
    if let Some(state) = app.try_state::<AppState>() {
        if let Err(error) = sync_mapping_toggle_with(&state.config, |enabled| {
            crate::tray::sync_mapping_toggle(app, enabled);
        }) {
            tracing::warn!(%error, "Failed to read key mapping tray state");
        }
    }
    if let Err(error) = app.emit("key-mapping-changed", ()) {
        tracing::warn!(%error, "Mapping status notification failed");
    }
}
#[tauri::command]
pub async fn get_key_mapping_status(
    app: AppHandle,
    force_refresh: Option<bool>,
) -> Result<MappingStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        mapping_status(&app, force_refresh.unwrap_or(false))
    })
    .await
    .map_err(|error| format!("查询映射状态失败：{error}"))?
}

fn mapping_status(app: &AppHandle, force: bool) -> Result<MappingStatus, String> {
    let state = app.state::<AppState>();
    let _mutation = state.lock_mutation()?;
    let config = state.config.lock().map_err(|_| "配置状态已损坏")?.clone();
    let (legacy, error) = match legacy_key_mapping::preview_cached(&state.config_path, force) {
        Ok(value) => (Some(value), None),
        Err(error) => (None, Some(error)),
    };
    let registry_applied = legacy.as_ref().is_some_and(|p| p.present && owns_scancode_map(&config, p));
    let pending_write = legacy.as_ref().map(|p| draft_pending(&config, p)).transpose()?.unwrap_or(false);
    let pending_restart = legacy.as_ref().is_some_and(|p| p.waiting_restart);
    let mode = if error.is_some() { "error" }
        else if legacy.as_ref().is_some_and(|p| p.present && !registry_applied) { "legacy_blocked" }
        else if pending_write { "pending_write" }
        else if pending_restart { "restart_required" }
        else if !config.key_mapping_enabled { "paused" }
        else if config.key_mappings.iter().all(|rule| !rule.enabled) { "no_rules" }
        else { "running" };
    Ok(MappingStatus {
        state: mode,
        enabled: config.key_mapping_enabled,
        rule_count: config
            .key_mappings
            .iter()
            .filter(|rule| rule.enabled)
            .count(),
        error,
        legacy,
        registry_applied,
        pending_restart,
        pending_write,
        draft_value: scancode_mapper::backup_encode(Some(&draft_bytes(&config)?)).unwrap_or_default(),
    })
}
#[tauri::command]
pub fn get_legacy_key_mappings(state: State<'_, AppState>) -> Result<Preview, String> {
    legacy_key_mapping::preview(&state.config_path)
}

fn change(
    app: &AppHandle,
    state: &AppState,
    edit: impl FnOnce(&mut config::AppConfig),
) -> Result<(), String> {
    let _mutation = state.lock_mutation()?;
    if state.admin_operation_in_progress.load(Ordering::Acquire) {
        return Err("遗留映射清理进行中，请稍候".into());
    }
    let mut next = state.config.lock().map_err(|_| "配置状态已损坏")?.clone();
    edit(&mut next);
    config::save(&state.config_path, &next)?;
    *state.config.lock().map_err(|_| "配置状态已损坏")? = next;
    drop(_mutation);
    notify(app);
    if let Err(error) = app.emit("config-changed", ()) {
        tracing::warn!(%error, "Configuration notification failed");
    }
    Ok(())
}
#[tauri::command]
pub fn sync_key_mappings(
    app: AppHandle,
    state: State<'_, AppState>,
    mappings: Vec<KeyMapping>,
) -> Result<(), String> {
    crate::defaults_bootstrap::require_runtime_ready(&app)?;
    scancode_mapper::validate_rules(&mappings)?;
    change(&app, &state, |config| config.key_mappings = mappings)
}
#[tauri::command]
pub fn set_key_mapping_enabled(
    app: AppHandle,
    state: State<'_, AppState>,
    enabled: bool,
) -> Result<(), String> {
    if !crate::defaults_bootstrap::application_ready(app.state()) {
        return Err("请等待应用设置初始化完成".into());
    }
    change(&app, &state, |config| config.key_mapping_enabled = enabled)
}
pub fn toggle_from_tray(app: &AppHandle, state: &AppState) -> Result<(), String> {
    if !crate::defaults_bootstrap::application_ready(app.state()) {
        return Err("请等待应用设置初始化完成".into());
    }
    change(app, state, |config| {
        config.key_mapping_enabled = !config.key_mapping_enabled
    })
}
pub fn initialize(app: &AppHandle) {
    let state = app.state::<AppState>();
    let result = (|| {
        let _mutation = state.lock_mutation()?;
        let mut config = state.config.lock().map_err(|_| "配置状态已损坏")?;
        legacy_key_mapping::migrate(&state.config_path, &mut config)
    })();
    if let Err(error) = result {
        tracing::error!(%error, "映射草稿初始化失败");
    }
    notify(app);
}
#[tauri::command]
pub async fn clear_legacy_key_mappings(
    app: AppHandle,
    expected_value: Option<String>,
) -> Result<(), String> {
    {
        let state = app.state::<AppState>();
        let _mutation = state.lock_mutation()?;
        if state.admin_operation_in_progress.load(Ordering::Acquire) {
            return Err("已有管理员操作正在进行".into());
        }
        let expected = scancode_mapper::backup_decode(expected_value.as_deref())?;
        legacy_key_mapping::prepare_clear(&state.config_path, expected.as_deref())?;
        if state
            .admin_operation_in_progress
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .is_err()
        {
            return Err("已有管理员操作正在进行".into());
        }
    }
    let result = tokio::task::spawn_blocking(move || {
        admin::invoke_helper(admin::AdminAction::ClearLegacy { expected_value })
    })
    .await
    .map_err(|error| format!("管理员助手后台任务失败：{error}"))
    .and_then(|result| result);
    {
        let state = app.state::<AppState>();
        let _mutation = state.lock_mutation()?;
        state
            .admin_operation_in_progress
            .store(false, Ordering::Release);
        match config::load_for_mutation(&state.config_path) {
            Ok(config) => *state.config.lock().map_err(|_| "配置状态已损坏")? = config,
            Err(error) => {
                notify(&app);
                return Err(format!("清理后重新读取配置失败：{error}"));
            }
        }
    }
    initialize(&app);
    result.map(|_| ())
}
#[tauri::command]
pub async fn apply_scancode_map(app: AppHandle, expected_value: Option<String>, expected_draft: String) -> Result<(), String> {
    crate::defaults_bootstrap::require_runtime_ready(&app)?;
    let encoded_b64 = {
        let state = app.state::<AppState>();
        let _mutation = state.lock_mutation()?;
        if state.admin_operation_in_progress.load(Ordering::Acquire) {
            return Err("管理员操作进行中，请稍候".into());
        }
        let config = state.config.lock().map_err(|_| "配置状态已损坏")?.clone();
        let encoded = scancode_mapper::backup_encode(Some(&draft_bytes(&config)?)).unwrap_or_default();
        if encoded != expected_draft {
            return Err("待写入规则已变化，请刷新后重新确认".into());
        }
        legacy_key_mapping::prepare_apply(&state.config_path,
            scancode_mapper::backup_decode(expected_value.as_deref())?.as_deref())?;
        state.admin_operation_in_progress.store(true, Ordering::Release);
        encoded
    };
    let action = admin::AdminAction::ApplyScancodeMap {
        encoded: encoded_b64,
        expected_value,
    };
    let result = tokio::task::spawn_blocking(move || admin::invoke_helper(action))
        .await
        .map_err(|error| format!("管理员助手后台任务失败：{error}"))
        .and_then(|result| result);
    {
        let state = app.state::<AppState>();
        let _mutation = state.lock_mutation()?;
        state
            .admin_operation_in_progress
            .store(false, Ordering::Release);
        match config::load_for_mutation(&state.config_path) {
            Ok(config) => *state.config.lock().map_err(|_| "配置状态已损坏")? = config,
            Err(error) => {
                notify(&app);
                return Err(format!("写入后重新读取配置失败：{error}"));
            }
        }
    }
    initialize(&app);
    if result.is_ok() {
        let _ = app.emit("scancode-map-applied", ());
    }
    result.map(|_| ())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn startup_and_mapping_toggles_leave_config_readable_while_updating_the_tray() {
        let config = std::sync::Mutex::new(config::AppConfig::default());
        for enabled in [true, false, true] {
            config.lock().unwrap().key_mapping_enabled = enabled;
            sync_mapping_toggle_with(&config, |actual| {
                assert_eq!(actual, enabled);
                // Native menu updates wait for the main thread. Its pending widget
                // refresh must be able to read config before processing that update.
                assert!(
                    config.try_lock().is_ok(),
                    "任务栏刷新不能等待托盘更新持有的配置锁"
                );
            })
            .unwrap();
        }
    }

    #[test]
    fn selectable_keys_include_both_alt_sides_without_enabling_legacy_altgr() {
        let keys = get_supported_keys();
        assert!(keys
            .iter()
            .any(|key| key.code == crate::KeyCode::Alt && key.label == "左 Alt"));
        assert!(keys
            .iter()
            .any(|key| key.code == crate::KeyCode::AltRight && key.label == "右 Alt"));
        assert!(!keys.iter().any(|key| key.code == crate::KeyCode::AltGr));
    }
    #[test]
    fn applied_rules_and_new_drafts_have_independent_state() {
        let mut config = config::AppConfig::default();
        config.key_mappings.clear();
        let mut preview = Preview { present: false, value: None, rules: vec![], parse_error: None, waiting_restart: false };
        assert!(!draft_pending(&config, &preview).unwrap());
        config.key_mappings.push(KeyMapping { id: "a".into(), source_key: crate::KeyCode::KeyA, target_key: crate::KeyCode::KeyB, enabled: true });
        assert!(draft_pending(&config, &preview).unwrap());
        preview.present = true;
        preview.value = scancode_mapper::backup_encode(Some(&draft_bytes(&config).unwrap()));
        preview.waiting_restart = true;
        assert!(!draft_pending(&config, &preview).unwrap());
        config.key_mapping_enabled = false;
        assert!(draft_pending(&config, &preview).unwrap());
    }
    #[test]
    fn owns_scancode_map_distinguishes_self_from_foreign() {
        let mut config = config::AppConfig::default();
        // Both empty = clean state = ours.
        let clean = Preview {
            present: false,
            value: None,
            rules: vec![],
            parse_error: None,
            waiting_restart: false,
        };
        assert!(owns_scancode_map(&config, &clean));
        // Registry has value but config doesn't = foreign.
        let foreign = Preview {
            present: true,
            value: Some("foreign-value".into()),
            rules: vec![],
            parse_error: None,
            waiting_restart: false,
        };
        assert!(!owns_scancode_map(&config, &foreign));
        // Config matches registry = ours.
        config.applied_scancode_map = Some("our-value".into());
        let ours = Preview {
            present: true,
            value: Some("our-value".into()),
            rules: vec![],
            parse_error: None,
            waiting_restart: false,
        };
        assert!(owns_scancode_map(&config, &ours));
        // Config doesn't match registry = foreign.
        let mismatched = Preview {
            present: true,
            value: Some("changed-value".into()),
            rules: vec![],
            parse_error: None,
            waiting_restart: false,
        };
        assert!(!owns_scancode_map(&config, &mismatched));
    }
}
