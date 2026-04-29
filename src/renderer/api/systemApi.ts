/**
 * 系统对话框等与系统壳层相关的 IPC 封装，UI 层只依赖本模块，不直接访问 window.electron。
 */

/** 打开系统目录选择对话框，返回所选路径；取消则为 null */
export async function selectDirectory(): Promise<string | null> {
  console.log('[api:system] 调用 selectDirectory');
  const dirPath = await window.electron.selectDirectory();
  console.log('[api:system] selectDirectory 结果:', dirPath ?? '(用户取消)');
  return dirPath;
}
