import type {
  ChatAbortStreamInput,
  ChatMessage,
  ChatModelProfilesState,
  ChatProviderConfig,
  ChatRenameSessionInput,
  ChatSendMessageAck,
  ChatSendMessageInput,
  ChatSession,
  StreamEventPayload,
} from '../types';

function isNoHandlerError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  return text.includes('No handler registered');
}

function legacyConfigToState(config: ChatProviderConfig | null): ChatModelProfilesState {
  if (!config) {
    return { activeProfileId: null, profiles: [] };
  }
  const now = Date.now();
  const normalized: ChatProviderConfig = {
    id: config.id || `legacy-${now}`,
    name: config.name || config.model || '旧配置模型',
    provider: 'openai-compatible',
    baseURL: config.baseURL ?? '',
    apiKey: config.apiKey ?? '',
    model: config.model ?? '',
    temperature: config.temperature,
    maxTokens: config.maxTokens,
    createdAt: config.createdAt ?? now,
    updatedAt: config.updatedAt ?? now,
  };
  return { activeProfileId: normalized.id, profiles: [normalized] };
}

/**
 * 聊天相关 IPC 封装，渲染层统一通过本模块调用 window.electron.chat。
 */
export async function getChatConfig(): Promise<ChatProviderConfig | null> {
  console.log('[api:chat] getChatConfig');
  return window.electron.chat.getConfig();
}

export async function saveChatConfig(config: ChatProviderConfig): Promise<ChatProviderConfig> {
  console.log('[api:chat] saveChatConfig model:', config.model);
  return window.electron.chat.saveConfig(config);
}

export async function listModelProfiles(): Promise<ChatModelProfilesState> {
  console.log('[api:chat] listModelProfiles');
  try {
    return await window.electron.chat.listModelProfiles();
  } catch (err) {
    // 兼容旧主进程尚未重启的场景：回退到旧单配置接口。
    if (!isNoHandlerError(err)) {
      throw err;
    }
    console.warn('[api:chat] listModelProfiles 无 handler，回退 getConfig');
    const legacy = await window.electron.chat.getConfig();
    return legacyConfigToState(legacy);
  }
}

export async function upsertModelProfile(config: ChatProviderConfig): Promise<ChatProviderConfig> {
  console.log('[api:chat] upsertModelProfile:', config.name);
  try {
    return await window.electron.chat.upsertModelProfile(config);
  } catch (err) {
    if (!isNoHandlerError(err)) {
      throw err;
    }
    // 禁止在旧主进程上回退到 saveConfig（旧格式会覆盖多模型配置文件）。
    throw new Error('主进程未加载多模型 handler，请在启动终端输入 rs 重启主进程后重试');
  }
}

export async function setActiveModelProfile(profileId: string): Promise<ChatModelProfilesState> {
  console.log('[api:chat] setActiveModelProfile:', profileId);
  try {
    return await window.electron.chat.setActiveModelProfile(profileId);
  } catch (err) {
    if (!isNoHandlerError(err)) {
      throw err;
    }
    throw new Error('主进程未加载多模型 handler，请在启动终端输入 rs 重启主进程后重试');
  }
}

export async function deleteModelProfile(profileId: string): Promise<ChatModelProfilesState> {
  console.log('[api:chat] deleteModelProfile:', profileId);
  try {
    return await window.electron.chat.deleteModelProfile(profileId);
  } catch (err) {
    if (!isNoHandlerError(err)) {
      throw err;
    }
    throw new Error('主进程未加载多模型 handler，请在启动终端输入 rs 重启主进程后重试');
  }
}

export async function listChatSessions(): Promise<ChatSession[]> {
  console.log('[api:chat] listChatSessions');
  return window.electron.chat.listSessions();
}

export async function createChatSession(name?: string): Promise<ChatSession> {
  console.log('[api:chat] createChatSession name:', name ?? '(default)');
  return window.electron.chat.createSession(name);
}

export async function renameChatSession(input: ChatRenameSessionInput): Promise<ChatSession> {
  console.log('[api:chat] renameChatSession:', input.sessionId);
  return window.electron.chat.renameSession(input);
}

export async function listChatMessages(sessionId: string): Promise<ChatMessage[]> {
  console.log('[api:chat] listChatMessages sessionId:', sessionId);
  return window.electron.chat.listMessages(sessionId);
}

export async function sendChatMessage(input: ChatSendMessageInput): Promise<ChatSendMessageAck> {
  console.log('[api:chat] sendChatMessage sessionId:', input.sessionId);
  return window.electron.chat.sendMessage(input);
}

export async function abortChatStream(input: ChatAbortStreamInput): Promise<{ ok: boolean }> {
  console.log('[api:chat] abortChatStream requestId:', input.requestId);
  return window.electron.chat.abortStream(input);
}

export function onChatStreamDelta(listener: (payload: StreamEventPayload) => void): () => void {
  return window.electron.chat.onStreamDelta(listener);
}

export function onChatStreamDone(listener: (payload: StreamEventPayload) => void): () => void {
  return window.electron.chat.onStreamDone(listener);
}

export function onChatStreamError(listener: (payload: StreamEventPayload) => void): () => void {
  return window.electron.chat.onStreamError(listener);
}

