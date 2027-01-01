fn main() {
    println!("cargo:rerun-if-changed=data/icon.ico");
    if std::env::var("CARGO_CFG_WINDOWS").is_ok() {
        let mut info = winresource::WindowsResource::new();
        info.set("ProductName", "Rattil");
        info.set("FileDescription", "Rattil");
        info.set_icon("data/icon.ico");
        info.compile().expect("version info");
    }
}
