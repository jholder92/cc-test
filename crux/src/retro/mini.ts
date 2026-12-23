// Letters three pixels wide and five high, for the smallest signs.
const ROWS: Record<string, string> = {
  A: '757555', B: '656566', C: '744447', D: '655556', E: '746447', F: '746444', G: '745557', H: '557555', I: '722227', J: '111157', K: '556655', L: '444447', M: '577555', N: '755555', O: '755557', P: '656444', Q: '755573', R: '656655', S: '747117', T: '722222', U: '555557', V: '555552', W: '555775', X: '552255', Y: '557222', Z: '712447',
  0: '755557', 1: '262227', 2: '717447', 3: '717117', 4: '557111', 5: '747117', 6: '747557', 7: '711222', 8: '757557', 9: '757117', '&': '252556', '-': '007000', '.': '000002', "'": '220000', '!': '222202', '£': '364647', '+': '027200',
};
/** the pixels of a word, top left at 0,0; `w` is how wide it comes out. Five rows: the third of the six above is dropped for letters that repeat it. */
export function mini(s: string) {
  const at: [number, number][] = []; let x = 0;
  for (const ch of s.toUpperCase()) { const r = ROWS[ch]; if (r) { const rows = [r[0], r[1], r[2], r[4], r[5]]; rows.forEach((d, y) => { const b = parseInt(d, 8); for (let i = 0; i < 3; i++) if (b & (4 >> i)) at.push([x + i, y]); }); } x += ch === ' ' ? 2 : 4; }
  return { w: Math.max(0, x - 1), h: 5, at };
}
