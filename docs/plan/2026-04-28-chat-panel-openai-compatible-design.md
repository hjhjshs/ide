# duducoder 聊天面板设计（方案一：主进程 Chat Gateway）

## 1. 背景与目标

当前右侧 `ChatPanel` 仍为占位内容。目标是在现有 Electron 三层架构（main / preload / renderer）上，落地一个可用的 IDE 风格聊天区，满足以下范围：

1. 右侧顶部可配置模型（OpenAI 兼容接口）。
2. 可选择模型后进行对话。
3. 支持多会话（新建、切换、重命名）。
4. 支持流式回复。
5. 数据持久化到主进程本地文件（`appData` 下 JSON）。
6. `apiKey` 第一版允许本地明文存储（后续可升级凭据库）。

---

## 2. 方案选型结论

采用 **方案一：主进程 Chat Gateway（IPC + 流式事件）**。

### 2.1 选择理由

- 对齐当前项目分层约定：渲染层不直接碰系统资源和敏感 IO。
- 统一处理模型请求、持久化、错误语义，避免逻辑分散。
- 后续扩展多厂商、会话检索、上下文注入时，可复用主进程服务层。
- 与既有 IPC 风格一致（`src/shared/ipc-channels.ts` + main handler + preload API）。

### 2.2 不选其他方案的原因

- 渲染层直连模型 API：实现快，但密钥和网络调用边界较弱。
- 引入独立 server 网关：架构更重，超出当前 MVP 目标。

---

## 3. 范围定义（MVP）

### 3.1 包含

1. 聊天面板顶部配置：`baseURL`、`apiKey`、`model`。
2. 会话管理：新建、切换、重命名。
3. 消息发送：用户消息 + assistant 流式回复。
4. 持久化：配置、会话、消息写入主进程本地 JSON。
5. 基础异常提示：配置缺失、网络失败、认证失败、限流等。

### 3.2 不包含（后续阶段）

1. 多 provider 专用参数面板（Anthropic/Gemini 独立字段）。
2. 会话删除、归档、搜索。
3. 凭据库加密存储（Windows Credential Manager）。
4. 复杂上下文注入（代码片段、文件树、命令执行结果自动拼接）。

---

## 4. 目录与模块设计

## 4.1 渲染层（`src/renderer/`）

- `features/chat/ChatPanel.tsx`
  - 由占位升级为完整 UI：顶部配置栏、会话列表、消息列表、输入框、发送/停止按钮。
- `stores/chatStore.ts`（新增）
  - 聊天状态集中管理：配置、会话列表、当前会话、消息、流式状态。
- `api/chatApi.ts`（新增）
  - 调用 `window.electron.chat.*`，不直接触达 IPC 字符串。

## 4.2 preload（`src/preload/index.ts`）

- 暴露 `chat` 命名空间：
  - 请求响应型：`getConfig`、`saveConfig`、`listSessions`、`createSession`、`renameSession`、`listMessages`、`sendMessage`、`abortStream`
  - 事件订阅型：`onStreamDelta`、`onStreamDone`、`onStreamError`

## 4.3 主进程（`src/main/`）

- `ipc/chat.ts`（新增）
  - 注册 chat IPC handler，处理参数校验与异常映射。
- `services/chat/config-store.ts`（新增）
  - 配置读写：`chat-config.json`。
- `services/chat/session-store.ts`（新增）
  - 会话与消息读写：`chat-sessions.json`、`chat-messages.json`（或单文件结构）。
- `services/chat/openai-compatible-client.ts`（新增）
  - OpenAI 兼容 API 调用与流式解析。
- `services/chat/chat-stream-bus.ts`（新增）
  - 将流式增量通过 `webContents.send` 推给 renderer。

## 4.4 共享常量（`src/shared/`）

- `ipc-channels.ts` 新增 chat 相关 channel 与 event 常量，避免魔法字符串。

---

## 5. 数据模型

## 5.1 模型配置

```ts
type ChatProviderConfig = {
  provider: 'openai-compatible';
  baseURL: string;
  apiKey: string; // MVP 明文
  model: string;
  temperature?: number;
  maxTokens?: number;
  updatedAt: number;
};
```

## 5.2 会话与消息

```ts
type ChatSession = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  modelSnapshot: string; // 记录创建或最近发送时的模型名
};

type ChatMessage = {
  id: string;
  sessionId: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  status: 'streaming' | 'done' | 'error';
  createdAt: number;
  updatedAt: number;
  errorMessage?: string;
};
```

---

## 6. IPC 设计

## 6.1 请求-响应通道（invoke/handle）

- `CHAT_GET_CONFIG`
- `CHAT_SAVE_CONFIG`
- `CHAT_LIST_SESSIONS`
- `CHAT_CREATE_SESSION`
- `CHAT_RENAME_SESSION`
- `CHAT_LIST_MESSAGES`
- `CHAT_SEND_MESSAGE`
- `CHAT_ABORT_STREAM`

## 6.2 事件通道（main -> renderer）

- `CHAT_STREAM_DELTA`：增量文本片段
- `CHAT_STREAM_DONE`：流结束（成功）
- `CHAT_STREAM_ERROR`：流结束（失败）

事件建议统一携带：

```ts
type StreamEventPayload = {
  requestId: string;
  sessionId: string;
  messageId: string; // assistant 消息 id
  delta?: string;
  errorMessage?: string;
};
```

---

## 7. 关键流程

## 7.1 启动加载

1. ChatPanel 挂载时读取配置与会话列表。
2. 若无会话则自动创建默认会话。
3. 进入默认会话后加载消息历史。

## 7.2 发送消息（流式）

1. renderer 校验配置（空值前置提示）。
2. renderer `sendMessage(sessionId, text)`。
3. main 写入 user 消息。
4. main 创建 assistant 占位消息（`status=streaming`）。
5. main 调用 OpenAI 兼容流式接口。
6. 每次收到 chunk：
   - main 累加内容；
   - 发送 `CHAT_STREAM_DELTA`。
7. 流结束：
   - main 持久化 assistant 最终内容、标记 `done`；
   - 发送 `CHAT_STREAM_DONE`。
8. 失败：
   - main 标记 `error` 并记录错误；
   - 发送 `CHAT_STREAM_ERROR`。

## 7.3 停止生成

1. renderer 点击“停止”触发 `abortStream(requestId)`。
2. main 取消对应请求（`AbortController`）。
3. assistant 消息状态收敛为 `done`（或 `error`，需统一约定）。

---

## 8. 持久化策略

## 8.1 存储位置

- 基于 `app.getPath('userData')` 下 `chat/` 目录：
  - `chat-config.json`
  - `chat-sessions.json`
  - `chat-messages.json`

## 8.2 写入策略

- 配置变更即时写入。
- 会话操作即时写入。
- 消息写入可采用：
  - 用户消息立即写；
  - assistant 流式过程中内存累加，结束后一次落盘（降低磁盘写放大）。

## 8.3 并发与一致性

- 所有写入在主进程串行化（简化锁逻辑）。
- JSON 文件损坏时自动回退到空结构并打印错误日志。

---

## 9. UI 与交互设计

## 9.1 面板布局（右栏）

1. 顶部配置区（可折叠）
   - `baseURL` 输入框
   - `apiKey` 密码框
   - `model` 输入/下拉框
   - “保存配置”按钮
2. 会话区
   - “新建会话”
   - 会话列表（当前高亮）
   - 重命名入口（双击或菜单）
3. 消息区
   - 气泡样式：user/assistant 区分
   - 流式时 assistant 气泡尾部光标效果（可选）
4. 输入区
   - 多行输入
   - 发送按钮
   - 生成中显示停止按钮

## 9.2 体验细节

- 发送后自动滚动到底部。
- 切换会话时保留各会话滚动位置（可选，后续优化）。
- 网络异常在消息区内联提示，而非只在控制台输出。

---

## 10. 错误处理与日志规范

沿用项目既有日志风格：

- renderer API：`[api:chat]`
- store：`[store:chatStore]`
- main IPC：`[ipc:chat]`
- service：`[chat:<service>]`

错误语义约定：

1. 可预期校验失败（空配置、空消息）返回可读错误信息。
2. 网络或 provider 错误映射为统一结构，避免把原始异常直接抛到 UI。
3. 流式过程中断，保留已生成文本并标记错误状态。

---

## 11. 安全与后续升级

MVP 明确接受本地明文 `apiKey`（用户已确认）。后续建议：

1. 升级到系统凭据库（Windows Credential Manager）。
2. 对日志做敏感字段脱敏（禁止打印 `apiKey`）。
3. 可选支持代理与证书策略。

---

## 12. 测试计划

## 12.1 单元测试（主进程服务）

- 配置读写（正常、损坏文件、缺省值）。
- 会话与消息持久化。
- 流式 chunk 解析器（含异常流与终止事件）。

## 12.2 集成测试（IPC）

- invoke 通道参数校验与返回结构。
- 流式事件顺序：delta -> done / error。
- abort 后状态收敛正确。

## 12.3 手工回归清单

1. 首次配置并发送成功。
2. 错误 `apiKey` 时提示明确。
3. 新建多个会话并切换，历史正确。
4. 会话重命名后重启应用仍保留。
5. 流式中停止生成行为正确。

---

## 13. 分阶段实施建议

### 阶段 1（MVP）

- 打通配置、会话、流式、持久化闭环。

### 阶段 2

- 会话删除/归档、参数面板增强（temperature 等）。

### 阶段 3

- 上下文注入（当前文件、选中代码）、多 provider 预设。

---

## 14. 验收标准（Done Definition）

1. 用户可在右侧顶部配置 `baseURL + apiKey + model` 并保存。
2. 可创建/切换/重命名多个会话。
3. 每次发送可看到 assistant 流式输出。
4. 重启应用后配置与聊天历史仍可恢复。
5. 关键失败场景有可读提示，且控制台日志可追踪。

