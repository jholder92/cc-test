"""Keeps the English and general parts of the language library that Swift brings along, and leaves out every other language's. Used by build.sh.
   python3 words.py <lib_FoundationICU.a> <out.dat>"""
import re, struct, sys
d = open(sys.argv[1], 'rb').read(); i = d.find(b'CmnD') - 12; b = d[i:]
h = struct.unpack('<H', b[:2])[0]; n = struct.unpack('<I', b[h:h + 4])[0]; toc = [struct.unpack('<II', b[h + 4 + 8 * k:h + 12 + 8 * k]) for k in range(n)]
names = [b[h + a:b.index(b'\0', h + a)].decode() for a, _ in toc]
general = {'root', 'pool', 'res_index', 'supplementalData', 'likelySubtags', 'numberingSystems', 'metadata', 'plurals', 'pluralRanges', 'dayPeriods', 'genderList', 'timezoneTypes', 'keyTypeData', 'windowsZones', 'metaZones', 'zoneinfo64', 'currencyNumericCodes', 'icustd', 'icuver', 'grammaticalFeatures', 'units', 'tzdbNames'}
def keep(p):
    f = p.split('/')[-1]; s, _, x = f.rpartition('.')
    if p.count('/') > 1 and p.split('/')[1] in ('translit', 'rbnf'): return s in ('root', 'res_index', 'pool') and p.split('/')[1] == 'rbnf'
    if x == 'res': return s in general or re.fullmatch(r'en(_(001|GB|US|150))?', s) is not None
    if x == 'brk': return s in ('char', 'word', 'line', 'sent', 'title')
    return x in ('icu', 'nrm') and s not in ('unames', 'cnvalias')
kept = []
for k, (_, o) in enumerate(toc):
    if keep(names[k]):
        e = toc[k + 1][1] if k + 1 < n else struct.unpack('<I', b'\0' * 4)[0]; assert e > o, 'the last one is never English'; kept.append((names[k], b[h + o:h + e]))
at = 4 + 8 * len(kept); heads = []; words = b''
for nm, _ in kept: heads.append(at + len(words)); words += nm.encode() + b'\0'
at += len(words); pad = lambda v: (16 - (h + v) % 16) % 16; gap = pad(at); at += gap; table = b''; body = b''
for (nm, c), w in zip(kept, heads): table += struct.pack('<II', w, at + len(body)); c += b'\0' * (-len(c) % 16); body += c
open(sys.argv[2], 'wb').write(b[:h] + struct.pack('<I', len(kept)) + table + words + b'\0' * gap + body); print('words kept', len(kept), 'of', n, round(len(body) / 1e6, 1), 'MB')
