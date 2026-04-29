import type { AgentError } from './errors';

export type TaskStatus =
  | 'queued'
  | 'planning'
  | 'executing'
  | 'waiting_permission'
  | 'retrying'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface TaskUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  costUsd?: number;
}

export interface AgentTask {
  id: string;
  sessionId: string;
  status: TaskStatus;
  createdAt: number;
  updatedAt: number;
  requestId?: string;
  messageId?: string;
  result?: unknown;
  error?: AgentError;
  usage?: TaskUsage;
}

export interface TaskStatusMessage {
  taskId: string;
  status: TaskStatus;
  result?: unknown;
  error?: AgentError;
  usage?: TaskUsage;
}
