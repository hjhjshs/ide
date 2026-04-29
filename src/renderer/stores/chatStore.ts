import { create } from 'zustand';
import * as chatApi from '../api/chatApi';
import { useAppStore } from './useAppStore';
import type {
  AgentPermissionRequestPayload,
  AgentTaskStatusPayload,
  AgentTokenChunkPayload,
  AgentToolCallPayload,
  ChatMessage,
  ChatProviderConfig,
  ChatSession,
  StreamEventPayload,
} from '../types';

type MessageMap = Record<string, ChatMessage[]>;

function isNoHandlerError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  return text.includes('No handler registered');
}

function defaultConfig(): ChatProviderConfig {
  const now = Date.now();
  return {
    id: '',
    name: '',
    provider: 'openai-compatible',
    baseURL: '',
    apiKey: '',
    model: '',
    createdAt: now,
    updatedAt: 0,
  };
}

function patchMessageListWithDelta(
  current: ChatMessage[],
  payload: StreamEventPayload,
): ChatMessage[] {
  const idx = current.findIndex((msg) => msg.id === payload.messageId);
  if (idx < 0) {
    const now = Date.now();
    return [
      ...current,
      {
        id: payload.messageId,
        sessionId: payload.sessionId,
        role: 'assistant',
        content: payload.delta ?? '',
        status: 'streaming',
        createdAt: now,
        updatedAt: now,
      },
    ];
  }
  const next = [...current];
  const target = next[idx];
  next[idx] = {
    ...target,
    content: `${target.content}${payload.delta ?? ''}`,
    status: 'streaming',
    updatedAt: Date.now(),
  };
  return next;
}

function patchMessageListDone(
  current: ChatMessage[],
  payload: StreamEventPayload,
): ChatMessage[] {
  const idx = current.findIndex((msg) => msg.id === payload.messageId);
  if (idx < 0) {
    return current;
  }
  const next = [...current];
  next[idx] = {
    ...next[idx],
    status: 'done',
    updatedAt: Date.now(),
  };
  return next;
}

function patchMessageListError(
  current: ChatMessage[],
  payload: StreamEventPayload,
): ChatMessage[] {
  const idx = current.findIndex((msg) => msg.id === payload.messageId);
  if (idx < 0) {
    return current;
  }
  const next = [...current];
  next[idx] = {
    ...next[idx],
    status: 'error',
    errorMessage: payload.errorMessage ?? '生成失败',
    updatedAt: Date.now(),
  };
  return next;
}

/**
 * 聊天模块状态：阶段 C 专注于 API 和状态流转，UI 接入放在阶段 D。
 */
export interface ChatState {
  profiles: ChatProviderConfig[];
  activeProfileId: string | null;
  sessions: ChatSession[];
  activeSessionId: string | null;
  messagesBySession: MessageMap;
  streamingRequestId: string | null;
  isBootstrapping: boolean;
  isSending: boolean;
  lastError: string | null;
  runtimeNotice: string | null;
  agentTaskId: string | null;
  agentTaskStatus: string | null;
  agentChunkCount: number;
  permissionMode: 'readOnly' | 'planOnly' | 'askBeforeWrite' | 'askBeforeShell' | 'workspaceScoped';
  pendingPermission: AgentPermissionRequestPayload | null;
  hasBoundStreamListeners: boolean;
  hasBoundAgentListeners: boolean;
  streamListenerDisposers: Array<() => void>;
  agentListenerDisposers: Array<() => void>;

  bootstrap: () => Promise<void>;
  reloadSessions: () => Promise<void>;
  switchSession: (sessionId: string) => Promise<void>;
  upsertProfile: (partial: Partial<ChatProviderConfig>) => Promise<void>;
  setActiveProfile: (profileId: string) => Promise<void>;
  deleteProfile: (profileId: string) => Promise<void>;
  createSession: (name?: string) => Promise<ChatSession>;
  renameSession: (sessionId: string, name: string) => Promise<void>;
  sendMessage: (content: string) => Promise<void>;
  abortCurrentStream: () => Promise<void>;
  clearRuntimeNotice: () => void;
  setPermissionMode: (
    mode: 'readOnly' | 'planOnly' | 'askBeforeWrite' | 'askBeforeShell' | 'workspaceScoped',
  ) => Promise<void>;
  decidePermission: (allow: boolean) => Promise<void>;
  disposeStreamListeners: () => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  profiles: [],
  activeProfileId: null,
  sessions: [],
  activeSessionId: null,
  messagesBySession: {},
  streamingRequestId: null,
  isBootstrapping: false,
  isSending: false,
  lastError: null,
  runtimeNotice: null,
  agentTaskId: null,
  agentTaskStatus: null,
  agentChunkCount: 0,
  permissionMode: 'askBeforeShell',
  pendingPermission: null,
  hasBoundStreamListeners: false,
  hasBoundAgentListeners: false,
  streamListenerDisposers: [],
  agentListenerDisposers: [],

  bootstrap: async () => {
    if (get().isBootstrapping) {
      return;
    }
    console.log('[store:chatStore] bootstrap start');
    set({ isBootstrapping: true, lastError: null });
    try {
      try {
        await window.electron.agent.setPermissionMode({ mode: get().permissionMode });
      } catch (err) {
        if (!isNoHandlerError(err)) {
          throw err;
        }
        set({
          runtimeNotice:
            '检测到主进程尚未重启，部分 Agent 新能力暂未生效。请在启动终端输入 rs 后重试。',
        });
        console.warn(
          '[store:chatStore] 主进程未注册 agent:setPermissionMode，已跳过权限模式同步（请重启主进程）',
        );
      }
      if (!get().hasBoundStreamListeners) {
        const offDelta = chatApi.onChatStreamDelta((payload) => {
          // 使用函数式 set，避免并发 delta 基于旧快照互相覆盖，导致 UI 看起来不流式。
          set((state) => {
            const current = state.messagesBySession[payload.sessionId] ?? [];
            return {
              messagesBySession: {
                ...state.messagesBySession,
                [payload.sessionId]: patchMessageListWithDelta(current, payload),
              },
            };
          });
        });
        const offDone = chatApi.onChatStreamDone((payload) => {
          set((state) => {
            const current = state.messagesBySession[payload.sessionId] ?? [];
            const isCurrentRequest = state.streamingRequestId === payload.requestId;
            return {
              messagesBySession: {
                ...state.messagesBySession,
                [payload.sessionId]: patchMessageListDone(current, payload),
              },
              isSending: isCurrentRequest ? false : state.isSending,
              streamingRequestId: isCurrentRequest ? null : state.streamingRequestId,
            };
          });
          // 兜底同步：部分模型/网关可能不会稳定触发 delta，done 时主动拉取一次最终消息，
          // 避免 UI 仅在切换会话后才看到助手回复。
          void (async () => {
            try {
              const latest = await chatApi.listChatMessages(payload.sessionId);
              set((nextState) => ({
                messagesBySession: {
                  ...nextState.messagesBySession,
                  [payload.sessionId]: latest,
                },
              }));
              console.log(
                '[store:chatStore] done 事件后已同步最终消息 sessionId=',
                payload.sessionId,
              );
            } catch (err) {
              console.warn('[store:chatStore] done 后同步消息失败:', err);
            }
          })();
        });
        const offError = chatApi.onChatStreamError((payload) => {
          set((state) => {
            const current = state.messagesBySession[payload.sessionId] ?? [];
            const isCurrentRequest = state.streamingRequestId === payload.requestId;
            return {
              messagesBySession: {
                ...state.messagesBySession,
                [payload.sessionId]: patchMessageListError(current, payload),
              },
              isSending: isCurrentRequest ? false : state.isSending,
              streamingRequestId: isCurrentRequest ? null : state.streamingRequestId,
              lastError: payload.errorMessage ?? '模型生成失败',
            };
          });
        });
        set({
          hasBoundStreamListeners: true,
          streamListenerDisposers: [offDelta, offDone, offError],
        });
        console.log('[store:chatStore] stream listeners 已绑定');
      }
      if (!get().hasBoundAgentListeners) {
        const offAgentTaskStatus = window.electron.agent.onTaskStatus(
          (payload: AgentTaskStatusPayload) => {
            set((state) => ({
              agentTaskId: payload.taskId,
              agentTaskStatus: payload.status,
              // 仅在新任务出现时重置 chunk 计数，避免完成态刷新覆盖观测值。
              agentChunkCount:
                state.agentTaskId !== payload.taskId && payload.status === 'queued'
                  ? 0
                  : state.agentChunkCount,
            }));
          },
        );
        const offAgentTokenChunk = window.electron.agent.onTokenChunk(
          (payload: AgentTokenChunkPayload) => {
            set((state) => ({
              agentTaskId: payload.taskId,
              agentChunkCount: state.agentChunkCount + 1,
            }));
          },
        );
        const offPermissionRequest = window.electron.agent.onPermissionRequest(
          (payload: AgentPermissionRequestPayload) => {
            set({
              pendingPermission: payload,
            });
          },
        );
        const offToolCallStart = window.electron.agent.onToolCallStart(
          (payload: AgentToolCallPayload) => {
            console.log('[store:chatStore] tool call start', payload);
          },
        );
        const offToolCallEnd = window.electron.agent.onToolCallEnd(
          (payload: AgentToolCallPayload) => {
            console.log('[store:chatStore] tool call end', payload);
          },
        );
        set({
          hasBoundAgentListeners: true,
          agentListenerDisposers: [
            offAgentTaskStatus,
            offAgentTokenChunk,
            offPermissionRequest,
            offToolCallStart,
            offToolCallEnd,
          ],
        });
        console.log('[store:chatStore] agent listeners 已绑定');
      }

      const [profileState, sessions] = await Promise.all([
        chatApi.listModelProfiles(),
        chatApi.listChatSessions(),
      ]);
      let nextSessions = sessions;
      let activeSessionId = nextSessions[0]?.id ?? null;
      if (nextSessions.length === 0) {
        const session = await chatApi.createChatSession();
        nextSessions = [session];
        activeSessionId = session.id;
      }
      const messages = activeSessionId
        ? await chatApi.listChatMessages(activeSessionId)
        : [];
      set((state) => ({
        profiles: profileState.profiles,
        activeProfileId: profileState.activeProfileId,
        sessions: nextSessions,
        activeSessionId,
        // 避免 bootstrap 晚到覆盖掉用户刚发送出来的新消息。
        messagesBySession:
          activeSessionId && (state.messagesBySession[activeSessionId]?.length ?? 0) === 0
            ? { ...state.messagesBySession, [activeSessionId]: messages }
            : state.messagesBySession,
      }));
      console.log('[store:chatStore] bootstrap done sessions=', nextSessions.length);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[store:chatStore] bootstrap 失败:', err);
      set({ lastError: msg });
    } finally {
      set({ isBootstrapping: false });
    }
  },

  reloadSessions: async () => {
    const sessions = await chatApi.listChatSessions();
    const activeSessionId = get().activeSessionId;
    const stillExists = activeSessionId
      ? sessions.some((session) => session.id === activeSessionId)
      : false;
    set({
      sessions,
      activeSessionId: stillExists ? activeSessionId : (sessions[0]?.id ?? null),
    });
  },

  switchSession: async (sessionId: string) => {
    if (!sessionId) {
      return;
    }
    console.log('[store:chatStore] switchSession:', sessionId);
    const messages = await chatApi.listChatMessages(sessionId);
    set((state) => ({
      activeSessionId: sessionId,
      messagesBySession: {
        ...state.messagesBySession,
        [sessionId]: messages,
      },
    }));
  },

  upsertProfile: async (partial: Partial<ChatProviderConfig>) => {
    const state = get();
    const active = state.profiles.find((p) => p.id === state.activeProfileId) ?? defaultConfig();
    const incomingId = partial.id?.trim() ?? '';
    const isEditing = incomingId.length > 0;
    const merged: ChatProviderConfig = {
      ...active,
      ...partial,
      // 新增模型时不要复用当前激活项 id，否则会覆盖已有模型配置。
      id: isEditing ? incomingId : '',
      name: partial.name?.trim() || partial.model?.trim() || active.name || '未命名模型',
      provider: 'openai-compatible',
    };
    const saved = await chatApi.upsertModelProfile(merged);
    const profileState = await chatApi.listModelProfiles();
    set({
      profiles: profileState.profiles,
      activeProfileId: profileState.activeProfileId ?? saved.id,
    });
  },

  setActiveProfile: async (profileId: string) => {
    const state = await chatApi.setActiveModelProfile(profileId);
    set({ profiles: state.profiles, activeProfileId: state.activeProfileId });
  },

  deleteProfile: async (profileId: string) => {
    const state = await chatApi.deleteModelProfile(profileId);
    set({ profiles: state.profiles, activeProfileId: state.activeProfileId });
  },

  createSession: async (name?: string) => {
    const session = await chatApi.createChatSession(name);
    set((state) => ({
      sessions: [session, ...state.sessions],
      activeSessionId: session.id,
      messagesBySession: {
        ...state.messagesBySession,
        [session.id]: [],
      },
    }));
    return session;
  },

  renameSession: async (sessionId: string, name: string) => {
    const updated = await chatApi.renameChatSession({ sessionId, name });
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id === updated.id ? updated : session,
      ),
    }));
  },

  sendMessage: async (content: string) => {
    const sessionId = get().activeSessionId;
    if (!sessionId) {
      set({ lastError: '当前没有可用会话' });
      return;
    }
    if (!content.trim()) {
      set({ lastError: '消息内容不能为空' });
      return;
    }
    if (get().isSending) {
      set({ lastError: '已有进行中的请求，请先停止或等待完成' });
      return;
    }
    if (get().isBootstrapping) {
      set({ lastError: '聊天初始化中，请稍后再试' });
      return;
    }
    console.log('[store:chatStore] sendMessage sessionId:', sessionId);
    const now = Date.now();
    const trimmed = content.trim();
    const optimisticUser: ChatMessage = {
      id: `optimistic-user-${now}`,
      sessionId,
      role: 'user',
      content: trimmed,
      status: 'done',
      createdAt: now,
      updatedAt: now,
    };
    const optimisticAssistant: ChatMessage = {
      id: `optimistic-assistant-${now}`,
      sessionId,
      role: 'assistant',
      content: '',
      status: 'streaming',
      createdAt: now,
      updatedAt: now,
    };
    set({ isSending: true, lastError: null });
    set((state) => {
      const current = state.messagesBySession[sessionId] ?? [];
      return {
        messagesBySession: {
          ...state.messagesBySession,
          [sessionId]: [...current, optimisticUser, optimisticAssistant],
        },
      };
    });
    try {
      const workspaceRoot = useAppStore.getState().projectRootPath ?? undefined;
      const ack = await chatApi.sendChatMessage({
        sessionId,
        content: trimmed,
        workspaceRoot,
      });
      // 先记录 requestId，避免 done 早于首轮 list 时匹配不到当前请求，导致发送状态不回落。
      set((state) => ({
        streamingRequestId: ack.requestId,
        messagesBySession: state.messagesBySession,
      }));
      const freshMessages = await chatApi.listChatMessages(sessionId);
      set((state) => ({
        // 若流式事件已提前把 requestId 清空，这里不要再覆盖回旧 requestId。
        streamingRequestId:
          state.streamingRequestId === null || state.streamingRequestId === ack.requestId
            ? state.streamingRequestId
            : ack.requestId,
        messagesBySession: {
          ...state.messagesBySession,
          // 只在本地仍是空内容时用 freshMessages 对齐，避免把已到达的 delta 覆盖回空文本。
          [sessionId]:
            (state.messagesBySession[sessionId] ?? []).some(
              (msg) => msg.id === ack.messageId && Boolean(msg.content),
            )
              ? state.messagesBySession[sessionId] ?? freshMessages
              : freshMessages,
        },
      }));
      console.log('[store:chatStore] sendMessage ack 已同步 requestId:', ack.requestId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[store:chatStore] sendMessage 失败:', err);
      set({ isSending: false, streamingRequestId: null, lastError: msg });
    }
  },

  abortCurrentStream: async () => {
    const requestId = get().streamingRequestId;
    if (!requestId) {
      return;
    }
    console.log('[store:chatStore] abortCurrentStream requestId:', requestId);
    try {
      await chatApi.abortChatStream({ requestId });
    } catch (err) {
      console.error('[store:chatStore] abortCurrentStream 失败:', err);
    } finally {
      set({ isSending: false, streamingRequestId: null });
    }
  },

  setPermissionMode: async (mode) => {
    try {
      await window.electron.agent.setPermissionMode({ mode });
    } catch (err) {
      if (!isNoHandlerError(err)) {
        throw err;
      }
      set({
        runtimeNotice:
          '检测到主进程尚未重启，权限模式尚未同步到主进程。请在启动终端输入 rs 后重试。',
      });
      console.warn(
        '[store:chatStore] 主进程未注册 agent:setPermissionMode，已仅更新前端状态（请重启主进程）',
      );
    }
    set({ permissionMode: mode });
  },

  clearRuntimeNotice: () => {
    set({ runtimeNotice: null });
  },

  decidePermission: async (allow: boolean) => {
    const pending = get().pendingPermission;
    if (!pending) {
      return;
    }
    await window.electron.agent.decidePermission({
      requestId: pending.requestId,
      allow,
    });
    set({ pendingPermission: null });
  },

  disposeStreamListeners: () => {
    const streamDisposers = get().streamListenerDisposers;
    const agentDisposers = get().agentListenerDisposers;
    for (const off of [...streamDisposers, ...agentDisposers]) {
      try {
        off();
      } catch (err) {
        console.warn('[store:chatStore] dispose listener 失败:', err);
      }
    }
    set({
      hasBoundStreamListeners: false,
      hasBoundAgentListeners: false,
      streamListenerDisposers: [],
      agentListenerDisposers: [],
    });
  },
}));

