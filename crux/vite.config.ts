import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 6000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@babylonjs')) return 'babylon';
          if (id.includes('react')) return 'react';
          // the Blender models, in a few files rather than one huge one
          if (/src\/models\/(food|facilities)\.json/.test(id)) return 'kit-food';
          if (/src\/models\/(faces|hair|hats)\/|src\/models\/(tops|coats|limbs)\.json/.test(id)) return 'kit-people';
          if (id.includes('src/models/rex.json')) return; // only fetched when one turns up
          if (/src\/models\/[a-z]+\.json/.test(id)) return 'kit-gym';
        },
      },
    },
  },
  server: { host: true },
});
