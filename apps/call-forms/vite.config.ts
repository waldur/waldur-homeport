import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { waldurBootSplash } from 'waldur-boot-splash/vite';

// dev serves at the root of its own port; dev:subpath under /call-forms/ for
// the root app's dev proxy, where nginx serves the production build.
export default defineConfig({
  base: process.env.DEV_SUBPATH ? '/call-forms/' : '/',
  plugins: [react(), tailwindcss(), waldurBootSplash()],
  server: {
    port: 5186,
  },
});
