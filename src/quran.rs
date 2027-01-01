//! The text, as the King Fahd Complex publishes it, packed by `tools/data.py`.
//! It goes to the page as it is; nothing here ever changes a letter of it.
pub const TEXT: &[u8] = include_bytes!("../data/quran.gz");
/// Where each tajweed colour falls, from `tools/tajweed.mjs`.
pub const TAJWEED: &[u8] = include_bytes!("../data/tajweed.gz");
/// Examples for the lessons.
pub const EXAMPLES: &[u8] = include_bytes!("../data/examples.gz");
/// The root of every word.
pub const WORDS: &[u8] = include_bytes!("../data/words.gz");
/// Explanations, one packed piece for each surah of each book, from `tools/books.py`.
static BOOKS: &[u8] = include_bytes!("../data/books.bin");

pub fn book(id: &str, surah: usize) -> Option<&'static [u8]> {
    use std::collections::HashMap;
    use std::sync::OnceLock;
    type Places = HashMap<String, Vec<(usize, usize)>>;
    static PLACES: OnceLock<(Places, usize)> = OnceLock::new();
    let (places, start) = PLACES.get_or_init(|| {
        let long = u32::from_le_bytes([BOOKS[0], BOOKS[1], BOOKS[2], BOOKS[3]]) as usize;
        (serde_json::from_slice(&BOOKS[4..4 + long]).expect("the list of books"), 4 + long)
    });
    let (at, long) = *places.get(id)?.get(surah.checked_sub(1)?)?;
    BOOKS.get(start + at..start + at + long)
}

pub const TAFSIR: &[u8] = include_bytes!("../data/tafsir.gz");

pub struct Reciter {
    /// The folder at everyayah.com.
    pub id: &'static str,
    pub name: &'static str,
    pub style: &'static str,
    /// Ways people say the name.
    pub said: &'static [&'static str],
    /// When each word is said.
    pub times: Option<&'static [u8]>,
}

macro_rules! timed {
    ($id:literal, $name:literal, $style:literal, $said:expr) => {
        Reciter { id: $id, name: $name, style: $style, said: $said, times: Some(include_bytes!(concat!("../data/time-", $id, ".gz"))) }
    };
}
macro_rules! plain {
    ($id:literal, $name:literal, $style:literal, $said:expr) => {
        Reciter { id: $id, name: $name, style: $style, said: $said, times: None }
    };
}

pub const RECITERS: &[Reciter] = &[
    timed!("Alafasy_128kbps", "مشاري العفاسي", "مرتل", &["عفاسي", "مشاري"]),
    timed!("Abdul_Basit_Murattal_64kbps", "عبدالباسط عبدالصمد", "مرتل", &["عبدالباسط", "عبد الباسط"]),
    timed!("Abdul_Basit_Mujawwad_128kbps", "عبدالباسط عبدالصمد", "مجود", &["عبدالباسط مجود", "عبد الباسط مجود"]),
    timed!("Minshawy_Murattal_128kbps", "محمد صديق المنشاوي", "مرتل", &["منشاوي", "مشاوي", "منشاي"]),
    timed!("Minshawy_Mujawwad_192kbps", "محمد صديق المنشاوي", "مجود", &["منشاوي مجود"]),
    timed!("Husary_64kbps", "محمود خليل الحصري", "مرتل", &["حصري"]),
    timed!("Husary_Muallim_128kbps", "محمود خليل الحصري", "معلم", &["حصري معلم"]),
    timed!("Abdurrahmaan_As-Sudais_192kbps", "عبدالرحمن السديس", "مرتل", &["سديس"]),
    timed!("Saood_ash-Shuraym_128kbps", "سعود الشريم", "مرتل", &["شريم"]),
    timed!("Abu_Bakr_Ash-Shaatree_128kbps", "أبو بكر الشاطري", "مرتل", &["شاطري"]),
    timed!("Hani_Rifai_192kbps", "هاني الرفاعي", "مرتل", &["رفاعي"]),
    timed!("Mohammad_al_Tablaway_128kbps", "محمد الطبلاوي", "مرتل", &["طبلاوي"]),
    plain!("MaherAlMuaiqly128kbps", "ماهر المعيقلي", "مرتل", &["معيقلي", "ماهر"]),
    plain!("Yasser_Ad-Dussary_128kbps", "ياسر الدوسري", "مرتل", &["دوسري", "ياسر"]),
    plain!("Ghamadi_40kbps", "سعد الغامدي", "مرتل", &["غامدي"]),
    plain!("Nasser_Alqatami_128kbps", "ناصر القطامي", "مرتل", &["قطامي"]),
];

pub fn reciter(id: &str) -> Option<&'static Reciter> {
    RECITERS.iter().find(|one| one.id == id)
}

/// How many ayahs each surah has.
pub const AYAHS: [u16; 114] = [
    7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69,
    60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11,
    11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19,
    5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];

pub const SURAHS: [&str; 114] = [
    "الفاتحة", "البقرة", "آل عمران", "النساء", "المائدة", "الأنعام", "الأعراف", "الأنفال", "التوبة", "يونس", "هود", "يوسف", "الرعد",
    "إبراهيم", "الحجر", "النحل", "الإسراء", "الكهف", "مريم", "طه", "الأنبياء", "الحج", "المؤمنون", "النور", "الفرقان", "الشعراء",
    "النمل", "القصص", "العنكبوت", "الروم", "لقمان", "السجدة", "الأحزاب", "سبأ", "فاطر", "يس", "الصافات", "ص", "الزمر", "غافر", "فصلت",
    "الشورى", "الزخرف", "الدخان", "الجاثية", "الأحقاف", "محمد", "الفتح", "الحجرات", "ق", "الذاريات", "الطور", "النجم", "القمر",
    "الرحمن", "الواقعة", "الحديد", "المجادلة", "الحشر", "الممتحنة", "الصف", "الجمعة", "المنافقون", "التغابن", "الطلاق", "التحريم",
    "الملك", "القلم", "الحاقة", "المعارج", "نوح", "الجن", "المزمل", "المدثر", "القيامة", "الإنسان", "المرسلات", "النبأ", "النازعات",
    "عبس", "التكوير", "الانفطار", "المطففين", "الانشقاق", "البروج", "الطارق", "الأعلى", "الغاشية", "الفجر", "البلد", "الشمس", "الليل",
    "الضحى", "الشرح", "التين", "العلق", "القدر", "البينة", "الزلزلة", "العاديات", "القارعة", "التكاثر", "العصر", "الهمزة", "الفيل",
    "قريش", "الماعون", "الكوثر", "الكافرون", "النصر", "المسد", "الإخلاص", "الفلق", "الناس",
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_book_opens() {
        for id in ["gharib", "qutayba", "tahlil", "irab", "mukhtasar", "jalalayn", "saadi", "baghawi", "kathir", "wasit", "tabari"] {
            for surah in 1..=114 {
                assert!(book(id, surah).unwrap().starts_with(&[0x1f, 0x8b]), "{id} {surah}");
            }
        }
        assert!(book("kathir", 0).is_none() && book("kathir", 115).is_none() && book("none", 1).is_none());
    }

    #[test]
    fn counts_add_up() {
        assert_eq!(AYAHS.iter().map(|count| u32::from(*count)).sum::<u32>(), 6236);
    }
}
