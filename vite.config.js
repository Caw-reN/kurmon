import { defineConfig } from 'vite'
import { env } from 'node:process'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'url'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Dapatkan versi dari package.json dan informasi Git commit
let appVersion = 'v2.1.0';
let gitCommit = 'dev';
let gitDateStr = '';
let gitTimeStr = '';

try {
  const pkg = JSON.parse(readFileSync('./package.json', 'utf8'));
  appVersion = `v${pkg.version || '2.1.0'}`;
  gitCommit = /^[0-9a-f]{7,40}$/i.test(env.DEPLOY_COMMIT || '')
    ? env.DEPLOY_COMMIT.slice(0, 12)
    : execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  const commitDate = env.DEPLOY_COMMIT_DATE || execSync('git log -1 --format=%cd --date=iso', { encoding: 'utf8' }).trim();
  const d = new Date(commitDate || Date.now());
  gitDateStr = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
  gitTimeStr = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).replace('.', ':') + ' WIB';
} catch {
  if (/^[0-9a-f]{7,40}$/i.test(env.DEPLOY_COMMIT || '')) {
    gitCommit = env.DEPLOY_COMMIT.slice(0, 12);
    const d = new Date(env.DEPLOY_COMMIT_DATE || '');
    if (!Number.isNaN(d.getTime())) {
      gitDateStr = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
      gitTimeStr = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).replace('.', ':') + ' WIB';
    }
  }
}

// https://vite.dev/config/
const buildDir = resolve('dist');

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __GIT_COMMIT__: JSON.stringify(gitCommit),
    __GIT_DATE__: JSON.stringify(gitDateStr),
    __GIT_TIME__: JSON.stringify(gitTimeStr),
    __GIT_DATETIME__: JSON.stringify(`${gitDateStr}, ${gitTimeStr}`),
    __GIT_FULL_DETAIL__: JSON.stringify(gitCommit === 'dev' ? 'Commit tidak tersedia' : `Update ${gitDateStr || 'tanggal tidak tersedia'}${gitTimeStr ? `, ${gitTimeStr}` : ''} (${gitCommit})`),
  },
  plugins: [
    tailwindcss(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'apple-touch-icon.png',
        'robots.txt',
        'icon-192x192.png',
        'icon-512x512.png',
        'icon-maskable-192x192.png',
        'icon-maskable-512x512.png'
      ],
      workbox: {
        importScripts: ['/sw-push.js'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        globIgnores: ['maskot/**', 'icons/**'],
        manifestTransforms: [
          (entries) => {
            const html = readFileSync(resolve(buildDir, 'index.html'), 'utf8');
            const shell = new Set(Array.from(html.matchAll(/(?:src|href)="\/(assets\/[^"]+)"/g), ([, asset]) => asset));
            const manifest = JSON.parse(readFileSync(resolve(buildDir, '.vite/manifest.json'), 'utf8'));
            const visited = new Set();
            const addRoute = (key) => {
              if (visited.has(key)) return;
              visited.add(key);
              const chunk = manifest[key];
              if (!chunk) return;
              shell.add(chunk.file);
              chunk.css?.forEach((file) => shell.add(file));
              chunk.imports?.forEach(addRoute);
            };
            addRoute('src/pages/LandingPage.jsx');
            return {
              manifest: entries.filter(({ url }) => !url.startsWith('assets/') || shell.has(url)),
              warnings: [],
            };
          },
        ],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && (
              /^\/assets\/[^/]+-[\w-]+\.(?:js|css|png|svg|woff2?)$/.test(url.pathname)
              || url.pathname.startsWith('/maskot/')
              || url.pathname.startsWith('/icons/')
            ),
            handler: 'CacheFirst',
            options: {
              cacheName: 'on-demand-assets',
              expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && (
              url.pathname === '/api/data/public-hero' || url.pathname === '/api/data/public-brand-image'
            ),
            handler: 'CacheFirst',
            options: {
              cacheName: 'public-brand-cache',
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      manifest: {
        name: 'KG2School',
        short_name: 'KG2School',
        description: 'KG2School — Sistem Informasi Akademik dan Monitoring Kehadiran Sekolah',
        theme_color: '#064e3b',
        background_color: '#064e3b',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: '/',
        scope: '/',
        lang: 'id',
        categories: ['education', 'productivity'],
        icons: [
          {
            src: '/icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/icon-maskable-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable'
          },
          {
            src: '/icon-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          },
          {
            src: '/apple-touch-icon.png',
            sizes: '180x180',
            type: 'image/png',
            purpose: 'any'
          }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'html2canvas': 'html2canvas-pro',
    },
  },
  build: {
    outDir: buildDir,
    manifest: true,
    chunkSizeWarningLimit: 1000,
    target: 'es2020',
    // Jangan generate sourcemap di production — menghemat waktu build dan ukuran output
    sourcemap: false,
    // Jangan hitung compressed size saat build — mempercepat proses build
    reportCompressedSize: false,
    // Split CSS per chunk — setiap halaman hanya muat CSS yang dibutuhkan (dari satu 344KB → banyak file kecil)
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Core React runtime — most cached chunk
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) return 'react';
          // React Router
          if (id.includes('node_modules/react-router')) return 'router';
          // Zustand state management
          if (id.includes('node_modules/zustand')) return 'zustand';
          // Heavy Excel/file libs — split into separate chunks for optimal caching
          if (id.includes('node_modules/exceljs')) return 'fileHelper-excel';
          if (id.includes('node_modules/xlsx')) return 'fileHelper-xlsx';
          if (id.includes('node_modules/file-saver')) return 'fileHelper-saver';
          // PDF generation — split heavy tools so they are loaded on-demand only
          if (id.includes('node_modules/html2canvas')) return 'pdf-html2canvas';
          if (id.includes('node_modules/pdf-lib')) return 'pdf-lib';
          // TanStack virtual list
          if (id.includes('node_modules/@tanstack')) return 'tanstack';
          // DOMPurify for sanitization
          if (id.includes('node_modules/dompurify') || id.includes('node_modules/purify')) return 'dompurify';
          // QR code
          if (id.includes('node_modules/qrcode')) return 'qrcode';
          // Recharts & D3 sengaja TIDAK diberi manual chunk: grup manual Rolldown ikut menarik dependensi
          // bersama (termasuk React core) ke chunk grafik sehingga 370 KB grafik di-preload di semua halaman.
          // Biarkan Rolldown memecahnya otomatis bersama komponen grafik yang di-lazy-load.
          // AdminApp, maps (leaflet/react-leaflet), and dashboard charts/logs are lazy-loaded via React.lazy()
          // — let Rolldown split them automatically so shared app/runtime helpers are never hoisted into heavy chunks
          // and preloaded on public pages.
          // @fontsource-variable tidak dipakai lagi — pastikan tidak masuk bundle
          if (id.includes('@fontsource-variable')) return undefined;
        },
      },
    },
  },
  server: {
    host: true,
    port: Number(env.VITE_PORT || 6677),
    cors: true,
    watch: {
      ignored: ['**/data/**']
    },
    // SEC-14 FIX: Security headers untuk dev server
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(self), geolocation=(self), microphone=(), payment=()',
      'X-XSS-Protection': '1; mode=block',
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4174',
        changeOrigin: true,
        ws: false,
      },
    },
  },
  // SEC-14 FIX: Security headers untuk preview server (production-like)
  preview: {
    host: true,
    port: Number(env.VITE_PORT || 6677),
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(self), geolocation=(self), microphone=(), payment=()',
      'X-XSS-Protection': '1; mode=block',
      'Content-Security-Policy': [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval'",  // Diperlukan untuk React dev
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https:",
        "connect-src 'self' http://localhost:* http://127.0.0.1:*",
        "frame-ancestors 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; '),
    },
  },
})

