# رتّل (Rattil)

A Quran program for Windows: one Rust exe that serves a local site on 127.0.0.1:47820 and opens it in an Edge app window. The phone uses port 47821 with a key.

- `data/`: the text (King Fahd Complex, Hafs), word timings and tafsir, packed by `tools/data.py`; tajweed colours and lesson examples by `tools/tajweed.mjs`; word roots and the other books by `tools/books.py`. **Never type, generate or edit a verse by hand.** Change data only by running that script, which compares every ayah with a second source.
- `site/`: what is seen. Plain HTML, CSS and JS, no build step. Arabic in Iraqi dialect, right to left, no blue.
- `site/lessons.js`: the tajweed lessons. Examples are never written there, they come from the mushaf through `tools/tajweed.mjs`. A page takes `show: [rule]` (a list) or `by: [rule, letters]` (sorted by letter); `few` marks a taste that the quiz skips. After changing them run the script again.
- `src/server.rs`: routes. `sounds.rs`: fetching ayahs from everyayah.com. `words.rs`: voice orders that Hadir sends to `/api/say`. `store.rs`: what is remembered (`%LOCALAPPDATA%\Rattil\state.json`).
- Build: `cargo build --release`. Check: `cargo test`. A debug run without installing: set `RATTIL_DATA` to an empty folder (on Linux; on Windows the exe installs itself when opened from elsewhere).
- Update: the running copy replaces itself when `Downloads\nuclear-local-music\Rattil.exe` changes.
- Try a change on Windows without touching the installed copy: `$env:RATTIL_TRIAL=1; cargo run -- --quiet`, then open http://127.0.0.1:47830. Its data is in `%TEMP%\rattil-trial`. Stop it with Ctrl+C or by its own process id, never by name: the installed copy has the same name.
- `tools/tajweed.mjs` needs the packages of `tools/package.json`: `npm install` in a folder outside the repository that holds a copy of that file, then run from there: `node <repo>/tools/tajweed.mjs <repo>/data`. `data/tajweed.gz` must not change (compare its hash before and after).
- The work that is waiting: `TASKS.md`.
