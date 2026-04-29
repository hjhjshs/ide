# Agent Tool Loop 迁移文档（全量改造）

## 1. 目标与结论

本次迁移目标是把当前 `@src/main/agent` 从“`/tool` 命令演示链路”升级为“模型驱动的标准 tool loop”。

迁移完成后，运行时将按以下闭环执行：

1. 发送消息 + 工具 schema 给模型
2. 模型返回 `tool_use`（OpenAI 兼容协议里表现为 `tool_calls`）
3. 本地执行工具并产出 `tool_result`
4. 回写历史并继续下一轮
5. 直到模型返回纯文本答案

## 2. 本次修改范围

### 2.1 工具定义与注册

- 扩展 `Tool` 类型，增加 `inputSchema`，用于向模型暴露参数结构。
- 为 `ReadFileTool`、`SearchTool` 增加 schema 声明。
- 新增工具注册中心：
  - `src/main/agent/tools/registry.ts`
  - 统一负责工具查找与模型工具定义导出。

### 2.2 模型客户端能力

- 在 `openai-compatible-client` 新增非流式“工具轮次”接口：
  - `createOpenAiCompatibleToolTurn(...)`
- 支持解析 `tool_calls`，提取 `name / arguments / id`。
- 支持把本地 `tool` 消息拼回下一轮请求。

### 2.3 Runtime 主循环

- `runChatTask(...)` 改为 `while/for` 型 tool loop。
- 去掉 `/tool read|search|shell` 的 demo 分支依赖。
- 每次工具执行都经过：
  - 注册表命中
  - 权限判断
  - `executeTool` 统一执行
  - 结果回填到模型历史
- 接入 `tool_use/tool_result` 配对校验：
  - 使用 `buildToolUseMessage/buildToolResultMessage/validateToolHistoryPairing`。

### 2.4 任务状态与权限态

- 新增 runtime 到 task-store 的状态提示回调：
  - `waiting_permission`
  - `executing`
- 在 `ipc/chat.ts` 中把提示态写回 `agentTaskStore` 并广播。
- 修复权限策略中 `workspaceScoped` 的空语义问题：
  - 默认仅自动放行 `safe_read`
  - 其他风险工具走确认。

### 2.5 渲染层可观测性

- `chatStore` 增加 `onToolCallStart/onToolCallEnd` 订阅，便于观测工具执行过程日志。

## 3. 关键行为变化

### 3.1 触发方式变化

- **变更前**：用户必须输入 `/tool ...` 才触发工具。
- **变更后**：模型根据问题与工具描述自动触发工具调用。

### 3.2 执行语义变化

- **变更前**：单次分支执行，执行完直接返回。
- **变更后**：多轮循环执行，直到模型返回最终答案。

### 3.3 风险控制变化

- **变更前**：权限流程可用但状态表达不完整。
- **变更后**：权限等待态可显式进入 `waiting_permission`，并可恢复 `executing`。

## 4. 兼容性说明

1. 现有 IPC 通道保持不变（`chat:*` 与 `agent:*` 并存）。
2. 会话/消息落盘结构不变，迁移不破坏历史数据文件。
3. 当前仍为 OpenAI 兼容 provider，后续可按相同 loop 模式扩展 Anthropic 适配层。

## 5. 已知限制

1. 当前工具轮次为非流式响应（先拿到轮次结果再继续），最终文本会一次性下发。
2. 工具循环轮数设置有上限（防止模型异常循环）。
3. 仅接入 `ReadFileTool` 与 `SearchTool`，`ShellTool` 未接入真实执行器。

## 6. 验收步骤（手动）

1. 启动应用，进入聊天面板。
2. 发送“读取某文件并总结”的自然语言（不使用 `/tool` 命令）。
3. 观察主进程日志：
   - 出现 `model turn start`
   - 出现 `tool call start/end`
4. 观察渲染层日志：
   - `tool call start`
   - `tool call end`
5. 切换权限模式为 `askBeforeShell/workspaceScoped`，确认权限请求可触发并回到执行态。
6. 最终消息状态为 `done`，任务状态为 `completed`。

## 7. 回滚方案

如需快速回滚，可按以下顺序恢复：

1. 恢复 `chat-task-runner.ts` 到旧版本（`/tool` demo + `streamOpenAiCompatibleCompletion`）。
2. 保留 `registry.ts` 与 schema 字段（不影响旧流程）。
3. 保留 `chatStore` 工具事件监听（仅日志副作用，可不回滚）。

---

迁移日期：2026-04-29  
状态：已落地主链路，待补充自动化测试与 Anthropic provider 适配。
