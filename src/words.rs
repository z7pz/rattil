//! What somebody said to Hadir, when it is about the Quran.
use serde_json::{json, Value};

use crate::quran::{Reciter, AYAHS, RECITERS, SURAHS};

pub fn normal(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for letter in text.chars() {
        match letter {
            '\u{64b}'..='\u{652}' | '\u{670}' | '\u{640}' => {}
            'أ' | 'إ' | 'آ' | 'ٱ' => out.push('ا'),
            'ة' => out.push('ه'),
            'ى' | 'ی' | 'ئ' => out.push('ي'),
            'ؤ' => out.push('و'),
            '٠'..='٩' => out.push((b'0' + (letter as u32 - '٠' as u32) as u8) as char),
            letter if letter.is_alphanumeric() => out.push(letter),
            _ => out.push(' '),
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn distance(a: &str, b: &str) -> usize {
    let b: Vec<char> = b.chars().collect();
    let mut row: Vec<usize> = (0..=b.len()).collect();
    for (i, x) in a.chars().enumerate() {
        let mut corner = row[0];
        row[0] = i + 1;
        for (j, y) in b.iter().enumerate() {
            let next = (corner + usize::from(x != *y)).min(row[j] + 1).min(row[j + 1] + 1);
            corner = row[j + 1];
            row[j + 1] = next;
        }
    }
    row[b.len()]
}

fn bare(word: &str) -> &str {
    word.strip_prefix("ال").filter(|rest| rest.chars().count() >= 3).unwrap_or(word)
}

/// Other names people use, and places inside a surah with a name of their own.
const OTHER: &[(&str, u8, u16)] = &[
    ("اية الكرسي", 2, 255), ("ايه الكرسي", 2, 255), ("خواتيم البقره", 2, 285), ("اواخر البقره", 2, 285), ("ياسين", 36, 1), ("تبارك", 67, 1),
    ("عم", 78, 1), ("عما", 78, 1), ("براءه", 9, 1), ("براءة", 9, 1), ("الانشراح", 94, 1), ("تبت", 111, 1), ("المعوذات", 113, 1), ("المعوذتين", 113, 1),
    ("الدهر", 76, 1), ("بني اسرائيل", 17, 1), ("صاد", 38, 1), ("قاف", 50, 1), ("طاها", 20, 1), ("حم السجده", 41, 1), ("قل هو الله احد", 112, 1),
    ("الزلزال", 99, 1), ("المالك", 67, 1), ("ياسن", 36, 1), ("يسن", 36, 1), ("الكاف", 18, 1), ("الطارق", 86, 1), ("ال عمران", 3, 1), ("العمران", 3, 1),
];

/// Finds `name` among the words, a little wrong or not. Smaller is surer.
fn find(words: &[&str], name: &str) -> Option<(usize, usize, usize)> {
    let parts: Vec<&str> = name.split(' ').collect();
    (0..words.len())
        .filter_map(|at| {
            let slice = words.get(at..at + parts.len())?;
            let mut far = 0;
            for (word, part) in slice.iter().zip(&parts) {
                let long = bare(part).chars().count();
                let gap = distance(bare(word), bare(part)).min(distance(word, part));
                if gap > usize::from(long >= 4) + usize::from(long >= 7) {
                    return None;
                }
                far += gap;
            }
            Some((far, at, parts.len()))
        })
        .min()
}

fn surah_in(words: &[&str], is_named: bool) -> Option<(u8, u16)> {
    let after = words.iter().position(|word| ["سوره", "سورت", "صوره", "صورت"].contains(word)).map_or(0, |at| at + 1);
    let all = SURAHS.iter().enumerate().map(|(at, name)| (normal(name), at as u8 + 1, 1)).chain(OTHER.iter().map(|(name, surah, ayah)| (normal(name), *surah, *ayah)));
    let mut best: Option<((usize, usize, usize), (u8, u16))> = None;
    for (name, surah, ayah) in all {
        // Short names are also ordinary words; only after "surah".
        if name.chars().count() <= 3 && !is_named {
            continue;
        }
        if let Some((far, at, long)) = find(&words[after.min(words.len())..], &name) {
            if name.chars().count() <= 3 && far > 0 {
                continue;
            }
            let score = (far, at, 9 - long);
            if best.as_ref().is_none_or(|(other, _)| score < *other) {
                best = Some((score, (surah, ayah)));
            }
        }
    }
    best.map(|(_, place)| place)
}

fn number(words: &[&str]) -> Option<u16> {
    const ONES: &[(&str, u16)] = &[
        ("واحد", 1), ("اولي", 1), ("اثنين", 2), ("ثانيه", 2), ("ثلاثه", 3), ("ثلاث", 3), ("اربعه", 4), ("اربع", 4), ("خمسه", 5), ("خمس", 5), ("سته", 6), ("ست", 6),
        ("سبعه", 7), ("سبع", 7), ("ثمانيه", 8), ("ثمان", 8), ("تسعه", 9), ("تسع", 9), ("عشره", 10), ("عشر", 10), ("عشرين", 20), ("ثلاثين", 30), ("اربعين", 40), ("خمسين", 50),
        ("ستين", 60), ("سبعين", 70), ("ثمانين", 80), ("تسعين", 90), ("ميه", 100), ("مئه", 100), ("مايه", 100), ("ميتين", 200), ("ميتان", 200),
    ];
    let mut sum = None;
    for word in words {
        let plain = word.strip_prefix('و').filter(|rest| rest.chars().count() > 2).unwrap_or(word);
        let value = word.parse().ok().or_else(|| ONES.iter().find(|(name, _)| *name == *word || *name == plain || *name == bare(word)).map(|(_, value)| *value));
        match value {
            Some(value) => sum = Some(sum.unwrap_or(0) + value),
            None if sum.is_some() => break,
            None => {}
        }
    }
    sum
}

fn reciter_in(words: &[&str]) -> Option<&'static Reciter> {
    RECITERS
        .iter()
        .flat_map(|one| one.said.iter().map(move |said| (one, normal(said))))
        .filter_map(|(one, said)| find(words, &said).map(|(far, ..)| (far, 9 - said.split(' ').count(), one)))
        .min_by_key(|(far, short, _)| (*far, *short))
        .map(|(.., one)| one)
}

/// What to do and what to show, or `None` when it isn't about the Quran.
/// `is_playing`: then "stop" and "go on" are meant for this too.
pub fn understand(text: &str, is_playing: bool, was_last: bool) -> Option<(Value, String)> {
    let text = normal(text);
    let words: Vec<&str> = text.split(' ').filter(|word| !word.is_empty()).collect();
    let has = |any: &[&str]| any.iter().any(|name| words.iter().any(|word| word == name || bare(word) == *name));
    let is_named = has(&["سوره", "سورت", "صوره", "صورت"]);
    let is_quran = is_named || has(&["قران", "القران", "ايه", "اية", "ايات", "مصحف", "تلاوه", "ختمه", "ورد", "وردي", "رتل", "تفسير", "تفسيرها", "حفظ", "تسميع", "سمعلي", "جزء"]);
    let reciter = reciter_in(&words);
    let order = |what: Value, shown: String| Some((what, shown));

    if has(&["تفسير", "تفسيرها", "فسر", "فسرها"]) {
        return order(json!({ "do": "tafsir" }), "التفسير".into());
    }
    if has(&["تجويد", "تجويت"]) {
        if has(&["علمني", "تعليم", "دروس", "درس", "قسم"]) {
            return order(json!({ "do": "open", "view": "tajweed" }), "دروس التجويد".into());
        }
        let is_on = !has(&["طفي", "اطفي", "وقف", "وكف", "شيل", "سد"]);
        return order(json!({ "do": "tajweed", "on": is_on }), if is_on { "ألوان التجويد" } else { "بدون ألوان" }.into());
    }
    if has(&["ورد", "وردي"]) {
        return order(json!({ "do": "wird" }), "ورد اليوم".into());
    }
    if has(&["ختمه", "ختمتي"]) {
        return order(json!({ "do": "open", "view": "khatma" }), "الختمة".into());
    }
    if has(&["حفظ", "تسميع", "سمعلي", "حفظي"]) && !is_named {
        return order(json!({ "do": "open", "view": "learn" }), "الحفظ".into());
    }
    if has(&["جزء"]) {
        if let Some(juz) = number(&words).filter(|juz| (1..=30).contains(juz)) {
            return order(json!({ "do": "juz", "juz": juz }), format!("الجزء {juz}"));
        }
    }
    let starts = has(&["شغل", "شغلي", "حط", "حطلي", "سمعني", "افتح", "اقرا", "رتل", "اريد"]);
    let place = (is_quran || reciter.is_some() || starts).then(|| surah_in(&words, is_named)).flatten();
    // Only while it plays, and never the computer's own loudness.
    if is_playing && !has(&["حاسبه", "كمبيوتر", "ويندوز", "جهاز"]) && has(&["صوت", "نصي", "علي", "اكتم"]) && place.is_none() && reciter.is_none() {
        if has(&["اكتم", "كتم"]) {
            return order(json!({ "do": "mute", "on": true }), "انكتم الصوت".into());
        }
        if has(&["رجع"]) {
            return order(json!({ "do": "mute", "on": false }), "رجع الصوت".into());
        }
        if let Some(percent) = number(&words).filter(|percent| *percent <= 100) {
            return order(json!({ "do": "volume", "to": f64::from(percent) / 100.0 }), format!("الصوت {percent}"));
        }
        if has(&["نصي", "ناصي", "نزل", "وطي", "خفف", "قلل", "هدي"]) {
            return order(json!({ "do": "volume", "by": -0.15 }), "نصيت الصوت".into());
        }
        if has(&["علي", "ارفع", "زيد", "كبر"]) {
            return order(json!({ "do": "volume", "by": 0.15 }), "عليت الصوت".into());
        }
    }
    if let Some((surah, mut ayah)) = place.filter(|_| is_quran || reciter.is_some()) {
        let after = words.iter().position(|word| ["ايه", "اية", "الايه", "الاية", "ايات"].contains(word));
        if let Some(asked) = after.and_then(|at| number(&words[at..])) {
            ayah = asked.clamp(1, AYAHS[surah as usize - 1]);
        }
        let mut shown = format!("سورة {}", SURAHS[surah as usize - 1]);
        if ayah > 1 {
            shown += &format!("، آية {ayah}");
        }
        if let Some(one) = reciter {
            shown += &format!(" · {}", one.name);
        }
        return order(json!({ "do": "play", "surah": surah, "ayah": ayah, "reciter": reciter.map(|one| one.id) }), shown);
    }
    if let Some(one) = reciter.filter(|_| is_quran || is_playing || has(&["بصوت", "القاري", "قاري"])) {
        return order(json!({ "do": "reciter", "reciter": one.id }), one.name.into());
    }
    let is_ayah = has(&["ايه", "اية"]);
    if (is_playing || is_ayah) && has(&["كرر", "كررها", "عيد", "عيدها", "اعد"]) {
        return order(json!({ "do": "repeat" }), "أعيد الآية".into());
    }
    if is_named && has(&["التاليه", "تاليه", "بعدها"]) {
        return order(json!({ "do": "surah", "by": 1 }), "السورة التالية".into());
    }
    if is_ayah && has(&["سابقه", "قبلها"]) || is_playing && has(&["سابقه", "قبلها"]) {
        return order(json!({ "do": "step", "by": -1 }), "الآية السابقة".into());
    }
    if is_ayah && has(&["تاليه", "بعدها"]) || is_playing && has(&["تاليه", "بعدها"]) {
        return order(json!({ "do": "step", "by": 1 }), "الآية التالية".into());
    }
    if is_playing && has(&["وكف", "وقف", "اوكف", "بوز", "اسكت", "ستوب"]) || is_quran && has(&["وكف", "وقف", "طفي", "سد"]) {
        return order(json!({ "do": "pause" }), "وكفت".into());
    }
    if !is_playing && was_last && has(&["كمل", "اكمل", "استمر"]) || is_quran && (starts || has(&["كمل", "اكمل"])) {
        return order(json!({ "do": "resume" }), "أكمل من وين وصلت".into());
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn orders() {
        let play = |surah: u8, ayah: u16, reciter: Option<&str>| json!({ "do": "play", "surah": surah, "ayah": ayah, "reciter": reciter });
        for (text, wanted) in [
            ("شغل سورة الكهف", Some(play(18, 1, None))),
            ("شغل سورة الكهف بصوت العفاسي.", Some(play(18, 1, Some("Alafasy_128kbps")))),
            ("سورة يس", Some(play(36, 1, None))),
            ("شغل سورة ياسين بصوت عبد الباسط", Some(play(36, 1, Some("Abdul_Basit_Murattal_64kbps")))),
            ("سورة ق", Some(play(50, 1, None))),
            ("شغل آية الكرسي", Some(play(2, 255, None))),
            ("سورة البقرة آية 50", Some(play(2, 50, None))),
            ("سورة البقرة الآية مية وخمسة وعشرين", Some(play(2, 125, None))),
            ("شغل سورة آل عمران", Some(play(3, 1, None))),
            ("شغل سوره الرحمان", Some(play(55, 1, None))),
            ("سورة المنافقين", Some(play(63, 1, None))),
            ("سورة الملك بصوت ماهر المعيقلي", Some(play(67, 1, Some("MaherAlMuaiqly128kbps")))),
            ("شغل سورة المالك، صوت المشاوي.", Some(play(67, 1, Some("Minshawy_Murattal_128kbps")))),
            ("آية الكرسي.", Some(play(2, 255, None))),
            ("شغل الجزء 30", Some(json!({ "do": "juz", "juz": 30 }))),
            ("شغل القرآن", Some(json!({ "do": "resume" }))),
            ("افتح الورد", Some(json!({ "do": "wird" }))),
            ("افتح دروس التجويد", Some(json!({ "do": "open", "view": "tajweed" }))),
            ("طفي التجويد", Some(json!({ "do": "tajweed", "on": false }))),
            ("وكف القرآن", Some(json!({ "do": "pause" }))),
            // Not ours: these stay with the music player and the computer.
            ("شغل وليد الشامي", None),
            ("نصي الصوت", None),
            ("شغل الأغنية", None),
            ("وكف", None),
            ("حول على السماعات", None),
            ("الأغنية التالية", None),
            ("شغل الفويس دكنك", None),
        ] {
            assert_eq!(understand(text, false, false).map(|(what, _)| what), wanted, "{text}");
        }
        for (text, wanted) in [("وكف", "pause"), ("كرر الآية", "repeat"), ("التالية", "step"), ("تفسير الآية", "tafsir"), ("نصي الصوت", "volume"), ("علي الصوت", "volume"), ("خلي الصوت 40", "volume"), ("اكتم الصوت", "mute"), ("رجع الصوت", "mute"), ("شغل سورة العلق بصوت الحصري", "play"), ("بصوت السديس", "reciter")] {
            assert_eq!(understand(text, true, true).map(|(what, _)| what["do"].clone()), Some(json!(wanted)), "{text}");
        }
        for (at, name) in SURAHS.iter().enumerate() {
            let (what, _) = understand(&format!("شغل سورة {name}"), false, false).unwrap();
            assert_eq!(what["surah"], json!(at + 1), "{name}");
        }
    }
}
