import path from 'path';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type PluginOption } from 'vite';
import svgr from 'vite-plugin-svgr';

import { waldurBootSplash } from 'waldur-boot-splash/vite';

import { collectMicroApps } from './scripts/micro-apps-registry.mjs';
import phosphorWeightsPlugin from './vite-plugin-phosphor-weights.js';
import reactDisplayNamePlugin from './vite-plugin-react-displayname.js';

// Tailwind is imported by src/index.tsx for the real app bundle;
// .storybook/main.ts registers its own instance for Storybook.
// Where each micro-app's own dev server listens (its vite.config.ts): from
// MICRO_APPS_PORT_BASE, 5180 by default, so that two checkouts on one
// machine can each run their own set.
const microAppPort = (offset: number) =>
  Number(process.env.MICRO_APPS_PORT_BASE || 5180) + offset;

// The micro-apps registry the quick shortcuts menu reads. The image writes
// it at build time from the apps it holds (Dockerfile); the dev server lists
// every apps/* member, read again on each request so a package.json edit
// shows without a restart. See docs/micro-apps.md.
const microAppsRegistry = (): PluginOption => ({
  name: 'waldur-micro-apps-registry',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url?.split('?')[0] !== '/micro-apps.json') {
        next();
        return;
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(collectMicroApps()));
    });
  },
});

const plugins: PluginOption[] = [
  microAppsRegistry(),
  react(),
  tailwindcss(),
  svgr({
    include: '**/*.svg',
    svgrOptions: {
      dimensions: false,
      plugins: ['@svgr/plugin-svgo', '@svgr/plugin-jsx'],
    },
  }),
  phosphorWeightsPlugin(),
  reactDisplayNamePlugin(),
  waldurBootSplash({ defaultName: 'Waldur' }),
];

// Worktrees nested under this checkout hold full copies of the repo; only
// paths below this checkout are tested, so a server started from inside a
// worktree still watches its own files. Same rule as .storybook/main.ts.
const ROOT = import.meta.dirname;
const WORKTREES = `${path.sep}.claude${path.sep}worktrees${path.sep}`;
const isNestedWorktree = (file: string) =>
  file.startsWith(ROOT) && file.slice(ROOT.length).includes(WORKTREES);

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src/'),
    },
  },
  server: {
    watch: {
      // Agent worktrees are full checkouts (node_modules, .yarn cache);
      // watching them exhausts the inotify limit (ENOSPC). A
      // `**/.claude/worktrees/**` glob also matched every file of a server
      // started inside a worktree, so its edits never reached the browser.
      ignored: [isNestedWorktree],
    },
    proxy: {
      '/api': {
        target:
          process.env.VITE_PROXY_TARGET ||
          process.env.VITE_API_URL ||
          'http://localhost:8000',
        changeOrigin: true,
        secure: process.env.VITE_PROXY_SECURE !== 'false',
      },
      // RabbitMQ web-STOMP for the realtime module. Production exposes it at
      // /rmqws-stomp on the API host (Caddy/ingress); dev serves the same path
      // here so the client needs no environment-specific configuration.
      '/rmqws-stomp': {
        target: process.env.VITE_STOMP_WS_URL || 'ws://localhost:15674',
        ws: true,
        rewrite: (path) => path.replace(/^\/rmqws-stomp/, '/ws'),
      },
      // apps/micro-app-poc's own dev server, reachable at this same
      // subpath in production (see docs/micro-apps.md). Requires it
      // running separately with its base set to match — see its
      // dev:subpath script. ws: true forwards its own Vite HMR client,
      // same as /rmqws-stomp above. Hardcoded to this one app for now;
      // generalizing to every apps/* member (each on its own dev port)
      // would need a small discoverable ports registry, not worth it
      // until there's a second real one.
      '/micro-app-poc': {
        target: `http://localhost:${microAppPort(0)}`,
        changeOrigin: true,
        ws: true,
      },
      // apps/provider-calls, same arrangement (its dev:subpath script).
      '/provider-calls': {
        target: `http://localhost:${microAppPort(1)}`,
        changeOrigin: true,
        ws: true,
      },
      // apps/my-infrastructure, same arrangement.
      '/my-infrastructure': {
        target: `http://localhost:${microAppPort(2)}`,
        changeOrigin: true,
        ws: true,
      },
      // apps/ai-inference, same arrangement (its dev:subpath script).
      '/ai-inference': {
        target: `http://localhost:${microAppPort(3)}`,
        changeOrigin: true,
        ws: true,
      },
      // apps/infosystem-costs and apps/infosystem-resilience, same
      // arrangement (their dev:subpath scripts).
      '/infosystem-costs': {
        target: `http://localhost:${microAppPort(4)}`,
        changeOrigin: true,
        ws: true,
      },
      '/infosystem-resilience': {
        target: `http://localhost:${microAppPort(5)}`,
        changeOrigin: true,
        ws: true,
      },
      // apps/call-designer, same arrangement (its dev:subpath script).
      '/call-designer': {
        target: 'http://localhost:5186',
        changeOrigin: true,
        ws: true,
      },
      // apps/expert-workspace, same arrangement (its dev:subpath script).
      // EXPERT_WORKSPACE_PORT moves it, for a machine where 5187 is taken.
      '/expert-workspace': {
        target: `http://localhost:${process.env.EXPERT_WORKSPACE_PORT || 5187}`,
        changeOrigin: true,
        ws: true,
      },
      // apps/applicant-workspace, same arrangement (its dev:subpath script).
      // APPLICANT_WORKSPACE_PORT moves it, for a machine where 5188 is taken.
      '/applicant-workspace': {
        target: `http://localhost:${process.env.APPLICANT_WORKSPACE_PORT || 5188}`,
        changeOrigin: true,
        ws: true,
      },
    },
  },
  plugins,
  css: {
    preprocessorOptions: {
      scss: {
        silenceDeprecations: [
          'import',
          'abs-percent',
          'function-units',
          'color-functions',
          'slash-div',
          'global-builtin',
          'if-function',
        ],
      },
    },
  },
  define: {
    global: 'globalThis',
  },
  optimizeDeps: {
    // Imported only by the call E2EE worker, so the dev server would find it
    // when the first encrypted call starts and reload the page, ending it.
    include: ['livekit-client/e2ee-worker'],
  },
  build: {
    sourcemap: true,
  },
});
