import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { waldurBootSplash } from 'waldur-boot-splash/vite';

// Same shape as apps/micro-app-poc: standalone dev serves at the root of its
// own port; dev:subpath serves under /infosystem-resilience/ for the root app's dev
// proxy, matching where nginx serves the production build.
export default defineConfig({
  base: process.env.DEV_SUBPATH ? '/infosystem-resilience/' : '/',
  plugins: [react(), tailwindcss(), waldurBootSplash()],
  server: {
    // MICRO_APPS_PORT_BASE moves every micro-app dev server together, so
    // two checkouts on one machine can each run their own.
    port: Number(process.env.MICRO_APPS_PORT_BASE || 5180) + 5,
  },
});
