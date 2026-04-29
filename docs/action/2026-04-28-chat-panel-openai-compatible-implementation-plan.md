# duducoder 聊天面板实施计划（Action）

对应设计文档：`docs/plan/2026-04-28-chat-panel-openai-compatible-design.md`

## 1. 实施目标

在不破坏现有文件树/编辑器能力的前提下，完成右侧聊天区 MVP：

1. 顶部模型配置（OpenAI 兼容：`baseURL + apiKey + model`）。
2. 多会话（新建、切换、重命名）。
3. 流式对话（可停止）。
4. 配置与会话消息持久化到主进程本地 JSON。
5. 基础错误处理与日志可追踪。

---

## 2. 任务分解总览（按阶段）

### 阶段 A：类型与 IPC 骨架

- 新增 chat IPC 常量、类型定义、preload 暴露接口。
- 打通“可调用但先返回 mock/空结果”的最小链路。

### 阶段 B：主进程服务层

- 实现配置存储、会话存储、消息存储。
- 实现 OpenAI 兼容流式 client。
- 实现 stream 事件分发与中断控制。

### 阶段 C：渲染层状态与 API

- 新增 `chatApi` 与 `chatStore`。
- 完成启动加载、会话切换、发送消息、流式增量更新逻辑。

### 阶段 D：聊天 UI

- 将 `ChatPanel` 从占位升级为完整交互界面。
- 完成配置区、会话区、消息区、输入区联动。

### 阶段 E：回归与文档

- 自测、lint、关键流程回归。
- 更新 `agent.md` 对聊天模块状态描述。

---

## 3. 文件级实施清单

## 3.1 共享层与类型（P0）

1. `src/shared/ipc-channels.ts`
   - 新增 channel：
     - `CHAT_GET_CONFIG`
     - `CHAT_SAVE_CONFIG`
     - `CHAT_LIST_SESSIONS`
     - `CHAT_CREATE_SESSION`
     - `CHAT_RENAME_SESSION`
     - `CHAT_LIST_MESSAGES`
     - `CHAT_SEND_MESSAGE`
     - `CHAT_ABORT_STREAM`
   - 新增事件常量：
     - `CHAT_STREAM_DELTA`
     - `CHAT_STREAM_DONE`
     - `CHAT_STREAM_ERROR`
   - 保持注释与日志规范一致。

2. `src/renderer/types.d.ts`
   - 扩展 `window.electron` 类型声明，加入 `chat` 命名空间。
   - 新增 chat 相关类型：`ChatSession`、`ChatMessage`、`ChatProviderConfig`、`StreamEventPayload`。

## 3.2 preload（P0）

1. `src/preload/index.ts`
   - 暴露 `chat` API（invoke + on/off）。
   - 为事件订阅返回解除订阅函数，避免重复绑定导致内存泄漏。
   - 添加必要日志前缀（`[preload:chat]` 可选）。

## 3.3 主进程 IPC（P0）

1. `src/main/ipc/chat.ts`（新增）
   - 注册 chat handler。
   - 参数校验（空字符串、非法 id）。
   - 错误映射为稳定错误信息，避免直接抛原始异常到渲染层。

2. `src/main/ipc/index.ts`
   - 在 `setupIPC()` 中挂载 `registerChatIpc()`。

## 3.4 主进程服务（P0）

1. `src/main/services/chat/paths.ts`（新增）
   - 统一计算 `app.getPath('userData')/chat` 及文件路径。

2. `src/main/services/chat/config-store.ts`（新增）
   - `getConfig()`、`saveConfig()`。
   - 首次启动自动创建文件。
   - JSON 损坏容错回退。

3. `src/main/services/chat/session-store.ts`（新增）
   - `listSessions()`、`createSession()`、`renameSession()`。
   - `listMessages(sessionId)`、`appendUserMessage()`、`upsertAssistantMessage()`。

4. `src/main/services/chat/openai-compatible-client.ts`（新增）
   - 使用 `fetch` 请求 `/chat/completions`。
   - 实现 SSE/流式读取解析。
   - 对接 `AbortController`。

5. `src/main/services/chat/chat-stream-bus.ts`（新增）
   - 管理 `requestId -> abortController` 映射。
   - 推送 delta/done/error 到渲染层。

## 3.5 渲染层 API + 状态（P0）

1. `src/renderer/api/chatApi.ts`（新增）
   - 封装所有 `window.electron.chat` 调用。
   - 统一日志前缀：`[api:chat]`。

2. `src/renderer/stores/chatStore.ts`（新增）
   - 状态：
     - `config`
     - `sessions`
     - `activeSessionId`
     - `messagesBySession`
     - `streamingRequestId`
     - `isSending`
   - 动作：
     - `bootstrap()`
     - `saveConfig()`
     - `createSession()`
     - `renameSession()`
     - `switchSession()`
     - `sendMessage()`
     - `abortCurrentStream()`
   - 处理 stream 事件驱动的消息增量更新。

## 3.6 聊天 UI（P0）

1. `src/renderer/features/chat/ChatPanel.tsx`
   - 配置区：`baseURL`、`apiKey`、`model`、保存按钮。
   - 会话区：新建、列表、切换、重命名入口。
   - 消息区：按 `role` 渲染气泡。
   - 输入区：多行输入、发送、停止。
   - 自动滚动到底部（仅当用户在底部附近时执行，避免打断阅读）。

2. `src/renderer/layout/AppShell.tsx`
   - 若需要，微调右栏宽度与溢出样式，确保长消息可读。

---

## 4. 关键实现顺序（强约束）

1. 先完成 **IPC 常量 + preload 暴露 + 类型声明**，确保编译通过。
2. 再实现主进程配置/会话读写（非流式先跑通）。
3. 再接入流式 client 与 stream 事件。
4. 最后接入 `chatStore` 与 `ChatPanel` UI。
5. 每一小步都执行一次最小验证，避免大块联调。

---

## 5. 每阶段完成标准

## A 阶段完成标准

- `window.electron.chat.*` 在渲染层可调用。
- TypeScript 无类型错误。

## B 阶段完成标准

- 主进程可正确读写配置、会话、消息 JSON。
- `sendMessage` 可返回并触发至少一次 stream 事件（可先用假数据）。

## C 阶段完成标准

- `chatStore` 可完成初始化、切会话、发消息、接收流式增量。

## D 阶段完成标准

- 在 UI 可完整完成：配置保存 -> 选择会话 -> 发消息 -> 流式显示 -> 停止生成。

## E 阶段完成标准

- `npm run lint` 通过。
- 手测清单全部通过。
- 文档状态与实现一致。

---

## 6. 手测清单（执行顺序）

1. 首次启动无配置时，发送按钮应给出配置缺失提示。
2. 填写 `baseURL/apiKey/model` 并保存后，重启应用仍保留。
3. 新建 2 个会话，切换后历史互不污染。
4. 会话重命名后，列表实时更新且重启后仍保留。
5. 发送消息应出现 assistant 流式增长。
6. 流式中点击停止，应及时停止并保留已生成文本。
7. 错误 key、超时、网络断开时应有清晰错误反馈。

---

## 7. 风险与对策

1. **流式协议差异风险**
   - 对策：先严格支持 OpenAI 标准 SSE，兼容层逐步扩展。

2. **JSON 文件损坏风险**
   - 对策：读取失败自动备份损坏文件并回退空结构。

3. **事件重复订阅风险**
   - 对策：store 初始化时统一注册/销毁监听，避免组件重复绑定。

4. **大消息渲染卡顿风险**
   - 对策：消息列表分块渲染，必要时加入虚拟列表（放后续）。

---

## 8. 下一步执行建议（可直接开工）

1. 先提交第一个 PR：`IPC + preload + types + 主进程 config/session store`。
2. 第二个 PR：`openai-compatible 流式 client + stream bus + chatApi/chatStore`。
3. 第三个 PR：`ChatPanel UI 完整交互 + 手测修正 + 文档更新`。

以上拆分可降低联调复杂度，并便于逐步验收。

