// Saves are long and repeat themselves a lot, and browsers only spare a few megabytes for them. This squeezes the text
// down by pointing back at anything already said. It is quick enough to run while the game is being played.
const MARK = 'Z1', MIN = 6, FAR = 32000, BASE = 32; // everything written stays clear of control codes and half characters
const plain = (s: string) => s.replace(/[^\x00-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

/** JSON text in, shorter text out. */
export function pack(json: string): string {
  const s = plain(json), n = s.length, b = new Uint8Array(n + 4); for (let i = 0; i < n; i++) b[i] = s.charCodeAt(i);
  const last = new Int32Array(1 << 16).fill(-1), out: string[] = []; let buf = new Uint16Array(8192), k = 0, from = 0, i = 0;
  const put = (v: number) => { if (k === buf.length) { out.push(String.fromCharCode(...buf)); k = 0; } buf[k++] = v + BASE; };
  const flush = (len: number, back: number) => {
    // how many letters come as they are (7 bits), how long the repeat after them is (8 bits), and where it was
    let lits = i - from;
    while (lits > 127) { put(127 << 8); for (let q = 0; q < 127; q += 2) put(b[from + q] | ((q + 1 < 127 ? b[from + q + 1] : 0) << 7)); from += 127; lits -= 127; }
    put((lits << 8) | len); if (len) put(back); for (let q = 0; q < lits; q += 2) put(b[from + q] | ((q + 1 < lits ? b[from + q + 1] : 0) << 7));
  };
  while (i < n - MIN) {
    const h = (Math.imul(b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24), 0x9e3779b1) ^ Math.imul(b[i + 4] | (b[i + 5] << 8), 0x85ebca6b)) >>> 16, p = last[h]; last[h] = i;
    let len = 0; if (p >= 0 && i - p < FAR) while (len < 255 && i + len < n && b[p + len] === b[i + len]) len++;
    if (len < MIN) { i++; continue; }
    flush(len, i - p); i += len; from = i;
  }
  i = n; flush(0, 0); out.push(String.fromCharCode(...buf.subarray(0, k)));
  return MARK + n.toString(36) + '|' + out.join('');
}

/** The other way. Saves from before this existed are plain JSON and come back untouched. */
export function unpack(t: string): string {
  if (!t.startsWith(MARK)) return t;
  const bar = t.indexOf('|'), n = parseInt(t.slice(MARK.length, bar), 36), b = new Uint8Array(n); let k = 0, i = bar + 1;
  const get = () => t.charCodeAt(i++) - BASE;
  while (i < t.length) {
    const head = get(), lits = head >> 8, len = head & 255, back = len ? get() : 0;
    for (let q = 0; q < lits; q += 2) { const v = get(); b[k++] = v & 127; if (q + 1 < lits) b[k++] = v >> 7; }
    for (let q = 0; q < len; q++, k++) b[k] = b[k - back];
  }
  if (k !== n) throw new Error('This save is damaged');
  let s = ''; for (let q = 0; q < n; q += 8192) s += String.fromCharCode(...b.subarray(q, Math.min(n, q + 8192)));
  return s;
}
