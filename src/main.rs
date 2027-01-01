//! رتّل: the Quran on this computer and on the phone. This program hands out the
//! pages, the text and the recitations; everything seen is in `site`.
#![cfg_attr(windows, windows_subsystem = "windows")]

#[cfg(windows)]
mod audio;
#[cfg(windows)]
mod capture;
mod http;
#[cfg(windows)]
mod install;
#[cfg(windows)]
mod monitor;
mod quran;
mod server;
mod sounds;
mod store;
mod window;
mod words;

use std::path::PathBuf;
use std::sync::Arc;

fn folder() -> PathBuf {
    std::env::var_os("RATTIL_DATA")
        .map(PathBuf::from)
        .or_else(|| server::is_trial().then(|| std::env::temp_dir().join("rattil-trial")))
        .or_else(|| std::env::var_os("LOCALAPPDATA").map(|data| PathBuf::from(data).join("Rattil")))
        .unwrap_or_else(|| PathBuf::from("rattil-data"))
}

fn main() {
    #[cfg(windows)]
    if !server::is_trial() && !install::is_installed_copy() {
        return install::run();
    }
    let is_quiet = std::env::args().any(|argument| argument == "--quiet");
    // Taken: another copy already does the job, then only show its window.
    let Some(listener) = server::open() else {
        window::show();
        return;
    };
    #[cfg(windows)]
    if !server::is_trial() {
        install::exit_when_asked();
        install::update_when_replaced();
    }
    let _ = std::fs::create_dir_all(folder());
    let desk = Arc::new(server::Desk::new(folder()));
    #[cfg(windows)]
    desk.clone().watch_calls();
    if !is_quiet {
        window::show();
    }
    desk.run(listener);
}
