#!/usr/bin/env python3
"""Finds a property named twice in one Swift type, which only a Mac would otherwise notice (App/ needs Apple's libraries). Exits 1 if there is one."""
import collections, glob, os, re, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); bad = 0
# a Mac won't build two files of the same name, even in different folders
for n, k in collections.Counter(os.path.basename(f) for f in glob.glob('App/*.swift') + glob.glob('Core/*.swift')).items():
    if k > 1: print(f'{n} is the name of {k} files'); bad = 1
# where the browser version differs, the phone's half is the one after #else
def clean(s): s = re.sub(r'#if os\(WASI\)\n(?:(?!#endif)[\s\S])*?(?=[ \t]*#else|[ \t]*#endif)', lambda m: '\n' * m.group().count('\n'), s); return re.sub(r'"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|//[^\n]*|/\*[\s\S]*?\*/', lambda m: '""' + '\n' * m.group().count('\n'), s)
def close(s, i):
    d = 0
    for j in range(i, len(s)):
        d += (s[j] in '{([') - (s[j] in '})]')
        if d == 0: return j
    return len(s)
for f in sorted(glob.glob('App/*.swift') + glob.glob('Core/*.swift')):
    s = clean(open(f).read())
    for m in re.finditer(r'\b(?:class|struct|enum|actor)\s+(\w+)[^{}\n]*\{', s):
        b = s[m.end():close(s, m.end() - 1)]; flat = ''; i = 0
        while i < len(b): # keep only what is directly inside
            if b[i] in '{([': j = close(b, i); flat += '()' + '\n' * b.count('\n', i, j); i = j + 1
            else: flat += b[i]; i += 1
        n = collections.Counter(); seen = s[:m.start()].rstrip().endswith('@Observable') or re.search(r'@Observable\s+(?:public\s+)?(?:final\s+)?$', s[:m.start()])
        # anything marked, or watched by the screen, has to be declared by itself
        for st in re.finditer(r'(@\w+(?:\(\))?\s+)?((?:private|public|internal|fileprivate|weak|static)(?:\(set\))?\s+)*\bvar\s+([^\n;]*)', flat):
            many = len([1 for q in re.split(r',(?![^<]*>)', st.group(3)) if re.match(r'\s*\w+\s*(?:[:=(]|$)', q)]) > 1
            if many and (seen or st.group(1)): print(f'{f}: {m.group(1)}: "{st.group(0).strip()[:60]}" needs a line for each'); bad = 1
        for st in re.finditer(r'((?:static|class)\s+)?\b(?:let|var)\s+([^\n;]*)', flat):
            for part in re.split(r',(?![^<]*>)', st.group(2)):
                k = re.match(r'\s*(\w+)\s*(?:[:=(]|$)', part)
                if k: n[(bool(st.group(1)), k.group(1))] += 1
        for (_, k), c in n.items():
            if c > 1: print(f'{f}: {m.group(1)}.{k} is declared {c} times'); bad = 1
# two things of the same name side by side
tops = collections.defaultdict(list)
for f in sorted(glob.glob('App/*.swift') + glob.glob('Core/*.swift')):
    s = clean(open(f).read()); d = 0; flat = ''
    for ch in s:
        if ch in '{([': d += 1
        if d == 0 or ch == '\n': flat += ch
        if ch in '})]': d -= 1; flat += ' '
    for m in re.finditer(r'(?:^|[\s;])(public\s+|private\s+|fileprivate\s+|final\s+|indirect\s+)*(?:class|struct|enum|actor|protocol|typealias)\s+(\w+)', flat):
        if 'private' not in m.group(0): tops[m.group(2)].append(f)
for k, l in tops.items():
    if len(l) > 1: print(f'{k} is the name of things in {l}'); bad = 1
# something private to one file, used by an extension in another
owned = {}; whole = {f: clean(open(f).read()) for f in glob.glob('App/*.swift') + glob.glob('Core/*.swift')}
for f, s in whole.items():
    for m in re.finditer(r'\b(?:class|struct|enum|extension)\s+(\w+)[^{}\n]*\{', s):
        for k in re.finditer(r'(?:@\w+(?:\([^)]*\))?\s+)*\bprivate\s+(?!\(set\))(?:static\s+|lazy\s+|weak\s+|final\s+)*(?:var|let|func)\s+(\w+)', s[m.end():close(s, m.end() - 1)]): owned.setdefault(m.group(1), {}).setdefault(k.group(1), set()).add(f)
for f, s in whole.items():
    for m in re.finditer(r'\bextension\s+(\w+)[^{}\n]*\{', s):
        b = s[m.end():close(s, m.end() - 1)]
        for k, at in owned.get(m.group(1), {}).items():
            if f not in at and re.search(r'(?<![\w.])(?:self\.)?' + k + r'\b(?!\s*:)', b) and not re.search(r'\b(?:let|var|func|for|in)\s+\(?(?:\w+,\s*)*' + k + r'\b|\b' + k + r'\s*[:,]|, ' + k + r'\s*=', b): print(f'{f}: extension {m.group(1)} uses {k}, which is private to {sorted(at)}'); bad = 1
print('names are fine' if not bad else ''); sys.exit(bad)
