# Agent Runtime 后续待完成清单

更新时间：2026-04-29

## 当前状态概览

已完成：

- 任务状态机基础闭环（queued/executing/retrying/completed/failed/cancelled）
- `agent:*` 基础 IPC 通道
- 工具系统骨架（ToolExecutor、Read/Search）
- 权限网关基础链路（请求/决策/模式切换）
- 聊天页最小权限提示与上下文环 UI

未完成（可继续开发）：

- 错误码标准化收口
- 真实 ShellTool 落地
- token usage 真值接入
- context builder + compaction
- 持久化与回放体系

---

## P0（优先级最高，先做）

### 1) 错误码标准化全链路

目标：

- 统一权限拒绝为 `E_PERMISSION_DENIED`
- 对齐 `E_TOOL_NOT_FOUND`、`E_TOOL_TIMEOUT`、`E_TOOL_MAX_RETRIES_EXCEEDED`、`E_CONTEXT_OVERFLOW`
- 主进程、任务状态、前端提示使用同一错误语义

建议改造点：

- `src/main/agent/task-errors.ts`
- `src/main/agent/permissions/gate.ts`
- `src/main/ipc/chat.ts`
- `src/renderer/stores/chatStore.ts`

验收标准：

- 拒绝权限后前端可稳定识别 `E_PERMISSION_DENIED`
- 工具失败类型可被前端区分展示，不再全部归为通用错误

---

## P1（可用性增强，紧随 P0）

### 2) 真实 ShellTool（安全受限）

目标：

- 将当前 `/tool shell` 演示路径替换为真实执行
- 限制命令范围、执行目录与输出长度，避免副作用失控

建议能力：

- 命令白名单（如 `dir`, `ls`, `pwd`, `echo`, `npm run lint`）
- workspace 内执行约束
- 超时控制（如 15s）
- 输出截断（如最大 8KB）
- 执行审计日志（taskId/toolName/command/duration/success）

建议改造点：

- 新增：`src/main/agent/tools/shell-tool.ts`
- 修改：`src/main/agent/runtime/chat-task-runner.ts`
- 修改：`src/main/agent/tools/tool-executor.ts`

验收标准：

- `/tool shell <cmd>` 在允许后真实执行并返回输出
- 非白名单或超时命令被拒绝并返回结构化错误

---

### 3) Plan 模式行为完善（双阶段）

目标：

- `planOnly` 不执行写/shell，只输出计划
- 用户确认后再切换执行阶段

建议改造点：

- `src/main/agent/permissions/policy.ts`
- `src/main/agent/permissions/gate.ts`
- `src/main/ipc/chat.ts`
- `src/renderer/features/chat/ChatPanel.tsx`（增加计划确认交互）

验收标准：

- planOnly 下无法触发写/exec 实际执行
- 用户确认后才进入执行态

---

## P2（产品化与可观测）

### 4) Token usage 真值接入

目标：

- 接入模型侧真实 usage（input/output/cache/cost）
- 任务状态和前端展示均基于真实值，而非估算

建议改造点：

- `src/main/services/chat/openai-compatible-client.ts`
- `src/main/ipc/chat.ts`
- `src/shared/agent-contracts/tasks.ts`
- `src/renderer/features/chat/ChatPanel.tsx`

验收标准：

- `agent:taskStatus` 中包含真实 `usage`
- UI 可展示每次任务真实 token 消耗

---

### 5) Context Builder + Compaction

目标：

- 按层级构建上下文（用户输入/最近对话/打开文件/检索片段）
- 超限时自动压缩，避免直接溢出失败

建议新增目录：

- `src/main/agent/context/`
- `src/main/agent/compaction/`

验收标准：

- 上下文超限不再直接失败，优先压缩后执行
- 压缩行为有日志与状态可观测

---

### 6) 持久化与回放

目标：

- 任务、状态迁移、工具调用、审计日志可回放

建议数据对象：

- `tasks`
- `task_events`
- `tool_calls`
- `audit_logs`
- `session_transcripts`

验收标准：

- 可按 `taskId` 查询完整执行轨迹

---

## 推荐开发顺序（下次继续时）

1. 错误码标准化（P0）
2. 真实 ShellTool（P1）
3. PlanOnly 双阶段（P1）
4. usage 真值（P2）
5. context + compaction（P2）
6. 持久化回放（P2）

---

## 备注

- 当前版本已可用于“基础聊天 + 工具演示 + 权限链路验证”
- 若作为生产可用版本，至少需完成 P0 + P1
