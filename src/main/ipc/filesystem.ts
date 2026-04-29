import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc-channels';
import { findFilesByPattern } from '../services/find-files';
import { listDirectoryChildren } from '../services/file-tree';
import { readFileUtf8 } from '../services/read-file-text';
import { searchFileContent } from '../services/search-file-content';
import { writeFileUtf8 } from '../services/write-file-text';

/**
 * 注册文件系统相关 IPC（目录懒加载、读文件等）。
 */
export function registerFilesystemIpc(): void {
  ipcMain.handle(IPC_CHANNELS.LIST_DIRECTORY_CHILDREN, (_event, dirPath: string) => {
    console.log('[ipc:filesystem] list-directory-children:', dirPath);
    return listDirectoryChildren(dirPath);
  });

  ipcMain.handle(IPC_CHANNELS.READ_FILE_TEXT, (_event, filePath: string) => {
    console.log('[ipc:filesystem] read-file-text:', filePath);
    return readFileUtf8(filePath);
  });

  ipcMain.handle(IPC_CHANNELS.WRITE_FILE_TEXT, (_event, payload: { filePath: string; content: string }) => {
    console.log('[ipc:filesystem] write-file-text:', payload?.filePath);
    return writeFileUtf8(payload?.filePath ?? '', payload?.content ?? '');
  });

  ipcMain.handle(
    IPC_CHANNELS.FIND_FILES,
    (_event, payload: { rootPath: string; pattern: string; limit?: number }) => {
      console.log(
        '[ipc:filesystem] find-files root:',
        payload?.rootPath,
        'pattern:',
        payload?.pattern,
        'limit:',
        payload?.limit,
      );
      return findFilesByPattern({
        rootPath: payload?.rootPath ?? '',
        pattern: payload?.pattern ?? '**/*',
        limit: payload?.limit,
      });
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.SEARCH_FILE_CONTENT,
    (_event, payload: { rootPath: string; query: string; limit?: number }) => {
      console.log(
        '[ipc:filesystem] search-file-content root:',
        payload?.rootPath,
        'query:',
        payload?.query,
        'limit:',
        payload?.limit,
      );
      return searchFileContent({
        rootPath: payload?.rootPath ?? '',
        query: payload?.query ?? '',
        limit: payload?.limit,
      });
    },
  );
}
