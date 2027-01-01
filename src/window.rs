//! The window. Edge is on every Windows, and in this mode it has no address bar
//! and its own place in the taskbar.
#[cfg(windows)]
pub fn show() {
    use std::path::PathBuf;
    use std::process::Command;
    use windows::core::{w, HSTRING};
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::{FindWindowW, IsIconic, SetForegroundWindow, ShowWindow, SW_RESTORE, SW_SHOWNORMAL};
    unsafe {
        if let Ok(window) = FindWindowW(None, w!("رتّل")) {
            if IsIconic(window).as_bool() {
                let _ = ShowWindow(window, SW_RESTORE);
            }
            let _ = SetForegroundWindow(window);
            return;
        }
    }
    let address = crate::server::address();
    let edge = ["ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"]
        .iter()
        .filter_map(std::env::var_os)
        .map(|folder| PathBuf::from(folder).join("Microsoft\\Edge\\Application\\msedge.exe"))
        .find(|path| path.exists());
    let is_open = edge.is_some_and(|edge| {
        Command::new(edge)
            .arg(format!("--app={address}/"))
            .arg(format!("--user-data-dir={}", crate::folder().join("window").display()))
            .args(["--autoplay-policy=no-user-gesture-required", "--no-first-run", "--no-default-browser-check", "--window-size=1320,860"])
            .spawn()
            .is_ok()
    });
    if !is_open {
        unsafe { ShellExecuteW(None, w!("open"), &HSTRING::from(address), None, None, SW_SHOWNORMAL) };
    }
}

#[cfg(not(windows))]
pub fn show() {}
