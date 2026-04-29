import { registerDialogIpc } from './dialog';
import { registerFilesystemIpc } from './filesystem';
import { registerChatIpc } from './chat';

/**
 * 在 app ready 时调用一次，集中注册所有 IPC handler。
 */
export function setupIPC(): void {
  console.log('[ipc] 开始注册 IPC 处理器');
  registerDialogIpc();
  registerFilesystemIpc();
  registerChatIpc();
  console.log('[ipc] IPC 处理器注册完成');
}
