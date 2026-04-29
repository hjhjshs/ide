export interface ElectronAPI {
  selectDirectory: () => Promise<string | null>;
  listDirectoryChildren: (dirPath: string) => Promise<ListDirectoryResult>;
  /** 主进程 UTF-8 读文件，失败时 Promise reject */
  readFileText: (filePath: string) => Promise<string>;
  /** 主进程 UTF-8 写文件，失败时 Promise reject */
  writeFileText: (payload: { filePath: string; content: string }) => Promise<{ bytes: number }>;
  /** 工作区文件发现（简化 glob） */
  findFiles: (payload: { rootPath: string; pattern: string; limit?: number }) => Promise<string[]>;
  /** 工作区文本检索（返回匹配行） */
  searchFileContent: (payload: {
    rootPath: string;
    query: string;
    limit?: number;
  }) => Promise<SearchFileContentItem[]>;
  agent: AgentElectronApi;
  chat: ChatElectronApi;
}

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  children: FileTreeNode[];
}

/** 主进程 listDirectoryChildren 的返回，与 preload 约定一致 */
export interface ListDirectoryResult {
  entries: FileTreeNode[];
  totalEntries: number;
  truncated: boolean;
}

export interface SearchFileContentItem {
  filePath: string;
  line: number;
  preview: string;
}

export interface ChatProviderConfig {
  id: string;
  name: string;
  provider: 'openai-compatible';
  baseURL: string;
  apiKey: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ChatModelProfilesState {
  activeProfileId: string | null;
  profiles: ChatProviderConfig[];
}

export interface ChatSession {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  modelSnapshot: string;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  status: 'streaming' | 'done' | 'error';
  createdAt: number;
  updatedAt: number;
  errorMessage?: string;
}

export interface StreamEventPayload {
  requestId: string;
  sessionId: string;
  messageId: string;
  delta?: string;
  errorMessage?: string;
}

export interface ChatSendMessageInput {
  sessionId: string;
  content: string;
  workspaceRoot?: string;
}

export interface ChatSendMessageAck {
  requestId: string;
  sessionId: string;
  messageId: string;
}

export interface ChatAbortStreamInput {
  requestId: string;
}

export interface ChatRenameSessionInput {
  sessionId: string;
  name: string;
}

export type TaskStatus =
  | 'queued'
  | 'planning'
  | 'executing'
  | 'waiting_permission'
  | 'retrying'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface AgentTaskStatusPayload {
  taskId: string;
  status: TaskStatus;
  result?: unknown;
  error?: unknown;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens?: number;
    costUsd?: number;
  };
}

export interface AgentTokenChunkPayload {
  taskId: string;
  requestId: string;
  sessionId: string;
  messageId: string;
  delta: string;
}

export interface AgentToolCallPayload {
  taskId: string;
  toolName: string;
  input?: unknown;
  durationMs?: number;
  success?: boolean;
}

export type PermissionMode =
  | 'readOnly'
  | 'planOnly'
  | 'askBeforeWrite'
  | 'askBeforeShell'
  | 'workspaceScoped';

export interface AgentPermissionRequestPayload {
  requestId: string;
  taskId: string;
  toolName: string;
  safetyLevel: 'write_risk' | 'exec_risk' | 'network_risk';
  summary: string;
  input?: unknown;
}

export interface AgentElectronApi {
  submitEvent: (input: unknown) => Promise<unknown>;
  cancelTask: (input: { taskId: string }) => Promise<{ ok: boolean }>;
  setPermissionMode: (input: { mode: PermissionMode }) => Promise<{ ok: boolean; mode: PermissionMode }>;
  decidePermission: (input: { requestId: string; allow: boolean }) => Promise<{ ok: boolean }>;
  onTaskStatus: (listener: (payload: AgentTaskStatusPayload) => void) => () => void;
  onTokenChunk: (listener: (payload: AgentTokenChunkPayload) => void) => () => void;
  onToolCallStart: (listener: (payload: AgentToolCallPayload) => void) => () => void;
  onToolCallEnd: (listener: (payload: AgentToolCallPayload) => void) => () => void;
  onPermissionRequest: (listener: (payload: AgentPermissionRequestPayload) => void) => () => void;
}

export interface ChatElectronApi {
  getConfig: () => Promise<ChatProviderConfig | null>;
  saveConfig: (config: ChatProviderConfig) => Promise<ChatProviderConfig>;
  listModelProfiles: () => Promise<ChatModelProfilesState>;
  upsertModelProfile: (config: ChatProviderConfig) => Promise<ChatProviderConfig>;
  setActiveModelProfile: (profileId: string) => Promise<ChatModelProfilesState>;
  deleteModelProfile: (profileId: string) => Promise<ChatModelProfilesState>;
  listSessions: () => Promise<ChatSession[]>;
  createSession: (name?: string) => Promise<ChatSession>;
  renameSession: (input: ChatRenameSessionInput) => Promise<ChatSession>;
  listMessages: (sessionId: string) => Promise<ChatMessage[]>;
  sendMessage: (input: ChatSendMessageInput) => Promise<ChatSendMessageAck>;
  abortStream: (input: ChatAbortStreamInput) => Promise<{ ok: boolean }>;
  onStreamDelta: (listener: (payload: StreamEventPayload) => void) => () => void;
  onStreamDone: (listener: (payload: StreamEventPayload) => void) => () => void;
  onStreamError: (listener: (payload: StreamEventPayload) => void) => () => void;
}

declare global {
  interface Window {
    electron: ElectronAPI;
  }
}

export {};
