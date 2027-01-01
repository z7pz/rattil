//! What is remembered: where the person stopped, the khatma, what they know by
//! heart, and the settings. One file, shared by the computer and the phone.
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

use serde_json::{Map, Value};

pub struct Store {
    path: PathBuf,
    all: Mutex<Map<String, Value>>,
}

impl Store {
    pub fn open(folder: &std::path::Path) -> Self {
        let path = folder.join("state.json");
        let read = |path: &PathBuf| fs::read_to_string(path).ok().and_then(|text| serde_json::from_str(&text).ok());
        let all = read(&path).or_else(|| read(&path.with_extension("old"))).unwrap_or_default();
        Self { path, all: Mutex::new(all) }
    }

    pub fn all(&self) -> Value {
        Value::Object(self.all.lock().unwrap().clone())
    }

    pub fn get(&self, name: &str) -> Value {
        self.all.lock().unwrap().get(name).cloned().unwrap_or_default()
    }

    /// Replaces the parts that are named and leaves the others alone.
    pub fn change(&self, parts: &Map<String, Value>) -> std::io::Result<()> {
        let mut all = self.all.lock().unwrap();
        for (name, value) in parts {
            all.insert(name.clone(), value.clone());
        }
        let fresh = self.path.with_extension("new");
        fs::write(&fresh, Value::Object(all.clone()).to_string())?;
        let _ = fs::copy(&self.path, self.path.with_extension("old"));
        fs::rename(&fresh, &self.path)
    }
}
