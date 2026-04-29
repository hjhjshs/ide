import { dialog, ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc-channels';

/**
 * 注册与系统对话框相关的 IPC。
 */
export function registerDialogIpc(): void {
  ipcMain.handle(IPC_CHANNELS.SELECT_DIRECTORY, async () => {
    console.log('[ipc:dialog] 收到 select-directory 请求');
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openDirectory'],
    });
    if (canceled) {
      console.log('[ipc:dialog] 用户取消选择目录');
      return null;
    }
    const chosen = filePaths[0];
    console.log('[ipc:dialog] 已选择目录:', chosen);
    return chosen;
  });
}
