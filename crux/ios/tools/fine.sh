#!/bin/bash
# Builds finer copies of the Blender models than the browser game uses, then serves a copy of the browser game that shows them,
# so tools/export.cjs can write them out for the phone. Nothing in src/ changes.
#   ios/tools/fine.sh <empty folder>          then: GYM_SITE=http://localhost:5180 node ios/tools/export.cjs people props
set -e
to=$(cd "$1" && pwd); game=$(cd "$(dirname "$0")/../.." && pwd); cd "$to"
cp -r "$game/src" src; for f in public node_modules index.html package.json tsconfig.json; do ln -sfn "$game/$f" "$f"; done
cat > vite.config.ts <<V
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ base: './', plugins: [react()], cacheDir: '$to/cache', server: { fs: { strict: false } } });
V
export GYM_MODELS="$to/src/models"
# every set goes to a file of its own, so two can be made at once
printf '%s\n' "3 soft" "3 things" "3 gear" "3 fittings" "3 people" "3 heads" "2.5 facilities" "2.5 retail" "2.5 shop" "3 friends" | GAME="$game" xargs -P2 -L1 bash -c 'GYM_DETAIL=$0 ${PYTHON:-python} "$GAME/blender/build.py" $1'
node node_modules/vite/bin/vite.js --port 5180 --strictPort
