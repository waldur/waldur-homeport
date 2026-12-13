import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { waldurBootSplash } from 'waldur-boot-splash/vite';

// Standalone dev serves at the root of its own port; dev:subpath under
// /expert-workspace/ for the root app's dev proxy, where nginx serves the
// production build.
export default defineConfig({
  base: process.env.DEV_SUBPATH ? '/expert-workspace/' : '/',
  plugins: [react(), tailwindcss(), waldurBootSplash()],
  server: {
    port: Number(process.env.EXPERT_WORKSPACE_PORT) || 5187,
  },
});
