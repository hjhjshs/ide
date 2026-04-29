import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../shared/ipc-channels';

contextBridge.exposeInMainWorld('electron', {
  selectDirectory: () => ipcRenderer.invoke(IPC_CHANNELS.SELECT_DIRECTORY),
  listDirectoryChildren: (dirPath: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIST_DIRECTORY_CHILDREN, dirPath),
  readFileText: (filePath: string) => ipcRenderer.invoke(IPC_CHANNELS.READ_FILE_TEXT, filePath),
  writeFileText: (payload: { filePath: string; content: string }) =>
    ipcRenderer.invoke(IPC_CHANNELS.WRITE_FILE_TEXT, payload),
  findFiles: (payload: { rootPath: string; pattern: string; limit?: number }) =>
    ipcRenderer.invoke(IPC_CHANNELS.FIND_FILES, payload),
  searchFileContent: (payload: { rootPath: string; query: string; limit?: number }) =>
    ipcRenderer.invoke(IPC_CHANNELS.SEARCH_FILE_CONTENT, payload),
  agent: {
    submitEvent: (input: unknown) => ipcRenderer.invoke(IPC_CHANNELS.AGENT_SUBMIT_EVENT, input),
    cancelTask: (input: { taskId: string }) => ipcRenderer.invoke(IPC_CHANNELS.AGENT_CANCEL_TASK, input),
    setPermissionMode: (input: { mode: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.AGENT_SET_PERMISSION_MODE, input),
    decidePermission: (input: { requestId: string; allow: boolean }) =>
      ipcRenderer.invoke(IPC_CHANNELS.AGENT_PERMISSION_DECISION, input),
    onTaskStatus: (listener: (payload: unknown) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: unknown) => listener(payload);
      ipcRenderer.on(IPC_CHANNELS.AGENT_TASK_STATUS, handler);
      return () => ipcRenderer.off(IPC_CHANNELS.AGENT_TASK_STATUS, handler);
    },
    onTokenChunk: (listener: (payload: unknown) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: unknown) => listener(payload);
      ipcRenderer.on(IPC_CHANNELS.AGENT_TOKEN_CHUNK, handler);
      return () => ipcRenderer.off(IPC_CHANNELS.AGENT_TOKEN_CHUNK, handler);
    },
    onToolCallStart: (listener: (payload: unknown) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: unknown) => listener(payload);
      ipcRenderer.on(IPC_CHANNELS.AGENT_TOOL_CALL_START, handler);
      return () => ipcRenderer.off(IPC_CHANNELS.AGENT_TOOL_CALL_START, handler);
    },
    onToolCallEnd: (listener: (payload: unknown) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: unknown) => listener(payload);
      ipcRenderer.on(IPC_CHANNELS.AGENT_TOOL_CALL_END, handler);
      return () => ipcRenderer.off(IPC_CHANNELS.AGENT_TOOL_CALL_END, handler);
    },
    onPermissionRequest: (listener: (payload: unknown) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: unknown) => listener(payload);
      ipcRenderer.on(IPC_CHANNELS.AGENT_PERMISSION_REQUEST, handler);
      return () => ipcRenderer.off(IPC_CHANNELS.AGENT_PERMISSION_REQUEST, handler);
    },
  },
  chat: {
    getConfig: () => ipcRenderer.invoke(IPC_CHANNELS.CHAT_GET_CONFIG),
    saveConfig: (config: unknown) => ipcRenderer.invoke(IPC_CHANNELS.CHAT_SAVE_CONFIG, config),
    listModelProfiles: () => ipcRenderer.invoke(IPC_CHANNELS.CHAT_LIST_MODEL_PROFILES),
    upsertModelProfile: (config: unknown) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHAT_UPSERT_MODEL_PROFILE, config),
    setActiveModelProfile: (profileId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHAT_SET_ACTIVE_MODEL_PROFILE, profileId),
    deleteModelProfile: (profileId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHAT_DELETE_MODEL_PROFILE, profileId),
    listSessions: () => ipcRenderer.invoke(IPC_CHANNELS.CHAT_LIST_SESSIONS),
    createSession: (name?: string) => ipcRenderer.invoke(IPC_CHANNELS.CHAT_CREATE_SESSION, name),
    renameSession: (input: unknown) => ipcRenderer.invoke(IPC_CHANNELS.CHAT_RENAME_SESSION, input),
    listMessages: (sessionId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHAT_LIST_MESSAGES, sessionId),
    sendMessage: (input: unknown) => ipcRenderer.invoke(IPC_CHANNELS.CHAT_SEND_MESSAGE, input),
    abortStream: (input: unknown) => ipcRenderer.invoke(IPC_CHANNELS.CHAT_ABORT_STREAM, input),
    // 统一返回取消订阅函数，避免渲染层重复注册导致监听器泄漏。
    onStreamDelta: (listener: (payload: unknown) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: unknown) => listener(payload);
      ipcRenderer.on(IPC_CHANNELS.CHAT_STREAM_DELTA, handler);
      return () => ipcRenderer.off(IPC_CHANNELS.CHAT_STREAM_DELTA, handler);
    },
    onStreamDone: (listener: (payload: unknown) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: unknown) => listener(payload);
      ipcRenderer.on(IPC_CHANNELS.CHAT_STREAM_DONE, handler);
      return () => ipcRenderer.off(IPC_CHANNELS.CHAT_STREAM_DONE, handler);
    },
    onStreamError: (listener: (payload: unknown) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: unknown) => listener(payload);
      ipcRenderer.on(IPC_CHANNELS.CHAT_STREAM_ERROR, handler);
      return () => ipcRenderer.off(IPC_CHANNELS.CHAT_STREAM_ERROR, handler);
    },
  },
});
