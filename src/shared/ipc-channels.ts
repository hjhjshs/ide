/**
 * 主进程、preload、渲染层共用的 IPC channel 名，避免魔法字符串不一致。
 */
export const IPC_CHANNELS = {
  SELECT_DIRECTORY: 'select-directory',
  /** 仅列举一层子项，供资源管理器懒加载（与整树扫描相对） */
  LIST_DIRECTORY_CHILDREN: 'list-directory-children',
  /** 以 UTF-8 读取单个文件文本，供 Monaco 展示 */
  READ_FILE_TEXT: 'read-file-text',
  /** 以 UTF-8 写入单个文件文本 */
  WRITE_FILE_TEXT: 'write-file-text',
  /** 在工作区内按通配模式查找文件 */
  FIND_FILES: 'find-files',
  /** 在工作区内按关键词搜索文件内容 */
  SEARCH_FILE_CONTENT: 'search-file-content',
  /** 聊天：读取当前 provider 配置 */
  CHAT_GET_CONFIG: 'chat-get-config',
  /** 聊天：保存 provider 配置 */
  CHAT_SAVE_CONFIG: 'chat-save-config',
  /** 聊天：读取模型配置列表与当前激活项 */
  CHAT_LIST_MODEL_PROFILES: 'chat-list-model-profiles',
  /** 聊天：新增或更新模型配置项 */
  CHAT_UPSERT_MODEL_PROFILE: 'chat-upsert-model-profile',
  /** 聊天：切换当前激活模型配置 */
  CHAT_SET_ACTIVE_MODEL_PROFILE: 'chat-set-active-model-profile',
  /** 聊天：删除模型配置项 */
  CHAT_DELETE_MODEL_PROFILE: 'chat-delete-model-profile',
  /** 聊天：列出会话列表 */
  CHAT_LIST_SESSIONS: 'chat-list-sessions',
  /** 聊天：创建新会话 */
  CHAT_CREATE_SESSION: 'chat-create-session',
  /** 聊天：重命名会话 */
  CHAT_RENAME_SESSION: 'chat-rename-session',
  /** 聊天：按会话读取消息 */
  CHAT_LIST_MESSAGES: 'chat-list-messages',
  /** 聊天：发送消息（阶段 A 返回占位） */
  CHAT_SEND_MESSAGE: 'chat-send-message',
  /** 聊天：停止流式生成 */
  CHAT_ABORT_STREAM: 'chat-abort-stream',
  /** 聊天：流式增量事件（main -> renderer） */
  CHAT_STREAM_DELTA: 'chat-stream-delta',
  /** 聊天：流式结束事件（main -> renderer） */
  CHAT_STREAM_DONE: 'chat-stream-done',
  /** 聊天：流式错误事件（main -> renderer） */
  CHAT_STREAM_ERROR: 'chat-stream-error',
  /** Agent：统一事件提交（renderer -> main） */
  AGENT_SUBMIT_EVENT: 'agent:submitEvent',
  /** Agent：任务状态变更（main -> renderer） */
  AGENT_TASK_STATUS: 'agent:taskStatus',
  /** Agent：流式 token 推送（main -> renderer） */
  AGENT_TOKEN_CHUNK: 'agent:tokenChunk',
  /** Agent：工具调用开始（main -> renderer） */
  AGENT_TOOL_CALL_START: 'agent:toolCallStart',
  /** Agent：工具调用结束（main -> renderer） */
  AGENT_TOOL_CALL_END: 'agent:toolCallEnd',
  /** Agent：权限请求（main -> renderer） */
  AGENT_PERMISSION_REQUEST: 'agent:permissionRequest',
  /** Agent：权限决策（renderer -> main） */
  AGENT_PERMISSION_DECISION: 'agent:permissionDecision',
  /** Agent：设置权限模式（renderer -> main） */
  AGENT_SET_PERMISSION_MODE: 'agent:setPermissionMode',
  /** Agent：取消任务（renderer -> main） */
  AGENT_CANCEL_TASK: 'agent:cancelTask',
} as const;
