import fs from 'node:fs';
import path from 'node:path';

export interface FindFilesInput {
  rootPath: string;
  pattern: string;
  limit?: number;
}

/**
 * 将简单 glob（支持 * 与 **）转换为正则。
 * 这里保持轻量实现，满足 IDE 基础文件发现能力。
 */
function globToRegExp(pattern: string): RegExp {
  const normalized = pattern.replace(/\\/g, '/');
  const escaped = normalized.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const withDouble = escaped.replace(/\*\*/g, '::DOUBLE_STAR::');
  const withSingle = withDouble.replace(/\*/g, '[^/]*');
  const finalPattern = withSingle.replace(/::DOUBLE_STAR::/g, '.*');
  return new RegExp(`^${finalPattern}$`, 'i');
}

function shouldSkipDir(name: string): boolean {
  return name === '.git' || name === 'node_modules' || name === '.vite' || name === 'dist';
}

export function findFilesByPattern(input: FindFilesInput): string[] {
  const rootPath = input.rootPath;
  if (!path.isAbsolute(rootPath)) {
    console.warn('[find-files] rootPath 非绝对路径:', rootPath);
    throw new Error('rootPath 必须为绝对路径');
  }
  const limit = Math.max(1, Math.min(5000, input.limit ?? 200));
  const matcher = globToRegExp(input.pattern || '**/*');
  const result: string[] = [];

  const walk = (dirPath: string) => {
    if (result.length >= limit) {
      return;
    }
    let dirents: fs.Dirent[];
    try {
      dirents = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch (err) {
      console.warn('[find-files] readdir 失败，跳过目录:', dirPath, err);
      return;
    }

    for (const dirent of dirents) {
      if (result.length >= limit) {
        break;
      }
      const absPath = path.join(dirPath, dirent.name);
      const relPath = path.relative(rootPath, absPath).replace(/\\/g, '/');
      if (dirent.isDirectory()) {
        if (shouldSkipDir(dirent.name)) {
          continue;
        }
        walk(absPath);
        continue;
      }
      if (matcher.test(relPath)) {
        result.push(absPath);
      }
    }
  };

  walk(rootPath);
  console.log('[find-files] 完成 root=', rootPath, 'pattern=', input.pattern, 'count=', result.length);
  return result;
}

