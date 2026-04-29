import fs from 'node:fs';
import path from 'node:path';

/** 编辑器单次打开上限，避免超大文件拖垮主进程与 IPC */
const MAX_FILE_BYTES = 4 * 1024 * 1024;

/**
 * 以 UTF-8 读取本地文件文本（仅用于渲染进程展示）。
 * @throws 非文件、过大、读盘失败时抛出带说明的 Error
 */
export function readFileUtf8(absPath: string): string {
  if (!path.isAbsolute(absPath)) {
    console.warn('[read-file-text] 拒绝非绝对路径:', absPath);
    throw new Error('路径必须为绝对路径');
  }

  let st: fs.Stats;
  try {
    st = fs.statSync(absPath);
  } catch (err) {
    console.warn('[read-file-text] stat 失败:', absPath, err);
    throw new Error('无法访问该路径');
  }

  if (!st.isFile()) {
    console.warn('[read-file-text] 不是普通文件:', absPath);
    throw new Error('不是可打开的文件');
  }

  if (st.size > MAX_FILE_BYTES) {
    console.warn('[read-file-text] 文件过大:', absPath, 'size=', st.size);
    throw new Error(`文件超过 ${(MAX_FILE_BYTES / 1024 / 1024).toFixed(0)}MB，暂不在编辑器中打开`);
  }

  try {
    const text = fs.readFileSync(absPath, { encoding: 'utf8' });
    console.log('[read-file-text] 已读取:', absPath, '字符长度:', text.length);
    return text;
  } catch (err) {
    console.error('[read-file-text] readFile 失败:', absPath, err);
    throw new Error('读取文件内容失败');
  }
}
