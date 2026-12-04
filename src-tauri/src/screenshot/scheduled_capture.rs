use super::*;
use std::collections::HashMap;
static REQUEST: AtomicU64 = AtomicU64::new(0);
static REGIONS: LazyLock<Mutex<HashMap<u64, Rect>>> = LazyLock::new(|| Mutex::new(HashMap::new()));

#[tauri::command]
pub fn start_delayed_screenshot(app: AppHandle, delay_secs: u64) -> Result<(), String> {
    if delay_secs == 0 {
        REQUEST.fetch_add(1, Ordering::SeqCst);
        return Ok(());
    }
    let clamped = delay_secs.min(30);
    trigger_delayed(&app, clamped * 1_000);
    Ok(())
}

pub(crate) fn trigger_delayed(app: &AppHandle, delay_ms: u64) {
    let request = REQUEST.fetch_add(1, Ordering::SeqCst) + 1;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(delay_ms.min(60_000))).await;
        if REQUEST.load(Ordering::SeqCst) != request {
            return;
        }
        start_capture(&app);
    });
}

pub(super) fn selection(generation: u64) -> Option<Rect> {
    REGIONS.lock_or_recover().get(&generation).copied()
}

pub(super) fn remember(generation: u64, selection: Option<Rect>) {
    let mut regions = REGIONS.lock_or_recover();
    regions.clear();
    if let Some(rect) = selection {
        regions.insert(generation, rect);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn preset_region_is_ready_before_capture_and_cannot_leak_into_a_new_session() {
        remember(
            91,
            Some(Rect {
                x: 120.0,
                y: 60.0,
                width: 300.0,
                height: 200.0,
            }),
        );
        assert_eq!(selection(91).unwrap().x, 120.0);
        assert!(selection(90).is_none());
        remember(92, None);
        assert!(selection(91).is_none());
        assert!(selection(92).is_none());
    }
}
