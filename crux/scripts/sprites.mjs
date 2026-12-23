// Draws the flat pictures for the pixel look. node scripts/sprites.mjs
import { createServer } from 'vite';
const v = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
try { await v.ssrLoadModule('/scripts/sprites.ts'); } finally { await v.close(); }
process.exit(0);
