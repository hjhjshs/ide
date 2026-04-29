# Agent Runtime 改造清单（第一阶段）

## 目标

在不推倒现有聊天功能的前提下，将当前“直接调用模型”的链路升级为“事件 -> 任务 -> 执行 -> 回传”的最小可用 Agent Runtime，优先完成 P0（可运行、可中断、可追踪）。

---

## 里程碑与范围

- **阶段 A（P0）**：建立任务壳层，托管现有聊天流式执行
- **阶段 B（P0）**：补齐任务状态、取消语义、统一错误码与日志链路
- **阶段 C（P1）**：抽象 ToolExecutor（先接 Read/Search），预留权限网关
- **阶段 D（P1）**：接入 Plan 模式与权限交互通道（先打通协议，后接 UI）

---

## 任务清单（按执行顺序）

### 任务 1：建立 Agent 共享契约（先固化类型）

- [ ] 新增 `src/shared/agent-contracts/events.ts`
  - 定义 `AgentEventType`、`AgentEvent`、`ChatSubmittedPayload`
- [ ] 新增 `src/shared/agent-contracts/tasks.ts`
  - 定义 `TaskStatus`（首版即包含 `queued/planning/executing/waiting_permission/retrying/completed/failed/cancelled`）
  - 定义 `AgentTask`、`TaskStatusMessage`
  - 在 `TaskStatusMessage` 中预留 `usage` 字段（`inputTokens/outputTokens/cacheReadTokens/costUsd`）
- [ ] 新增 `src/shared/agent-contracts/errors.ts`
  - 定义 `AgentErrorCode`（首版即包含 `E_PERMISSION_DENIED`、`E_TOOL_NOT_FOUND`、`E_TOOL_TIMEOUT`、`E_TOOL_MAX_RETRIES_EXCEEDED`、`E_TASK_CANCELLED`、`E_CONTEXT_OVERFLOW`、`E_RUNTIME_FAILED`、`E_INVALID_INPUT`）
  - 定义 `AgentError` 结构
- [ ] 新增 `src/shared/agent-contracts/ipc.ts`
  - 定义 `agent:*` 通道常量（与现有 `chat:*` 并存，先不破坏旧接口）

**验收标准**
- 可在主进程与渲染进程同时引用，不出现类型分叉
- 所有状态与错误码来源统一，消除魔法字符串

---

### 任务 2：主进程引入 TaskStore（托管任务生命周期 + 取消注册表前置）

- [ ] 新增 `src/main/agent/task-store.ts`
  - 用 `Map<string, AgentTask>` 管理运行态任务
  - 提供 `createTask/updateTask/getTask/listTasks` 方法
  - 每次状态迁移写 `console.info` 日志（含 `taskId/sessionId/stateFrom/stateTo`）
- [ ] 新增 `src/main/agent/task-id.ts`
  - 统一任务 ID 生成，避免在多个模块重复拼接
- [ ] 新增 `src/main/agent/task-errors.ts`
  - 统一将异常映射为 `AgentError`
- [ ] 新增 `src/main/agent/task-cancel-registry.ts`
  - 维护 `taskId -> AbortController` 映射（供 task runner 直接注入 `signal`）
  - 维护 `taskId -> requestId` 映射（供旧 `CHAT_ABORT_STREAM` 桥接）

**验收标准**
- 任务创建、状态更新、查询链路可单独运行
- 任意失败分支都能返回结构化错误对象
- task runner 在不依赖后续任务的情况下即可获得有效 `AbortSignal`

---

### 任务 3：把 `chat send` 改为“创建任务后执行”

- [ ] 修改 `src/main/ipc/chat.ts`
  - 在 `CHAT_SEND_MESSAGE` 中先创建 `AgentTask(status=queued)`，再进入执行
  - 执行前更新为 `executing`
  - 完成时更新为 `completed`
  - 异常时更新为 `failed`
  - 中断时更新为 `cancelled`
  - 保留当前 `requestId/messageId` 返回结构，确保前端无感升级
- [ ] 新增 `src/main/agent/runtime/chat-task-runner.ts`
  - 封装现有 `streamOpenAiCompatibleCompletion` 执行逻辑
  - 输入：`task + chat payload + signal`
  - 输出：流式回调 + 完成/错误结果 + usage（若上游模型 SDK 可返回则直接落库）
- [ ] 在任务完成/失败路径中写回 `TaskStatusMessage.usage`
  - 第一版允许“有则写入、无则为空”，但字段结构必须稳定

**验收标准**
- 现有聊天 UI 行为不回退（流式输出、停止按钮、消息落库都可用）
- 日志中能看到每次发送对应的 `taskId` 全链路
- 可在任务结果中观测到 usage 字段（至少结构存在）

---

### 任务 4：统一取消语义（taskId 优先，兼容 requestId）

- [ ] 修改 `src/main/services/chat/chat-stream-bus.ts`
  - 保留 `requestId` 中断能力
  - 增加注释说明：当前由任务层驱动，stream bus 仅保留兼容入口
- [ ] 修改 `src/main/ipc/chat.ts`
  - `CHAT_ABORT_STREAM` 中先做 requestId 兼容取消
  - 新增（或预留）`agent:cancelTask` 入口，按 taskId 取消

**验收标准**
- 取消后模型请求真实中断，任务状态最终为 `cancelled`
- 不出现“UI 停止了但后台仍在跑”的幽灵任务

---

### 任务 5：接入 Agent 状态广播 IPC（先主进程可发）

- [ ] 修改 `src/shared/ipc-channels.ts`
  - 增加 `AGENT_SUBMIT_EVENT`、`AGENT_TASK_STATUS`、`AGENT_CANCEL_TASK`
  - 增加 `AGENT_TOKEN_CHUNK`（P0 必须）
  - 增加 `AGENT_TOOL_CALL_START`、`AGENT_TOOL_CALL_END`（P1 先定义协议）
  - 先不删除 `CHAT_*` 相关通道
- [ ] 修改 `src/preload/index.ts`
  - 暴露 `window.electron.agent.*` 最小接口
  - 提供 `onTaskStatus`、`onTokenChunk` 订阅与取消订阅函数
  - 预留 `onToolCallStart`、`onToolCallEnd`
- [ ] 修改 `src/main/ipc/chat.ts`（或新增 `src/main/ipc/agent.ts`）
  - 在任务状态迁移时推送 `AGENT_TASK_STATUS`
  - 在流式生成时推送 `AGENT_TOKEN_CHUNK`

**验收标准**
- 渲染层可以监听到任务状态变化事件
- 渲染层可以监听到 token chunk 事件并驱动流式渲染
- 即使暂未接 UI，DevTools 中可观察到状态流事件

---

### 任务 6：引入 ToolExecutor 最小骨架（P1 起步）

- [ ] 新增 `src/main/agent/tools/types.ts`
  - 定义 `Tool`、`ToolContext`、`ToolSafetyLevel`
- [ ] 新增 `src/main/agent/tools/tool-executor.ts`
  - 统一入口 `executeTool(toolName, input, ctx)`
  - 打印工具开始/结束日志（含 `durationMs/success`）
- [ ] 新增 `src/main/agent/tools/read-file-tool.ts`
- [ ] 新增 `src/main/agent/tools/search-tool.ts`
- [ ] 在 `chat-task-runner` 侧预留工具调用循环结构（可先关闭自动调用开关）
- [ ] 新增/修改 `history` 组装模块（建议 `src/main/agent/runtime/message-history.ts`）
  - 明确 `tool_use`（assistant）与 `tool_result`（user）结构
  - 强制校验 `id` 与 `tool_use_id` 配对
  - 工具调用记录持久化 `tool_use_id`，避免回放和续跑时错配

**验收标准**
- 可通过统一执行器调用 Read/Search
- 工具调用日志可按 `taskId` 关联回放
- 工具历史格式满足 Anthropic 兼容要求，不出现 `tool_use_id` 错配

---

### 任务 7：权限网关与 Plan 模式协议预留（P1）

- [ ] 新增 `src/main/agent/permissions/policy.ts`
  - 定义 `readOnly/planOnly/askBeforeWrite/askBeforeShell`
- [ ] 新增 `src/main/agent/permissions/gate.ts`
  - `preCall` 检查（路径、模式、工具风险级别）
- [ ] 新增 `src/shared/agent-contracts/permissions.ts`
  - 定义 `PermissionRequest/PermissionDecision`
- [ ] 预留 `agent:permissionRequest / agent:permissionDecision` IPC

**验收标准**
- 在 `planOnly` 下，写/shell 工具不会实际执行
- 被拦截时返回结构化错误与可读提示

---

## 文件级改造索引（首批）

- **新增目录**
  - `src/main/agent/`
  - `src/main/agent/runtime/`
  - `src/main/agent/tools/`
  - `src/main/agent/permissions/`
  - `src/shared/agent-contracts/`
- **优先修改**
  - `src/main/ipc/chat.ts`
  - `src/shared/ipc-channels.ts`
  - `src/preload/index.ts`
  - `src/renderer/api/chatApi.ts`（后续逐步接 `agent.*`）
  - `src/renderer/stores/chatStore.ts`（后续消费 `taskStatus`）

---

## 回归测试清单（每次迭代必跑）

- [ ] 发送消息后可持续收到流式增量，最终 done
- [ ] 点击停止后，流式立即停止且任务状态变更为 cancelled
- [ ] 模型配置缺失时返回结构化错误，不出现未处理异常
- [ ] 会话与消息仍能正确落盘，不破坏历史数据
- [ ] 主进程日志可按 `taskId` 串起完整执行链路
- [ ] `agent:tokenChunk` 通道稳定输出，前端可增量渲染
- [ ] 工具调用（P1）历史满足 `tool_use/tool_result` 配对约束

---

## 建议执行节奏（3~5 天）

- **Day 1**：任务 1 + 任务 2（含 cancel registry 前置）
- **Day 2**：任务 3 + 任务 4（任务执行与兼容取消桥接）
- **Day 3**：任务 5 + 回归测试
- **Day 4~5（可选）**：任务 6 + 任务 7（P1 启动）

### 分阶段验证关口（建议）

- **Gate 1（阶段 1 完成）**
  - 关注任务壳层是否稳定：聊天不退化、可中断、`taskId` 日志链路完整。
- **Gate 2（阶段 2 完成）**
  - 关注事件通道是否完整：`agent:taskStatus` 与 `agent:tokenChunk` 都能驱动前端。
- **Gate 3（阶段 3 完成）**
  - 关注工具系统是否可控：执行日志可回放、重试状态正确、`tool_use_id` 配对通过。
- **Gate 4（阶段 4 完成）**
  - 关注权限闭环是否成立：`planOnly` 拦截生效、权限拒绝语义清晰、错误码一致。

---

## 完成定义（DoD）

- 聊天请求已通过任务层执行（非直连散写流程）
- 任务具备明确状态迁移与结构化错误
- 中断可真实终止执行且状态一致
- 具备最小可观测链路（taskId + 状态迁移 + 执行日志）
- 为后续工具循环与权限弹窗留出稳定扩展点

---

## 准备开发目录结构（建议）

> 目标：在不破坏现有 `chat` 功能前提下，引入 `agent runtime` 分层，并保持“共享契约 -> 主进程运行时 -> 渲染消费层”的清晰边界。

```text
src/
  main/
    agent/
      runtime/
        chat-task-runner.ts           # 托管现有聊天执行链路（先跑通 P0）
        message-history.ts            # 组装消息历史与 tool_use/tool_result 配对
      scheduler/
        task-scheduler.ts             # 任务队列与并发控制（可先占位）
      store/
        task-store.ts                 # 任务状态单一数据源
      cancel/
        task-cancel-registry.ts       # taskId/requestId 到 AbortController 映射
      tools/
        types.ts                      # Tool/ToolContext/安全级别定义
        tool-executor.ts              # 工具统一执行入口（日志、重试、超时）
        read-file-tool.ts             # P1 第一批 safe_read 工具
        search-tool.ts                # P1 第一批 safe_read 工具
      permissions/
        policy.ts                     # 权限模式定义（readOnly/planOnly/...）
        gate.ts                       # 工具 pre-call 拦截与策略判断
      context/
        context-builder.ts            # 上下文分层组装
        token-budget.ts               # token 预算裁剪策略
      compaction/
        conversation-compactor.ts     # 上下文压缩（超限兜底）
      logging/
        runtime-logger.ts             # 任务/工具/权限统一日志封装
      metrics/
        usage-tracker.ts              # token 用量与费用追踪
      types/
        task-errors.ts                # 错误映射与结构化异常
    ipc/
      chat.ts                         # 兼容现有 chat:* 通道
      agent.ts                        # 新增 agent:* 通道入口（逐步迁移）
    services/
      chat/
        ...                           # 维持现有聊天持久化与流式实现

  preload/
    index.ts                          # 暴露 window.electron.chat + window.electron.agent

  renderer/
    api/
      chatApi.ts                      # 兼容旧接口
      agentApi.ts                     # 新增任务化接口封装
    stores/
      chatStore.ts                    # 现有聊天状态
      agentTaskStore.ts               # 新增任务状态订阅与缓存（可后置）
    features/
      chat/
        ...                           # 现有 UI，先保持稳定
      agent/
        task-panel/                   # 任务面板（后续）
        permission-modal/             # 权限弹窗（后续）
        token-usage/                  # 用量展示（后续）

  shared/
    agent-contracts/
      events.ts                       # AgentEvent 定义
      tasks.ts                        # TaskStatus/AgentTask/TaskStatusMessage
      errors.ts                       # AgentErrorCode/AgentError
      permissions.ts                  # PermissionRequest/Decision
      ipc.ts                          # agent:* 通道类型定义
    ipc-channels.ts                   # chat:* 与 agent:* 常量汇总
```

### 目录落地原则

- `main/agent` 只关心“任务化执行”，不直接依赖具体 UI 组件。
- `shared/agent-contracts` 作为唯一契约源，避免主渲染两边类型漂移。
- `main/ipc/chat.ts` 与 `main/ipc/agent.ts` 并行一段时间，采用渐进迁移。
- 优先保证 P0 链路可运行，再逐步填充 `tools/context/permissions/compaction`。
