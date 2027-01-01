"""Packs the explanations: books.bin (one gzip for each surah of each book) and
words.gz (the root of every word). Run after data.py, in the folder with bk/<book>/<surah>.json
from github.com/spa5k/tafsir_api and morph.txt from github.com/mustafa0x/quran-morphology."""
import collections, gzip, json, re, sys
DATA = sys.argv[1]; Q = json.load(gzip.open(f'{DATA}/quran.gz')); S = Q['starts'] + [77432] if len(Q['starts']) == 6236 else Q['starts']
BOOKS = [('gharib', 'al-muyassar-fi-al-gharib'), ('qutayba', 'ar-gharib-al-quran-ibn-qutayba'), ('tahlil', 'tahlil-kalimat-al-qur-an'), ('irab', 'al-i-rab-al-muyassar'),
  ('mukhtasar', 'ar-tafsir-al-mukhtasar'), ('jalalayn', 'ar-tafsir-al-jalalayn'), ('saadi', 'ar-tafsir-as-saadi'), ('baghawi', 'ar-tafsir-al-baghawi'), ('kathir', 'ar-tafsir-ibn-kathir'), ('wasit', 'ar-tafsir-al-wasit'), ('tabari', 'ar-tafsir-al-tabari')]
def clean(text):
    text = re.sub(r'\[\[.*?\]\]', '', text, flags=re.S)          # the editors' footnotes
    text = re.sub(r'<[^>]+>', '', text).replace('\r', '')
    return re.sub(r'\n{3,}', '\n\n', re.sub(r'[ \t]+', ' ', text)).strip()
blobs = b''; index = {}
for name, folder in BOOKS:
    places = []; filled = 0
    for surah in Q['surahs']:
        rows = json.load(open(f'bk/{folder}/{surah["n"]}.json')); rows = rows if isinstance(rows, list) else rows['ayahs']
        by = {row['ayah']: clean(row['text']) for row in rows}
        if name == 'tahlil':                                         # only where it lines up word for word
            by = {a: x if x.count('•') == len(Q['text'][surah['first'] + a - 1].split(' ')) else '' for a, x in by.items()}
        out = []; seen = {}
        for ayah in range(1, surah['ayahs'] + 1):
            text = by.get(ayah, ''); filled += bool(text)
            if text and text in seen: out.append(seen[text])      # one passage for several ayahs
            else: seen[text] = ayah - 1; out.append(text)
        body = gzip.compress(json.dumps(out, ensure_ascii=False, separators=(',', ':')).encode(), 9, mtime=0)
        places.append([len(blobs), len(body)]); blobs += body
    index[name] = places; print(name, 'ayahs', filled, 'KB', sum(p[1] for p in places) >> 10)
head = json.dumps(index, separators=(',', ':')).encode()
open(f'{DATA}/books.bin', 'wb').write(len(head).to_bytes(4, 'little') + head + blobs); print('books MB', round(len(blobs) / 1e6, 1))
# roots
bare = lambda t: re.sub('[^\u0621-\u064a]', '', t.replace('\u0671', 'ا').replace('ٰ', ''))
words = collections.defaultdict(lambda: ['', '', '']); 
for line in open('morph.txt', encoding='utf8'):
    if not line.strip(): continue
    place, form, kind, about = line.rstrip('\n').split('\t'); s, a, w, _ = map(int, place.split(':')); one = words[s, a, w]; one[0] += form
    if (root := re.search(r'ROOT:([^|]+)', about)): one[1] = root[1]; one[2] = (re.search(r'LEM:([^|]+)', about) or [0, ''])[1]
roots = ['']; number = {'': 0}; out = []; odd = []; same = 0
i = 0
for surah in Q['surahs']:
    for ayah in range(1, surah['ayahs'] + 1):
        mine = Q['text'][i].split(' '); count = len(mine); i += 1
        theirs = [words[surah['n'], ayah, w] for w in range(1, 200) if (surah['n'], ayah, w) in words]
        if len(theirs) != count: odd.append((surah['n'], ayah, count, len(theirs)))
        joined = next((w for w in range(len(theirs)) if len(theirs) == count - 1 and bare(theirs[w][0]) == bare(mine[w]) + bare(mine[w + 1])), None)
        if joined is not None: theirs.insert(joined + 1, theirs[joined])   # "after what": one word there, two here
        for at in range(count):
            # 15:7 is the only place written with one word less here
            one = theirs[at if (surah['n'], ayah) != (15, 7) or at == 0 else at + 1] if at < len(theirs) else ['', '', '']
            same += bare(one[0]) == bare(mine[at]); root = one[1]
            if root not in number: number[root] = len(roots); roots.append(root)
            out.append(number[root])
print('words', len(out), 'same letters', same, 'odd ayahs', odd, 'roots', len(roots) - 1, 'with root', sum(r > 0 for r in out))
body = json.dumps({'roots': roots, 'of': out}, ensure_ascii=False, separators=(',', ':')).encode(); open(f'{DATA}/words.gz', 'wb').write(gzip.compress(body, 9, mtime=0))
# does the word-by-word analysis line up?
bad = []
i = 0
for surah in Q['surahs']:
    rows = {row['ayah']: row['text'] for row in json.load(open(f'bk/tahlil-kalimat-al-qur-an/{surah["n"]}.json'))['ayahs']} if isinstance(json.load(open(f'bk/tahlil-kalimat-al-qur-an/{surah["n"]}.json')), dict) else {row['ayah']: row['text'] for row in json.load(open(f'bk/tahlil-kalimat-al-qur-an/{surah["n"]}.json'))}
    for ayah in range(1, surah['ayahs'] + 1):
        if len(re.findall('•', rows.get(ayah, ''))) != len(Q['text'][i].split(' ')): bad.append((surah['n'], ayah))
        i += 1
print('analysis does not line up in', len(bad), bad[:8])
