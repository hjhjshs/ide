import { ipcMain } from 'electron';
import path from 'node:path';
import { IPC_CHANNELS } from '../../shared/ipc-channels';
import type { TaskStatusMessage } from '../../shared/agent-contracts/tasks';
import type {
  PermissionDecisionPayload,
  PermissionMode,
} from '../../shared/agent-contracts/permissions';
import { createTaskId } from '../agent/task-id';
import { agentTaskStore } from '../agent/task-store';
import { toAgentError } from '../agent/task-errors';
import { agentPermissionGate } from '../agent/permissions/gate';
import {
  bindTaskRequestId,
  cancelTask,
  cancelTaskByRequestId,
  clearTaskController,
  registerTaskController,
} from '../agent/task-cancel-registry';
import { runChatTask } from '../agent/runtime/chat-task-runner';
import {
  deleteModelProfile,
  getActiveModelProfile,
  getChatConfig,
  listModelProfiles,
  saveChatConfig,
  setActiveModelProfile,
  upsertModelProfile,
} from '../services/chat/config-store';
import {
  abortStreamByRequestId,
  clearStreamController,
  registerStreamController,
} from '../services/chat/chat-stream-bus';
import {
  appendUserMessage,
  createAssistantMessage,
  createChatSession,
  listChatMessages,
  listChatSessions,
  renameChatSession,
  touchSession,
} from '../services/chat/session-store';
import type { ChatProviderConfig, ChatSendMessageInput } from '../services/chat/types';

function assertConfigUsable(config: ChatProviderConfig | null): asserts config is ChatProviderConfig {
  if (!config) {
    throw new Error('请先配置模型参数');
  }
  if (!config.baseURL?.trim()) {
    throw new Error('baseURL 不能为空');
  }
  if (!config.apiKey?.trim()) {
    throw new Error('apiKey 不能为空');
  }
  if (!config.model?.trim()) {
    throw new Error('model 不能为空');
  }
}

function sanitizeSessionName(name: string): string {
  const nextName = name.trim();
  if (!nextName) {
    throw new Error('会话名称不能为空');
  }
  return nextName;
}

function isAbortLikeError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return message.toLowerCase().includes('abort');
}

function emitAgentTaskStatus(
  sender: Electron.WebContents,
  payload: TaskStatusMessage,
): void {
  if (sender.isDestroyed()) {
    return;
  }
  sender.send(IPC_CHANNELS.AGENT_TASK_STATUS, payload);
}

function pushTaskStatusBySnapshot(sender: Electron.WebContents, snapshot: ReturnType<typeof agentTaskStore.getTask>): void {
  if (!snapshot) {
    return;
  }
  emitAgentTaskStatus(sender, {
    taskId: snapshot.id,
    status: snapshot.status,
    result: snapshot.result,
    error: snapshot.error,
    usage: snapshot.usage,
  });
}

/**
 * 注册聊天相关 IPC（阶段 B：接入本地持久化与流式通道）。
 */
export function registerChatIpc(): void {
  ipcMain.handle(IPC_CHANNELS.AGENT_SUBMIT_EVENT, (_event, input: unknown) => {
    // 阶段二仅先打通协议，后续阶段再把 submitEvent 接入统一调度器。
    console.log('[ipc:chat] agent-submit-event (stub):', input ? 'received' : 'empty');
    return { ok: false, message: 'agent:submitEvent 尚未接入调度器，请使用 chat-send-message' };
  });

  ipcMain.handle(IPC_CHANNELS.AGENT_SET_PERMISSION_MODE, (_event, input: { mode: PermissionMode }) => {
    const mode = input?.mode;
    if (!mode) {
      throw new Error('mode 不能为空');
    }
    agentPermissionGate.setMode(mode);
    return { ok: true, mode };
  });

  ipcMain.handle(
    IPC_CHANNELS.AGENT_PERMISSION_DECISION,
    (_event, input: PermissionDecisionPayload) => {
      const requestId = input?.requestId?.trim();
      if (!requestId) {
        throw new Error('requestId 不能为空');
      }
      const ok = agentPermissionGate.decide({
        requestId,
        allow: Boolean(input?.allow),
      });
      return { ok };
    },
  );

  ipcMain.handle(IPC_CHANNELS.CHAT_GET_CONFIG, () => {
    console.log('[ipc:chat] get-config');
    return getChatConfig();
  });

  ipcMain.handle(IPC_CHANNELS.CHAT_SAVE_CONFIG, (_event, incoming: ChatProviderConfig) => {
    console.log('[ipc:chat] save-config provider:', incoming?.provider);
    return saveChatConfig(incoming);
  });

  ipcMain.handle(IPC_CHANNELS.CHAT_LIST_MODEL_PROFILES, () => {
    console.log('[ipc:chat] list-model-profiles');
    return listModelProfiles();
  });

  ipcMain.handle(IPC_CHANNELS.CHAT_UPSERT_MODEL_PROFILE, (_event, incoming: ChatProviderConfig) => {
    console.log('[ipc:chat] upsert-model-profile:', incoming?.name);
    return upsertModelProfile(incoming);
  });

  ipcMain.handle(IPC_CHANNELS.CHAT_SET_ACTIVE_MODEL_PROFILE, (_event, profileId: string) => {
    const id = profileId?.trim();
    if (!id) {
      throw new Error('profileId 不能为空');
    }
    console.log('[ipc:chat] set-active-model-profile:', id);
    return setActiveModelProfile(id);
  });

  ipcMain.handle(IPC_CHANNELS.CHAT_DELETE_MODEL_PROFILE, (_event, profileId: string) => {
    const id = profileId?.trim();
    if (!id) {
      throw new Error('profileId 不能为空');
    }
    console.log('[ipc:chat] delete-model-profile:', id);
    return deleteModelProfile(id);
  });

  ipcMain.handle(IPC_CHANNELS.CHAT_LIST_SESSIONS, () => {
    console.log('[ipc:chat] list-sessions');
    return listChatSessions();
  });

  ipcMain.handle(IPC_CHANNELS.CHAT_CREATE_SESSION, (_event, name?: string) => {
    const config = getActiveModelProfile();
    const session = createChatSession(name, config?.model ?? '');
    console.log('[ipc:chat] create-session:', session.id);
    return session;
  });

  ipcMain.handle(
    IPC_CHANNELS.CHAT_RENAME_SESSION,
    (_event, input: { sessionId: string; name: string }) => {
      if (!input?.sessionId?.trim()) {
        throw new Error('sessionId 不能为空');
      }
      const nextName = sanitizeSessionName(input.name ?? '');
      const updated = renameChatSession(input.sessionId, nextName);
      console.log('[ipc:chat] rename-session:', updated.id, '->', updated.name);
      return updated;
    },
  );

  ipcMain.handle(IPC_CHANNELS.CHAT_LIST_MESSAGES, (_event, sessionId: string) => {
    console.log('[ipc:chat] list-messages:', sessionId);
    if (!sessionId?.trim()) {
      throw new Error('sessionId 不能为空');
    }
    return listChatMessages(sessionId);
  });

  ipcMain.handle(
    IPC_CHANNELS.CHAT_SEND_MESSAGE,
    async (event, input: ChatSendMessageInput) => {
      const sessionId = input?.sessionId?.trim();
      const content = input?.content?.trim();
      if (!sessionId) {
        throw new Error('sessionId 不能为空');
      }
      if (!content) {
        throw new Error('消息内容不能为空');
      }
      const config = getActiveModelProfile();
      assertConfigUsable(config);
      const incomingWorkspaceRoot = input?.workspaceRoot?.trim();
      const workspaceRoot =
        incomingWorkspaceRoot && path.isAbsolute(incomingWorkspaceRoot)
          ? incomingWorkspaceRoot
          : process.cwd();
      const taskId = createTaskId();
      const createdTask = agentTaskStore.createTask({
        id: taskId,
        sessionId,
        status: 'queued',
      });
      pushTaskStatusBySnapshot(event.sender, createdTask);

      appendUserMessage(sessionId, content);
      const assistant = createAssistantMessage(sessionId);
      touchSession(sessionId, config.model);

      const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const messageId = assistant.id;
      const webContents = event.sender;

      const controller = new AbortController();
      registerStreamController(requestId, controller);
      registerTaskController(taskId, controller);
      bindTaskRequestId(taskId, requestId);
      const executingTask = agentTaskStore.updateTask(taskId, {
        requestId,
        messageId,
        status: 'executing',
      });
      pushTaskStatusBySnapshot(event.sender, executingTask);

      void (async () => {
        const maxAttempts = 2;
        let attempt = 1;
        try {
          let result: { content: string } | null = null;
          while (attempt <= maxAttempts) {
            try {
              result = await runChatTask({
                taskId,
                requestId,
                sessionId,
                messageId,
                userContent: content,
                workspaceRoot,
                config,
                signal: controller.signal,
                webContents,
                onTokenChunk: (chunk) => {
                  if (event.sender.isDestroyed()) {
                    return;
                  }
                  event.sender.send(IPC_CHANNELS.AGENT_TOKEN_CHUNK, chunk);
                },
                onToolCallStart: (payload) => {
                  if (event.sender.isDestroyed()) {
                    return;
                  }
                  event.sender.send(IPC_CHANNELS.AGENT_TOOL_CALL_START, payload);
                },
                onToolCallEnd: (payload) => {
                  if (event.sender.isDestroyed()) {
                    return;
                  }
                  event.sender.send(IPC_CHANNELS.AGENT_TOOL_CALL_END, payload);
                },
                authorizeTool: async (payload) => {
                  const waitingTask = agentTaskStore.updateTask(taskId, { status: 'waiting_permission' });
                  pushTaskStatusBySnapshot(event.sender, waitingTask);

                  const allowed = await agentPermissionGate.authorize({
                    taskId: payload.taskId,
                    toolName: payload.toolName,
                    safetyLevel: payload.safetyLevel,
                    summary: payload.summary,
                    toolInput: payload.input,
                    emitRequest: (request) => {
                      if (event.sender.isDestroyed()) {
                        return;
                      }
                      event.sender.send(IPC_CHANNELS.AGENT_PERMISSION_REQUEST, request);
                    },
                  });

                  const executingTask = agentTaskStore.updateTask(taskId, { status: 'executing' });
                  pushTaskStatusBySnapshot(event.sender, executingTask);

                  return allowed;
                },
                finalizeOnError: attempt >= maxAttempts,
              });
              break;
            } catch (err) {
              if (isAbortLikeError(err)) {
                throw err;
              }
              if (attempt >= maxAttempts) {
                throw err;
              }
              const retryingTask = agentTaskStore.updateTask(taskId, {
                status: 'retrying',
                error: toAgentError(err),
              });
              pushTaskStatusBySnapshot(event.sender, retryingTask);
              console.warn('[ipc:chat] stream retrying:', requestId, 'attempt=', attempt + 1);
              attempt += 1;
              const backToExecutingTask = agentTaskStore.updateTask(taskId, {
                status: 'executing',
                error: undefined,
              });
              pushTaskStatusBySnapshot(event.sender, backToExecutingTask);
            }
          }
          if (!result) {
            throw new Error('模型响应为空');
          }
          const completedTask = agentTaskStore.updateTask(taskId, {
            status: 'completed',
            result: {
              requestId,
              messageId,
              contentLength: result.content.length,
            },
          });
          pushTaskStatusBySnapshot(event.sender, completedTask);
          console.log('[ipc:chat] stream done:', requestId);
        } catch (err) {
          if (isAbortLikeError(err)) {
            const cancelledTask = agentTaskStore.updateTask(taskId, {
              status: 'cancelled',
              error: toAgentError(err),
            });
            pushTaskStatusBySnapshot(event.sender, cancelledTask);
            console.warn('[ipc:chat] stream cancelled:', requestId);
          } else {
            const failedTask = agentTaskStore.updateTask(taskId, {
              status: 'failed',
              error: toAgentError(err),
            });
            pushTaskStatusBySnapshot(event.sender, failedTask);
            const msg = err instanceof Error ? err.message : String(err);
            console.error('[ipc:chat] stream error:', requestId, msg);
          }
        } finally {
          clearStreamController(requestId);
          clearTaskController(taskId);
        }
      })();

      console.log('[ipc:chat] send-message started:', sessionId, requestId, 'taskId=', taskId);
      return { requestId, sessionId, messageId };
    },
  );

  ipcMain.handle(IPC_CHANNELS.CHAT_ABORT_STREAM, (_event, input: { requestId: string }) => {
    const requestId = input?.requestId?.trim();
    if (!requestId) {
      throw new Error('requestId 不能为空');
    }
    const ok = cancelTaskByRequestId(requestId) || abortStreamByRequestId(requestId);
    console.log('[ipc:chat] abort-stream:', requestId, 'ok=', ok);
    return { ok };
  });

  ipcMain.handle(IPC_CHANNELS.AGENT_CANCEL_TASK, (_event, input: { taskId: string }) => {
    const taskId = input?.taskId?.trim();
    if (!taskId) {
      throw new Error('taskId 不能为空');
    }
    const ok = cancelTask(taskId);
    console.log('[ipc:chat] agent-cancel-task:', taskId, 'ok=', ok);
    return { ok };
  });
}

