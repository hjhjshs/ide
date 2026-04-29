# Anthropic Tool Loop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 agent tool loop 改造为完整的 Anthropic Messages API 协议驱动的多轮工具调用闭环，移除旧的 `/tool demo` 命令分支。

**Architecture:** 新增 `anthropic-client.ts` 封装非流式 Anthropic Messages API 调用（含工具 schema 传参与 `tool_calls` 解析）；重写 `chat-task-runner.ts` 为 `for` 型工具循环，维护内存 `loopHistory`；`message-history.ts` 已是 Anthropic 格式，保持不变。最终文本以单次 delta 推送给渲染层（非流式，已知限制）。

**Tech Stack:** Anthropic Messages API (REST v1, 非流式), TypeScript, Electron 主进程, 现有 `executeTool` / `registry` / `permission-gate`

---

## 文件改动一览

| 操作 | 文件 | 职责 |
|------|------|------|
| 修改 | `src/main/services/chat/types.ts` | `provider` 联合类型加入 `'anthropic'` |
| 新建 | `src/main/services/chat/anthropic-client.ts` | Anthropic API 非流式请求、消息类型、历史转换 |
| 修改 | `src/main/agent/runtime/chat-task-runner.ts` | 删除 demo 分支，实现 while tool loop |
| 修改 | `src/main/ipc/chat.ts` | `authorizeTool` 回调前后推送 `waiting_permission` / `executing` 状态 |

`message-history.ts`、`registry.ts`、`tool-executor.ts`、`permission-gate.ts` **不改动**。

---

## Task 1: 给 `ChatProviderConfig.provider` 加入 `'anthropic'`

**Files:**
- Modify: `src/main/services/chat/types.ts`

- [ ] **Step 1: 修改 provider 联合类型**

将 `types.ts` 的 `provider` 字段从：
```ts
provider: 'openai-compatible';
```
改为：
```ts
provider: 'openai-compatible' | 'anthropic';
```

完整替换后的 `ChatProviderConfig`：
```ts
export type ChatProviderConfig = {
  id: string;
  name: string;
  provider: 'openai-compatible' | 'anthropic';
  baseURL: string;
  apiKey: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  createdAt: number;
  updatedAt: number;
};
```

- [ ] **Step 2: 验证 TypeScript 编译无报错**

```bash
npx tsc --noEmit
```

预期：0 error（若有报错则说明现有代码某处硬判断了 `'openai-compatible'`，按提示修正）

- [ ] **Step 3: Commit**

```bash
git add src/main/services/chat/types.ts
git commit -m "feat: add anthropic to ChatProviderConfig provider union"
```

---

## Task 2: 新建 `anthropic-client.ts`

**Files:**
- Create: `src/main/services/chat/anthropic-client.ts`

### 背景知识

Anthropic Messages API 非流式请求：
```
POST {baseURL}/v1/messages
Headers:
  x-api-key: {apiKey}
  anthropic-version: 2023-06-01
  content-type: application/json

Body:
{
  "model": "claude-3-5-sonnet-20241022",
  "max_tokens": 4096,
  "system": "...",          // 可选，系统提示
  "tools": [...],           // 工具 schema 列表
  "messages": [...]         // user / assistant 交替
}
```

响应（`stop_reason === 'tool_use'` 时模型想调工具；`'end_turn'` 时为最终答案）：
```json
{
  "id": "msg_01XY",
  "content": [
    { "type": "text", "text": "我来读取这个文件" },
    { "type": "tool_use", "id": "toolu_01", "name": "ReadFileTool", "input": { "path": "/src/..." } }
  ],
  "stop_reason": "tool_use",
  "usage": { "input_tokens": 120, "output_tokens": 45 }
}
```

工具循环中，messages 的典型序列：
```
user:      "帮我读取文件并总结"
assistant: [tool_use: ReadFileTool({path: "..."})]       ← 从响应 content 直接放回
user:      [tool_result: {tool_use_id: "toolu_01", content: "文件内容..."}]
assistant: "文件内容是……"                                ← end_turn，最终答案
```

- [ ] **Step 1: 新建文件，写入完整实现**

```ts
// src/main/services/chat/anthropic-client.ts
import type { ChatProviderConfig } from './types';
import type { ChatMessage } from './types';

// ── 内容块类型 ─────────────────────────────────────────────
export type AnthropicTextBlock    = { type: 'text'; text: string };
export type AnthropicToolUseBlock = { type: 'tool_use'; id: string; name: string; input: unknown };
export type AnthropicToolResultBlock = { type: 'tool_result'; tool_use_id: string; content: string };

export type AnthropicContentBlock = AnthropicTextBlock | AnthropicToolUseBlock;

// ── API 响应结构 ───────────────────────────────────────────
export type AnthropicTurnResponse = {
  id: string;
  content: AnthropicContentBlock[];
  stop_reason: 'end_turn' | 'tool_use' | 'max_tokens' | 'stop_sequence';
  usage: { input_tokens: number; output_tokens: number };
};

// ── 工具循环消息类型 ───────────────────────────────────────
// 纯文本轮（来自持久化 ChatMessage 转换）
export type LoopPlainMessage = { role: 'user' | 'assistant'; content: string };

// 工具轮（assistant 侧：text + tool_use 混合）
export type LoopToolUseMessage = {
  role: 'assistant';
  content: Array<AnthropicTextBlock | AnthropicToolUseBlock>;
};

// 工具结果轮（user 侧：tool_result 块）
export type LoopToolResultMessage = {
  role: 'user';
  content: AnthropicToolResultBlock[];
};

export type LoopMessage = LoopPlainMessage | LoopToolUseMessage | LoopToolResultMessage;

// ── 工具定义（与 registry.toModelToolDefinitions() 输出一致） ─
export type AnthropicToolDefinition = {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
};

// ── 持久化 ChatMessage[] → Anthropic 消息列表 ─────────────
export function buildAnthropicMessages(history: ChatMessage[]): {
  system: string | undefined;
  messages: LoopPlainMessage[];
} {
  const systemParts = history
    .filter((m) => m.role === 'system')
    .map((m) => m.content);

  const messages = history
    .filter(
      (m) =>
        (m.role === 'user' || m.role === 'assistant') &&
        m.status !== 'streaming' &&
        m.content.trim() !== '',
    )
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));

  return {
    system: systemParts.length > 0 ? systemParts.join('\n') : undefined,
    messages,
  };
}

// ── 非流式工具轮请求 ───────────────────────────────────────
export async function createAnthropicTurn(params: {
  config: ChatProviderConfig;
  system?: string;
  messages: LoopMessage[];
  tools: AnthropicToolDefinition[];
  signal: AbortSignal;
}): Promise<AnthropicTurnResponse> {
  const { config, system, messages, tools, signal } = params;
  const baseURL = config.baseURL.replace(/\/+$/, '');
  const endpoint = `${baseURL}/v1/messages`;

  const body: Record<string, unknown> = {
    model: config.model,
    max_tokens: config.maxTokens ?? 4096,
    messages,
  };
  if (system) {
    body.system = system;
  }
  if (tools.length > 0) {
    body.tools = tools;
  }

  console.log('[anthropic-client] turn start', { endpoint, model: config.model, rounds: messages.length });

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Anthropic API 请求失败（${response.status}）: ${errText}`);
  }

  const data = await response.json() as AnthropicTurnResponse;
  console.log('[anthropic-client] turn end', { stop_reason: data.stop_reason, usage: data.usage });
  return data;
}
```

- [ ] **Step 2: 验证 TypeScript 编译无报错**

```bash
npx tsc --noEmit
```

预期：0 error

- [ ] **Step 3: Commit**

```bash
git add src/main/services/chat/anthropic-client.ts
git commit -m "feat: add anthropic non-streaming client with tool loop message types"
```

---

## Task 3: 重写 `chat-task-runner.ts` 为 Anthropic tool loop

**Files:**
- Modify: `src/main/agent/runtime/chat-task-runner.ts`

### 核心变化

| 变更前 | 变更后 |
|--------|--------|
| `parseToolCommand` 解析 `/tool` 命令 | 删除，不再需要 |
| 单次 `streamOpenAiCompatibleCompletion` | `for` 循环 + `createAnthropicTurn` |
| 工具由用户命令硬触发 | 模型自主决定是否调用工具 |
| 历史直接从 session-store 读取传给流 | 内存 `loopHistory` 管理 tool_use/tool_result 轮 |

### 循环逻辑图

```
buildAnthropicMessages(sessionHistory)
       ↓ loopHistory（仅纯文本，无 streaming/空消息）
  for round in 0..MAX_TOOL_ROUNDS:
    createAnthropicTurn(loopHistory + tools)
       ↓ response
    stop_reason === 'end_turn'?
       yes → 提取文本 → emitStreamDelta → patch done → return
       no  → 提取 tool_use blocks
              ↓
         loopHistory.push(assistant + full content)
              ↓
         for each tool_use:
           findRegisteredToolByName
           authorizeTool → allowed?
             no  → push tool_result("权限被拒")
             yes → executeTool → push tool_result(JSON.stringify(output))
              ↓
         loopHistory.push(user + all tool_result blocks)
  超出轮数 → throw Error
```

- [ ] **Step 1: 完整替换 `chat-task-runner.ts`**

```ts
// src/main/agent/runtime/chat-task-runner.ts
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
  AnthropicToolResultBlock,
} from '../../services/chat/anthropic-client';
import { listChatMessages, patchAssistantMessage } from '../../services/chat/session-store';
import { emitStreamDelta, emitStreamDone, emitStreamError } from '../../services/chat/chat-stream-bus';
import type { ChatProviderConfig } from '../../services/chat/types';
import { executeTool } from '../tools/tool-executor';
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
      const assistantContent = response.content.filter(
        (b): b is AnthropicTextBlock | AnthropicToolUseBlock =>
          b.type === 'text' || b.type === 'tool_use',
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
            tool as import('../tools/types').Tool<unknown, unknown>,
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
```

- [ ] **Step 2: 验证 TypeScript 编译无报错**

```bash
npx tsc --noEmit
```

预期：0 error

注意：`executeTool` 的第一个参数 `tool as Parameters<typeof executeTool>[0]` 是必要的类型转换，因为 `findRegisteredToolByName` 返回 `Tool<unknown, unknown>`，而 `executeTool` 泛型在此场景下需要 widening。

- [ ] **Step 3: Commit**

```bash
git add src/main/agent/runtime/chat-task-runner.ts
git commit -m "feat: rewrite chat-task-runner as anthropic tool loop, remove /tool demo branch"
```

---

## Task 4: `ipc/chat.ts` 推送 `waiting_permission` 状态

**Files:**
- Modify: `src/main/ipc/chat.ts:282-296`（`authorizeTool` 回调块）

### 问题

当前 `authorizeTool` 回调直接调用 `agentPermissionGate.authorize()`，但 `agentTaskStore` 不感知"正在等待用户确认"的状态，渲染层无法知道任务在等权限。

### 修改内容

在 `authorizeTool` 回调里，`gate.authorize` 前后各推一次状态：

- [ ] **Step 1: 替换 `authorizeTool` 回调**

找到 `ipc/chat.ts` 里的这段代码（约 282-296 行）：
```ts
authorizeTool: async (payload) => {
  return agentPermissionGate.authorize({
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
},
```

替换为：
```ts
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
```

- [ ] **Step 2: 验证 TypeScript 编译无报错**

```bash
npx tsc --noEmit
```

预期：0 error

- [ ] **Step 3: Commit**

```bash
git add src/main/ipc/chat.ts
git commit -m "feat: emit waiting_permission/executing task status around permission gate"
```

---

## Task 5: 手动验收

- [ ] **Step 1: 启动应用**

```bash
npm run dev
```

- [ ] **Step 2: 在模型配置中填入 Anthropic 格式的 provider**

在 ModelConfigModal 中设置：
- `provider`: `anthropic`
- `baseURL`: Anthropic 兼容端点（`https://api.anthropic.com` 或代理地址）
- `apiKey`: 有效的 API key
- `model`: `claude-3-5-sonnet-20241022`（或其他支持 tool_use 的模型）

- [ ] **Step 3: 发送自然语言请求触发工具调用**

发送消息（不使用 `/tool` 命令）：
```
帮我读取 src/main/agent/runtime/chat-task-runner.ts 的内容并总结一下它的主要逻辑
```

- [ ] **Step 4: 观察主进程日志，确认以下日志出现**

```
[agent:chat-task-runner] start task run
[agent:chat-task-runner] model turn start { round: 0 }
[anthropic-client] turn start
[anthropic-client] turn end { stop_reason: 'tool_use' }
[agent:tool-executor] tool call start { toolName: 'ReadFileTool' }
[agent:tool-executor] tool call end { success: true }
[agent:chat-task-runner] tool round done { tools: ['ReadFileTool'] }
[agent:chat-task-runner] model turn start { round: 1 }
[anthropic-client] turn end { stop_reason: 'end_turn' }
[agent:chat-task-runner] task run completed
```

- [ ] **Step 5: 观察渲染层，确认**

- 消息气泡显示最终文字回答
- 任务状态变为 `completed`
- 工具调用事件在 chatStore 中触发（如有日志组件可见）

- [ ] **Step 6: 验证权限等待态**

切换权限模式为 `askBeforeWrite` 或 `askBeforeShell`，发送涉及写文件的请求，确认：
1. 任务状态进入 `waiting_permission`
2. 用户确认后状态回到 `executing`
3. 最终完成

---

## 已知限制（与迁移文档一致）

1. **非流式最终答案**：final text 整块推送，无逐 token 流式效果。升级路径：`createAnthropicTurn` 增加 `stream: true` 分支并解析 SSE。
2. **工具循环轮数上限**：`MAX_TOOL_ROUNDS = 10`，防止模型死循环。
3. **`ShellTool` 未接入真实执行器**：`registry.ts` 只注册了 `ReadFileTool` 和 `SearchTool`。
4. **持久化层不存储工具轮消息**：`loopHistory` 仅内存，重启后工具中间轮不可恢复。
