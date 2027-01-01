import json,re,os,glob,unicodedata
H=json.load(open('node_modules/@quran.ws/text/data/hafs.json')); L=H; W=H['words']; S=L['ayah_starts']+[len(W)]
Q=[v['text'] for s in json.load(open('node_modules/quran-json/dist/quran.json')) for v in s['verses']]
V=json.load(open('node_modules/quran-validator/data/quran-verses.json')); assert [v['id'] for v in V]==list(range(1,6237))
keys=[(s['number'],a+1) for s in L['surahs'] for a in range(s['ayah_count'])]; assert len(keys)==6236 and all((v['surah'],v['ayah'])==k for v,k in zip(V,keys))
M='\u06d6\u06d7\u06d8\u06d9\u06da\u06db\u06de\u06e9\u06e4'
# same source family: everything but pause marks must be equal
T=str.maketrans({'\u0657':'\u08f0','\u0656':'\u08f2','\u065e':'\u08f1','\u0640':None})
strip=lambda t:''.join(c for c in t.translate(T) if c not in M and c not in '\u200f\u200e\u00a0 \u2060\u200d\u200b\ufeff')
def soft(t):
    t=unicodedata.normalize('NFD',strip(t)); return sorted(t)
diff=[]
for i in range(6236):
    a=soft(''.join(W[S[i]:S[i+1]])); b=soft(Q[i])
    if a!=b: diff.append(i)
print('vs quran-json exact (letters+harakat):',6236-len(diff),'/ 6236'); 
import collections; C=collections.Counter()
for i in diff:
    a=collections.Counter(soft(''.join(W[S[i]:S[i+1]])));b=collections.Counter(soft(Q[i])); 
    for c,n in (a-b).items(): C['+'+unicodedata.name(c,hex(ord(c)))]+=n
    for c,n in (b-a).items(): C['-'+unicodedata.name(c,hex(ord(c)))]+=n
print(C.most_common(14))
for i in diff: print('  ',keys[i],' '.join(W[S[i]:S[i+1]])[:0], [ (x,y) for x,y in zip(W[S[i]:S[i+1]],Q[i].split()) if soft(x)!=soft(y)][:2])
# independent source: letters only
def rasm(t):
    t=unicodedata.normalize('NFD',t).replace('\u0671','\u0627').replace('\u06cc','\u064a').replace('\u0649','\u064a')
    return re.sub('[^\u0621-\u063a\u0641-\u064a]','',t).replace('\u0621','').replace('\u0640','')
bad=[i for i in range(6236) if rasm(''.join(W[S[i]:S[i+1]]))!=rasm(V[i]['text'])]
print('vs QUL letters:',6236-len(bad),'/ 6236'); 
for i in bad[:6]: print(keys[i],' '.join(W[S[i]:S[i+1]])[:120],'|',V[i]['text'][:120])
print('pages',len(L['page_starts']),'words',len(W))
json.dump([bad,diff],open('bad.json','w'))

import gzip
import sys
OUT=sys.argv[1].rstrip('/')+'/'
def put(name,obj): 
    b=json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode(); open(OUT+name+'.gz','wb').write(gzip.compress(b,9,mtime=0)); print(name,len(b)//1024,'KB ->',len(gzip.compress(b,9))//1024)
json.dump([S],open('S.json','w'))
al={}
for f in sorted(glob.glob('al/*.json')):
    t=open(f).read()
    if not t.startswith('['): t=t[t.index('\n[')+1:]
    al[os.path.basename(f)[:-5]]=json.loads(t)
for n,d in al.items():
    by={(x['surah'],x['ayah']):x.get('segments') or [] for x in d}; out=[]; none=0; odd=0
    for i,k in enumerate(keys):
        N=S[i+1]-S[i]; row=[]; last=-1; end=0
        for a,b,s,e in by.get(k,[]):
            if k==(15,7) and a>0: a-=1   # written as one word in the King Fahd text
            a=min(a,N-1)
            if s<last: odd+=1; continue
            if row and row[-2]==a: end=max(end,e); continue
            row+=[a,s]; last=s; end=max(end,e)
        if not row: none+=1
        out.append(row+[end] if row else [])
    print(n,'ayahs without timing',none,'out of order',odd); put('time-'+n,out)
ms=L['mark_types']; before={};after={}
print(ms)
for w,t in L['marks']:
    (before if ms[t]['side']=='before' else after).setdefault(w,[]).append(ms[t])
lines=set(L['line_starts']); 
text=[]
for i in range(6236):
    ws=[]
    for w in range(S[i],S[i+1]):
        x=W[w]
        for m in before.get(w,[]): x=m['sign']+'\u00a0'+x
        for m in after.get(w,[]): x+= ('\u00a0' if m['kind'] in('sajdah',) else '')+m['sign']
        ws.append(x)
    text.append(' '.join(ws))
put('quran',{'text':text,'plain':[' '.join((x or '-').replace(' ','') for x in L['rasm_imlai'][S[i]:S[i+1]]) for i in range(6236)],
 'surahs':[{'n':s['number'],'name':s['name_ar'],'place':s['revelation'],'ayahs':s['ayah_count'],'first':s['first_ayah'],'basmalah':s['has_basmalah']} for s in L['surahs']],
 'starts':S,'pages':L['page_starts'],'lines':L['line_starts'],'juz':L['juz_starts'],'hizb':L['hizb_starts'],'rub':L['rubu_al_hizb_starts'],
 'sajdah':sorted({w for w,t in L['marks'] if ms[t]['kind']=='sajdah'})})
taf=[]
for s in range(1,115):
    d=json.load(open(f'taf/{s}.json')); d=d if isinstance(d,list) else d['ayahs']; taf+=[a['text'].strip() for a in sorted(d,key=lambda a:a['ayah'])]
assert len(taf)==6236; print('empty tafsir',[keys[i] for i,t in enumerate(taf) if not t][:10]); put('tafsir',taf)
