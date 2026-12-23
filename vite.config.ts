import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  const rawBase = (process.env.VITE_BASE_PATH || '/').trim();
  const basePath = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const rootDir = import.meta.dirname ?? process.cwd();
  const publicVersionPath = path.resolve(rootDir, 'public/version.json');
  let baseVersionMeta: Record<string, unknown> = {
    version: '2026.1.1',
    titleBn: 'PSMS বাংলাদেশ — নতুন আপডেট',
    titleEn: 'PSMS Bangladesh — New Update',
    notesBn: ['পারফরম্যান্স ও নিরাপত্তা উন্নয়ন'],
    notesEn: ['Performance and security improvements'],
    mandatory: false,
  };
  try {
    if (fs.existsSync(publicVersionPath)) {
      baseVersionMeta = JSON.parse(fs.readFileSync(publicVersionPath, 'utf-8')) as Record<string, unknown>;
    }
  } catch {
    // fallback to defaults above
  }
  const appVersion = String(baseVersionMeta.version || '2026.1.1');
  const builtAtIso = new Date().toISOString();
  const isBuildMode = process.argv.includes('build');
  const buildId = isBuildMode
    ? `${appVersion}-${builtAtIso.replace(/[-:.TZ]/g, '').slice(0, 12)}`
    : String(baseVersionMeta.buildId || `${appVersion}-dev`);
  const effectiveReleasedAtIso = isBuildMode
    ? builtAtIso
    : String(baseVersionMeta.releasedAtIso || builtAtIso);

  return {
    base: basePath,
    define: {
      __PSMS_APP_VERSION__: JSON.stringify(appVersion),
      __PSMS_BUILD_ID__: JSON.stringify(buildId),
      __PSMS_BUILT_AT_ISO__: JSON.stringify(effectiveReleasedAtIso),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'official-app-icon.png',
          'favicon.ico',
          'favicon.png',
          'favicon-48x48.png',
          'favicon-32x32.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: basePath,
          name: 'School Management System (PSMS Bangladesh)',
          short_name: 'PSMS BD',
          description: 'Unified School Management System (Android App + Web Browser) with Central Admin, School Admin, Teacher & Guardian portals.',
          theme_color: '#0284c7',
          background_color: '#FFFFFF',
          display: 'standalone',
          orientation: 'any',
          scope: basePath,
          start_url: basePath,
          lang: 'bn',
          categories: ['education', 'productivity'],
          icons: [
            {
              src: `${basePath}pwa-192x192.png?v=20261204`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${basePath}pwa-512x512.png?v=20261204`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${basePath}pwa-maskable-512x512.png?v=20261204`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          skipWaiting: false,
          clientsClaim: true,
          maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,ico,png,svg,woff2}'],
          globIgnores: ['**/index.html', '**/*.html', '**/version.json', 'assets/aistudio/**'],
          navigateFallback: null,
          runtimeCaching: [
            {
              urlPattern: ({request}) =>
                request.mode === 'navigate' || request.destination === 'document',
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({url}) => /\/version\.json$/i.test(url.pathname),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({url}) => url.pathname.startsWith('/api/'),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({url}) =>
                /\/(?:favicon[^/]*|apple-touch-icon\.png|official-app-icon\.png|pwa-[^/]+\.png|manifest\.webmanifest)$/i.test(
                  url.pathname
                ),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'psms-site-icons-v2',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24,
                },
              },
            },
            {
              urlPattern: ({url}) => /\/data\/bd-locations\/.*\.(json|geojson)$/i.test(url.pathname),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'psms-bd-locations-v2024',
                expiration: {
                  maxEntries: 25,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
            {
              urlPattern: ({request}) => request.destination === 'image',
              handler: 'CacheFirst',
              options: {
                cacheName: 'psms-image-cache-v2',
                expiration: {
                  maxEntries: 100,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Copies src/assets into dist/, strips chat upload screenshots, and writes fresh dist/version.json.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const distAistudioAssets = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(distAistudioAssets)) {
            fs.rmSync(distAistudioAssets, {recursive: true, force: true});
          }
          if (fs.existsSync(distDir)) {
            const emittedManifest = {
              ...baseVersionMeta,
              version: appVersion,
              buildId,
              releasedAtIso: effectiveReleasedAtIso,
            };
            fs.writeFileSync(
              path.resolve(distDir, 'version.json'),
              JSON.stringify(emittedManifest, null, 2),
              'utf-8'
            );
          }
        },
      },
    ],
    optimizeDeps: {
      include: [
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'firebase/database',
        'firebase/app-check',
      ],
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname ?? process.cwd(), '.'),
      },
    },
    build: {
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id: string): string | undefined {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) {
              return 'vendor-react';
            }
            if (id.includes('/firebase/') || id.includes('/@firebase/')) {
              return 'vendor-firebase';
            }
            if (id.includes('/recharts/') || id.includes('/d3-') || id.includes('/victory-vendor/')) {
              return 'vendor-charts';
            }
            if (id.includes('/qrcode/') || id.includes('/jsqr/')) {
              return 'vendor-qr';
            }
            if (id.includes('/lucide-react/')) {
              return 'vendor-ui';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
