import fs from 'node:fs';
import path from 'node:path';

/** 文件树节点（与渲染层约定结构；目录在懒加载场景下 children 先为空，展开后再填充） */
export type FileTreeNode = {
  name: string;
  path: string;
  type: 'directory' | 'file';
  children: FileTreeNode[];
};

/** 单次列目录的最大条目数（防止单文件夹数万文件拖垮 IPC / DOM；不隐藏目录，只分页式截断） */
const MAX_ENTRIES_PER_LIST = 8000;

/** 与 VS Code 资源管理器类似：单层扫描结果 */
export type ListDirectoryResult = {
  entries: FileTreeNode[];
  /** 目录下实际条目总数（含未返回的） */
  totalEntries: number;
  /** 是否因 MAX_ENTRIES_PER_LIST 截断 */
  truncated: boolean;
};

/**
 * 只读取一层目录（不递归），用于懒加载树。
 * 不跳过 node_modules 等目录；需要看内容时展开即可，成本只在展开那一层。
 */
export function listDirectoryChildren(dirPath: string): ListDirectoryResult {
  let dirents: fs.Dirent[];
  try {
    dirents = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch (err) {
    console.warn('[file-tree] readdir 失败:', dirPath, err);
    return { entries: [], totalEntries: 0, truncated: false };
  }

  const totalEntries = dirents.length;
  const sorted = [...dirents].sort((a, b) => {
    const aDir = a.isDirectory();
    const bDir = b.isDirectory();
    if (aDir !== bDir) {
      return aDir ? -1 : 1;
    }
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });

  const slice = sorted.slice(0, MAX_ENTRIES_PER_LIST);
  const truncated = totalEntries > slice.length;

  if (truncated) {
    console.warn(
      '[file-tree] 单层条目过多已截断，展示前',
      MAX_ENTRIES_PER_LIST,
      '项，共',
      totalEntries,
      '项。路径:',
      dirPath,
    );
  }

  const entries: FileTreeNode[] = slice.map((d) => {
    const childPath = path.join(dirPath, d.name);
    const isDir = d.isDirectory();
    return {
      name: d.name,
      path: childPath,
      type: isDir ? 'directory' : 'file',
      children: [],
    };
  });

  if (truncated) {
    const omitted = totalEntries - entries.length;
    entries.push({
      name: `…（本层还有 ${omitted} 项未列出，可后续做「加载更多」或虚拟列表）`,
      path: '',
      type: 'file',
      children: [],
    });
  }

  return { entries, totalEntries, truncated };
}
