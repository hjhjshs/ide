// 前后端共享的 TypeScript 类型定义

// IPC 通信通道定义
export const IPC_CHANNELS = {
  // 示例通道
  // SEND_MESSAGE: 'send-message',
  // GET_DATA: 'get-data',
} as const;

// API 响应类型
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

// 用户信息示例
export interface User {
  id: string;
  name: string;
  email: string;
}
