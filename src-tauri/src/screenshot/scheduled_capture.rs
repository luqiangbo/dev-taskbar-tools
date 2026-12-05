use super::*;
use std::collections::HashMap;
use std::time::{Duration, Instant};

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
    let clamped_ms = delay_ms.min(60_000);
    let app = app.clone();
    std::thread::Builder::new()
        .name("dockmapper-delay-hud".into())
        .spawn(move || {
            let completed = run_countdown_with_hud(request, clamped_ms);
            if !completed || REQUEST.load(Ordering::SeqCst) != request {
                return;
            }
            // Allow DWM one frame (~40ms) to finish hiding the HUD before capturing the screen.
            std::thread::sleep(Duration::from_millis(40));
            if REQUEST.load(Ordering::SeqCst) != request {
                return;
            }
            start_capture(&app);
        })
        .ok();
}

#[cfg(target_os = "windows")]
fn run_countdown_with_hud(request: u64, delay_ms: u64) -> bool {
    use std::cell::RefCell;
    use std::mem::size_of;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{COLORREF, HWND, LPARAM, LRESULT, RECT, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        BeginPaint, CreateFontW, CreateSolidBrush, DeleteObject, DrawTextW, EndPaint, FillRect,
        FrameRect, InvalidateRect, SelectObject, SetBkMode, SetTextColor, DT_CENTER, DT_SINGLELINE,
        DT_VCENTER, FONT_CHARSET, FONT_CLIP_PRECISION, FONT_OUTPUT_PRECISION, FONT_QUALITY,
        HGDIOBJ, PAINTSTRUCT, TRANSPARENT,
    };
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_ESCAPE};
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetSystemMetrics,
        PeekMessageW, RegisterClassExW, SetLayeredWindowAttributes, ShowWindow, TranslateMessage,
        LWA_ALPHA, MSG, PM_REMOVE, SM_CXSCREEN, SW_HIDE, SW_SHOWNOACTIVATE, WM_ERASEBKGND,
        WM_PAINT, WNDCLASSEXW, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST,
        WS_EX_TRANSPARENT, WS_POPUP,
    };

    const CLASS_NAME: &str = "DockMapperDelayCountdownHud";
    thread_local! {
        static HUD_TEXT: RefCell<String> = const { RefCell::new(String::new()) };
    }

    fn wide_null(s: &str) -> Vec<u16> {
        std::ffi::OsStr::new(s).encode_wide().chain(Some(0)).collect()
    }

    unsafe extern "system" fn hud_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        match msg {
            WM_ERASEBKGND => return LRESULT(1),
            WM_PAINT => {
                let mut ps = PAINTSTRUCT::default();
                let hdc = BeginPaint(hwnd, &mut ps);
                let mut rc = RECT::default();
                let _ = windows::Win32::UI::WindowsAndMessaging::GetClientRect(hwnd, &mut rc);
                let bg = CreateSolidBrush(COLORREF(0x001E1A16));
                if !bg.is_invalid() {
                    FillRect(hdc, &rc, bg);
                    let _ = DeleteObject(HGDIOBJ(bg.0));
                }
                let border = CreateSolidBrush(COLORREF(0x00FF7716));
                if !border.is_invalid() {
                    FrameRect(hdc, &rc, border);
                    let _ = DeleteObject(HGDIOBJ(border.0));
                }
                let face = wide_null("Microsoft YaHei UI");
                let font = CreateFontW(
                    -14,
                    0,
                    0,
                    0,
                    600,
                    0,
                    0,
                    0,
                    FONT_CHARSET(1),
                    FONT_OUTPUT_PRECISION(0),
                    FONT_CLIP_PRECISION(0),
                    FONT_QUALITY(5),
                    0,
                    PCWSTR(face.as_ptr()),
                );
                let prev = if !font.is_invalid() {
                    Some(SelectObject(hdc, HGDIOBJ(font.0)))
                } else {
                    None
                };
                SetBkMode(hdc, TRANSPARENT);
                SetTextColor(hdc, COLORREF(0x00FFFFFF));
                HUD_TEXT.with(|cell| {
                    let text = cell.borrow();
                    let mut w = wide_null(&text);
                    let len = w.len().saturating_sub(1);
                    DrawTextW(
                        hdc,
                        &mut w[..len],
                        &mut rc,
                        DT_CENTER | DT_VCENTER | DT_SINGLELINE,
                    );
                });
                if let Some(p) = prev {
                    SelectObject(hdc, p);
                }
                if !font.is_invalid() {
                    let _ = DeleteObject(HGDIOBJ(font.0));
                }
                let _ = EndPaint(hwnd, &ps);
                return LRESULT(0);
            }
            _ => {}
        }
        DefWindowProcW(hwnd, msg, wparam, lparam)
    }

    let deadline = Instant::now() + Duration::from_millis(delay_ms);
    let mut last_secs = ((delay_ms + 999) / 1000).max(1);
    HUD_TEXT.with(|cell| {
        *cell.borrow_mut() = format!("{last_secs} 秒后截图 · 按 Esc 取消");
    });

    let hwnd = unsafe {
        let hinstance = GetModuleHandleW(None).unwrap_or_default();
        let class_w = wide_null(CLASS_NAME);
        let wc = WNDCLASSEXW {
            cbSize: size_of::<WNDCLASSEXW>() as u32,
            lpfnWndProc: Some(hud_proc),
            hInstance: hinstance.into(),
            lpszClassName: PCWSTR(class_w.as_ptr()),
            ..Default::default()
        };
        RegisterClassExW(&wc);

        let screen_w = GetSystemMetrics(SM_CXSCREEN).max(800);
        let hud_w = 236;
        let hud_h = 38;
        let x = (screen_w - hud_w) / 2;
        let y = 24;
        let title_w = wide_null("DockMapper 延迟截图");
        CreateWindowExW(
            WS_EX_TOPMOST
                | WS_EX_TOOLWINDOW
                | WS_EX_LAYERED
                | WS_EX_NOACTIVATE
                | WS_EX_TRANSPARENT,
            PCWSTR(class_w.as_ptr()),
            PCWSTR(title_w.as_ptr()),
            WS_POPUP,
            x,
            y,
            hud_w,
            hud_h,
            None,
            None,
            Some(hinstance.into()),
            None,
        )
        .ok()
    };

    if let Some(hwnd) = hwnd {
        unsafe {
            let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 235, LWA_ALPHA);
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
            let _ = InvalidateRect(Some(hwnd), None, false);
        }
    }

    let mut completed = true;
    loop {
        if REQUEST.load(Ordering::SeqCst) != request {
            completed = false;
            break;
        }
        if unsafe { GetAsyncKeyState(VK_ESCAPE.0 as i32) } < 0 {
            REQUEST.fetch_add(1, Ordering::SeqCst);
            completed = false;
            break;
        }
        let now = Instant::now();
        if now >= deadline {
            break;
        }
        let rem_secs = ((deadline - now).as_millis() as u64 + 999) / 1000;
        if rem_secs != last_secs && rem_secs > 0 {
            last_secs = rem_secs;
            HUD_TEXT.with(|cell| {
                *cell.borrow_mut() = format!("{last_secs} 秒后截图 · 按 Esc 取消");
            });
            if let Some(hwnd) = hwnd {
                unsafe {
                    let _ = InvalidateRect(Some(hwnd), None, false);
                }
            }
        }
        if let Some(hwnd) = hwnd {
            unsafe {
                let mut msg = MSG::default();
                while PeekMessageW(&mut msg, Some(hwnd), 0, 0, PM_REMOVE).as_bool() {
                    let _ = TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
            }
        }
        std::thread::sleep(Duration::from_millis(35));
    }

    if let Some(hwnd) = hwnd {
        unsafe {
            let _ = ShowWindow(hwnd, SW_HIDE);
            let _ = DestroyWindow(hwnd);
        }
    }
    completed
}

#[cfg(not(target_os = "windows"))]
fn run_countdown_with_hud(request: u64, delay_ms: u64) -> bool {
    std::thread::sleep(Duration::from_millis(delay_ms));
    REQUEST.load(Ordering::SeqCst) == request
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
