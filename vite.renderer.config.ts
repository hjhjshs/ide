import { defineConfig } from 'vite';
import path from 'node:path';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: path.resolve(__dirname, 'src/renderer'),
  plugins: [
    react(),
  ],
  build: {
    /** 相对 Vite `root`（src/renderer），避免 monaco 插件把绝对 outDir 拼进 root 路径 */
    outDir: '../../.vite/renderer/main_window',
    rollupOptions: {
      input: path.resolve(__dirname, 'src/renderer/index.html'),
    },
  },
  server: {
    // 支持热更新
    hmr: true,
    // 允许从外部访问（Electron 需要）
    host: '127.0.0.1',
  },
});
