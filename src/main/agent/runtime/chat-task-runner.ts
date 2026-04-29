import type { WebContents } from 'electron';
import {
  createAnthropicTurn,
  buildAnthropicMessages,
} from '../../services/chat/anthropic-client';
import type {
  LoopMessage,
  LoopToolUseMessage,
  LoopToolResultMessage,
  AnthropicTextBlock,
  AnthropicToolUseBlock,
  AnthropicThinkingBlock,
  AnthropicToolResultBlock,
} from '../../services/chat/anthropic-client';
import { listChatMessages, patchAssistantMessage } from '../../services/chat/session-store';
import { emitStreamDelta, emitStreamDone, emitStreamError } from '../../services/chat/chat-stream-bus';
import type { ChatProviderConfig } from '../../services/chat/types';
import { executeTool } from '../tools/tool-executor';
import type { Tool } from '../tools/types';
import { findRegisteredToolByName, toModelToolDefinitions } from '../tools/registry';
import type { ToolSafetyLevel } from '../tools/types';

const MAX_TOOL_ROUNDS = 10;

type RunChatTaskParams = {
  taskId: string;
  requestId: string;
  sessionId: string;
  messageId: string;
  userContent: string;
  workspaceRoot: string;
  config: ChatProviderConfig;
  signal: AbortSignal;
  webContents: WebContents;
  onTokenChunk?: (payload: {
    taskId: string;
    requestId: string;
    sessionId: string;
    messageId: string;
    delta: string;
  }) => void;
  onToolCallStart?: (payload: { taskId: string; toolName: string; input?: unknown }) => void;
  onToolCallEnd?: (payload: {
    taskId: string;
    toolName: string;
    durationMs: number;
    success: boolean;
  }) => void;
  authorizeTool?: (payload: {
    taskId: string;
    toolName: string;
    safetyLevel: ToolSafetyLevel;
    summary: string;
    input?: unknown;
  }) => Promise<boolean>;
  finalizeOnError?: boolean;
};

export async function runChatTask(params: RunChatTaskParams): Promise<{ content: string }> {
  const {
    taskId,
    requestId,
    sessionId,
    messageId,
    workspaceRoot,
    config,
    signal,
    webContents,
    onTokenChunk,
    onToolCallStart,
    onToolCallEnd,
    authorizeTool,
    finalizeOnError = true,
  } = params;

  console.info('[agent:chat-task-runner] start task run', { taskId, requestId, sessionId, messageId });

  let accumulated = '';

  try {
    const chatHistory = listChatMessages(sessionId);
    const { system, messages } = buildAnthropicMessages(chatHistory);

    // 内存工具循环历史（不写入持久化 session-store）
    const loopHistory: LoopMessage[] = [...messages];

    const tools = toModelToolDefinitions();

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      if (signal.aborted) {
        throw new Error('task aborted');
      }

      console.info('[agent:chat-task-runner] model turn start', { taskId, round });

      const response = await createAnthropicTurn({
        config,
        system,
        messages: loopHistory,
        tools,
        signal,
      });

      const toolUseBlocks = response.content.filter(
        (b): b is AnthropicToolUseBlock => b.type === 'tool_use',
      );

      // ── 最终答案：无工具调用 ──────────────────────────────
      if (response.stop_reason === 'end_turn' || toolUseBlocks.length === 0) {
        const textBlocks = response.content.filter(
          (b): b is AnthropicTextBlock => b.type === 'text',
        );
        accumulated = textBlocks.map((b) => b.text).join('');

        onTokenChunk?.({ taskId, requestId, sessionId, messageId, delta: accumulated });
        emitStreamDelta(webContents, { requestId, sessionId, messageId, delta: accumulated });
        patchAssistantMessage(sessionId, messageId, { content: accumulated, status: 'done' });
        emitStreamDone(webContents, { requestId, sessionId, messageId });

        console.info('[agent:chat-task-runner] task run completed', { taskId, requestId, round });
        return { content: accumulated };
      }

      // ── 工具轮：把 assistant 完整 content 写回历史 ────────
      // thinking 块必须原样回传，否则 Anthropic API 返回 400
      const assistantContent = response.content.filter(
        (b): b is AnthropicTextBlock | AnthropicToolUseBlock | AnthropicThinkingBlock =>
          b.type === 'text' || b.type === 'tool_use' || b.type === 'thinking',
      );
      const assistantMsg: LoopToolUseMessage = { role: 'assistant', content: assistantContent };
      loopHistory.push(assistantMsg);

      // ── 执行每个工具，收集结果 ───────────────────────────
      const toolResultBlocks: AnthropicToolResultBlock[] = [];

      for (const toolUse of toolUseBlocks) {
        const tool = findRegisteredToolByName(toolUse.name);

        if (!tool) {
          console.warn('[agent:chat-task-runner] unknown tool', { toolName: toolUse.name });
          toolResultBlocks.push({
            type: 'tool_result',
            tool_use_id: toolUse.id,
            content: `未知工具: ${toolUse.name}`,
          });
          continue;
        }

        const allowed =
          (await authorizeTool?.({
            taskId,
            toolName: tool.name,
            safetyLevel: tool.safetyLevel,
            summary: `执行 ${tool.name}`,
            input: toolUse.input,
          })) ?? true;

        if (!allowed) {
          toolResultBlocks.push({
            type: 'tool_result',
            tool_use_id: toolUse.id,
            content: `权限被拒绝: ${tool.name}`,
          });
          continue;
        }

        onToolCallStart?.({ taskId, toolName: tool.name, input: toolUse.input });

        try {
          const result = await executeTool<unknown, unknown>(
            tool as Tool<unknown, unknown>,
            toolUse.input,
            { taskId, sessionId, workspaceRoot, signal },
          );
          onToolCallEnd?.({ taskId, toolName: tool.name, durationMs: result.durationMs, success: true });
          toolResultBlocks.push({
            type: 'tool_result',
            tool_use_id: toolUse.id,
            content: JSON.stringify(result.output),
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          onToolCallEnd?.({ taskId, toolName: tool.name, durationMs: 0, success: false });
          toolResultBlocks.push({
            type: 'tool_result',
            tool_use_id: toolUse.id,
            content: `工具执行失败: ${msg}`,
          });
        }
      }

      // ── 把 tool_result 写回历史，进入下一轮 ─────────────
      const toolResultMsg: LoopToolResultMessage = { role: 'user', content: toolResultBlocks };
      loopHistory.push(toolResultMsg);

      console.info('[agent:chat-task-runner] tool round done', {
        taskId,
        round,
        tools: toolUseBlocks.map((b) => b.name),
      });
    }

    throw new Error(`工具循环超出最大轮数（${MAX_TOOL_ROUNDS}）`);

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (finalizeOnError) {
      patchAssistantMessage(sessionId, messageId, { status: 'error', errorMessage: msg });
      emitStreamError(webContents, { requestId, sessionId, messageId, errorMessage: msg });
    }
    console.error('[agent:chat-task-runner] task run failed', { taskId, requestId, error: msg });
    throw err;
  }
}
