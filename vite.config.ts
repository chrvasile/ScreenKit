import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Exposes ScreenKit's version number (the "version" in package.json) to the app as a virtual module:
//   import appVersion from 'virtual:app-version'
// It's shown in the phone shell's ⋯ menu, so a bug report can say which ScreenKit it came from.
// The number goes up with every change pushed to main. Using a virtual module (rather than
// `define`) means the value is resolved the same reliable way in dev and in a build.
const appVersionPlugin = (): Plugin => {
  const virtualId = 'virtual:app-version';
  const resolvedId = '\0' + virtualId;
  return {
    name: 'app-version',
    resolveId(id) {
      if (id === virtualId) return resolvedId;
      return null;
    },
    load(id) {
      if (id !== resolvedId) return null;
      const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version?: string };
      return `export default ${JSON.stringify(pkg.version ?? '')};`;
    },
  };
};

export default defineConfig({
  plugins: [react(), appVersionPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // Vite warns when a built file is over 500 kB. Two files here are expected to be a little over:
    // the app itself (it carries the icon set) and the 3D engine for the iPhone Duo, which only
    // loads when a Duo is selected. Raising the limit keeps the build output quiet for newcomers,
    // while still warning if something grows well beyond today's sizes.
    chunkSizeWarningLimit: 800,
  },
});
