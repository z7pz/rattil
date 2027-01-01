# Work waiting for Codex

Read `AGENTS.md`, `site/lessons.js`, `tools/tajweed.mjs` and the "learning tajweed" part of `site/app.js` first. Do the three parts in order. Finish, check and commit one before starting the next. Do not ask the owner questions: decide, and write what you decided in the commit message.

## Rules that are never broken
1. No verse, word of a verse or vowel mark is typed, generated or corrected by hand, not in the code, the lessons, the quiz or a comment. Examples are places (ayah, first word, last word, from, to) found by `tools/tajweed.mjs` in `data/quran.gz`.
2. Every rule taught is the reading of Hafs from Asim by the way of ash-Shatibiyyah, and is one that the standard books agree on. Where scholars differ, say so in one sentence or leave it out. Not sure of a fact: look it up in two reliable sources, else leave it out. Never invent a saying, a hadith or a source.
3. The program never says that someone's recitation is religiously right or wrong. Comparing sounds is a help; correcting belongs to a teacher.
4. Everything seen is in simple Iraqi Arabic, short, right to left, with the existing colours and parts. No blue. Explanations are one or two sentences, then `keep`, then examples that can be heard.
5. Keep what works: saved state in `state.json` stays readable, old lesson ids stay the same.

## Part 1: the section «اقرأ صح»
New lessons after the tajweed ones, under a heading of their own in the same tab, in the same `LESSONS` shape with a field `part: "read"`. Each page has examples and each lesson 4 to 6 questions.

1. `harakat` الحركات والتشكيل: fatha, damma, kasra, sukun, shadda, tanween; short against long vowel (one count against two), which is the most common mistake. Examples by mark.
2. `sifat` صفات الحروف: hams and jahr, shidda, tawassut and rakhawa, isti'la and istifal, itbaq and infitah, then qalqala, safir, tafashshi, istitala, lin. For each: what it is, its letters, its memory phrase (check each phrase against a source), examples by letter through the existing `letter@` lists. End with pairs that only a quality separates, such as ت/ط, س/ص, ذ/ظ.
3. `rasm` رسم المصحف: letters written and not read (the alif after the plural waw, and others), small letters read though small (dagger alif, small waw and ya), the alif written as waw or ya, the open ta, the small seen over sad. Write new finders in `tools/tajweed.mjs`, and print what each finds so that it can be read through.
4. `hamza` همزة الوصل والقطع: how each is written in this mushaf, when the wasl is dropped, and with which vowel to begin: in the article, in nouns, in verbs by the third letter. Mention the verbs whose damma is not original, where the beginning is with kasra.
5. `ibtida` الوقف والابتداء: how to stop on each ending (sukun, tanween fath becomes alif, ta marbuta becomes ha), complete, sufficient, good and ugly stops in simple words, and where to start again after running out of breath.

Questions: also make some from the examples, as `makeQuestion` does, for the kinds where the answer is certain.

## Part 2: «اسمع وعيد»
A practice screen opened from every lesson example and from the word page: play the reciter, record the person (reuse how the memorising screen opens the microphone), play both one after the other, again and again. Show two simple wave shapes under each other with both lengths. A length much shorter than the reciter's in a madd example may say «مدك أقصر من القارئ», nothing stronger. Nothing recorded is saved or leaves the computer. The phone page has no microphone over http: show the sentence that the memorising screen shows there.

## Part 3: «أخطاء شائعة»
One lesson `mistakes`, `part: "read"`: clear mistakes against hidden ones (اللحن الجلي والخفي), then 8 to 12 common kinds, each with the right form heard from examples: mixing ض and ظ, ق and ك, ث and س, ذ and ز, ح and ه; lengthening a short vowel; dropping a madd; adding a vowel to a sakin letter (especially qalqala); heavy lam or ra where it is light; ghunna where there is none. Describe the wrong form in words only. Never write a verse in a wrong form.

## Checks for every part
- `cargo test` passes, `data/tajweed.gz` is unchanged.
- A script goes over all pages of all lessons: no missing list, every page has an example, no error in the console, no sideways scrolling at widths 390 and 1320.
- Read every example list yourself and remove a finder that gives a wrong one. An example where stopping changes the rule (a natural madd at the end of an ayah) is a wrong one.
- Look at the pages in a browser on the trial copy. Play at least one example of each lesson.

## Handing over
Raise `version` in `Cargo.toml` once for each part, commit in Arabic, `git push`, then `cargo build --release` and copy `target\release\rattil.exe` over `%USERPROFILE%\Downloads\nuclear-local-music\Rattil.exe`. The installed copy takes it by itself in about 30 seconds. Touch nothing else in that folder. At the end tell the owner, in short Iraqi Arabic, what was added and what was not checked.
