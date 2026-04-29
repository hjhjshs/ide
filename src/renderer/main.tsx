/// <reference types="vite/client" />
import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
// eslint-disable-next-line import/no-unresolved
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
// eslint-disable-next-line import/no-unresolved
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
// eslint-disable-next-line import/no-unresolved
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
// eslint-disable-next-line import/no-unresolved
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
// eslint-disable-next-line import/no-unresolved
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

/**
 * 兼容较新 Node 版本：不再依赖 vite-plugin-monaco-editor，
 * 直接使用 Monaco 官方 ESM Worker 入口。
 */
(self as unknown as { MonacoEnvironment?: { getWorker: (_moduleId: string, label: string) => Worker } }).MonacoEnvironment =
  {
    getWorker(_moduleId: string, label: string): Worker {
      if (label === 'json') {
        return new jsonWorker();
      }
      if (label === 'css' || label === 'scss' || label === 'less') {
        return new cssWorker();
      }
      if (label === 'html' || label === 'handlebars' || label === 'razor') {
        return new htmlWorker();
      }
      if (label === 'typescript' || label === 'javascript') {
        return new tsWorker();
      }
      return new editorWorker();
    },
  };

loader.config({ monaco });
console.log('[renderer:main] Monaco loader 已指向本地 monaco-editor（ESM workers）');

function bootstrap(): void {
  const el = document.getElementById('root');
  if (!el) {
    console.error('[renderer:main] 缺少 #root 挂载点');
    return;
  }
  console.log('[renderer:main] 启动 React 渲染进程');
  createRoot(el).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

bootstrap();
