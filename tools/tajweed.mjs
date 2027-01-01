// Works out the tajweed colours once, for every ayah, on the very text the
// program shows. Only places are saved, never letters. Run after data.py, from
// a folder with the @quran.ws packages.
import fs from "fs"; import { createRequire } from "module"; import { gunzipSync, gzipSync } from "zlib"; import { pathToFileURL } from "url";
const need = createRequire(process.cwd() + "/"), DATA = process.argv[2];
const { Tajweed, toHtml } = await import(pathToFileURL(process.cwd() + "/node_modules/@quran.ws/tajweed/dist/index.js"));
const corpus = need("@quran.ws/tajweed-rules"), scheme = need("@quran.ws/tajweed-schemes/dar-al-maarifa");
const Q = JSON.parse(gunzipSync(fs.readFileSync(`${DATA}/quran.gz`))), engine = new Tajweed(corpus);
const kinds = scheme.classes.map((one) => one.id), colours = [...new Set(scheme.classes.map((one) => one.color))];
console.log(scheme.classes.map((one) => `${one.color} ${one.id}: ${one.label.ar}`).join("\n"));
const count = {}, out = Q.text.map((text, i) => {
  const html = toHtml(text, engine.analyze(text), corpus, { scheme }), row = []; let at = 0, now = null;
  for (const part of html.split(/(<[^>]+>)/)) {
    if (part.startsWith("</")) now = null;
    else if (part.startsWith("<")) now = part.match(/color:(#[0-9a-f]{6})/)?.[1] ?? null;
    else for (const letter of part.replaceAll("&amp;", "&")) {
      if (letter === "\u200d") continue;
      if (text[at] !== letter) throw new Error(`text changed at ${i}: ${at}`);
      if (now && !/\s/.test(letter)) { const colour = colours.indexOf(now), last = row.at(-1); if (last && last[2] === colour && last[0] + last[1] === at) last[1]++; else row.push([at, 1, colour]); count[now] = (count[now] ?? 0) + 1; }
      at++;
    }
  }
  if (at !== text.length) throw new Error(`text lost at ${i}`);
  return row.flat();
});
console.log(colours, count, "ayahs with colours", out.filter((row) => row.length).length);
const body = JSON.stringify(out); fs.writeFileSync(`${DATA}/tajweed.gz`, gzipSync(body, { level: 9 })); console.log(body.length >> 10, "KB");

// Examples for the lessons: short, different words, the well-known surahs first.
// `found[rule]` is by rule. `found["rule@letter"]` is the same rule on one letter,
// and `letter@`, `moon@`, `sign@` are words that show one letter or one sign.
const { RULES, LETTER_SETS } = await import(pathToFileURL(new URL("../site/lessons.js", import.meta.url).pathname));
const ruleOf = {}; for (const [key, rule] of Object.entries(RULES)) for (const ruling of rule.rulings) (ruleOf[ruling] ??= []).push(key);
const found = Object.fromEntries(Object.keys(RULES).map((key) => [key, []])), surahOf = (i) => Q.surahs.findLast((one) => one.first <= i).n;
const order = Q.text.map((_, i) => i).sort((a, b) => { const rank = (i) => { const n = surahOf(i); return n === 1 || n >= 85 ? 0 : n >= 67 ? 1 : n === 18 || n === 36 || n === 55 || n === 2 ? 2 : 3; }; return rank(a) - rank(b) || a - b; });
const STOPS = /[\u06d6-\u06db]/, BASE = /[\u0621-\u063a\u0641-\u064a\u0671]/;
const SHORT = new Set(["maddPlain", "maddBadal", "silaSmall"]);
const plain = (letter) => /[أإؤئآ]/.test(letter) ? "ء" : letter === "ى" ? "ي" : letter === "ٱ" ? "ا" : letter;
const keep = (key, limit, shown, at, also = []) => { const words = shown.replace(/[\u06d6-\u06db]/g, ""), all = found[key] ??= []; if (all.length < limit && !all.some((one) => one.words === words)) all.push({ words, at, also }); };
for (const i of order) {
  const text = Q.text[i], spans = engine.analyze(text), starts = [], words = text.split(" "); let from = 0; for (const word of words) { starts.push(from); from += word.length + 1; }
  const wordAt = (spot) => starts.findLastIndex((start) => start <= spot);
  for (const span of spans) for (const key of ruleOf[span.hukumId] ?? []) {
    const first = wordAt(span.start), last = wordAt(span.end - 1), shown = text.slice(starts[first], (starts[last + 1] ?? text.length + 1) - 1);
    if (last > first && STOPS.test(words[first])) continue;
    if (SHORT.has(key) && (last + 1 === words.length || STOPS.test(words[last]))) continue; // stopping there would lengthen it
    const also = [...new Set(spans.filter((other) => other.start < span.end && other.end > span.start).flatMap((other) => ruleOf[other.hukumId] ?? []))].filter((one) => one !== key), at = [i, first, last, span.focusStart, span.focusEnd];
    keep(key, 18, shown, at, also);
    if (key === "izhar" || key === "ikhfa") keep(span.hukumId.endsWith("tanween") ? "tanween" : "noonSakin", 12, shown, at);
    if (key === "lazim") keep(span.hukumId.endsWith("harfi") ? "lazimLetters" : "lazimWord", 12, shown, at);
    const way = LETTER_SETS[key]; if (!way) continue;
    let spot = span.focusStart;
    if (way === "madd") { const letter = { "\u0670": "ا", "ا": "ا", "و": "و", "ي": "ي", "ى": "ا" }[text[spot]]; if (letter && shown.length < 14) keep(`${key}@${letter}`, 6, shown, at); continue; }
    if (way === "self") while (!BASE.test(text[spot])) spot--;
    else if (span.hukumId.endsWith("tanween")) spot = starts[wordAt(spot) + 1];
    else do spot++; while (spot < text.length && !BASE.test(text[spot]));
    if (text[spot]) keep(`${key}@${plain(text[spot])}`, 6, shown, at);
  }
  words.forEach((word, at) => {
    const base = starts[at], one = (key, limit, spot, size = 1) => keep(key, limit, word, [i, at, at, base + spot, base + spot + size]);
    const moon = word.match(/^(?:[وفبك]\S)?ٱلۡ([ء-غف-ي])/); if (moon && word.length < 16) one(`moon@${plain(moon[1])}`, 6, word.indexOf("لۡ"));
    if (word.length < 13 && !STOPS.test(word)) for (const hit of word.matchAll(/([ء-غف-ي])ۡ/g)) one(`letter@${plain(hit[1])}`, 8, hit.index);
    const sign = word.match(STOPS) ?? word.match(/\u06d7/); if (sign && at + 1 < words.length) keep(`sign@${sign[0]}`, 6, word, [i, Math.max(0, at - 1), at + 1, base, base + word.length]);
  });
}
for (const [key, all] of Object.entries(found)) console.log(key, all.length, all.slice(0, 4).map((one) => one.words).join(" | "));
fs.writeFileSync(`${DATA}/examples.gz`, gzipSync(JSON.stringify(Object.fromEntries(Object.entries(found).map(([key, all]) => [key, all.sort((a, b) => a.also.length - b.also.length).map(({ at, also }) => [...at, also])]))), { level: 9 }));
