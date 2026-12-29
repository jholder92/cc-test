// The sponsors' logos and slogans, drawn by the web game's own code and kept as pictures for the phone. Needs the dev server: node tools/brands.cjs
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); await p.goto(process.env.GYM_SITE || 'http://localhost:5173/', { waitUntil: 'domcontentloaded' });
  const out = await p.evaluate(async () => {
    const { drawLogo } = await import('/src/world/logos.ts'), { BRANDS } = await import('/src/content/brands.ts'), o = {}, W = 1056, H = 240;
    for (const q of BRANDS) for (const kind of ['brand', 'slogan']) {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = q.bg; g.fillRect(0, 0, W, H);
      if (kind === 'brand') drawLogo(g, q, W / 2, H / 2, W * .84, H * .72);
      else { g.fillStyle = q.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 78; do { g.font = `italic 700 ${s}px Georgia, serif`; s -= 2; } while (g.measureText(q.slogan).width > W * .88 && s > 18); g.fillText(q.slogan, W / 2, H * .52); }
      o[`${kind}_${q.id}`] = c.toDataURL('image/webp', .9);
    }
    return o;
  });
  for (const k in out) fs.writeFileSync(path.join(__dirname, '../Data/pics', k + '.webp'), Buffer.from(out[k].split(',')[1], 'base64')); console.log(Object.keys(out).length, 'pictures'); await b.close();
})();
