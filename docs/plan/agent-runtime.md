# IDE Agent Runtime 设计文档（Electron + Node）

## 1. 文档信息

- 版本: v1.1（MVP）
- 适用项目: Electron + Node 架构的 AI IDE
- 目标读者: 架构师、后端/客户端工程师、测试工程师
- 设计原则: 事件驱动、权限优先、可观测、可中断、可扩展

---

## 2. 背景与目标

你正在开发一个类似 Codex/Cursor 的 IDE，需要支持以下用户行为：

- 用户在聊天框输入问题
- 用户拖拽文件到聊天区或工作区
- 用户希望 agent 自动分析、修改、执行并反馈结果

本设计目标是搭建一套可落地的 Agent Runtime，实现"输入 -> 任务 -> 工具执行 -> 输出"的完整闭环。

---

## 3. 范围定义

### 3.1 In Scope（本期包含）

- 统一事件入口（聊天、拖拽、选区提问）
- 单 Agent 任务编排
- 工具调用框架（读、写、编辑、检索、shell）
- 权限控制（写文件与 shell 前置确认，含 Plan 模式）
- 任务状态管理（可取消、工具失败重试）
- 流式 token 输出与工具调用进度推送
- 日志与审计链路
- Token 用量与费用追踪

### 3.2 Out of Scope（后续版本）

- 多 Agent 并行协作（Team/Swarm）
- 远程隔离执行（worktree/remote sandbox）
- 复杂插件市场生态
- 企业级策略中心（组织级策略下发）

---

## 4. 总体架构

- Renderer（UI）
  - 收集输入、展示进度、流式 token 渲染、权限弹窗、任务面板、Token 用量展示
- Main（Electron 主进程）
  - 事件网关、任务调度、权限判定、IPC 路由、并发限流
- Agent Runtime（Node Worker）
  - LLM 循环、流式输出、上下文组装、上下文压缩、工具选择、结果整合
- Tool Host（工具执行层）
  - 文件系统、检索、命令执行、网络读取
- Storage（持久化层）
  - 任务记录、会话日志、审计日志、断点恢复信息、Token 用量记录

---

## 5. 核心设计思想

1. 事件驱动优先
   任何用户行为先转为标准事件，再进入任务系统，避免入口逻辑分散。

2. 任务状态机统一治理
   聊天触发和拖拽触发本质都落地为任务，统一生命周期管理。

3. 工具协议统一
   所有工具遵循一致接口（schema + call），便于权限拦截与审计。

4. 权限先于执行
   写操作、命令执行必须先过权限网关，不能"执行后补确认"。

5. 可观测优先
   每次状态迁移、每次工具调用都有日志，便于回放与问题定位。

6. 流式优先
   LLM token 逐块推送至 UI，工具调用开始/结束实时通知，避免用户等待黑屏。

7. 上下文语义连续
   超限时优先压缩摘要而非截断，保留对话语义连续性。

---

## 6. 事件模型

### 6.1 事件类型

- `ChatSubmitted`
- `FilesDropped`
- `SelectionAsked`
- `TaskCancelRequested`
- `TaskResumeRequested`

### 6.2 统一事件结构（建议）

```ts
interface AgentEvent {
  id: string
  type:
    | 'ChatSubmitted'
    | 'FilesDropped'
    | 'SelectionAsked'
    | 'TaskCancelRequested'
    | 'TaskResumeRequested'
  sessionId: string
  workspaceId: string
  payload: Record<string, unknown>
  createdAt: number
}
```

### 6.3 示例 payload

- `ChatSubmitted`: `{ text, attachments?, intentHint? }`
- `FilesDropped`: `{ files: [{ path, mime, size }], text? }`
- `SelectionAsked`: `{ filePath, range, selectedText, question }`

---

## 7. 任务状态机

### 7.1 状态定义

- `queued`
- `planning`
- `executing`
- `waiting_permission`
- `retrying`
- `completed`
- `failed`
- `cancelled`

### 7.2 状态迁移规则（核心）

- 事件入队 -> `queued`
- 上下文准备完成 -> `planning`
- 进入 LLM/tool loop -> `executing`
- 命中敏感工具 -> `waiting_permission`
- 用户同意 -> 回 `executing`
- 用户拒绝 -> `failed` 或继续降级路径
- 用户取消 -> `cancelled`（通过 AbortController 中止 Worker，见 7.3）
- 工具执行失败（可重试）-> `retrying`（退避重试，最多 N 次）-> 超限后 `failed`
- 正常结束 -> `completed`

### 7.3 任务取消与中断机制

取消不能仅靠状态标记，需真正中止执行中的 Worker：

```ts
// Main 进程创建任务时持有 AbortController
const controller = new AbortController()
taskStore.set(taskId, { ..., abortController: controller })

// 收到 TaskCancelRequested 时
controller.abort()

// Worker 内 LLM 调用与工具调用均传入 signal
await llmClient.stream(messages, { signal: controller.signal })
await tool.call(input, { signal: controller.signal })
```

取消后 Worker 捕获 `AbortError`，将任务状态推送为 `cancelled` 并记录日志。

### 7.4 并发控制

调度器维护最大并发任务数，防止同时触发多个任务打爆 API：

```ts
const MAX_CONCURRENT_TASKS = 2

// 超出限制时新任务进入 queued 等待队列
// 已有任务完成后自动出队执行
```

---

## 8. 工具系统设计

### 8.1 工具接口规范

```ts
interface Tool<I, O> {
  name: string
  description: string
  inputSchema: unknown
  outputSchema: unknown
  call(input: I, ctx: ToolContext): Promise<O>
}

interface ToolContext {
  taskId: string
  sessionId: string
  workspaceRoot: string
  signal: AbortSignal  // 支持任务取消
  onProgress?: (msg: string) => void
}
```

### 8.2 MVP 工具清单

- `ReadFileTool`: 读取文件
- `SearchTool`: 文件名或内容检索
- `WriteFileTool`: 新建或覆盖
- `EditFileTool`: 局部编辑
- `ShellTool`: 受限命令执行

### 8.3 工具安全分级

- `safe_read`（默认放行）
- `write_risk`（需确认）
- `exec_risk`（需确认 + 策略校验）
- `network_risk`（后续加入）

### 8.4 工具调用在对话历史中的格式

Anthropic API 对 tool_use / tool_result 消息格式有严格要求，实现 multi-turn 工具调用时必须按以下结构写入 history，否则 API 报错：

```ts
// LLM 发起工具调用（assistant 轮次）
{
  role: 'assistant',
  content: [
    {
      type: 'tool_use',
      id: 'tool_abc123',      // 唯一 ID，与 tool_result 配对
      name: 'ReadFileTool',
      input: { path: 'src/main.ts' }
    }
  ]
}

// 工具执行结果回写（user 轮次）
{
  role: 'user',
  content: [
    {
      type: 'tool_result',
      tool_use_id: 'tool_abc123',  // 必须与上面的 id 对应
      content: '// file content...'
    }
  ]
}
```

`tool_calls` 表需要存储 `tool_use_id` 以支持历史回放与断点恢复。

---

## 9. 权限与策略模型

### 9.1 权限模式（MVP）

- `readOnly`：只允许读操作，写/shell 全部拦截
- `planOnly`：LLM 可读取分析并输出执行计划，所有写/shell 操作被拦截，用户确认计划后方可切换至 `askBeforeWrite` 执行（推荐作为默认模式）
- `askBeforeWrite`：写操作前弹窗确认
- `askBeforeShell`：shell 执行前弹窗确认
- `workspaceScoped`：只允许操作工作区目录内的路径

### 9.2 Plan 模式说明

`planOnly` 模式适合用户尚未建立信任时的初始状态：

1. Agent 完整分析问题，读取相关文件
2. 输出结构化执行计划（将要修改哪些文件、执行哪些命令）
3. 用户审阅计划并点击"执行"
4. 切换至 `askBeforeWrite` 模式开始实际执行

### 9.3 拦截时机

- Pre-call: 校验路径（是否在 workspaceRoot 内）、命令黑白名单、作用范围、当前权限模式
- Post-call: 记录结果、脱敏日志、异常上报

### 9.4 拒绝策略

- 工具不可用时返回结构化错误，不抛裸异常
- 提供用户可理解的替代建议（例如改为只读分析）

---

## 10. 上下文构造策略

按优先级拼装（层级越低越先被裁剪）：

0. **系统元信息**（不裁剪）：git 状态、当前分支、最近 commit、工作区根路径、当前打开文件列表
1. 用户当前输入
2. 最近对话窗口
3. 当前打开文件 + 光标邻域
4. 拖拽文件内容摘要
5. 检索召回片段（top-k）

### 预算策略

- 设置 `maxContextTokens`（建议预留 20% 给 LLM 输出）
- 超限时按层级从低到高裁剪
- 优先保留"层级 0 + 用户输入 + 当前文件 + 任务相关检索"

### 上下文压缩（超限兜底）

裁剪后仍超限时，启动会话摘要压缩而非直接报错：

1. 取最早的 N 轮对话（包含 tool_use / tool_result）
2. 调用 LLM 生成摘要（`{ role: 'system', content: '以上对话摘要：...' }`）
3. 用摘要替换原始轮次，保留语义连续性
4. 压缩后重新计算 token 数，若仍超限则继续压缩更多轮次

> 注意：`E_CONTEXT_OVERFLOW` 错误码应作为兜底而非第一响应。触发溢出时优先尝试自动压缩，压缩后仍无法满足预算才向上返回该错误。

---

## 11. 执行流程（端到端）

1. Renderer 提交事件到 Main
2. Main 检查并发限制，创建任务并分配 `taskId`，持有 `AbortController`
3. Runtime 注入工作区元信息（git 状态、打开文件等），组装上下文，检查 token 预算
4. 进入 tool loop，逐 chunk 推送 token 至 Renderer
5. 触发敏感工具时暂停并请求权限（推送 `agent:permissionRequest`）
6. 用户决策后恢复或终止
7. 工具调用失败时进入退避重试，超限后标记 `failed`
8. 执行完成后汇总结果、token 用量并回传
9. Main 更新任务状态并广播 UI
10. 持久化日志、审计记录与 token 用量

---

## 12. IPC 合同（Electron）

### 核心通道

- `agent:submitEvent` — Renderer → Main，提交用户事件
- `agent:taskStatus` — Main → Renderer，任务状态变更
- `agent:tokenChunk` — Main → Renderer，流式 token 推送 `{ taskId, delta: string }`
- `agent:toolCallStart` — Main → Renderer，工具开始执行 `{ taskId, toolName, input }`
- `agent:toolCallEnd` — Main → Renderer，工具执行完成 `{ taskId, toolName, durationMs, success }`
- `agent:progress` — Main → Renderer，自定义进度消息
- `agent:permissionRequest` — Main → Renderer，权限确认请求
- `agent:permissionDecision` — Renderer → Main，用户权限决策
- `agent:cancelTask` — Renderer → Main，请求取消任务

### `agent:taskStatus` 消息结构（包含 Token 用量）

```ts
interface TaskStatusMessage {
  taskId: string
  status: TaskStatus
  result?: unknown
  error?: AgentError
  usage?: {
    inputTokens: number
    outputTokens: number
    cacheReadTokens?: number
    costUsd?: number
  }
}
```

### 错误码

- `E_PERMISSION_DENIED`
- `E_TOOL_NOT_FOUND`
- `E_TOOL_TIMEOUT`
- `E_TOOL_MAX_RETRIES_EXCEEDED`
- `E_TASK_CANCELLED`
- `E_CONTEXT_OVERFLOW`

---

## 13. 可观测性与日志规范

### 13.1 必打日志字段

- `taskId`, `sessionId`, `eventId`
- `stateFrom`, `stateTo`
- `toolName`, `durationMs`, `success`, `retryCount`
- `permissionDecision`
- `errorCode`, `errorMessage`
- `inputTokens`, `outputTokens`, `costUsd`

### 13.2 日志分层

- `info`: 状态迁移、正常执行、token 用量
- `warn`: 权限拒绝、降级路径、重试、上下文压缩触发
- `error`: 工具失败（超重试上限）、运行时异常、上下文溢出兜底

---

## 14. 数据持久化

- `tasks`: 任务元信息与状态
- `task_events`: 状态迁移流
- `tool_calls`: 工具调用记录（含 `tool_use_id`、重试次数）
- `audit_logs`: 安全审计
- `session_transcripts`: 会话记录（含 tool_use / tool_result 完整历史，支持断点恢复）
- `token_usage`: 每次任务的 token 用量与费用记录

---

## 15. MVP 版本定义（重点）

### 15.1 MVP 目标

在 4 周内交付"可用 + 安全 + 可追踪"的单 Agent 能力：

- 聊天与拖拽都能触发任务
- 支持读、检索、写、编辑、shell 五类工具
- 写文件与 shell 强制权限确认（默认 Plan 模式）
- 流式 token 输出，工具调用进度实时推送
- 任务可取消（真正中止 Worker）
- 工具失败自动重试，超限后报结构化错误
- 全链路日志可追踪，含 Token 用量

### 15.2 MVP 非目标

- 不做多 Agent 协作
- 不做远程执行
- 不做复杂策略中心

### 15.3 MVP 里程碑

- 第 1 周: 事件网关 + 任务状态机 + Read/Search + 流式输出框架
- 第 2 周: Write/Edit/Shell + 权限弹窗 + Plan 模式
- 第 3 周: UI 进度流 + 取消任务（AbortController）+ 重试机制 + 错误码
- 第 4 周: 审计日志 + Token 用量展示 + 集成测试 + 验收

### 15.4 MVP 验收标准

- 输入问题后 agent 可完成一次完整执行并流式返回 token
- 拖拽文件可被 agent 正确纳入上下文
- 所有写操作与 shell 操作都有权限确认
- Plan 模式下 LLM 输出计划，用户确认后方可执行
- 取消任务后执行立即停止（Worker 中止）并状态正确
- 工具失败后自动重试，日志记录重试次数
- 可通过 `taskId` 回放关键执行链路（含工具调用与 token 用量）

---

## 16. 建议目录结构（Electron + Node）

```text
src/
  main/
    agent/
      runtime/
      scheduler/       # 并发控制、队列管理
      permissions/
      tools/
      context/
      compaction/      # 上下文压缩摘要
      logging/
      ipc/
      cost-tracker/    # Token 用量与费用追踪
  renderer/
    agent/
      chat/
      task-panel/
      permission-modal/
      token-usage/     # Token 用量展示组件
  shared/
    agent-contracts/
      events.ts
      tasks.ts
      tools.ts
      errors.ts
      ipc.ts           # IPC 通道类型定义
```

---

## 17. 开发规范建议

- 所有工具调用必须经过统一 `ToolExecutor`，禁止直连
- 所有工具调用必须接收并传递 `AbortSignal`，支持任务取消
- 所有任务状态更新必须走 `TaskStore`，禁止散写
- 所有权限判断必须可追踪（记录来源规则）
- 所有异常返回结构化错误对象
- 写入 history 的 tool_use / tool_result 消息必须保持 `id` / `tool_use_id` 配对，否则 API 拒绝

---

## 18. 风险与缓解

- 风险: 工具权限绕过
  缓解: 主进程统一拦截 + 路径白名单（workspaceScoped）

- 风险: shell 命令副作用不可控
  缓解: 命令黑白名单 + 工作区约束 + 逐次确认

- 风险: 上下文膨胀导致性能下降或 API 报错
  缓解: 分层裁剪 + 自动摘要压缩（优先于报错）+ 检索优先

- 风险: UI 与 Runtime 状态不一致
  缓解: 单一状态源 + 事件回放校验

- 风险: 取消任务后 Worker 仍在执行（幽灵任务）
  缓解: AbortController 信号传递至所有异步操作，Worker 监听 abort 事件立即退出

- 风险: 多 LLM 轮次中 tool_use_id 配对错误导致 API 400
  缓解: ToolExecutor 统一生成并管理 ID，history 写入时校验配对完整性

---

## 19. 后续演进路线（MVP 之后）

- v1.1: 后台任务恢复（resume）——基于 `session_transcripts` 的断点续跑
- v1.2: 多 Agent 并行（research/test/review）——子 Agent 工具
- v1.3: worktree 隔离执行——沙箱环境防副作用
- v1.4: 插件化工具市场 + MCP（Model Context Protocol）扩展点
- v2.0: 组织级策略与审计中心

---

## 20. 附录：实现优先级建议

### P0（必须）

- 事件入队
- 任务状态机（含 AbortController 取消）
- Read/Search 工具
- 流式 token 推送（`agent:tokenChunk`）
- 权限弹窗（含 Plan 模式）
- 审计日志

### P1（应该）

- Write/Edit/Shell 工具
- 工具调用进度推送（`agent:toolCallStart/End`）
- 工具失败重试
- 错误码标准化
- Token 用量追踪与展示
- 上下文自动压缩

### P2（可以）

- resume（断点恢复）
- 多 Agent
- worktree/remote
- MCP 扩展点
