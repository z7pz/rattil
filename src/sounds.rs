//! The recitations: one file for every ayah, from everyayah.com. Each is fetched
//! once and then plays without the internet.
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;

use serde_json::{json, Value};

use crate::quran::{reciter, AYAHS, RECITERS};

fn source() -> String {
    std::env::var("RATTIL_SOUNDS").unwrap_or_else(|_| "https://everyayah.com/data".into())
}

#[derive(Default)]
struct Job {
    reciter: String,
    surahs: Vec<u8>,
    error: String,
    child: Option<Child>,
}

pub struct Sounds {
    folder: PathBuf,
    /// One lock for every file on its way, so it isn't fetched twice.
    fetching: Mutex<HashMap<String, Arc<Mutex<()>>>>,
    job: Mutex<Job>,
    stop: AtomicBool,
    is_busy: AtomicBool,
    counts: Mutex<HashMap<String, HashSet<u32>>>,
}

fn is_sound(path: &Path) -> bool {
    use std::io::Read;
    let mut start = [0u8; 3];
    fs::File::open(path).and_then(|mut file| file.read_exact(&mut start)).is_ok() && (&start == b"ID3" || (start[0] == 0xff && start[1] & 0xe0 == 0xe0))
}

fn curl() -> Command {
    let mut command = Command::new("curl");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // no black window
    }
    command.args(["--silent", "--location", "--fail", "--connect-timeout", "12", "--retry", "2"]);
    command
}

impl Sounds {
    pub fn new(folder: PathBuf) -> Arc<Self> {
        let sounds = Arc::new(Self {
            folder,
            fetching: Mutex::default(),
            job: Mutex::default(),
            stop: AtomicBool::new(false),
            is_busy: AtomicBool::new(false),
            counts: Mutex::default(),
        });
        for one in RECITERS {
            let have: HashSet<u32> = fs::read_dir(sounds.folder.join(one.id))
                .into_iter()
                .flatten()
                .flatten()
                .filter_map(|file| file.file_name().to_str()?.strip_suffix(".mp3")?.parse().ok())
                .collect();
            sounds.counts.lock().unwrap().insert(one.id.into(), have);
        }
        sounds
    }

    fn path(&self, id: &str, number: u32) -> PathBuf {
        self.folder.join(id).join(format!("{number:06}.mp3"))
    }

    fn is_ayah(number: u32) -> bool {
        let (surah, ayah) = (number / 1000, number % 1000);
        (1..=114).contains(&surah) && (1..=u32::from(AYAHS[surah as usize - 1])).contains(&ayah)
    }

    fn keep(&self, id: &str, number: u32, part: &Path) -> bool {
        let is_kept = is_sound(part) && fs::rename(part, self.path(id, number)).is_ok();
        if is_kept {
            self.counts.lock().unwrap().entry(id.into()).or_default().insert(number);
        } else {
            let _ = fs::remove_file(part);
        }
        is_kept
    }

    /// The file of one ayah, fetched first if it isn't here yet.
    pub fn file(&self, id: &str, number: u32) -> Option<PathBuf> {
        let one = reciter(id).filter(|_| Self::is_ayah(number))?;
        let path = self.path(one.id, number);
        if path.exists() {
            return Some(path);
        }
        let key = format!("{id}/{number}");
        let lock = self.fetching.lock().unwrap().entry(key.clone()).or_default().clone();
        let _guard = lock.lock().unwrap_or_else(|broken| broken.into_inner());
        if !path.exists() {
            let _ = fs::create_dir_all(path.parent()?);
            let part = path.with_extension("now");
            let result = curl().arg("--output").arg(&part).arg(format!("{}/{id}/{number:06}.mp3", source())).status();
            if result.is_ok_and(|status| status.success()) {
                self.keep(id, number, &part);
            } else {
                let _ = fs::remove_file(&part);
            }
        }
        self.fetching.lock().unwrap().remove(&key);
        path.exists().then_some(path)
    }

    pub fn fetch(self: &Arc<Self>, id: &str, surahs: Vec<u8>) {
        if reciter(id).is_none() || self.is_busy.swap(true, Ordering::SeqCst) {
            return;
        }
        self.stop.store(false, Ordering::SeqCst);
        *self.job.lock().unwrap() = Job { reciter: id.into(), surahs: surahs.clone(), ..Job::default() };
        let (sounds, id) = (self.clone(), id.to_owned());
        thread::spawn(move || {
            let mut failed = 0;
            for surah in surahs {
                if sounds.stop.load(Ordering::SeqCst) || failed >= 2 {
                    break;
                }
                failed = if sounds.fetch_surah(&id, surah) { 0 } else { failed + 1 };
            }
            if failed > 0 && !sounds.stop.load(Ordering::SeqCst) {
                sounds.job.lock().unwrap().error = "انقطع التنزيل. دوس مرة ثانية ويكمل من نفس المكان.".into();
            }
            sounds.is_busy.store(false, Ordering::SeqCst);
        });
    }

    /// True when the whole surah is here.
    fn fetch_surah(&self, id: &str, surah: u8) -> bool {
        let numbers = (1..=u32::from(AYAHS[surah as usize - 1])).map(|ayah| u32::from(surah) * 1000 + ayah);
        let missing: Vec<u32> = numbers.filter(|number| !self.path(id, *number).exists()).collect();
        if missing.is_empty() {
            return true;
        }
        let folder = self.folder.join(id);
        let _ = fs::create_dir_all(&folder);
        let part = |number: u32| folder.join(format!("{number:06}.part"));
        let list: String = missing
            .iter()
            .map(|number| format!("url = \"{}/{id}/{number:06}.mp3\"\noutput = \"{}\"\n", source(), part(*number).display().to_string().replace('\\', "/")))
            .collect();
        let plan = folder.join("plan.txt");
        if fs::write(&plan, list).is_err() {
            return false;
        }
        let child = curl()
            .args(["--parallel", "--parallel-max", "6", "--write-out", "%{exitcode} %{http_code} %{filename_effective}\\n", "--config"])
            .arg(&plan)
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn();
        let Ok(mut child) = child else { return false };
        let lines = child.stdout.take();
        self.job.lock().unwrap().child = Some(child);
        use std::io::{BufRead, BufReader};
        for line in lines.into_iter().flat_map(|out| BufReader::new(out).lines()).map_while(Result::ok) {
            // Only whole files count.
            let name = line.strip_prefix("0 200 ").and_then(|path| path.rsplit('/').next()?.strip_suffix(".part")?.parse().ok());
            if let Some(number) = name {
                self.keep(id, number, &part(number));
            }
        }
        if let Some(mut child) = self.job.lock().unwrap().child.take() {
            let _ = child.wait();
        }
        let _ = fs::remove_file(&plan);
        for number in &missing {
            let _ = fs::remove_file(part(*number));
        }
        missing.iter().all(|number| self.path(id, *number).exists())
    }

    pub fn stop(&self) {
        self.stop.store(true, Ordering::SeqCst);
        if let Some(child) = self.job.lock().unwrap().child.as_mut() {
            let _ = child.kill();
        }
    }

    pub fn state(&self) -> Value {
        let counts = self.counts.lock().unwrap();
        let job = self.job.lock().unwrap();
        let have: serde_json::Map<String, Value> = counts
            .iter()
            .map(|(id, numbers)| {
                let mut each = vec![0u16; 114];
                numbers.iter().filter(|number| Self::is_ayah(**number)).for_each(|number| each[*number as usize / 1000 - 1] += 1);
                (id.clone(), json!(each))
            })
            .collect();
        json!({ "have": have, "busy": self.is_busy.load(Ordering::SeqCst).then(|| job.reciter.clone()), "surahs": job.surahs, "failed": job.reciter, "error": job.error })
    }
}
