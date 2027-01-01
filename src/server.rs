//! Two doors. One only for this computer. The other, for the phone, is closed
//! until the person opens it, and asks for the key from the QR code.
use std::collections::VecDeque;
use std::fs::File;
use std::io;
use std::net::{Ipv4Addr, TcpListener, TcpStream, UdpSocket};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{json, Map, Value};

use crate::http::Request;
use crate::quran::{book, reciter, EXAMPLES, RECITERS, TAFSIR, TAJWEED, TEXT, WORDS};
use crate::sounds::Sounds;
use crate::store::Store;
use crate::{window, words};

/// A copy on trial (`RATTIL_TRIAL=1`) lives beside the installed one, on its own ports.
pub fn is_trial() -> bool {
    std::env::var_os("RATTIL_TRIAL").is_some()
}
fn port() -> u16 {
    if is_trial() { 47830 } else { 47820 }
}
fn phone_port() -> u16 {
    port() + 1
}
const HEAR: u16 = 47816;
const LONG: Duration = Duration::from_secs(25);

const PAGES: &[(&str, &str, &[u8])] = &[
    ("/", "text/html; charset=utf-8", include_bytes!("../site/index.html")),
    ("/app.css", "text/css; charset=utf-8", include_bytes!("../site/app.css")),
    ("/app.js", "text/javascript; charset=utf-8", include_bytes!("../site/app.js")),
    ("/lessons.js", "text/javascript; charset=utf-8", include_bytes!("../site/lessons.js")),
    ("/icon.png", "image/png", include_bytes!("../site/icon.png")),
    ("/app.webmanifest", "application/manifest+json", include_bytes!("../site/app.webmanifest")),
    ("/hafs.ttf", "font/ttf", include_bytes!("../data/hafs.ttf")),
    ("/kufi.woff2", "font/woff2", include_bytes!("../data/reem-kufi-arabic-600-normal.woff2")),
    ("/plex-400.woff2", "font/woff2", include_bytes!("../data/ibm-plex-sans-arabic-arabic-400-normal.woff2")),
    ("/plex-600.woff2", "font/woff2", include_bytes!("../data/ibm-plex-sans-arabic-arabic-600-normal.woff2")),
    ("/plexl-400.woff2", "font/woff2", include_bytes!("../data/ibm-plex-sans-arabic-latin-400-normal.woff2")),
    ("/plexl-600.woff2", "font/woff2", include_bytes!("../data/ibm-plex-sans-arabic-latin-600-normal.woff2")),
];

pub fn address() -> String {
    format!("http://127.0.0.1:{}", port())
}

pub fn open() -> Option<TcpListener> {
    // A copy being replaced needs a moment to let go of the port.
    (0..10).find_map(|_| TcpListener::bind((Ipv4Addr::LOCALHOST, port())).inspect_err(|_| thread::sleep(Duration::from_millis(200))).ok())
}

#[derive(Default)]
struct Orders {
    count: u64,
    last: VecDeque<(u64, Value)>,
    /// When the computer's window last asked for orders.
    asked: Option<Instant>,
}

#[derive(Default)]
struct Now {
    about: Value,
    at: Option<Instant>,
}

pub struct Desk {
    folder: PathBuf,
    store: Store,
    sounds: Arc<Sounds>,
    orders: Mutex<Orders>,
    came: Condvar,
    now: Mutex<Now>,
    phone: AtomicBool,
    phone_error: Mutex<String>,
}

impl Desk {
    pub fn new(folder: PathBuf) -> Self {
        Self {
            store: Store::open(&folder),
            sounds: Sounds::new(folder.join("sounds")),
            folder,
            orders: Mutex::default(),
            came: Condvar::new(),
            now: Mutex::default(),
            phone: AtomicBool::new(false),
            phone_error: Mutex::default(),
        }
    }

    pub fn run(self: Arc<Self>, listener: TcpListener) {
        if self.store.get("settings")["phone"] == true {
            self.open_phone();
        }
        self.serve(listener, false);
    }

    fn serve(self: Arc<Self>, listener: TcpListener, is_phone: bool) {
        for stream in listener.incoming().flatten() {
            if is_phone && !self.phone.load(Ordering::Relaxed) {
                break; // the door was closed
            }
            let desk = self.clone();
            thread::spawn(move || {
                let _ = desk.answer(stream, is_phone);
            });
        }
    }

    fn key(&self) -> String {
        let path = self.folder.join("phone-key");
        if let Ok(key) = std::fs::read_to_string(&path) {
            if key.len() >= 20 {
                return key;
            }
        }
        let mut bytes = [0u8; 24];
        getrandom::fill(&mut bytes).expect("random numbers");
        let key: String = bytes.iter().map(|byte| char::from(b"abcdefghjkmnpqrstuvwxyz23456789"[*byte as usize % 31])).collect();
        let _ = std::fs::write(path, &key);
        key
    }

    fn open_phone(self: &Arc<Self>) {
        if self.phone.swap(true, Ordering::SeqCst) {
            return;
        }
        self.phone_error.lock().unwrap().clear();
        match (0..5).find_map(|_| TcpListener::bind((Ipv4Addr::UNSPECIFIED, phone_port())).inspect_err(|_| thread::sleep(Duration::from_millis(200))).ok()) {
            Some(listener) => {
                let desk = self.clone();
                thread::spawn(move || desk.serve(listener, true));
            }
            None => {
                self.phone.store(false, Ordering::SeqCst);
                *self.phone_error.lock().unwrap() = "المنفذ مشغول ببرنامج ثاني".into();
            }
        }
    }

    fn close_phone(&self) {
        if self.phone.swap(false, Ordering::SeqCst) {
            let _ = TcpStream::connect((Ipv4Addr::LOCALHOST, phone_port())); // wakes the door so it sees it was closed
        }
    }

    fn phone_state(&self) -> Value {
        // Nothing is sent: this only asks which address leads outside.
        let ip = UdpSocket::bind("0.0.0.0:0").and_then(|socket| socket.connect("192.0.2.1:9").and_then(|()| socket.local_addr())).map(|address| address.ip().to_string());
        let link = ip.ok().map(|ip| format!("http://{ip}:{}/?k={}", phone_port(), self.key()));
        let is_on = self.phone.load(Ordering::Relaxed);
        let code = link.as_ref().filter(|_| is_on).and_then(|link| qrcode::QrCode::new(link).ok()).map(|code| code.render::<qrcode::render::svg::Color>().min_dimensions(240, 240).build());
        json!({ "on": is_on, "link": link.filter(|_| is_on), "code": code, "error": *self.phone_error.lock().unwrap() })
    }

    /// Whether the window on this computer is open and listening.
    fn is_window_open(&self) -> bool {
        self.orders.lock().unwrap().asked.is_some_and(|at| at.elapsed() < LONG + Duration::from_secs(8))
    }

    fn order(&self, what: Value) {
        let mut orders = self.orders.lock().unwrap();
        orders.count += 1;
        let number = orders.count;
        orders.last.push_back((number, what));
        while orders.last.len() > 30 {
            orders.last.pop_front();
        }
        self.came.notify_all();
    }

    fn wait(&self, after: Option<u64>) -> Value {
        let end = Instant::now() + LONG;
        let mut orders = self.orders.lock().unwrap();
        orders.asked = Some(Instant::now());
        // A window that just opened also gets what it was opened for.
        let after = after.unwrap_or(orders.count.saturating_sub(u64::from(orders.last.back().is_some_and(|(_, what)| what["fresh"] == true))));
        loop {
            let new: Vec<&Value> = orders.last.iter().filter(|(number, _)| *number > after).map(|(_, what)| what).collect();
            let left = end.saturating_duration_since(Instant::now());
            if !new.is_empty() || left.is_zero() {
                let answer = json!({ "after": orders.count, "orders": new });
                if let Some((_, what)) = orders.last.back_mut() {
                    what.as_object_mut().map(|what| what.remove("fresh"));
                }
                orders.asked = Some(Instant::now());
                return answer;
            }
            orders = self.came.wait_timeout(orders, left).unwrap().0;
        }
    }

    fn is_playing(&self) -> bool {
        let now = self.now.lock().unwrap();
        now.about["playing"] == true && now.at.is_some_and(|at| at.elapsed() < Duration::from_secs(15))
    }

    /// An order from Hadir, or from the phone to the computer.
    fn send(&self, mut what: Value) {
        if !self.is_window_open() {
            what["fresh"] = json!(true);
            window::show();
        }
        self.order(what);
    }

    /// Stops while somebody talks on Discord, and goes on afterwards. The Quran
    /// isn't something to talk over, so it stops instead of getting quieter.
    #[cfg(windows)]
    pub fn watch_calls(self: Arc<Self>) {
        use crate::monitor::{Monitor, Request};
        let monitor = Arc::new(Monitor::new());
        let ears = monitor.clone();
        thread::spawn(move || ears.run());
        thread::spawn(move || {
            let mut is_held = false;
            loop {
                let is_wanted = self.store.get("settings")["calls"] != false;
                if !is_held && (!is_wanted || !self.is_playing()) {
                    thread::sleep(Duration::from_secs(1));
                    continue;
                }
                let status = monitor.wait(Request { app: "discord.exe".into(), threshold: -45.0 }, is_held, Duration::from_secs(4));
                if status.talking && !is_held {
                    is_held = true;
                    self.order(json!({ "do": "hold" }));
                } else if is_held && !status.talking {
                    // Conversations have gaps.
                    thread::sleep(Duration::from_millis(1800));
                    if !monitor.wait(Request { app: "discord.exe".into(), threshold: -45.0 }, true, Duration::from_millis(400)).talking {
                        is_held = false;
                        self.order(json!({ "do": "release" }));
                    }
                }
            }
        });
    }

    fn answer(self: &Arc<Self>, stream: TcpStream, is_phone: bool) -> io::Result<()> {
        let Some(mut request) = Request::read(stream)? else { return Ok(()) };
        if is_phone {
            let key = self.key();
            if request.path == "/" && request.query("k") == key {
                let extra = format!("Set-Cookie: rattil={key}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax\r\nLocation: /\r\n");
                return request.reply("303 See Other", "text/plain", &extra, b"");
            }
            if request.cookie("rattil") != key {
                return request.reply("403 Forbidden", "text/html; charset=utf-8", "", "<meta name=viewport content='width=device-width'><p dir=rtl>افتح الرابط من الكود الي بالحاسبة.".as_bytes());
            }
        } else if request.header("host") != format!("127.0.0.1:{}", port()) || ![String::new(), address()].contains(&request.header("origin").to_owned()) {
            return request.reply("403 Forbidden", "text/plain", "", b"");
        }

        if let Some((_, kind, body)) = PAGES.iter().find(|(path, ..)| *path == request.path) {
            let extra = if kind.starts_with("font") {
                "Cache-Control: max-age=31536000\r\n"
            } else {
                "Cache-Control: no-cache\r\nContent-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'\r\n"
            };
            return request.reply("200 OK", kind, extra, body);
        }
        let packed = match request.path.as_str() {
            "/data/quran" => Some(TEXT),
            "/data/tafsir" => Some(TAFSIR),
            "/data/tajweed" => Some(TAJWEED),
            "/data/examples" => Some(EXAMPLES),
            "/data/words" => Some(WORDS),
            path => path.strip_prefix("/data/time/").and_then(reciter).and_then(|one| one.times)
                .or_else(|| path.strip_prefix("/data/book/")?.split_once('/').and_then(|(id, surah)| book(id, surah.parse().ok()?))),
        };
        if let Some(body) = packed {
            return request.reply("200 OK", "application/json", "Content-Encoding: gzip\r\nCache-Control: max-age=86400\r\n", body);
        }
        if let Some((id, number)) = request.path.strip_prefix("/sound/").and_then(|rest| rest.split_once('/')) {
            let file = number.parse().ok().and_then(|number| self.sounds.file(id, number)).and_then(|path: PathBuf| File::open(path).ok());
            return match file {
                Some(file) => request.reply_file(file, "audio/mpeg", "Cache-Control: max-age=31536000\r\n"),
                None => request.reply("404 Not Found", "text/plain", "", b""),
            };
        }
        // Other websites can't send this header without asking first.
        if request.header("x-rattil").is_empty() {
            return request.reply("403 Forbidden", "text/plain", "", b"");
        }
        if request.path == "/api/hear" {
            let mut sound = Vec::new();
            request.body_to(&mut sound, 16_000 * 4 * 60)?;
            let answer = hear(&sound).unwrap_or_else(|| json!({ "error": "حاضر مو شغال أو قديم. افتحه وجرب مرة ثانية." }));
            return request.reply("200 OK", "application/json", "", answer.to_string().as_bytes());
        }
        let body: Value = if request.method == "POST" { serde_json::from_str(&request.text()?).unwrap_or_default() } else { Value::Null };
        let after = request.query("after").parse().ok();
        let answer = self.respond(&request.path, &body, after, is_phone);
        let (status, answer) = answer.map_or(("404 Not Found", json!({})), |answer| ("200 OK", answer));
        request.reply(status, "application/json", "Cache-Control: no-store\r\n", answer.to_string().as_bytes())
    }

    fn respond(self: &Arc<Self>, path: &str, body: &Value, after: Option<u64>, is_phone: bool) -> Option<Value> {
        Some(match path {
            "/api/start" => json!({
                "state": self.store.all(),
                "reciters": RECITERS.iter().map(|one| json!({ "id": one.id, "name": one.name, "style": one.style, "timed": one.times.is_some() })).collect::<Vec<_>>(),
                "phone": is_phone,
                "version": env!("CARGO_PKG_VERSION"),
            }),
            "/api/state" => {
                if let Some(parts) = body.as_object() {
                    if let Err(error) = self.store.change(parts) {
                        return Some(json!({ "error": error.to_string() }));
                    }
                }
                self.store.all()
            }
            "/api/sounds" => {
                if body["stop"] == true {
                    self.sounds.stop();
                } else if let Some(id) = body["reciter"].as_str() {
                    let surahs = body["surahs"].as_array()?.iter().filter_map(Value::as_u64).filter(|one| (1..=114).contains(one)).map(|one| one as u8).collect();
                    self.sounds.fetch(id, surahs);
                }
                self.sounds.state()
            }
            "/api/orders" if !is_phone => self.wait(after),
            "/api/order" => {
                self.send(body.clone());
                json!({})
            }
            "/api/now" => {
                if !body.is_null() && !is_phone {
                    *self.now.lock().unwrap() = Now { about: body.clone(), at: Some(Instant::now()) };
                }
                let now = self.now.lock().unwrap();
                json!({ "now": now.about, "open": now.at.is_some_and(|at| at.elapsed() < Duration::from_secs(15)) })
            }
            "/api/say" if !is_phone => {
                let was_last = self.now.lock().unwrap().at.is_some_and(|at| at.elapsed() < Duration::from_secs(1200));
                match words::understand(body["text"].as_str()?, self.is_playing(), was_last) {
                    Some((what, shown)) => {
                        self.send(what);
                        json!({ "mine": true, "done": shown })
                    }
                    None => json!({ "mine": false }),
                }
            }
            "/api/phone" if !is_phone => {
                if let Some(is_on) = body["on"].as_bool() {
                    if is_on { self.open_phone() } else { self.close_phone() }
                    let mut settings = self.store.get("settings");
                    if !settings.is_object() {
                        settings = json!({});
                    }
                    settings["phone"] = json!(is_on);
                    let _ = self.store.change(&Map::from_iter([("settings".to_owned(), settings)]));
                }
                self.phone_state()
            }
            _ => return None,
        })
    }
}

/// Hadir turns the recitation into text.
fn hear(sound: &[u8]) -> Option<Value> {
    use std::io::{Read, Write};
    let mut stream = TcpStream::connect_timeout(&(Ipv4Addr::LOCALHOST, HEAR).into(), Duration::from_millis(800)).ok()?;
    stream.set_read_timeout(Some(Duration::from_secs(90))).ok()?;
    write!(stream, "POST /recite HTTP/1.1\r\nHost: 127.0.0.1:{HEAR}\r\nX-Hadir: 1\r\nContent-Length: {}\r\n\r\n", sound.len()).ok()?;
    stream.write_all(sound).ok()?;
    let mut answer = Vec::new();
    stream.read_to_end(&mut answer).ok()?;
    let answer = String::from_utf8_lossy(&answer);
    let (head, body) = answer.split_once("\r\n\r\n")?;
    head.starts_with("HTTP/1.1 200").then(|| serde_json::from_str(body).ok()).flatten()
}

