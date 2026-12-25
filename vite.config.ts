import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, './package.json'), 'utf8'),
) as { version?: string };

const base = process.env.VITE_BASE_PATH || '/';

/** Tells the service worker which files make up this build, and gives each build its own version */
function listFilesForOffline(): Plugin {
  let out = 'dist';
  return {
    name: 'list-files-for-offline',
    apply: 'build',
    configResolved(config) {
      out = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const worker = path.join(out, 'sw.js');
      if (!fs.existsSync(worker)) return;
      const files = fs
        .readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => path.relative(out, path.join(f.parentPath, f.name)).split(path.sep).join('/'))
        .sort();
      const version = createHash('sha256');
      for (const f of files) version.update(f).update(fs.readFileSync(path.join(out, f)));
      const code = fs
        .readFileSync(worker, 'utf8')
        .replace("'__VERSION__'", JSON.stringify(version.digest('hex').slice(0, 12)))
        .replace("['__FILES__']", JSON.stringify(files.map((f) => `./${f}`)));
      fs.writeFileSync(worker, code);
    },
  };
}

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version || '1.3.0'),
  },
  plugins: [react(), tailwindcss(), listFilesForOffline()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'zustand'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    // Whole pages are walked through; a busy machine must not turn that into a failed release
    testTimeout: 20_000,
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
