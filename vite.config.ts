import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Synthetic browser profiles and native database clusters are generated here.
  // Git ignores them, but Vite's filesystem watcher does not read .gitignore.
  server: {
    watch: { ignored: ['**/.cache/**'] },
    fs: {
      // fs.deny replaces Vite's defaults: retain every existing protection.
      deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**', '**/.cache/**'],
    },
  },
  plugins: [
    {
      name: 'gymforce-deny-private-artifact-requests',
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          const pathname = request.url?.split('?', 1)[0] ?? '';
          let decodedPath: string;
          try {
            decodedPath = decodeURIComponent(pathname);
          } catch {
            next();
            return;
          }

          // Reject private paths before Vite can serve the SPA fallback for a missing file.
          if (/(^|[/\\])\.cache([/\\]|$)/i.test(decodedPath)) {
            response.statusCode = 403;
            response.end('Forbidden');
            return;
          }
          next();
        });
      },
    },
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['pwa.svg'],
      manifest: {
        name: 'Gym Attendance and Membership Management',
        short_name: 'Gym Attendance',
        description: 'Private gym management and public member check-in.',
        theme_color: '#0b0d14',
        background_color: '#0b0d14',
        display: 'standalone',
        icons: [
          {
            src: '/pwa.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
});
