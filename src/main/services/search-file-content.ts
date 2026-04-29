import fs from 'node:fs';
import path from 'node:path';

export interface SearchFileContentInput {
  rootPath: string;
  query: string;
  limit?: number;
}

export interface SearchFileContentItem {
  filePath: string;
  line: number;
  preview: string;
}

const MAX_FILE_SIZE = 1024 * 1024;

function shouldSkipDir(name: string): boolean {
  if (name === '.git' || name === 'node_modules' || name === '.vite' || name === 'dist') {
    return true;
  }
  // Windows 系统目录，通常无读取权限
  if (name.startsWith('$') || name === 'System Volume Information' || name === 'Recovery') {
    return true;
  }
  return false;
}

function canReadAsText(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  const blocked = new Set([
    '.png',
    '.jpg',
    '.jpeg',
    '.gif',
    '.webp',
    '.zip',
    '.pdf',
    '.exe',
    '.dll',
    '.bin',
    '.woff',
    '.woff2',
    '.ttf',
    '.mp4',
  ]);
  return !blocked.has(ext);
}

export function searchFileContent(input: SearchFileContentInput): SearchFileContentItem[] {
  const rootPath = input.rootPath;
  const query = input.query.trim();
  if (!path.isAbsolute(rootPath)) {
    console.warn('[search-file-content] rootPath 非绝对路径:', rootPath);
    throw new Error('rootPath 必须为绝对路径');
  }
  if (!query) {
    throw new Error('query 不能为空');
  }
  const limit = Math.max(1, Math.min(1000, input.limit ?? 100));
  const result: SearchFileContentItem[] = [];

  const walk = (dirPath: string) => {
    if (result.length >= limit) {
      return;
    }
    let dirents: fs.Dirent[];
    try {
      dirents = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch (err) {
      console.warn('[search-file-content] readdir 失败，跳过目录:', dirPath, err);
      return;
    }

    for (const dirent of dirents) {
      if (result.length >= limit) {
        break;
      }
      const absPath = path.join(dirPath, dirent.name);
      if (dirent.isDirectory()) {
        if (shouldSkipDir(dirent.name)) {
          continue;
        }
        walk(absPath);
        continue;
      }
      if (!canReadAsText(absPath)) {
        continue;
      }
      let stat: fs.Stats;
      try {
        stat = fs.statSync(absPath);
      } catch {
        continue;
      }
      if (stat.size > MAX_FILE_SIZE) {
        continue;
      }
      let text = '';
      try {
        text = fs.readFileSync(absPath, 'utf8');
      } catch {
        continue;
      }
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i += 1) {
        if (!lines[i].includes(query)) {
          continue;
        }
        result.push({
          filePath: absPath,
          line: i + 1,
          preview: lines[i].slice(0, 240),
        });
        if (result.length >= limit) {
          break;
        }
      }
    }
  };

  walk(rootPath);
  console.log('[search-file-content] 完成 root=', rootPath, 'query=', query, 'count=', result.length);
  return result;
}

