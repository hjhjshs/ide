export type AgentErrorCode =
  | 'E_PERMISSION_DENIED'
  | 'E_TOOL_NOT_FOUND'
  | 'E_TOOL_TIMEOUT'
  | 'E_TOOL_MAX_RETRIES_EXCEEDED'
  | 'E_TASK_CANCELLED'
  | 'E_CONTEXT_OVERFLOW'
  | 'E_RUNTIME_FAILED'
  | 'E_INVALID_INPUT';

export interface AgentError {
  code: AgentErrorCode;
  message: string;
  details?: unknown;
}
