use std::sync::{Condvar, Mutex};
use std::time::{Duration, Instant};

use crate::audio;
use crate::capture::{main_processes, Capture};

const FRAME: Duration = Duration::from_millis(30);
const RESCAN: Duration = Duration::from_secs(2);
const START_FRAMES: u32 = 4;
const HOLD: Duration = Duration::from_millis(900);
/// Stop measuring this long after Nuclear's last question.
const IDLE: Duration = Duration::from_secs(5);
pub const SILENCE_DB: f32 = -90.0;

/// Turns loudness into "someone is talking": a moment of steady sound starts
/// it, so a short blip doesn't, and gaps between words don't end it.
#[derive(Default)]
pub struct Detector {
    loud_frames: u32,
    last_loud: Option<Instant>,
}

impl Detector {
    pub fn update(&mut self, db: f32, threshold: f32, now: Instant) -> bool {
        let threshold = if self.last_loud.is_some() {
            threshold - 5.0
        } else {
            threshold
        };
        if db > threshold {
            self.loud_frames = (self.loud_frames + 1).min(START_FRAMES);
            if self.last_loud.is_some() || self.loud_frames == START_FRAMES {
                self.last_loud = Some(now);
            }
        } else {
            self.loud_frames = self.loud_frames.saturating_sub(1);
            if self.last_loud.is_some_and(|at| now - at > HOLD) {
                self.last_loud = None;
            }
        }
        self.last_loud.is_some()
    }
}

#[derive(Clone, PartialEq)]
pub struct Request {
    pub app: String,
    pub threshold: f32,
}

#[derive(Clone)]
#[allow(dead_code)]
pub struct Status {
    pub talking: bool,
    pub db: f32,
    #[allow(dead_code)]
    /// The app is open.
    pub found: bool,
    /// Why it can't be measured, or empty.
    pub error: String,
}

struct State {
    request: Option<Request>,
    waiting: u32,
    last_asked: Instant,
    status: Status,
    measured: u64,
}

pub struct Monitor {
    state: Mutex<State>,
    asked: Condvar,
    changed: Condvar,
}

const QUIET: Status = Status {
    talking: false,
    db: SILENCE_DB,
    found: false,
    error: String::new(),
};

impl Monitor {
    pub fn new() -> Self {
        Self {
            state: Mutex::new(State {
                request: None,
                waiting: 0,
                last_asked: Instant::now(),
                status: QUIET,
                measured: 0,
            }),
            asked: Condvar::new(),
            changed: Condvar::new(),
        }
    }

    /// Returns as soon as someone starts or stops talking, or after `max`.
    pub fn wait(&self, request: Request, talking: bool, max: Duration) -> Status {
        let deadline = Instant::now() + max;
        let mut state = self.state.lock().unwrap();
        if state.request.as_ref().map(|current| &current.app) != Some(&request.app) {
            state.status = QUIET;
        }
        state.request = Some(request);
        state.waiting += 1;
        state.last_asked = Instant::now();
        let seen = state.measured;
        self.asked.notify_all();
        loop {
            let left = deadline.saturating_duration_since(Instant::now());
            let is_new = state.measured != seen;
            if left.is_zero() || (is_new && state.status.talking != talking) {
                break;
            }
            state = self.changed.wait_timeout(state, left).unwrap().0;
        }
        state.waiting -= 1;
        state.last_asked = Instant::now();
        state.status.clone()
    }

    /// Runs forever on its own thread; asleep whenever nobody is asking.
    pub fn run(&self) {
        audio::init_thread();
        let mut captures: Vec<(u32, Capture)> = Vec::new();
        let mut error = String::new();
        let mut is_open = false;
        let mut scanned: Option<Instant> = None;
        let mut current: Option<Request> = None;
        let mut detector = Detector::default();
        loop {
            let request = {
                let mut state = self.state.lock().unwrap();
                while state.request.is_none()
                    || (state.waiting == 0 && state.last_asked.elapsed() > IDLE)
                {
                    captures.clear();
                    scanned = None;
                    detector = Detector::default();
                    state.status = QUIET;
                    state = self.asked.wait(state).unwrap();
                }
                state.request.clone().unwrap()
            };
            if current.as_ref().map(|current| &current.app) != Some(&request.app) {
                scanned = None;
                detector = Detector::default();
            }
            if scanned.is_none_or(|at| at.elapsed() > RESCAN) {
                let running = main_processes(&request.app);
                captures.retain(|(pid, _)| running.contains(pid));
                is_open = !running.is_empty();
                error.clear();
                for pid in running {
                    if !captures.iter().any(|(open, _)| *open == pid) {
                        match Capture::open(pid) {
                            Ok(capture) => captures.push((pid, capture)),
                            Err(reason) => error = reason.to_string(),
                        }
                    }
                }
                scanned = Some(Instant::now());
            }
            let mut loudness = 0.0f32;
            // A stream that breaks, as when the headset changes, is dropped here
            // and opened again by the next scan.
            captures.retain(|(_, capture)| match capture.loudness() {
                Ok(level) => {
                    loudness = loudness.max(level);
                    true
                }
                Err(_) => false,
            });
            let db = if loudness > 0.0 {
                (20.0 * loudness.log10()).max(SILENCE_DB)
            } else {
                SILENCE_DB
            };
            let talking = detector.update(db, request.threshold, Instant::now());
            {
                let mut state = self.state.lock().unwrap();
                if state.request.as_ref().map(|asked| &asked.app) == Some(&request.app) {
                    let was_talking = state.status.talking;
                    state.status = Status {
                        talking,
                        db,
                        found: is_open,
                        error: error.clone(),
                    };
                    state.measured += 1;
                    if talking != was_talking || state.measured == 1 {
                        self.changed.notify_all();
                    }
                }
            }
            current = Some(request);
            std::thread::sleep(FRAME);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn feed(levels: &[(f32, u32)]) -> Vec<bool> {
        let mut detector = Detector::default();
        let mut now = Instant::now();
        let mut out = Vec::new();
        for &(db, frames) in levels {
            let mut last = false;
            for _ in 0..frames {
                now += FRAME;
                last = detector.update(db, -45.0, now);
            }
            out.push(last);
        }
        out
    }

    #[test]
    fn short_blips_are_ignored() {
        assert_eq!(
            feed(&[(-20.0, 2), (-90.0, 5), (-20.0, 3)]),
            [false, false, false]
        );
    }

    #[test]
    fn talking_survives_gaps_and_then_ends() {
        assert_eq!(
            feed(&[(-20.0, 5), (-90.0, 20), (-20.0, 1), (-90.0, 28), (-90.0, 8)]),
            [true, true, true, true, false]
        );
    }
}
