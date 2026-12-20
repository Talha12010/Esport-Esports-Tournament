import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

declare const process: { cwd: () => string };

const srcDir = `${process.cwd().replace(/\\/g, '/')}/src`;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const target = env.VITE_PROXY_TARGET || 'http://localhost:8000';

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': srcDir,
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': { target, changeOrigin: true },
        '/broadcasting': { target, changeOrigin: true },
        '/storage': { target, changeOrigin: true },
      },
    },
    preview: {
      port: 4173,
    },
  };
});
