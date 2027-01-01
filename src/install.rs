//! Opening the downloaded file installs it: it copies itself to the user's own
//! programs folder and starts with Windows. Opening it again shows the window.
//! Nothing here needs administrator rights.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;
use std::{env, fs, io, thread};

use windows::core::{w, HSTRING, PCWSTR};
use windows::Win32::Foundation::CloseHandle;
use windows::Win32::System::Registry::{
    RegDeleteKeyValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ,
};
use windows::Win32::System::Threading::{
    CreateEventW, OpenEventW, SetEvent, WaitForSingleObject, EVENT_MODIFY_STATE, INFINITE,
};
use windows::Win32::UI::WindowsAndMessaging::{
    MessageBoxW, MB_ICONERROR, MB_ICONINFORMATION, MB_OK,
    MB_SETFOREGROUND, MESSAGEBOX_RESULT, MESSAGEBOX_STYLE,
};

const TITLE: PCWSTR = w!("Rattil");
const QUIT_EVENT: PCWSTR = w!("Local\\RattilQuit");
const RUN_KEY: PCWSTR = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");

fn installed_path() -> Option<PathBuf> {
    let programs = PathBuf::from(env::var_os("LOCALAPPDATA")?).join("Programs");
    Some(
        programs
            .join("Rattil")
            .join("Rattil.exe"),
    )
}

pub fn is_installed_copy() -> bool {
    let (Ok(own), Some(installed)) = (env::current_exe(), installed_path()) else {
        return false;
    };
    matches!((own.canonicalize(), installed.canonicalize()), (Ok(a), Ok(b)) if a == b)
}

/// Started by the running copy when a newer file is waiting. No questions and
/// no messages: the user already installed this once.
const QUIET: &str = "--update";

/// The file the user opened to install this. Replacing it is how a new version
/// arrives; the running copy notices and lets it take over.
fn waiting_path() -> Option<PathBuf> {
    let home = PathBuf::from(env::var_os("USERPROFILE")?);
    Some(home.join("Downloads").join("nuclear-local-music").join("Rattil.exe"))
}

pub fn update_when_replaced() {
    thread::spawn(|| {
        let Some(waiting) = waiting_path() else { return };
        let Some(own) = env::current_exe().ok().and_then(|own| fs::read(own).ok()) else { return };
        let look = || fs::metadata(&waiting).ok().map(|about| (about.len(), about.modified().ok()));
        let mut last = None;
        let mut tried = None;
        loop {
            thread::sleep(Duration::from_secs(20));
            let now = look();
            // The same twice in a row means nobody is still writing it.
            if now.is_none() || now == tried || now != last {
                last = now;
                continue;
            }
            tried = now;
            let is_new = fs::read(&waiting).is_ok_and(|new| new.starts_with(b"MZ") && new != own);
            if is_new {
                let _ = Command::new(&waiting).arg(QUIET).spawn();
            }
        }
    });
}

fn update() {
    let (Some(installed), Ok(own)) = (installed_path(), env::current_exe()) else { return };
    // Only replaces a copy that is really installed.
    if !installed.exists() {
        return;
    }
    stop_running();
    let _ = retry(|| fs::copy(&own, &installed).map(|_| ()));
    let _ = Command::new(&installed).arg("--quiet").spawn();
}

pub fn run() {
    if env::args().any(|argument| argument == QUIET) {
        return update();
    }
    let result = installed_path()
        .ok_or_else(|| io::Error::other("Windows didn't say where programs go"))
        .and_then(|installed| {
            let own = env::current_exe()?;
            let is_same = fs::read(&installed).ok() == Some(fs::read(&own)?);
            if !is_same {
                return install(&own, &installed);
            }
            if env::args().any(|argument| argument == "--remove") {
                remove(&installed)?;
                show("انشال. ختمتك وحفظك باقيين بمجلد Rattil.", MB_OK | MB_ICONINFORMATION);
                return Ok(());
            }
            start(&installed)
        });
    if let Err(error) = result {
        show(&format!("ما ضبطت: {error}"), MB_OK | MB_ICONERROR);
    }
}

fn install(own: &Path, installed: &Path) -> io::Result<()> {
    if let Some(folder) = installed.parent() {
        fs::create_dir_all(folder)?;
    }
    stop_running();
    retry(|| fs::copy(own, installed).map(|_| ()))?;
    start_with_windows(true);
    let _ = make_shortcuts(installed);
    start(installed)?;
    Ok(())
}

fn remove(installed: &Path) -> io::Result<()> {
    stop_running();
    let _ = unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, RUN_KEY, TITLE) };
    for path in shortcuts() {
        let _ = fs::remove_file(path);
    }
    retry(|| fs::remove_file(installed))?;
    if let Some(folder) = installed.parent() {
        let _ = fs::remove_dir(folder);
    }
    Ok(())
}

// A second copy closes itself, so this is safe when it's already running.
fn start(installed: &Path) -> io::Result<()> {
    Command::new(installed).spawn().map(|_| ())
}

/// On the desktop and in the start menu.
fn shortcuts() -> Vec<PathBuf> {
    use windows::Win32::UI::Shell::{FOLDERID_Desktop, FOLDERID_Programs, SHGetKnownFolderPath, KF_FLAG_DEFAULT};
    [&FOLDERID_Desktop, &FOLDERID_Programs]
        .into_iter()
        .filter_map(|folder| unsafe {
            let path = SHGetKnownFolderPath(folder, KF_FLAG_DEFAULT, None).ok()?;
            let text = path.to_string().ok();
            windows::Win32::System::Com::CoTaskMemFree(Some(path.0.cast()));
            Some(PathBuf::from(text?).join("رتّل.lnk"))
        })
        .collect()
}

fn make_shortcuts(installed: &Path) -> windows::core::Result<()> {
    use windows::core::Interface;
    use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, IPersistFile, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED};
    use windows::Win32::UI::Shell::{IShellLinkW, ShellLink};
    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        link.SetPath(&HSTRING::from(installed.as_os_str()))?;
        link.SetDescription(w!("المصحف الحي"))?;
        let file: IPersistFile = link.cast()?;
        for path in shortcuts() {
            file.Save(&HSTRING::from(path.as_os_str()), true)?;
        }
    }
    Ok(())
}

/// The file stays locked for a moment after the running copy closes.
fn retry(action: impl Fn() -> io::Result<()>) -> io::Result<()> {
    for _ in 0..20 {
        if action().is_ok() {
            return Ok(());
        }
        thread::sleep(Duration::from_millis(200));
    }
    action()
}

fn stop_running() {
    unsafe {
        if let Ok(event) = OpenEventW(EVENT_MODIFY_STATE, false, QUIT_EVENT) {
            let _ = SetEvent(event);
            let _ = CloseHandle(event);
        }
    }
}

/// Lets a newer copy, or the remove button, close this one.
pub fn exit_when_asked() {
    thread::spawn(|| unsafe {
        if let Ok(event) = CreateEventW(None, true, false, QUIT_EVENT) {
            WaitForSingleObject(event, INFINITE);
            std::process::exit(0);
        }
    });
}

fn show(text: &str, style: MESSAGEBOX_STYLE) -> MESSAGEBOX_RESULT {
    unsafe { MessageBoxW(None, &HSTRING::from(text), TITLE, style | MB_SETFOREGROUND) }
}

pub fn start_with_windows(is_on: bool) {
    let Some(installed) = installed_path() else { return };
    unsafe {
        if !is_on {
            let _ = RegDeleteKeyValueW(HKEY_CURRENT_USER, RUN_KEY, TITLE);
            return;
        }
        let command = HSTRING::from(format!("\"{}\" --quiet", installed.display()));
        let _ = RegSetKeyValueW(HKEY_CURRENT_USER, RUN_KEY, TITLE, REG_SZ.0, Some(command.as_ptr().cast()), ((command.len() + 1) * 2) as u32);
    }
}

