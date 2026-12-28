import { defineConfig, loadEnv, normalizePath } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const here = (path: string) => normalizePath(fileURLToPath(new URL(path, import.meta.url)));

/* The extension reuses the web app's code, but its session has to live in
   chrome.storage: the service worker has no localStorage. Every import of
   src/lib/supabase.ts therefore gets extension/src/supabase.ts instead. */
function extensionSupabase(): Plugin {
  const original = here('../src/lib/supabase.ts');
  let swapped = false;
  return {
    name: 'extension-supabase',
    enforce: 'pre',
    async resolveId(source, importer) {
      if (!importer || !/(^|\/)supabase$/.test(source)) return null;
      const resolved = await this.resolve(source, importer, { skipSelf: true });
      if (resolved?.id !== original) return null;
      swapped = true;
      return here('./src/supabase.ts');
    },
    buildEnd(error) {
      if (!error && !swapped) throw new Error("The app's Supabase client was not replaced with the extension's.");
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, here('..'), 'VITE_'), ...process.env };
  for (const key of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']) {
    if (!env[key]) throw new Error(`${key} is not set: the extension would have nothing to sign in to.`);
  }
  return {
    root: here('.'),
    envDir: here('..'),
    publicDir: here('./public'),
    plugins: [extensionSupabase(), react()],
    // The root postcss.config.js loads Tailwind, which the popup doesn't use.
    css: { postcss: {} },
    build: {
      outDir: here('../dist-extension'),
      emptyOutDir: true,
      target: 'chrome116',
      modulePreload: false,
      rollupOptions: {
        input: { popup: here('./popup.html'), background: here('./src/background.ts') },
        output: {
          // The manifest names background.js, so entry files keep plain names.
          entryFileNames: '[name].js',
          chunkFileNames: 'assets/[name].js',
          assetFileNames: 'assets/[name][extname]',
        },
      },
    },
  };
});
