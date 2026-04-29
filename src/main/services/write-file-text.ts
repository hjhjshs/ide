import fs from 'node:fs';
import path from 'node:path';

/**
 * 以 UTF-8 覆盖写入文件；若父目录不存在会先创建。
 * 仅允许绝对路径，避免相对路径写入到不可预期位置。
 */
export function writeFileUtf8(absPath: string, content: string): { bytes: number } {
  if (!path.isAbsolute(absPath)) {
    console.warn('[write-file-text] 拒绝非绝对路径:', absPath);
    throw new Error('路径必须为绝对路径');
  }
  if (typeof content !== 'string') {
    console.warn('[write-file-text] 内容不是字符串，路径:', absPath);
    throw new Error('写入内容必须是字符串');
  }

  const dir = path.dirname(absPath);
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(absPath, content, { encoding: 'utf8' });
    const bytes = Buffer.byteLength(content, 'utf8');
    console.log('[write-file-text] 写入完成:', absPath, 'bytes=', bytes);
    return { bytes };
  } catch (err) {
    console.error('[write-file-text] 写入失败:', absPath, err);
    throw new Error('写入文件失败');
  }
}

