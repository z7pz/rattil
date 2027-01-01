// رتّل. The text comes from the King Fahd Complex as it is; this only places it.
import { LESSONS, LISTS, RULES as RULINGS } from "/lessons.js";
const $ = (at, from = document) => from.querySelector(at);
const main = $("#main"), stage = $("#stage"), bar = $("#bar"), sheet = $("#sheet"), wordPage = $("#word");
const esc = (text) => String(text).replace(/[&<>"]/g, (one) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[one]);
const ar = (number) => Number(number).toLocaleString("ar-EG", { useGrouping: false });
const plural = (count, one, two, few, many) => count === 1 ? one : count === 2 ? two : `${ar(count)} ${count % 100 >= 3 && count % 100 <= 10 ? few : many}`;
const ICON = {
  today: '<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v13"/>',
  surahs: '<path d="M5 6h14M5 12h14M5 18h9"/>', learn: '<path d="M12 4v10M8 8v3a4 4 0 0 0 8 0V8M12 15v4M8 20h8"/>',
  tajweed: '<path d="M4 19V7l8-3 8 3v12M8 19v-7M12 19v-9M16 19v-7M3 19h18"/>',
  voices: '<path d="M4 14v-3a8 8 0 0 1 16 0v3M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z"/>',
  settings: '<path d="M5 7h8M17 7h2M5 17h2M11 17h8"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  next: '<path d="M7 6l-1 12M18 6l-8 6 8 6z"/>', back: '<path d="M17 6l1 12M6 6l8 6-8 6z"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', sound: '<path d="M4 10v4h4l5 4V6l-5 4zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>', mute: '<path d="M4 10v4h4l5 4V6l-5 4zM17 10l4 4M21 10l-4 4"/>',
  repeat: '<path d="M6 7h11l-3-3M18 17H7l3 3M18 7v5M6 17v-5"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`;
const PLAY = '<svg class="solid" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>';
const PAUSE = '<svg class="solid" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
const SIZES = { "Abdul_Basit_Mujawwad_128kbps": "٣٫٢ كيكا", "Abdul_Basit_Murattal_64kbps": "٠٫٩ كيكا", "Abdurrahmaan_As-Sudais_192kbps": "١٫٨ كيكا", "Abu_Bakr_Ash-Shaatree_128kbps": "١٫٤ كيكا", "Alafasy_128kbps": "١٫٦ كيكا", "Hani_Rifai_192kbps": "٢٫١ كيكا", "Husary_64kbps": "١٫١ كيكا", "Husary_Muallim_128kbps": "٢٫٣ كيكا", "Minshawy_Mujawwad_192kbps": "٤٫٧ كيكا", "Minshawy_Murattal_128kbps": "١٫٦ كيكا", "Mohammad_al_Tablaway_128kbps": "١٫٦ كيكا", "Saood_ash-Shuraym_128kbps": "١٫٠ كيكا" };

async function api(path, body, raw) {
  const answer = await fetch(path, { method: body === undefined ? "GET" : "POST", headers: { "X-Rattil": "1" }, body: raw ? body : body === undefined ? undefined : JSON.stringify(body) });
  if (!answer.ok) throw new Error(answer.status);
  return answer.json();
}
let toastTimer;
function toast(text) {
  const at = $("#toast");
  at.textContent = text; at.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => at.hidden = true, 3200);
}

// ---------------------------------------------------------------- the text
const [start, Q, COLOURS] = await Promise.all([api("/api/start"), ...["quran", "tajweed"].map((name) => fetch(`/data/${name}`).then((answer) => answer.json()))]);
const IS_PHONE = start.phone, RECITERS = start.reciters, TOTAL = 6236, PAGES = 604;
const TEXT = Q.text.map((text) => text.split(" ")), PLAIN = Q.plain.map((text) => text.split(" "));
const surahAt = (i) => { let at = 113; while (Q.surahs[at].first > i) at--; return Q.surahs[at]; };
const ayahIn = (i) => i - surahAt(i).first + 1;
const before = (list, value) => { let low = 0, high = list.length - 1; while (low < high) { const mid = (low + high + 1) >> 1; if (list[mid] <= value) low = mid; else high = mid - 1; } return low; };
const pageOf = (i) => before(Q.pages, Q.starts[i]); // from 0
const ayahAtWord = (word) => before(Q.starts, word);
const fileOf = (i) => surahAt(i).n * 1000 + ayahIn(i);
const title = (surah) => surah.name.replace(/[\u064b-\u0652]/g, "");
/** The colours of the Dar al-Maarifa mushaf, a little lighter for a dark page. */
const RULES = ["مد لازم، ٦ حركات", "مد واجب، ٤ أو ٥ حركات", "مد جائز، ٢ أو ٤ أو ٦ حركات", "مد طبيعي، حركتان", "إدغام أو حرف ما ينلفظ", "غنة وإخفاء، حركتان", "تفخيم الراء", "قلقلة"];
const STOPS = /[\u06d6-\u06dc]/, MARKS = /[\u064b-\u065f\u06e1\u08f0-\u08f2\u06e2\u06ed]/;
// Safari takes a word apart where the colour changes, unless it is told not to.
const IS_SAFARI = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent);
const LETTER = /[\u0620-\u064a\u066e-\u06d3]/, LAST = /[\u0621-\u0625\u0627\u0629\u062f-\u0632\u0648\u0671]/;
/** One word as it is shown: only its colours, and the signs the person wants. The letters stay. */
function word(i, at) {
  const text = TEXT[i][at], { tajweed, marks, stops } = S.settings;
  let from = 0; for (let one = 0; one < at; one++) from += TEXT[i][one].length + 1;
  const kinds = new Array(text.length).fill(-1), row = tajweed ? COLOURS[i] : [];
  for (let one = 0; one < row.length; one += 3) for (let spot = Math.max(row[one], from); spot < Math.min(row[one] + row[one + 1], from + text.length); spot++) kinds[spot - from] = row[one + 2];
  const parts = [];
  [...text].forEach((letter, spot) => {
    if (!stops && STOPS.test(letter) || !marks && MARKS.test(letter)) return;
    const last = parts.at(-1); if (last?.kind === kinds[spot]) last.text += letter; else parts.push({ kind: kinds[spot], text: letter });
  });
  if (IS_SAFARI) for (let one = 1; one < parts.length; one++) {
    const end = [...parts[one - 1].text].filter((letter) => LETTER.test(letter)).at(-1), next = parts[one].text[0];
    if (end && !LAST.test(end) && LETTER.test(next) && next !== "\u0621") { parts[one - 1].text += "\u200d"; parts[one].text = `\u200d${parts[one].text}`; }
  }
  return parts.map((part) => part.kind < 0 ? part.text : `<i class="t${part.kind}">${part.text}</i>`).join("");
}
const verse = (i) => TEXT[i].map((_, at) => word(i, at)).join(" ");
const END = (i) => `<span class="mark">\u06dd${ar(ayahIn(i))}</span>`;

// ---------------------------------------------------------------- what is remembered
const S = { place: 0, volume: 1, settings: {}, khatma: null, lessons: {}, book: "gharib", log: {}, learn: {}, ...start.state };
S.settings = { reciter: RECITERS[0].id, mode: "aya", repeat: 1, calls: true, tajweed: true, marks: true, stops: true, ...S.settings };
const waiting = new Set(); let saveTimer;
function save(...names) {
  names.forEach((name) => waiting.add(name));
  clearTimeout(saveTimer); saveTimer = setTimeout(flush, 700);
}
function flush() {
  if (!waiting.size) return;
  const parts = Object.fromEntries([...waiting].map((name) => [name, S[name]])); waiting.clear();
  return api("/api/state", parts).catch(() => Object.keys(parts).forEach((name) => waiting.add(name)));
}
addEventListener("pagehide", () => {
  if (waiting.size) fetch("/api/state", { method: "POST", keepalive: true, headers: { "X-Rattil": "1" }, body: JSON.stringify(Object.fromEntries([...waiting].map((name) => [name, S[name]]))) });
});
const day = (shift = 0) => { const at = new Date(); at.setDate(at.getDate() + shift); return [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((part) => String(part).padStart(2, "0")).join("-"); };
const today = () => S.log[day()] ??= { s: 0, p: 0 };
const reciter = () => RECITERS.find((one) => one.id === S.settings.reciter) ?? RECITERS[0];

// ---------------------------------------------------------------- khatma
const isRead = (page) => S.khatma?.read[page] === "1";
const readCount = () => S.khatma ? S.khatma.read.split("1").length - 1 : 0;
function startKhatma(days) {
  S.khatma = { started: day(), days, read: "0".repeat(PAGES), finished: S.khatma?.finished ?? 0 };
  save("khatma"); draw();
}
/** Today's pages: fixed in the morning, so reading ahead doesn't move them. */
function wird() {
  const K = S.khatma;
  if (!K) return null;
  if (K.today?.day !== day()) {
    const passed = Math.round((new Date(day()) - new Date(K.started)) / 864e5);
    const open = [...K.read].flatMap((one, page) => one === "1" ? [] : [page]);
    const left = Math.max(1, K.days - passed);
    K.today = { day: day(), pages: open.slice(0, Math.ceil(open.length / left)) }; save("khatma");
  }
  const pages = K.today.pages, done = pages.filter(isRead).length;
  return { pages, done, next: pages.find((page) => !isRead(page)) };
}
function markPage(page, value = "1") {
  if (!S.khatma || isRead(page) === (value === "1")) return;
  S.khatma.read = S.khatma.read.slice(0, page) + value + S.khatma.read.slice(page + 1);
  if (value === "1") { today().p++; save("log"); }
  if (readCount() === PAGES) { S.khatma.finished++; toast("مبارك الختمة! تقبل الله منك."); }
  save("khatma");
}
/** A page counts once it was heard from its start to its end. */
let heardFrom = null;
function heard(i) {
  const page = pageOf(i);
  if (heardFrom?.page !== page) heardFrom = { page, from: i, to: i };
  else if (i === heardFrom.to || i === heardFrom.to + 1) heardFrom.to = i;
  else heardFrom = { page, from: i, to: i };
  // The last ayah may end on the page after this one.
  const first = ayahAtWord(Q.pages[page]), last = ayahAtWord((Q.pages[page + 1] ?? Q.starts[TOTAL]) - 1);
  const firstWhole = Q.starts[first] < Q.pages[page] ? first + 1 : first;
  if (heardFrom.from <= firstWhole && heardFrom.to >= last) markPage(page);
}

// ---------------------------------------------------------------- sound
const audio = new Audio();
audio.preload = "auto";
// An iPhone only lets its own buttons change the loudness.
const CAN_SET = (() => { const probe = new Audio(); probe.volume = 0.5; return probe.volume === 0.5; })();
let volume = IS_PHONE ? 1 : S.volume, beforeMute = 0.7;
/** From 0 to 1. Ears hear steps, not amounts, so the middle is squared. */
function setVolume(to, { isSaid = false } = {}) {
  to = Math.round(Math.min(1, Math.max(0, to)) * 100) / 100;
  if (isThere) { if (remote) remote.volume = to; send({ do: "volume", to }); }
  else { volume = to; audio.volume = to * to; if (!IS_PHONE) { S.volume = to; save("volume"); } tell(); }
  if (to > 0) beforeMute = to;
  paintVolume(); if (isSaid) toast(to ? `الصوت ${ar(Math.round(to * 100))}` : "انكتم الصوت");
}
const volumeNow = () => isThere ? remote?.volume ?? 1 : volume;
const LOUD = () => CAN_SET || isThere ? `<div class="loud"><button class="round" data-do="mute"></button><input type="range" min="0" max="100" aria-label="الصوت"></div>` : "";
function paintVolume() {
  const now = volumeNow(), percent = Math.round(now * 100);
  document.querySelectorAll(".loud").forEach((one) => {
    const button = $("button", one), slider = $("input", one);
    button.innerHTML = icon(now ? "sound" : "mute"); button.setAttribute("aria-label", now ? "اكتم الصوت" : "رجع الصوت");
    if (Number(slider.value) !== percent) slider.value = percent;
    slider.style.setProperty("--at", `${percent}%`);
  });
}
const P = { i: S.place, playing: false, intro: false, times: null, timesOf: "", until: null, turn: 0, held: false, load: 0 };
const ready = new Map(); // the next ayahs, already here
const soundKey = (number) => `/sound/${S.settings.reciter}/${number}`;
function getSound(number) {
  const key = soundKey(number);
  if (!ready.has(key)) {
    const coming = fetch(key).then((answer) => { if (!answer.ok) throw new Error("sound"); return answer.blob(); }).then((blob) => URL.createObjectURL(blob));
    ready.set(key, coming);
    coming.catch(() => ready.delete(key));
    if (ready.size > 14) { const [old, link] = ready.entries().next().value; ready.delete(old); link.then((link) => setTimeout(() => URL.revokeObjectURL(link), 60000), () => {}); }
  }
  return ready.get(key);
}
async function loadTimes() {
  const one = reciter();
  if (P.timesOf === one.id) return;
  P.timesOf = one.id; P.times = null;
  if (one.timed) { const times = await fetch(`/data/time/${one.id}`).then((answer) => answer.json()).catch(() => null); if (P.timesOf === one.id) P.times = times; }
}
const needsIntro = (i) => { const surah = surahAt(i); return surah.first === i && surah.n !== 1 && surah.n !== 9; };

/** On the phone "there" means the computer plays it. */
let isThere = false;
function play(i, { intro = true, until = null } = {}) {
  if (isThere) return send({ do: "play", surah: surahAt(i).n, ayah: ayahIn(i), reciter: S.settings.reciter });
  P.i = i; P.until = until; P.turn = 0; P.playing = true; P.held = false; S.place = i; save("place");
  P.intro = intro && needsIntro(i);
  begin(); drawBar(); drawStage();
}
async function begin() {
  const load = ++P.load, number = P.intro ? 1001 : fileOf(P.i);
  loadTimes();
  try {
    const link = await getSound(number);
    if (load !== P.load) return;
    audio.src = link;
    if (P.playing) await audio.play();
  } catch (error) {
    if (load !== P.load || error.name === "AbortError") return;
    P.playing = false; drawBar(); paintPlay();
    toast(error.name === "NotAllowedError" ? "دوس تشغيل مرة ثانية" : "هاي الآية مو نازلة وما أكو نت");
    return;
  }
  for (let ahead = P.intro ? 0 : 1; ahead <= 3; ahead++) if (P.i + ahead < TOTAL) getSound(fileOf(P.i + ahead)).catch(() => {});
  tellSystem();
}
function pause() { if (isThere) return send({ do: "pause" }); P.playing = false; P.held = false; audio.pause(); drawBar(); paintPlay(); flush(); }
function resume() {
  if (isThere) return send({ do: "resume" });
  if (!audio.src || audio.error) return play(P.i);
  P.playing = true; P.held = false; audio.play().catch(() => play(P.i)); drawBar(); paintPlay();
}
const toggle = () => (isThere ? remote?.playing : P.playing) ? pause() : resume();
function step(by) {
  if (isThere) return send({ do: "step", by });
  const to = P.i + by;
  if (to >= 0 && to < TOTAL) { const was = P.playing; play(to, { intro: by > 0 }); if (!was) pause(); }
}
audio.addEventListener("ended", () => {
  if (!P.playing) return;
  if (P.intro) { P.intro = false; begin(); return drawStage(); }
  const repeat = P.until ? 1 : S.settings.repeat;
  if (++P.turn < repeat || repeat === 0) { audio.currentTime = 0; audio.play(); return paintWords(true); }
  P.turn = 0; heard(P.i);
  if (P.until) { const next = P.until(); if (next == null) return pause(); P.i = next; return begin(); }
  if (sleepAt === "surah" && surahAt(P.i + 1)?.first === P.i + 1) { sleepAt = null; return pause(); }
  if (P.i + 1 >= TOTAL) { P.playing = false; return drawBar(); }
  play(P.i + 1);
});
let sleepAt = null;
let lastTick = Date.now(), lastSaved = 0;
setInterval(() => {
  const now = Date.now(), gone = Math.min(5, (now - lastTick) / 1000); lastTick = now;
  if (P.playing && !audio.paused) { today().s += gone; if (now - lastSaved > 20000) { lastSaved = now; save("log", "place"); } }
  if (typeof sleepAt === "number" && now > sleepAt) { sleepAt = null; pause(); }
}, 1000);
function tellSystem() {
  if (!("mediaSession" in navigator)) return;
  const surah = surahAt(P.i);
  navigator.mediaSession.metadata = new MediaMetadata({ title: `سورة ${title(surah)} · ${ar(ayahIn(P.i))}`, artist: reciter().name, album: "رتّل", artwork: [{ src: "/icon.png", sizes: "512x512", type: "image/png" }] });
  for (const [name, act] of [["play", resume], ["pause", pause], ["nexttrack", () => step(1)], ["previoustrack", () => step(-1)]]) navigator.mediaSession.setActionHandler(name, act);
}
function choose(id) {
  if (id === S.settings.reciter) return;
  S.settings.reciter = id; save("settings");
  const was = P.playing; audio.removeAttribute("src"); loadTimes();
  if (isThere) send({ do: "reciter", reciter: id }); else if (was) play(P.i, { intro: false });
  drawBar(); drawStage();
}

// ---------------------------------------------------------------- the living mushaf
const HUES = [338, 18, 148, 36, 8, 96, 322, 128]; // never blue
let words = [], painted = -1, isMeaning = false, TAFSIR = null;
function openStage() { stage.hidden = false; drawStage(); wake(); }
function closeStage() { stage.hidden = true; if (document.fullscreenElement) document.exitFullscreen(); draw(); }
function drawStage() {
  if (stage.hidden) return;
  const i = P.i, surah = surahAt(i), page = pageOf(i), mode = S.settings.mode;
  stage.style.setProperty("--h", HUES[surah.n % HUES.length]);
  if (!$(".glow", stage)) {
    stage.innerHTML = `<div class="glow" aria-hidden="true"><i></i><i></i><i></i></div>
      <header><button class="round" data-do="close" aria-label="رجوع">${icon("close")}</button><div class="title"></div>
      <div class="row"><button class="pill" data-do="mode"></button><button class="pill" data-do="tajweed">التجويد</button><button class="pill" data-do="meaning">التفسير</button><a class="pill" id="site" target="_blank" rel="noreferrer" dir="ltr">quran.com</a><button class="round" data-do="full" aria-label="ملء الشاشة">${icon("full")}</button></div></header>
      <div class="body" style="display:contents"></div>
      <div class="under"><div class="row"><button class="pill" data-do="voice"></button><div class="place"></div></div><div class="keys">${KEYS}</div><div class="row"><button class="pill" data-do="repeat"></button><button class="pill" data-do="sleep"></button></div></div>`;
  }
  $(".title", stage).innerHTML = `<b>سورة ${title(surah)}</b><small>آية ${ar(ayahIn(i))} من ${ar(surah.ayahs)} · صفحة ${ar(page + 1)} · جزء ${ar(before(Q.juz, Q.starts[i]) + 1)}</small>`;
  $("[data-do=mode]", stage).textContent = mode === "aya" ? "عرض الصفحة" : "آية آية";
  $("[data-do=meaning]", stage).hidden = mode !== "aya"; $("[data-do=meaning]", stage).setAttribute("aria-pressed", isMeaning);
  $("[data-do=tajweed]", stage).setAttribute("aria-pressed", S.settings.tajweed);
  stage.classList.toggle("coloured", S.settings.tajweed);
  $("[data-do=voice]", stage).textContent = `${reciter().name}${reciter().style === "مرتل" ? "" : ` (${reciter().style})`}`;
  $("[data-do=repeat]", stage).textContent = S.settings.repeat === 1 ? "بدون تكرار" : S.settings.repeat === 0 ? "يكرر الآية دائماً" : `الآية ${plural(S.settings.repeat, "", "مرتين", "مرات", "مرة")}`;
  $("[data-do=sleep]", stage).textContent = sleepAt == null ? "مؤقت النوم" : sleepAt === "surah" ? "يوكف بنهاية السورة" : `يوكف بعد ${ar(Math.ceil((sleepAt - Date.now()) / 60000))} د`;
  if (!$(".loud", stage)) $(".place", stage).innerHTML = LOUD();
  $("#site", stage).href = `https://quran.com/${surah.n}/${ayahIn(i)}`;
  painted = -1;
  if (mode === "aya") drawAya(i, surah); else drawLeaf(page);
  paintPlay(); paintVolume(); paintWords(true);
}
const spans = (i, extra = "") => TEXT[i].map((_, at) => `<span class="w${extra}" data-w="${at}">${word(i, at)}</span>`).join(" ");
function drawAya(i, surah) {
  const body = $(".body", stage), isTimed = reciter().timed && !isThere;
  const text = P.intro ? verse(0) : `${spans(i)} ${END(i)}`;
  const near = (at) => at >= surah.first && at < surah.first + surah.ayahs ? `${verse(at)} ${END(at)}` : "&nbsp;";
  body.innerHTML = `<div class="aya"><p class="before" aria-hidden="true">${P.intro ? "&nbsp;" : near(i - 1)}</p><div class="scroll"><p class="text ${isTimed && !P.intro ? "timed" : ""}">${text}</p></div>
    ${isMeaning && !P.intro ? '<p class="meaning">…</p>' : `<p class="after" aria-hidden="true">${P.intro ? near(i) : near(i + 1)}</p>`}</div>`;
  const line = $(".text", body), box = $(".scroll", body);
  let size = Math.min(innerWidth * 0.062, innerHeight * 0.1, 88);
  const least = innerWidth < 700 ? 25 : 34, room = innerHeight * (isMeaning ? 0.38 : 0.56);
  do line.style.fontSize = `${size}px`; while (line.scrollHeight > room && (size *= 0.94) > least);
  box.style.maxHeight = `${room + 40}px`;
  words = P.intro ? [] : [...line.querySelectorAll(".w")];
  if (isMeaning && !P.intro) showMeaning(i);
}
async function showMeaning(i) {
  TAFSIR ??= await fetch("/data/tafsir").then((answer) => answer.json());
  const at = $(".meaning", stage); if (at && i === P.i) at.textContent = TAFSIR[i];
}
function drawLeaf(page) {
  const body = $(".body", stage), from = Q.pages[page], to = Q.pages[page + 1] ?? Q.starts[TOTAL];
  if (Number(body.dataset.page) !== page || !$(".leaf", body)) {
    const first = before(Q.lines, from); let html = "";
    for (let at = first; at < Q.lines.length && Q.lines[at] < to; at++) {
      const start = Math.max(Q.lines[at], from), end = Math.min(Q.lines[at + 1] ?? to, to);
      const opening = Q.surahs.find((surah) => Q.starts[surah.first] === start);
      if (opening) html += `<div class="line head">سورة ${title(opening)}</div>${opening.n !== 1 && opening.n !== 9 ? `<div class="line mid">${TEXT[0].map((_, at) => `<span>${word(0, at)}</span>`).join(" ")}</div>` : ""}`;
      const parts = [];
      for (let spot = start; spot < end; spot++) {
        const i = ayahAtWord(spot), at = spot - Q.starts[i];
        parts.push(`<span class="w" data-i="${i}" data-w="${at}">${word(i, at)}${spot + 1 === Q.starts[i + 1] ? `\u00a0${END(i)}` : ""}</span>`);
      }
      html += `<div class="line ${page < 2 ? "mid" : ""}">${parts.join(" ")}</div>`;
    }
    body.innerHTML = `<div class="leaf"><div class="paper">${html}</div></div>`; body.dataset.page = page;
    const paper = $(".paper", body), lines = [...paper.children].filter((line) => !line.classList.contains("head"));
    paper.style.setProperty("--wide", "max-content"); paper.style.fontSize = "40px";
    const wide = lines.map((line) => [...line.children].reduce((sum, word) => sum + word.getBoundingClientRect().width, 0) + line.children.length * 8);
    const widest = Math.max(...wide);
    lines.forEach((line, at) => { if (wide[at] < widest * 0.8) line.classList.add("mid"); }); // the short line that ends a surah
    const size = Math.min(40 * Math.min(innerWidth - 36, 900) / widest, (innerHeight - 190) / (paper.children.length * 1.98));
    paper.style.fontSize = `${Math.max(size, 15)}px`; paper.style.setProperty("--wide", `${Math.ceil(widest * Math.max(size, 15) / 40)}px`);
  }
  const all = [...body.querySelectorAll(".w")];
  all.forEach((word) => word.classList.toggle("on", Number(word.dataset.i) === P.i));
  words = []; all.forEach((word) => { if (Number(word.dataset.i) === P.i) words[word.dataset.w] = word; });
}
/** Lights the word that is being said. */
function paintWords(isFresh) {
  if (stage.hidden || P.intro) return;
  const row = P.times?.[P.i]; let now = -1;
  if (isFresh) { painted = -1; words.forEach((word) => word.classList.remove("now", "said")); }
  if (!row?.length || isThere) { if (isFresh) words.forEach((word) => word.classList.add("said")); return; }
  const ms = audio.src ? audio.currentTime * 1000 + 60 : 0;
  for (let at = 0; at + 1 < row.length - 1 + 1 && row[at + 1] !== undefined && at < row.length - 1; at += 2) { if (row[at + 1] <= ms) now = row[at]; else break; }
  if (now === painted) return;
  painted = now;
  words.forEach((word, at) => { word.classList.toggle("now", at === now); word.classList.toggle("said", at < now); });
  const box = $(".scroll", stage), word = words[now];
  if (box && word && box.scrollHeight > box.clientHeight + 4) box.scrollTo({ top: word.offsetTop - box.offsetTop - box.clientHeight * 0.38, behavior: "smooth" });
}
(function frame() { if (P.playing) paintWords(); requestAnimationFrame(frame); })();
let stillTimer;
function wake() { stage.classList.remove("still"); clearTimeout(stillTimer); stillTimer = setTimeout(() => P.playing && !stage.hidden && !stage.contains(document.activeElement?.closest("select")) && stage.classList.add("still"), 3200); }
["pointermove", "pointerdown", "keydown"].forEach((name) => addEventListener(name, wake));
addEventListener("resize", () => { const body = $(".body", stage); if (body) body.dataset.page = ""; drawStage(); });
document.fonts.ready.then(() => { const body = $(".body", stage); if (body) body.dataset.page = ""; drawStage(); });

// ---------------------------------------------------------------- the bar
const KEYS = `<button data-do="back" aria-label="الآية السابقة">${icon("back")}</button><button class="play" data-do="toggle" aria-label="تشغيل">${PLAY}</button><button data-do="next" aria-label="الآية التالية">${icon("next")}</button>`;
let remote = null;
function paintPlay() {
  const is = isThere ? remote?.playing : P.playing;
  document.querySelectorAll("[data-do=toggle]").forEach((one) => { one.innerHTML = is ? PAUSE : PLAY; one.setAttribute("aria-label", is ? "إيقاف" : "تشغيل"); });
}
function drawBar() {
  const i = isThere && remote ? remote.i : P.i, surah = surahAt(i);
  bar.hidden = false;
  bar.innerHTML = `<button class="what" data-do="stage"><b>سورة ${title(surah)} · ${ar(ayahIn(i))}</b><small>${isThere ? "يشتغل على الحاسبة" : reciter().name}</small></button><div class="keys">${KEYS}</div>
    <div class="row end">${LOUD()}${IS_PHONE ? "" : `<button class="pill" data-do="stage">المصحف الحي</button>`}</div>`;
  paintPlay(); paintVolume(); tell();
}

// ---------------------------------------------------------------- pages
const VIEWS = { today: "اليوم", surahs: "السور", learn: "الحفظ", tajweed: "التجويد", voices: "القراء", settings: "الإعدادات" };
let view = "today";
function go(to) { view = to; draw(); main.scrollTop = 0; }
function draw() {
  document.body.dataset.view = view;
  $("#nav").innerHTML = `<h1>رتّل</h1>${Object.entries(VIEWS).map(([id, name]) => `<button data-go="${id}" ${id === view ? "aria-current=page" : ""}>${icon(id)}${name}</button>`).join("")}`;
  ({ today: drawToday, surahs: drawSurahs, learn: drawLearn, tajweed: drawLessons, voices: drawVoices, settings: drawSettings })[view]();
}
const minutes = (seconds) => seconds < 60 && seconds > 0 ? "أقل من دقيقة" : plural(Math.round(seconds / 60), "دقيقة", "دقيقتين", "دقايق", "دقيقة");
function drawToday() {
  const i = S.place, surah = surahAt(i), W = wird(), here = pageOf(i), K = S.khatma, is = new Date().getDay() === 5;
  const due = new Set(W?.pages.filter((page) => !isRead(page)));
  const map = Array.from({ length: 30 }, (_, juz) => {
    const from = before(Q.pages, Q.juz[juz]), to = juz === 29 ? PAGES : before(Q.pages, Q.juz[juz + 1]);
    return `<div class="juz"><span>${ar(juz + 1)}</span>${Array.from({ length: to - from }, (_, at) => { const page = from + at; return `<button data-page="${page}" class="${page === here ? "here " : ""}${isRead(page) ? "read" : due.has(page) ? "due" : ""}" title="صفحة ${ar(page + 1)} · ${title(surahAt(ayahAtWord(Q.pages[page])))}" aria-label="صفحة ${ar(page + 1)}"></button>`; }).join("")}</div>`;
  }).join("");
  let streak = 0; while ((S.log[day(-streak - 1)]?.s ?? 0) > 30 || (S.log[day(-streak - 1)]?.p ?? 0) > 0) streak++;
  if (today().s > 30 || today().p) streak++;
  main.innerHTML = `${is ? `<div class="friday"><p><b>اليوم جمعة.</b> سورة الكهف، ${minutes(1500)} تقريباً.</p><button class="pill main" data-surah="18">شغل الكهف</button></div>` : ""}
    <section class="go"><p class="sub">${i ? "وكفت هنا" : "ابدي من هنا"} · سورة ${title(surah)}، آية ${ar(ayahIn(i))}</p>
      <p class="verse">${verse(i)} ${END(i)}</p>
      <div class="row"><button class="pill main" data-do="continue">${PLAY} ${i ? "كمل" : "شغل"}</button>
      ${W ? W.next == null ? '<span class="sub">خلص ورد اليوم، تقبل الله</span>' : `<button class="pill" data-do="wird">ورد اليوم: باقي ${plural(W.pages.length - W.done, "صفحة", "صفحتين", "صفحات", "صفحة")}</button>` : '<button class="pill" data-do="khatma">ابدي ختمة</button>'}</div></section>
    <section class="facts"><div><b class="num">${today().s ? minutes(today().s) : "بعد ما بديت"}</b><span class="sub">سمعت اليوم</span></div>
      <div><b class="num">${streak ? plural(streak, "يوم", "يومين", "أيام", "يوم") : "أول يوم"}</b><span class="sub">${streak ? "ورا بعض" : "يبدي من تسمع"}</span></div>
      ${K ? `<div><b class="num">${ar(readCount())} من ${ar(PAGES)}</b><span class="sub">صفحات الختمة</span></div><div><b class="num">${finish(K)}</b><span class="sub">تاريخ الختم</span></div>` : ""}
      ${K?.finished ? `<div><b class="num">${ar(K.finished)}</b><span class="sub">ختمات كاملة</span></div>` : ""}</section>
    <section><div class="row" style="justify-content:space-between"><h3>المصحف كله: كل مربع صفحة، وكل عمود جزء</h3>${K ? '<button class="pill" data-do="khatma">بدل الختمة</button>' : ""}</div><div class="map">${map}</div>
      <p class="key"><span style="--c:var(--ink)">مكانك</span><span style="--c:var(--gold)">خلصتها</span>${W ? '<span style="--c:transparent;--s:inset 0 0 0 2px var(--red)">ورد اليوم</span>' : ""}</p></section>`;
}
function finish(K) { const at = new Date(K.started); at.setDate(at.getDate() + K.days - 1); return `${ar(at.getDate())}/${ar(at.getMonth() + 1)}`; }

const fold = (text) => text.replace(/[\u064b-\u0652\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/[ىئ]/g, "ي").replace(/ؤ/g, "و").trim();
let sounds = { have: {}, busy: null, surahs: [] }, asked = "";
function drawSurahs() {
  main.innerHTML = `<h2>السور</h2><div class="find"><input class="field" type="search" placeholder="اسم السورة، رقمها، أو كلمة من آية" aria-label="بحث" value="${esc(asked)}"></div><div class="surahs"></div>`;
  listSurahs();
}
function listSurahs() {
  const at = $(".surahs"); if (!at) return;
  const query = fold(asked), have = sounds.have[S.settings.reciter] ?? [], longest = Math.sqrt(6116);
  const found = Q.surahs.filter((surah) => !query || fold(surah.name).includes(query) || String(surah.n) === query || ar(surah.n) === query);
  let html = found.map((surah) => {
    const length = Q.starts[surah.first + surah.ayahs] - Q.starts[surah.first];
    return `<button data-surah="${surah.n}" class="${have[surah.n - 1] === surah.ayahs ? "kept" : ""} ${surahAt(S.place).n === surah.n ? "here" : ""}"><span class="n num">${ar(surah.n)}</span><b>${title(surah)}</b><small>${plural(surah.ayahs, "آية", "آيتين", "آيات", "آية")}</small><i style="--w:${Math.sqrt(length) / longest * 100}%"></i></button>`;
  }).join("");
  if (query.length >= 3 && found.length < 4) {
    const hits = []; for (let i = 0; i < TOTAL && hits.length < 30; i++) if (fold(Q.plain[i].replaceAll(" -", "")).includes(query)) hits.push(i);
    html += hits.map((i) => `<button data-aya="${i}" style="grid-column:1/-1"><span class="n">${ar(ayahIn(i))}</span><b style="font:400 24px/1.9 Hafs">${TEXT[i].join(" ")}</b><small>${title(surahAt(i))}</small></button>`).join("");
  }
  at.innerHTML = html || '<p class="sub">ما لكيت شي بهذا الاسم.</p>';
}

// ---------------------------------------------------------------- learning by heart
const L = { surah: 112, at: null, veil: 0, listen: 3, result: null, rec: null, busy: false, note: "", list: null };
const GAPS = [1, 3, 7, 14, 30, 60];
const dueList = () => Object.entries(S.learn).filter(([, about]) => about.due <= day()).map(([i]) => Number(i)).sort((a, b) => a - b);
const LETTERS = { ا: "الف", ل: "لام", م: "ميم", ر: "را", ص: "صاد", ك: "كاف", ه: "ها", ي: "يا", ع: "عين", ط: "طا", س: "سين", ح: "حا", ق: "قاف", ن: "نون" };
function drawLearn() {
  const due = dueList(), known = Object.keys(S.learn).length;
  if (L.list === null) {
    main.innerHTML = `<h2>الحفظ</h2><p class="sub">تسمع الآية، تنخفي الكلمات، وبعدها تقراها وحاضر يسمعك.</p><div class="learn">
      <div class="facts"><div><b class="num">${ar(known)}</b><span class="sub">آيات حافظها</span></div><div><b class="num">${ar(due.length)}</b><span class="sub">مراجعة اليوم</span></div></div>
      ${due.length ? '<div><button class="pill main" data-do="review">راجع اليوم</button></div>' : ""}
      <div class="row"><select class="field" id="what" aria-label="السورة">${Q.surahs.map((surah) => `<option value="${surah.n}" ${surah.n === L.surah ? "selected" : ""}>${ar(surah.n)}. ${title(surah)}</option>`).join("")}</select>
      <label class="row">من آية <input class="field num" id="from" type="number" min="1" value="1" style="width:90px"></label><button class="pill ${due.length ? "" : "main"}" data-do="learn">ابدي الحفظ</button></div></div>`;
    return;
  }
  const i = L.list[L.at], about = S.learn[i];
  const words = TEXT[i].map((_, at) => {
    const state = L.result?.[at], isVeiled = !L.result && (L.veil === 2 || L.veil === 1 && at % 2 === 1);
    return `<span class="w ${isVeiled ? "veil" : ""} ${state === true ? "right" : state === false ? "missed" : ""}">${word(i, at)}</span>`;
  }).join(" ");
  const wrong = L.result?.filter((one) => one === false).length;
  main.innerHTML = `<div class="row" style="justify-content:space-between"><h2>${title(surahAt(i))} · ${ar(ayahIn(i))}</h2><button class="pill" data-do="leave">رجوع</button></div><div class="learn">
    <div class="steps" aria-label="${ar(L.at + 1)} من ${ar(L.list.length)}">${L.list.slice(0, 60).map((one, at) => `<i class="${at === L.at ? "at" : S.learn[one] ? "done" : ""}"></i>`).join("")}</div>
    <div class="card"><p class="verse">${words} ${END(i)}</p>
      <div class="row" role="group" aria-label="إخفاء الكلمات">${["كل الكلمات", "نصها مخفي", "كلها مخفية"].map((name, at) => `<button class="pill" data-veil="${at}" aria-pressed="${!L.result && L.veil === at}">${name}</button>`).join("")}</div>
      <p class="say" role="status">${L.busy ? "حاضر يسمعك، لحظة…" : L.rec ? "اقرا الآية، وبعدها دوس خلصت" : L.result ? wrong ? `${plural(wrong, "كلمة", "كلمتين", "كلمات", "كلمة")} ما سمعها زين. الأحمر يحتاج مراجعة.` : "كلها صح، ما شاء الله" : esc(L.note) || (L.veil === 2 ? "اقراها من حفظك. دوس على أي كلمة حتى تشوفها." : "اسمعها كم مرة، وبعدها اخفي الكلمات.")}</p>
      <div class="row"><button class="pill" data-do="listen">${P.playing && P.until ? "وكف" : "اسمعها ٣ مرات"}</button>
      <button class="pill rec" data-do="rec" ${L.busy ? "disabled" : ""}>${L.rec ? "خلصت" : "سمّعها"}</button>
      <button class="pill ${L.result && !wrong ? "main" : ""}" data-do="know">${about ? "حافظها، التالية" : "حفظتها، التالية"}</button><button class="pill" data-do="skip">بعدني</button></div></div>
    <p class="sub">حاضر يقارن الكلمات بس. التشكيل والتجويد راجعهم ويه شيخ.</p></div>`;
}
function learnFrom(list) { if (!list.length) return; if (P.playing) pause(); L.list = list; L.at = 0; turnLearn(); }
function turnLearn() { Object.assign(L, { veil: S.learn[L.list[L.at]] ? 2 : 0, result: null, note: "" }); if (P.until) pause(); draw(); }
function nextLearn() { if (L.at + 1 < L.list.length) { L.at++; turnLearn(); } else { L.list = null; toast("خلصت، الله يثبتك"); draw(); } }
async function record() {
  if (L.rec) {
    const { stream, context, parts } = L.rec; L.rec = null; L.busy = true; draw();
    stream.getTracks().forEach((track) => track.stop()); await context.close();
    const sound = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0)); let at = 0;
    for (const part of parts) { sound.set(part, at); at += part.length; }
    const i = L.list[L.at], answer = await api("/api/hear", sound, true).catch(() => ({ error: "ما وصل الصوت. جرب مرة ثانية." }));
    L.busy = false;
    if (answer.error) L.note = answer.error; else if (!answer.text) L.note = "ما سمعت كلام. قرب للمايك وجرب مرة ثانية."; else L.result = compare(i, answer.text);
    return draw();
  }
  if (!navigator.mediaDevices?.getUserMedia) { L.note = "التسميع بالصوت على الحاسبة بس. هنا راجع بإخفاء الكلمات."; return draw(); }
  try {
    if (P.playing) pause();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, autoGainControl: true } });
    const context = new AudioContext({ sampleRate: 16000 }), source = context.createMediaStreamSource(stream), tap = context.createScriptProcessor(4096, 1, 1), parts = [];
    tap.onaudioprocess = (event) => { parts.push(new Float32Array(event.inputBuffer.getChannelData(0))); if (parts.length > 220 && L.rec) record(); };
    source.connect(tap); tap.connect(context.destination);
    Object.assign(L, { rec: { stream, context, parts }, result: null, veil: 2 });
  } catch { L.note = "المايك مسدود. اسمحله من الإشارة الي يم العنوان."; }
  draw();
}
function far(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
  return row[b.length];
}
const sounding = (word) => fold(word).replace(/[^\u0621-\u064a]/g, "").replace(/ء/g, "").replace(/ه$/, "ه");
const isSame = (a, b) => { const gap = far(a, b); return gap === 0 || Math.max(a.length, b.length) >= 4 && gap <= 1 || Math.max(a.length, b.length) >= 7 && gap <= 2; };
/** Which words of the ayah were heard, in order. */
function compare(i, text) {
  const said = text.split(/\s+/).map(sounding).filter(Boolean);
  const wanted = [], owner = [];
  PLAIN[i].forEach((word, at) => {
    if (word === "-") return;
    const isLetters = TEXT[i][at].includes("\u0653") && word.length <= 5 && [...word].every((one) => LETTERS[one]) && at === 0 && ayahIn(i) <= 2 && ["الم", "المص", "الر", "المر", "كهيعص", "طه", "طسم", "طس", "يس", "ص", "حم", "عسق", "ق", "ن"].includes(word);
    if (isLetters && !said.some((one) => isSame(one, word))) [...word].forEach((one) => { wanted.push(sounding(LETTERS[one])); owner.push(at); }); else { wanted.push(sounding(word)); owner.push(at); }
  });
  const best = Array.from({ length: wanted.length + 1 }, () => new Array(said.length + 1).fill(0));
  for (let a = wanted.length - 1; a >= 0; a--) for (let b = said.length - 1; b >= 0; b--) best[a][b] = Math.max(best[a + 1][b], best[a][b + 1], isSame(wanted[a], said[b]) ? best[a + 1][b + 1] + 1 : 0);
  const ok = new Array(wanted.length).fill(false);
  for (let a = 0, b = 0; a < wanted.length && b < said.length;) { if (isSame(wanted[a], said[b]) && best[a][b] === best[a + 1][b + 1] + 1) ok[a++] = true, b++; else if (best[a + 1][b] >= best[a][b + 1]) a++; else b++; }
  const result = TEXT[i].map(() => null);
  owner.forEach((at, a) => { result[at] = result[at] !== false && ok[a]; });
  return result.map((one, at) => one ?? result[at - 1] ?? result[at + 1] ?? true);
}

// ---------------------------------------------------------------- saying one word
const mouth = new Audio(); let mouthEnd = null, mouthCount = 0;
const TEACHER = "Husary_Muallim_128kbps", teacherTimes = new Map();
/** Plays a few words of an ayah, cut out of the whole recitation. */
async function sayWords(i, from, to, id = reciter().timed ? reciter().id : TEACHER) {
  const count = ++mouthCount; if (P.playing) pause(); mouth.pause();
  if (!teacherTimes.has(id)) teacherTimes.set(id, fetch(`/data/time/${id}`).then((answer) => answer.json()));
  try {
    const row = (await teacherTimes.get(id))[i], link = await fetch(`/sound/${id}/${fileOf(i)}`).then((answer) => { if (!answer.ok) throw new Error("sound"); return answer.blob(); }).then((blob) => URL.createObjectURL(blob));
    if (count !== mouthCount) return;
    let start = null, end = row.at(-1);
    for (let at = 0; at < row.length - 1; at += 2) { if (row[at] <= from || start === null) start = row[at + 1]; if (row[at] > to) { end = row[at + 1]; break; } }
    mouth.src = link; mouth.volume = volume * volume; mouthEnd = end / 1000;
    await new Promise((done, no) => { mouth.onloadedmetadata = done; mouth.onerror = no; });
    mouth.currentTime = Math.max(0, start / 1000 - 0.04); await mouth.play();
  } catch (error) { if (error?.name !== "AbortError") toast("هاي الآية مو نازلة وما أكو نت"); }
}
(function cut() { if (mouthEnd !== null && !mouth.paused && mouth.currentTime >= mouthEnd) { mouth.pause(); mouthEnd = null; } requestAnimationFrame(cut); })();

// ---------------------------------------------------------------- one word, explained
const BOOKS = { gharib: "معنى الكلمة", irab: "الإعراب", muyassar: "الميسر", mukhtasar: "المختصر", jalalayn: "الجلالين", saadi: "السعدي", kathir: "ابن كثير", baghawi: "البغوي", wasit: "الوسيط", tabari: "الطبري", qutayba: "غريب ابن قتيبة" };
const shelves = new Map(); let ROOTS = null;
async function readBook(id, i) {
  if (id === "muyassar") { TAFSIR ??= await fetch("/data/tafsir").then((answer) => answer.json()); return TAFSIR[i]; }
  const surah = surahAt(i), key = `${id}/${surah.n}`;
  if (!shelves.has(key)) shelves.set(key, fetch(`/data/book/${key}`).then((answer) => { if (!answer.ok) throw new Error(answer.status); return answer.json(); }));
  const all = await shelves.get(key).catch(() => { shelves.delete(key); return []; }), text = all[i - surah.first] ?? "";
  return typeof text === "number" ? all[text] : text; // one passage for several ayahs
}
const W = { i: 0, at: 0, isRoots: false, wasPlaying: false };
/** Letters only, without the ones that are written in more than one way. */
const bones = (text) => text.replace(/[^\u0621-\u063a\u0641-\u064a\u0671]/g, "").replace(/[ءأإآاٱئؤىيو]/g, "");
/** Whether a headword such as ﴿...﴾ covers the word that was pressed. */
function covers(head, i, at) {
  const want = head.trim().split(/\s+/).map(bones), mine = TEXT[i].map(bones), plain = head.trim().split(/\s+/).map(fold), own = PLAIN[i].map(fold);
  const fits = (one, spot) => want[one] ? mine[spot] === want[one] || one === 0 && want[one].length > 1 && mine[spot]?.endsWith(want[one]) : plain[one] === own[spot];
  for (let first = Math.max(0, at - want.length + 1); first <= at; first++) if (first + want.length <= mine.length && want.every((_, one) => fits(one, first + one))) return true;
  return false;
}
function openWord(i, at) {
  Object.assign(W, { i, at, isRoots: false }); if (wordPage.hidden) W.wasPlaying = P.playing; if (P.playing) pause();
  wordPage.hidden = false; drawWord(); wordPage.scrollTop = 0;
}
function closeWord(isGoingOn = true) { wordPage.hidden = true; mouth.pause(); if (isGoingOn && W.wasPlaying) resume(); W.wasPlaying = false; }
function stepWord(by) {
  let { i, at } = W; at += by;
  if (at < 0) { if (!i) return; i--; at = TEXT[i].length - 1; } else if (at >= TEXT[i].length) { if (i + 1 >= TOTAL) return; i++; at = 0; }
  const was = W.wasPlaying; openWord(i, at); W.wasPlaying = was;
}
const sayWord = () => sayWords(W.i, W.at, W.at);
const quoted = (text, i, at) => esc(text).replace(/﴿([^﴾]*)﴾/g, (_, head) => `<q class="${at !== undefined && covers(head.replace(/&\w+;/g, ""), i, at) ? "hit" : ""}">${head}</q>`);
let wordTurn = 0;
async function drawWord() {
  const turn = ++wordTurn, { i, at } = W, surah = surahAt(i), id = BOOKS[S.book] ? S.book : "gharib";
  wordPage.style.setProperty("--h", HUES[surah.n % HUES.length]);
  let from = 0; for (let one = 0; one < at; one++) from += TEXT[i][one].length + 1;
  const row = COLOURS[i], rules = new Set(); for (let one = 0; one < row.length; one += 3) if (row[one] < from + TEXT[i][at].length && row[one] + row[one + 1] > from) rules.add(row[one + 2]);
  const head = (facts, body) => `<header><button class="round" data-do="wordClose" aria-label="رجوع">${icon("close")}</button><p>سورة ${title(surah)}، آية ${ar(ayahIn(i))}، الكلمة ${ar(at + 1)} من ${ar(TEXT[i].length)}</p><a class="pill" target="_blank" rel="noreferrer" dir="ltr" href="https://quran.com/${surah.n}/${ayahIn(i)}">quran.com</a></header>
    <div class="two"><section class="about"><p class="big">${word(i, at)}</p><div class="row"><button class="round" data-do="wordBack" aria-label="الكلمة السابقة">${icon("back")}</button><button class="pill main" data-do="sayWord">${PLAY} اسمعها</button><button class="round" data-do="wordNext" aria-label="الكلمة التالية">${icon("next")}</button></div>
      ${facts}<p class="whole">${TEXT[i].map((_, one) => `<span class="w ${one === at ? "it" : ""}" data-jump="${one}">${word(i, one)}</span>`).join(" ")} ${END(i)}</p><button class="pill" data-do="wordHere">شغل من هاي الآية</button></section>
      <section class="read"><div class="books" role="tablist">${Object.entries(BOOKS).map(([key, name]) => `<button class="pill" role="tab" data-book="${key}" aria-pressed="${key === id}" aria-selected="${key === id}">${name}</button>`).join("")}</div><div class="body-text">${body}</div></section></div>`;
  const was = $(".books", wordPage)?.scrollLeft; if (!$(".two", wordPage)) wordPage.innerHTML = head("", "…");
  ROOTS ??= await fetch("/data/words").then((answer) => answer.json());
  const [text, lines] = await Promise.all([readBook(id, i), readBook("tahlil", i)]); if (turn !== wordTurn) return;
  const spot = Q.starts[i] + at, root = ROOTS.of[spot], rootName = ROOTS.roots[root];
  const kind = lines ? lines.split("•").slice(1)[at]?.trim() : "", same = []; if (root) for (let one = 0; one < ROOTS.of.length; one++) if (ROOTS.of[one] === root) same.push(one);
  const facts = `<dl>${kind ? `<dt>نوعها</dt><dd>${quoted(kind).replaceAll("من مادّة", "من مادة")}</dd>` : ""}
    ${rootName ? `<dt>الجذر</dt><dd><b>${[...rootName].join(" ")}</b> <button class="pill" data-do="sameRoot" aria-pressed="${W.isRoots}">${same.length === 1 ? "إجا مرة وحدة" : `إجا ${plural(same.length, "مرة", "مرتين", "مرات", "مرة")}`}</button></dd>` : ""}
    ${rules.size ? `<dt>التجويد</dt><dd class="rules">${[...rules].map((rule) => `<span><i class="t${rule}"></i>${RULES[rule]}</span>`).join("")}</dd>` : ""}</dl>`;
  let body;
  if (W.isRoots && root) {
    body = `<h3>الكلمات من نفس الجذر</h3>${same.slice(0, 120).map((one) => { const ayah = ayahAtWord(one), it = one - Q.starts[ayah]; return `<button class="find-aya" data-say="${ayah}"><span>${TEXT[ayah].map((_, two) => two === it ? `<mark>${word(ayah, two)}</mark>` : word(ayah, two)).slice(Math.max(0, it - 6), it + 7).join(" ")}</span><small>${title(surahAt(ayah))} ${ar(ayahIn(ayah))}</small></button>`; }).join("")}${same.length > 120 ? `<p class="sub">وبعد ${ar(same.length - 120)} موضع.</p>` : ""}`;
  } else if (!text) body = `<p class="sub">${id === "gharib" ? "هاي الآية كلماتها واضحة، فالكتاب ما شرحها. شوف الميسر أو المختصر." : "هذا الكتاب ما حجى على هاي الآية. اختار كتاب ثاني."}</p>`;
  else {
    const parts = text.split(/\n+/).filter(Boolean), isList = id === "gharib" || id === "irab";
    const mine = isList ? parts.filter((part) => covers(part.match(/﴿([^﴾]*)﴾/)?.[1] ?? "", i, at)) : [];
    const rest = isList ? parts.filter((part) => !mine.includes(part)) : parts;
    body = `${mine.length ? `<div class="mine">${mine.map((part) => `<p>${quoted(part, i, at)}</p>`).join("")}</div>` : isList ? '<p class="sub">الكتاب ما شرح هاي الكلمة وحدها. هذا الي شرحه من الآية:</p>' : ""}
      ${mine.length && rest.length ? "<h3>وباقي الآية</h3>" : ""}${rest.map((part) => `<p>${quoted(part, i, at)}</p>`).join("")}`;
  }
  wordPage.innerHTML = head(facts, body); if (was) $(".books", wordPage).scrollLeft = was;
  $(".body-text", wordPage).scrollTop = 0;
}

// ---------------------------------------------------------------- learning tajweed
const T = { lesson: null, at: 0, steps: [], picked: null, right: 0, letter: null, more: {} }; let EXAMPLES = null;
const shuffled = (list) => { const all = [...list]; for (let at = all.length - 1; at > 0; at--) { const to = Math.floor(Math.random() * (at + 1)); [all[at], all[to]] = [all[to], all[at]]; } return all; };
/** The words of an example, with the letter it is about in gold. */
function exampleText([i, first, last, from, to]) {
  let base = 0; for (let one = 0; one < first; one++) base += TEXT[i][one].length + 1;
  const text = TEXT[i].slice(first, last + 1).join(" "); let start = from - base, end = to - base;
  while (end < text.length && /[\u064b-\u065f\u0670\u06d6-\u06ed\u08f0-\u08f2]/.test(text[end])) end++;
  const join = IS_SAFARI ? "\u200d" : "", cut = text.slice(start, end), lead = text.slice(0, start), rest = text.slice(end);
  return `${lead}<em>${join && /[\u0620-\u064a]/.test(lead.at(-1) ?? "") ? "" : ""}${cut}</em>${rest}`;
}
const exampleButton = (key, at, badge) => `<button class="example" data-example="${key}/${at}">${badge ? `<b class="badge">${badge}</b>` : ""}<i class="hear">${icon("sound")}</i><span>${exampleText(EXAMPLES[key][at])}</span><small>${title(surahAt(EXAMPLES[key][at][0]))} ${ar(ayahIn(EXAMPLES[key][at][0]))}</small></button>`;
/** One example for each letter; choosing a letter shows all of its own. */
function examplesByLetter([set, letters], two) {
  const all = letters.split(" ").filter((one) => EXAMPLES[`${set}@${one}`]), cards = T.letter ? EXAMPLES[`${set}@${T.letter}`].map((_, at) => exampleButton(`${set}@${T.letter}`, at, T.letter)) : all.map((one) => exampleButton(`${set}@${one}`, 0, one));
  return `<p class="letters">${all.map((one) => `<button data-letter="${one}" aria-pressed="${T.letter === one}">${one}</button>`).join("")}</p>
    <h3>${T.letter ? `أمثلة حرف ${T.letter}` : all.length > 1 ? "مثال لكل حرف. دوس على الحرف فوق حتى تشوف أكثر" : "اسمع الأمثلة"}</h3><div class="examples ${two && !T.letter ? "pairs" : ""}">${cards.join("")}</div>`;
}
function examplesOf(key, step) {
  const all = EXAMPLES[key], shown = Math.min(all.length, T.more[key] ?? step.few ?? 6);
  return `<h3>${step.show.length > 1 ? (RULINGS[key]?.name ?? LISTS[key]) : "اسمع الأمثلة"}</h3><div class="examples">${all.slice(0, shown).map((_, at) => exampleButton(key, at)).join("")}</div>${shown < all.length ? `<button class="pill more" data-more="${key}/${shown + 6}">أمثلة أكثر</button>` : ""}`;
}
function playExample(name, button) {
  const [key, at] = name.split("/"), [i, first, last] = EXAMPLES[key][at];
  document.querySelectorAll(".example.on").forEach((one) => one.classList.remove("on")); button.classList.add("on");
  sayWords(i, first, last, TEACHER);
}
/** A question made from the mushaf: what is the rule of this letter? */
function makeQuestion(key, others) {
  const at = Math.floor(Math.random() * EXAMPLES[key].length), also = EXAMPLES[key][at][5];
  const wrong = shuffled([...new Set([...shuffled(others.filter((one) => one !== key && !also.includes(one))), ...shuffled(Object.keys(RULINGS).filter((one) => one !== key && !also.includes(one)))])].slice(0, 3));
  return { kind: "ask", key, example: at, q: "شنو حكم الحرف الذهبي؟", options: shuffled([RULINGS[key].name, ...wrong.map((one) => RULINGS[one].name)]), right: RULINGS[key].name, why: RULINGS[key].why };
}
const written = (one) => ({ kind: "ask", q: one.q, options: shuffled([one.right, ...one.wrong]), right: one.right, why: one.why });
async function openLesson(id) {
  EXAMPLES ??= await fetch("/data/examples").then((answer) => answer.json());
  const lesson = LESSONS.find((one) => one.id === id), keys = [...new Set(lesson.pages.filter((page) => !page.few).flatMap((page) => [...(page.show ?? []), ...(page.by ? [page.by[0]] : [])]).map((key) => key.startsWith("lazim") ? "lazim" : key))].filter((key) => RULINGS[key]); // pages with `few` only give a taste, so they are not asked about
  const made = shuffled([...keys, ...keys]).slice(0, Math.min(5, keys.length * 2)).map((key) => makeQuestion(key, keys));
  Object.assign(T, { lesson, at: 0, picked: null, right: 0, letter: null, more: {}, steps: [...lesson.pages.map((page) => ({ kind: "page", ...page })), ...shuffled([...lesson.quiz.map(written), ...made])] });
  go("tajweed");
}
async function openExam() {
  EXAMPLES ??= await fetch("/data/examples").then((answer) => answer.json());
  const keys = shuffled(Object.keys(RULINGS)).slice(0, 14), steps = shuffled([...keys.map((key) => makeQuestion(key, Object.keys(RULINGS))), ...shuffled(LESSONS.flatMap((one) => one.quiz)).slice(0, 6).map(written)]);
  Object.assign(T, { lesson: { id: "exam", name: "الامتحان الشامل" }, at: 0, picked: null, right: 0, letter: null, more: {}, steps }); go("tajweed");
}
function turnPage(by) { T.at += by; T.picked = null; T.letter = null; T.more = {}; mouth.pause(); if (T.at >= T.steps.length) finishLesson(); draw(); main.scrollTop = 0; }
function finishLesson() {
  const all = T.steps.filter((one) => one.kind === "ask").length, score = all ? Math.round(T.right / all * 100) : 100, old = S.lessons[T.lesson.id]?.score ?? 0;
  S.lessons[T.lesson.id] = { score: Math.max(score, old), day: day() }; save("lessons"); T.steps.push({ kind: "end", score, all });
}
function answerLesson(at) { const step = T.steps[T.at]; if (T.picked !== null) return; T.picked = at; if (step.options[at] === step.right) T.right++; drawLessons(); $("[data-do=pageNext]", main)?.focus(); }
function drawLessons() {
  if (!T.lesson) {
    const done = LESSONS.filter((one) => S.lessons[one.id]).length, next = LESSONS.find((one) => !S.lessons[one.id]);
    main.innerHTML = `<h2>تعلم التجويد</h2><p class="sub">دروس قصيرة على رواية حفص. كل مثال من المصحف، وتسمعه بصوت الحصري المعلم.</p>
      <div class="facts"><div><b class="num">${ar(done)} من ${ar(LESSONS.length)}</b><span class="sub">دروس خلصتها</span></div>${S.lessons.exam ? `<div><b class="num">${ar(S.lessons.exam.score)}٪</b><span class="sub">أحسن درجة بالامتحان</span></div>` : ""}</div>
      <div class="row">${next ? `<button class="pill main" data-lesson="${next.id}">${done ? "كمل" : "ابدي"}: ${next.name}</button>` : ""}<button class="pill ${next ? "" : "main"}" data-do="exam">الامتحان الشامل</button></div>
      <ol class="lessons">${LESSONS.map((one, at) => `<li><button data-lesson="${one.id}"><span class="n num">${ar(at + 1)}</span><b>${one.name}</b><small>${one.about}</small><em>${S.lessons[one.id] ? `${ar(S.lessons[one.id].score)}٪` : ""}</em></button></li>`).join("")}</ol>
      <p class="sub">التجويد ينوخذ بالسماع. هاي الدروس تساعدك، وتصحيح لفظك يحتاج شيخ يسمعك.</p>`;
    return;
  }
  const step = T.steps[T.at], total = T.steps.filter((one) => one.kind !== "end").length, now = Math.min(T.at + 1, total); let html;
  if (step.kind === "page") html = `<h3 class="lead">${step.title}</h3><p class="text-big">${step.text}</p>
      ${step.letters ? `<p class="letters">${step.letters.split(" ").map((one) => `<span>${one}</span>`).join("")}</p>` : ""}
      ${step.list ? `<ul class="points">${step.list.map((one) => `<li>${one}</li>`).join("")}</ul>` : ""}
      ${step.signs ? `<dl class="signs">${step.signs.map(([sign, name]) => `<dt>\u00a0${sign}</dt><dd>${name}<div class="examples">${EXAMPLES[`sign@${sign}`].slice(0, 3).map((_, at) => exampleButton(`sign@${sign}`, at)).join("")}</div></dd>`).join("")}</dl>` : ""}
      ${step.colours ? `<ul class="rules">${RULES.map((rule, at) => `<li><i class="t${at}"></i>${rule}</li>`).join("")}</ul>` : ""}
      ${step.keep ? `<p class="keep"><b>احفظها</b>${step.keep}</p>` : ""}
      ${step.by ? examplesByLetter(step.by, step.two) : ""}
      ${(step.show ?? []).map((key) => examplesOf(key, step)).join("")}
      ${step.places ? `<h3>دوس على الموضع حتى تسمعه</h3>${step.places.map(([surah, ayah]) => { const i = Q.surahs[surah - 1].first + ayah - 1; return `<button class="find-aya" data-say="${i}"><span>${verse(i)}</span><small>${title(surahAt(i))} ${ar(ayah)}</small></button>`; }).join("")}` : ""}`;
  else if (step.kind === "ask") html = `<h3 class="lead">${step.q}</h3>${step.key ? `<div class="examples one">${exampleButton(step.key, step.example)}</div>` : ""}
      <div class="options">${step.options.map((one, at) => `<button class="${T.picked === null ? "" : one === step.right ? "right" : at === T.picked ? "wrong" : ""}" data-pick="${at}" ${T.picked === null ? "" : "disabled"}>${one}</button>`).join("")}</div>
      ${T.picked === null ? "" : `<p class="keep" role="status"><b>${step.options[T.picked] === step.right ? "صح" : "مو هذا"}</b>${step.options[T.picked] === step.right ? "" : `الجواب: ${step.right}. `}${step.why}</p>`}`;
  else { const at = LESSONS.findIndex((one) => one.id === T.lesson.id), next = at >= 0 ? LESSONS[at + 1] : null;
    html = `<h3 class="lead">${step.score >= 80 ? "ممتاز، خلصت الدرس" : "خلصت، بس يحتاج مراجعة"}</h3><p class="score num">${ar(step.score)}٪</p><p class="text-big">${ar(T.right)} صح من ${ar(step.all)}.</p><div class="row">${step.score < 80 ? `<button class="pill main" ${T.lesson.id === "exam" ? 'data-do="exam"' : `data-lesson="${T.lesson.id}"`}>عيده</button>` : ""}${next ? `<button class="pill ${step.score >= 80 ? "main" : ""}" data-lesson="${next.id}">الدرس الجاي: ${next.name}</button>` : ""}<button class="pill" data-do="lessons">كل الدروس</button></div>`; }
  main.innerHTML = `<div class="top"><button class="round" data-do="lessons" aria-label="رجوع للدروس">${icon("close")}</button><b>${T.lesson.name}</b><progress max="${total}" value="${now}"></progress><span class="num sub">${ar(now)} من ${ar(total)}</span></div>
    <div class="lesson">${html}</div>${step.kind === "end" ? "" : `<div class="turn">${T.at ? '<button class="pill" data-do="pageBack">رجوع</button>' : "<span></span>"}<button class="pill main" data-do="pageNext" ${step.kind === "ask" && T.picked === null ? "disabled" : ""}>التالي</button></div>`}`;
}

// ---------------------------------------------------------------- reciters
function size(id) { return SIZES[id] ?? "1 إلى 2 كيكا"; }
function drawVoices() {
  main.innerHTML = `<h2>القراء</h2><p class="sub">أي آية تسمعها تنحفظ وحدها. نزل القارئ كامل حتى يشتغل بدون نت.</p><div class="list">${RECITERS.map((one) => {
    const have = (sounds.have[one.id] ?? []).reduce((sum, count) => sum + count, 0), isBusy = sounds.busy === one.id;
    return `<div class="${one.id === S.settings.reciter ? "chosen" : ""}"><button class="name" data-voice="${one.id}">${one.name}</button>
      <div class="row">${have === TOTAL ? '<span style="color:var(--green)">نازل كامل</span>' : isBusy ? '<button class="pill" data-do="stop">وكف التنزيل</button>' : `<button class="pill" data-fetch="${one.id}" ${sounds.busy ? "disabled" : ""}>${have > 50 ? "كمل التنزيل" : "نزله كامل"}</button>`}
      <button class="pill ${one.id === S.settings.reciter ? "" : "main"}" data-voice="${one.id}" ${one.id === S.settings.reciter ? "disabled" : ""}>${one.id === S.settings.reciter ? "قارئك" : "اختاره"}</button></div>
      <span class="sub">${one.style} · ${one.timed ? "الكلمة تضوي وياه" : "الآية تضوي وياه"} · ${size(one.id)}${have >= 63 && have < TOTAL ? ` · نازل ${ar(Math.floor(have / TOTAL * 100))}٪` : ""}</span>
      ${isBusy ? `<progress max="${TOTAL}" value="${have}"></progress>` : ""}${sounds.error && sounds.failed === one.id ? `<span style="color:var(--red)">${sounds.error}</span>` : ""}</div>`;
  }).join("")}</div>`;
}
let soundsTimer;
async function lookSounds(body) {
  clearTimeout(soundsTimer);
  const was = JSON.stringify(sounds);
  sounds = await api("/api/sounds", body).catch(() => sounds);
  if (JSON.stringify(sounds) !== was) { if (view === "voices") drawVoices(); else if (view === "surahs") listSurahs(); }
  if (sounds.busy) soundsTimer = setTimeout(lookSounds, 1500);
}

// ---------------------------------------------------------------- settings
let phone = null;
function drawSettings() {
  const one = (name, text, html) => `<div><div><span class="name">${name}</span><br><span class="sub">${text}</span></div><div class="row">${html}</div></div>`;
  const flip = (is, act) => `<button class="pill" data-do="${act}" aria-pressed="${is}">${is ? "شغال" : "مطفي"}</button>`;
  main.innerHTML = `<h2>الإعدادات</h2><div class="list">
    ${one("ألوان التجويد", "ألوان مصحف دار المعرفة. دوس على أي كلمة حتى تشوف أحكامها وشرحها.", flip(S.settings.tajweed, "tajweed"))}
    ${S.settings.tajweed ? `<ul class="rules">${RULES.map((rule, at) => `<li><i class="t${at}"></i>${rule}</li>`).join("")}</ul>` : ""}
    ${one("التشكيل", "الفتحة والضمة والكسرة والشدة. طفيه من تراجع حفظك.", flip(S.settings.marks, "marks"))}
    ${one("علامات الوقف", "", flip(S.settings.stops, "stops"))}
    ${IS_PHONE ? one("وين يشتغل الصوت", "التلفون يتحكم بالحاسبة، أو يشتغل عليه هو", `<button class="pill" data-do="here" aria-pressed="${!isThere}">هنا</button><button class="pill" data-do="there" aria-pressed="${isThere}">على الحاسبة</button>`) : `
    ${one("يوكف من أحد يحجي بالدسكورد", "ويكمل وحده بعد ما يخلصون", flip(S.settings.calls, "calls"))}
    ${one("التلفون", "يفتح رتّل على تلفونك وانت على نفس الواي فاي", flip(phone?.on, "phone"))}
    ${phone?.on ? `<div style="grid-template-columns:auto 1fr;align-items:start"><div class="code">${phone.code ?? ""}</div><ol class="steps-text"><li>صور الكود بكاميرا التلفون وافتح الرابط.</li><li>إذا ويندوز سألك عن الشبكة، اختار السماح.</li><li>بالآيفون: مشاركة، بعدها Add to Home Screen.</li></ol></div>` : ""}
    ${one("بالصوت", "«يا حاضر، شغل سورة الكهف بصوت المنشاوي»، «آية الكرسي»، «افتح الورد»، «كرر الآية»، «تفسير الآية»، «دروس التجويد»", "")}`}
    ${one("مصدر النص", "مجمع الملك فهد لطباعة المصحف الشريف، رواية حفص، ويه خطه. انقارن حرف حرف بمصدر ثاني.", "")}
    ${one("التلاوات والتفسير", "الصوت من everyayah.com. توقيت الكلمات من quran-align (CC BY 4.0). أحكام التجويد من Quran.ws. الكتب من مشروع tafsir_api، وجذور الكلمات من Quranic Arabic Corpus.", "")}
    ${one("النسخة", "", `<span class="num">${start.version}</span>`)}</div>`;
  if (!IS_PHONE && phone === null) api("/api/phone").then((now) => { phone = now; if (view === "settings") drawSettings(); });
}
function ask(html) { sheet.innerHTML = `<div role="dialog" aria-modal="true">${html}<button class="pill" data-do="shut" style="justify-self:start">رجوع</button></div>`; sheet.hidden = false; $("button", sheet)?.focus(); }

// ---------------------------------------------------------------- what the buttons do
const DO = {
  mute: () => setVolume(volumeNow() ? 0 : beforeMute), close: closeStage, toggle, next: () => step(1), back: () => step(-1), stage: openStage,
  continue: () => { play(S.place); openStage(); },
  wird: () => { const W = wird(); if (!W) return DO.khatma(); if (W.next == null) return toast("خلص ورد اليوم، تقبل الله"); const at = ayahAtWord(Q.pages[W.next]); play(Q.starts[at] < Q.pages[W.next] ? at + 1 : at); openStage(); },
  khatma: () => ask(`<h2>تختم بكم يوم؟</h2><p class="sub">${S.khatma ? "ختمة جديدة تبدي من الصفر." : "يقسملك الصفحات كل يوم، وإذا فاتك يوم يعيد التقسيم."}</p><div class="row">${[7, 15, 30, 60, 90].map((days) => `<button class="pill" data-days="${days}">${plural(days, "يوم", "يومين", "أيام", "يوم")} <span class="sub">${plural(Math.ceil(PAGES / days), "صفحة", "صفحتين", "صفحات", "صفحة")}</span></button>`).join("")}</div>`),
  shut: () => { sheet.hidden = true; },
  mode: () => { S.settings.mode = S.settings.mode === "aya" ? "page" : "aya"; $(".body", stage).dataset.page = ""; save("settings"); drawStage(); },
  ...Object.fromEntries(["tajweed", "marks", "stops"].map((name) => [name, () => {
    S.settings[name] = !S.settings[name]; save("settings");
    const body = $(".body", stage); if (body) body.dataset.page = ""; drawStage(); if (view === "settings") drawSettings();
  }])),
  meaning: () => { isMeaning = !isMeaning; drawStage(); },
  full: () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(),
  repeat: () => { const all = [1, 2, 3, 5, 0]; S.settings.repeat = all[(all.indexOf(S.settings.repeat) + 1) % all.length]; P.turn = 0; save("settings"); drawStage(); },
  sleep: () => { const left = typeof sleepAt === "number" ? Math.ceil((sleepAt - Date.now()) / 60000) : 0; sleepAt = sleepAt == null ? Date.now() + 15 * 6e4 : sleepAt === "surah" ? null : left <= 15 ? Date.now() + 30 * 6e4 : left <= 30 ? Date.now() + 60 * 6e4 : "surah"; drawStage(); },
  voice: () => ask(`<h2>القارئ</h2><div class="list" style="margin:0">${RECITERS.map((one) => `<div class="${one.id === S.settings.reciter ? "chosen" : ""}"><button class="name" data-voice="${one.id}">${one.name}</button><span class="sub">${one.style}</span></div>`).join("")}</div>`),
  learn: () => { const surah = Q.surahs[L.surah - 1], from = Math.min(Math.max(Number($("#from").value) || 1, 1), surah.ayahs); learnFrom(Array.from({ length: surah.ayahs - from + 1 }, (_, at) => surah.first + from - 1 + at)); },
  review: () => learnFrom(dueList()),
  leave: () => { if (L.rec) { L.rec.stream.getTracks().forEach((track) => track.stop()); L.rec.context.close(); L.rec = null; } if (P.until) pause(); L.list = null; draw(); },
  listen: () => { if (P.playing && P.until) { pause(); return draw(); } let left = 3; const i = L.list[L.at], place = S.place; L.result = null; play(i, { intro: false, until: () => --left > 0 ? i : (setTimeout(() => view === "learn" && draw()), null) }); S.place = place; draw(); },
  rec: record,
  know: () => { const i = L.list[L.at], level = S.learn[i] ? Math.min(S.learn[i].level + 1, GAPS.length - 1) : 0; S.learn[i] = { level, due: day(GAPS[level]) }; save("learn"); nextLearn(); },
  skip: () => { const i = L.list[L.at]; if (S.learn[i]) { S.learn[i] = { level: 0, due: day(1) }; save("learn"); } nextLearn(); },
  stop: () => lookSounds({ stop: true }),
  sayWord: () => sayWord(), wordBack: () => stepWord(-1), wordNext: () => stepWord(1), wordClose: () => closeWord(), wordHere: () => { const i = W.i; closeWord(false); play(i, { intro: false }); },
  sameRoot: () => { W.isRoots = !W.isRoots; drawWord(); },
  pageNext: () => turnPage(1), pageBack: () => turnPage(-1), lessons: () => { T.lesson = null; draw(); }, exam: openExam,
  calls: () => { S.settings.calls = !S.settings.calls; save("settings"); drawSettings(); },
  phone: async () => { await flush(); phone = await api("/api/phone", { on: !phone?.on }); S.settings.phone = phone.on; if (phone.error) toast(phone.error); drawSettings(); },
  here: () => { isThere = false; drawBar(); drawSettings(); }, there: () => { pause(); isThere = true; lookRemote(); drawSettings(); },
};
document.addEventListener("click", (event) => {
  const jump = event.target.closest("[data-jump]"); if (jump) return openWord(W.i, Number(jump.dataset.jump));
  const at = event.target.closest("button, .w"); if (!at) { if (event.target === sheet) sheet.hidden = true; return; }
  const { go: to, surah, aya, page, voice, days, veil } = at.dataset;
  if (at.dataset.do) return DO[at.dataset.do]();
  if (to) return go(to);
  if (surah) { play(Q.surahs[surah - 1].first); return openStage(); }
  if (aya) { play(Number(aya)); return openStage(); }
  if (page) { const i = ayahAtWord(Q.pages[page]); play(Q.starts[i] < Q.pages[page] ? i + 1 : i); return openStage(); }
  if (voice) { choose(voice); sheet.hidden = true; return view === "voices" && drawVoices(); }
  if (at.dataset.fetch) return lookSounds({ reciter: at.dataset.fetch, surahs: Array.from({ length: 114 }, (_, one) => one + 1) });
  if (days) { sheet.hidden = true; return startKhatma(Number(days)); }
  if (veil) { L.veil = Number(veil); L.result = null; return drawLearn(); }
  if (at.classList.contains("veil")) return at.classList.remove("veil");
  if (at.dataset.example) return playExample(at.dataset.example, at);
  if (at.dataset.letter) { const one = at.dataset.letter; T.letter = T.letter === one ? null : one; drawLessons(); return $(`[data-letter="${one}"]`, main)?.focus(); }
  if (at.dataset.more) { const [key, count] = at.dataset.more.split("/"); T.more[key] = Number(count); return drawLessons(); }
  if (at.dataset.lesson) return openLesson(at.dataset.lesson);
  if (at.dataset.pick !== undefined) return answerLesson(Number(at.dataset.pick));
  if (at.dataset.book) { S.book = at.dataset.book; save("book"); return drawWord(); }
  if (at.dataset.say) { closeWord(false); play(Number(at.dataset.say), { intro: false }); return openStage(); }
  if (at.matches(".w") && !stage.hidden && stage.contains(at)) return openWord(Number(at.dataset.i ?? P.i), Number(at.dataset.w));
});
document.addEventListener("input", (event) => {
  if (event.target.type === "range") return setVolume(event.target.value / 100);
  if (event.target.type === "search") { asked = event.target.value; listSurahs(); } });
document.addEventListener("change", (event) => { if (event.target.id === "what") L.surah = Number(event.target.value); });
addEventListener("keydown", (event) => {
  if (event.target.matches("input:not([type=range]), select") || event.target.matches("[type=range]") && event.code.startsWith("Arrow")) return;
  if (!wordPage.hidden && event.code.startsWith("Arrow") && !event.code.endsWith("p") && !event.code.endsWith("n")) { event.preventDefault(); return stepWord(event.code === "ArrowLeft" ? 1 : -1); }
  const act = { Space: wordPage.hidden ? toggle : sayWord, ArrowLeft: () => step(1), ArrowRight: () => step(-1), ArrowUp: () => setVolume(volumeNow() + 0.05, { isSaid: true }), ArrowDown: () => setVolume(volumeNow() - 0.05, { isSaid: true }), KeyM: DO.mute, Escape: () => !wordPage.hidden ? closeWord() : sheet.hidden ? stage.hidden || closeStage() : sheet.hidden = true, KeyF: () => stage.hidden || DO.full() }[event.code];
  if (act && !(stage.hidden && ["ArrowUp", "ArrowDown"].includes(event.code)) && !(event.code === "Space" && event.target.matches("button"))) { event.preventDefault(); act(); }
});

// ---------------------------------------------------------------- Hadir, the phone and the computer
const send = (what) => api("/api/order", what).then(() => setTimeout(lookRemote, 500)).catch(() => toast("الحاسبة ما جاوبت"));
function obey(what) {
  const go = {
    play: () => { if (what.reciter) { S.settings.reciter = what.reciter; save("settings"); } play(Q.surahs[what.surah - 1].first + what.ayah - 1); openStage(); },
    juz: () => { const at = ayahAtWord(Q.juz[what.juz - 1]); play(at); openStage(); },
    resume: () => { resume(); openStage(); }, pause, hold: () => { if (P.playing) { P.playing = false; P.held = true; audio.pause(); drawBar(); paintPlay(); } },
    volume: () => setVolume(what.to ?? volume + what.by, { isSaid: what.to === undefined }), mute: () => setVolume(what.on ? 0 : beforeMute, { isSaid: true }),
    release: () => P.held && resume(), step: () => step(what.by), surah: () => { const to = Q.surahs[surahAt(P.i).n - 1 + what.by]; if (to) play(to.first); },
    repeat: () => play(P.i, { intro: false }), reciter: () => choose(what.reciter), wird: DO.wird,
    tajweed: () => { if (S.settings.tajweed !== what.on) DO.tajweed(); if (stage.hidden) openStage(); },
    tafsir: () => { S.settings.mode = "aya"; isMeaning = true; stage.hidden ? openStage() : drawStage(); },
    open: () => { stage.hidden || closeStage(); view = VIEWS[what.view] ? what.view : "today"; draw(); },
  }[what.do];
  go?.();
}
let lastTold = "";
function tell(isForced) {
  if (IS_PHONE) return;
  const now = { playing: P.playing || P.held, i: P.i, reciter: S.settings.reciter, volume }, text = JSON.stringify(now);
  if (isForced || text !== lastTold) { lastTold = text; api("/api/now", now).catch(() => {}); }
}
async function lookRemote() {
  if (!isThere) return;
  const answer = await api("/api/now").catch(() => null);
  remote = answer?.open ? answer.now : null;
  if (remote) { const isNew = P.i !== remote.i || S.settings.reciter !== remote.reciter; P.i = remote.i; P.intro = false; S.settings.reciter = remote.reciter; if (isNew) drawStage(); }
  drawBar();
}
if (IS_PHONE) setInterval(() => isThere && !document.hidden && lookRemote(), 2500);
else {
  setInterval(() => tell(true), 6000);
  // A newer copy took over: show its pages, but never in the middle of an ayah.
  const renew = async () => {
    const now = await api("/api/start").catch(() => null);
    if (!now || now.version === start.version) return;
    while (P.playing || L.rec || L.busy) await new Promise((done) => setTimeout(done, 1500));
    await flush(); sessionStorage.setItem("new", now.version); location.reload();
  };
  (async () => {
    for (let after; ;) {
      try {
        const answer = await api(`/api/orders${after === undefined ? "" : `?after=${after}`}`);
        after = answer.after; answer.orders.forEach(obey);
      } catch { await new Promise((done) => setTimeout(done, 2000)); after = undefined; renew(); }
    }
  })();
}
// The other device may have moved on.
document.addEventListener("visibilitychange", async () => {
  if (document.hidden || P.playing || waiting.size) return;
  const now = await api("/api/state").catch(() => null);
  if (now) { for (const name of ["khatma", "log", "learn", "lessons", "place"]) if (now[name] != null) S[name] = now[name]; P.i = S.place; audio.removeAttribute("src"); draw(); drawBar(); }
});

audio.volume = volume * volume;
draw(); drawBar(); lookSounds();
if (sessionStorage.getItem("new")) { toast(`رتّل تحدث: ${sessionStorage.getItem("new")}`); sessionStorage.removeItem("new"); }
