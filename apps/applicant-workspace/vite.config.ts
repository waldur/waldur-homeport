import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { waldurBootSplash } from 'waldur-boot-splash/vite';

// Standalone dev serves at the root of its own port; dev:subpath under
// /applicant-workspace/ for the root app's dev proxy, where nginx serves the
// production build.
export default defineConfig({
  base: process.env.DEV_SUBPATH ? '/applicant-workspace/' : '/',
  plugins: [react(), tailwindcss(), waldurBootSplash()],
  server: {
    port: Number(process.env.APPLICANT_WORKSPACE_PORT) || 5188,
  },
});
