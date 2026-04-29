import type { FileTreeNode, ListDirectoryResult, SearchFileContentItem } from '../types';

/**
 * 文件 / 目录树相关 IPC 封装。
 */

/** 仅拉取指定目录的一层子项（懒加载用） */
export async function listDirectoryChildren(dirPath: string): Promise<ListDirectoryResult> {
  console.log('[api:file] listDirectoryChildren 请求路径:', dirPath);
  const result = await window.electron.listDirectoryChildren(dirPath);
  console.log(
    '[api:file] listDirectoryChildren 完成, 条目数:',
    result.entries.length,
    '总计:',
    result.totalEntries,
    '截断:',
    result.truncated,
  );
  return result;
}

/** 根据路径构造根目录节点（名称取路径最后一段） */
/** 读取本地文件全文（UTF-8），用于 Monaco 展示 */
export async function readFileText(filePath: string): Promise<string> {
  console.log('[api:file] readFileText 请求:', filePath);
  const text = await window.electron.readFileText(filePath);
  console.log('[api:file] readFileText 完成, 长度:', text.length);
  return text;
}

/** 写入本地文件全文（UTF-8） */
export async function writeFileText(filePath: string, content: string): Promise<{ bytes: number }> {
  console.log('[api:file] writeFileText 请求:', filePath, '长度:', content.length);
  const ret = await window.electron.writeFileText({ filePath, content });
  console.log('[api:file] writeFileText 完成 bytes:', ret.bytes);
  return ret;
}

/** 按 glob 模式在目录中发现文件（阶段 1 先提供轻量实现） */
export async function findFiles(
  rootPath: string,
  pattern: string,
  limit = 200,
): Promise<string[]> {
  console.log('[api:file] findFiles root:', rootPath, 'pattern:', pattern, 'limit:', limit);
  const files = await window.electron.findFiles({ rootPath, pattern, limit });
  console.log('[api:file] findFiles 完成 count:', files.length);
  return files;
}

/** 按关键词搜索文本内容，返回命中文件与行号 */
export async function searchFileContent(
  rootPath: string,
  query: string,
  limit = 100,
): Promise<SearchFileContentItem[]> {
  console.log('[api:file] searchFileContent root:', rootPath, 'query:', query, 'limit:', limit);
  const rows = await window.electron.searchFileContent({ rootPath, query, limit });
  console.log('[api:file] searchFileContent 完成 count:', rows.length);
  return rows;
}

export function makeRootDirectoryNode(dirPath: string): FileTreeNode {
  const parts = dirPath.split(/[/\\]/).filter(Boolean);
  const last = parts[parts.length - 1];
  const name = last !== undefined ? last : dirPath;
  return {
    name,
    path: dirPath,
    type: 'directory',
    children: [],
  };
}
