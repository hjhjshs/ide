import { create } from 'zustand';
import type { FileTreeNode } from '../types';
import * as fileApi from '../api/fileApi';
import { guessMonacoLanguage } from '../lib/monacoLanguage';

/**
 * 跨栏共享状态：项目根、文件树、当前在 Monaco 中打开的文件与内容。
 */
export interface AppState {
  projectRootPath: string | null;
  fileTreeRoot: FileTreeNode | null;
  /** 当前在编辑器中展示的文件绝对路径；未选中时为 null */
  activeFilePath: string | null;
  /** Monaco 绑定文本 */
  editorContent: string;
  /** Monaco language id */
  editorLanguage: string;

  setProjectFromDirectory: (dirPath: string, root: FileTreeNode) => void;
  clearProject: () => void;
  /** 左侧点击文件时调用：IPC 读盘并更新编辑器状态 */
  loadActiveFile: (filePath: string) => Promise<void>;
}

export const useAppStore = create<AppState>((set) => ({
  projectRootPath: null,
  fileTreeRoot: null,
  activeFilePath: null,
  editorContent: '',
  editorLanguage: 'plaintext',

  setProjectFromDirectory: (dirPath: string, root: FileTreeNode) => {
    console.log('[store:useAppStore] 设置项目根路径:', dirPath);
    set({
      projectRootPath: dirPath,
      fileTreeRoot: root,
      activeFilePath: null,
      editorContent: '',
      editorLanguage: 'plaintext',
    });
  },

  clearProject: () => {
    console.log('[store:useAppStore] 清除项目');
    set({
      projectRootPath: null,
      fileTreeRoot: null,
      activeFilePath: null,
      editorContent: '',
      editorLanguage: 'plaintext',
    });
  },

  loadActiveFile: async (filePath: string) => {
    if (!filePath) {
      console.warn('[store:useAppStore] loadActiveFile 收到空路径，已忽略');
      return;
    }
    const language = guessMonacoLanguage(filePath);
    console.log('[store:useAppStore] 打开文件:', filePath, 'language:', language);
    set({
      activeFilePath: filePath,
      editorLanguage: language,
      editorContent: '// 正在加载…',
    });
    try {
      const content = await fileApi.readFileText(filePath);
      set({ editorContent: content });
    } catch (err) {
      console.error('[store:useAppStore] 读文件失败:', err);
      const msg = err instanceof Error ? err.message : String(err);
      set({
        editorContent: `// 无法加载该文件\n// ${msg.replace(/\n/g, '\n// ')}`,
        editorLanguage: 'plaintext',
      });
    }
  },
}));
