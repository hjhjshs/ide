import { defineConfig } from 'vite';

// https://vitejs.dev/config
// 与 @electron-forge/plugin-vite 的 preload 构建合并：产物写入 .vite/build。
// 禁止使用 index.js，否则与主进程 bundle 同名，并发构建会互相覆盖。
export default defineConfig({
  build: {
    rollupOptions: {
      external: ['electron'],
      output: {
        entryFileNames: 'preload.js',
      },
    },
  },
});
