#![cfg_attr(windows, windows_subsystem = "windows")]

fn main() {
    assert!(std::env::var_os("RATTIL_TRIAL").is_some());
    tauri::Builder::default()
        .setup(|app| {
            tauri::WebviewWindowBuilder::new(app, "trial", tauri::WebviewUrl::default())
                .title("رتّل — تجربة")
                .data_directory(std::env::temp_dir().join("rattil-trial/webview"))
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Rattil trial");
}
