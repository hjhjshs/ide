import type { AgentError, AgentErrorCode } from '../../shared/agent-contracts/errors';

function detectErrorCode(message: string): AgentErrorCode {
  if (message.includes('不能为空')) {
    return 'E_INVALID_INPUT';
  }
  if (message.toLowerCase().includes('abort')) {
    return 'E_TASK_CANCELLED';
  }
  return 'E_RUNTIME_FAILED';
}

/**
 * 将运行时异常统一映射为结构化错误，避免上层出现裸 Error。
 */
export function toAgentError(err: unknown): AgentError {
  const message = err instanceof Error ? err.message : String(err);
  const code = detectErrorCode(message);
  return {
    code,
    message,
    details: err,
  };
}
