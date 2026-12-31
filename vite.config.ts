import { defineConfig } from 'vite';
import { resolve } from 'path';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import react from '@vitejs/plugin-react';

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Never inline assets: small font subsets would become data: URIs, which `font-src 'self'` blocks.
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        background: resolve(__dirname, 'src/background/background.ts'),
        app: resolve(__dirname, 'src/app/main.tsx')
      },
      output: {
        entryFileNames: (chunkInfo) => {
          const facadeModuleId = chunkInfo.facadeModuleId;
          if (facadeModuleId?.includes('background')) {
            return 'background/background.js';
          }
          if (facadeModuleId?.includes('app')) {
            return 'app/app.js';
          }
          return '[name].js';
        },
        chunkFileNames: 'chunks/[name].[hash].js',
        assetFileNames: (assetInfo) => {
          const name = assetInfo.name || '';
          if (name.includes('app') && name.endsWith('.css')) {
            return 'app/app.css';
          }
          if (name.endsWith('.css')) {
            return 'css/[name].[hash][extname]';
          }
          return 'assets/[name].[hash][extname]';
        }
      }
    },
    // Disable minification for debugging
    minify: false,
    sourcemap: true
  },
  plugins: [
    react(),
    viteStaticCopy({
      targets: [
        {
          src: 'manifest.json',
          dest: ''
        },
        {
          src: 'icons/*',
          dest: 'icons'
        },
        {
          src: 'assets/*',
          dest: 'assets'
        },
        {
          // The bundled fonts' licences (SIL OFL 1.1) have to ship with them.
          src: 'node_modules/@fontsource/nunito/LICENSE',
          dest: 'licenses',
          rename: 'Nunito-OFL.txt'
        },
        {
          src: 'node_modules/@fontsource/jetbrains-mono/LICENSE',
          dest: 'licenses',
          rename: 'JetBrainsMono-OFL.txt'
        },
        {
          src: 'src/app/index.html',
          dest: 'app'
        }
      ]
    })
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    }
  },
  // Ensure proper handling of Chrome Extension APIs
  define: {
    global: 'globalThis'
  }
});