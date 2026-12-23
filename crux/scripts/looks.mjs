// Does everything in the game exist in both looks, 3D and pixel art?   npm run looks
import { createServer } from 'vite';
const v = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } }); let ok = false;
try { ok = (await v.ssrLoadModule('/scripts/looks.ts')).ok; } finally { await v.close(); }
process.exit(ok ? 0 : 1);
