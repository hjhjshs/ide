import type { Tool, ToolCallResult, ToolContext } from './types';

type ExecuteToolOptions = {
  retryTimes?: number;
  retryDelayMs?: number;
  onRetry?: (retryCount: number, reason: string) => void;
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * 工具统一执行入口：记录耗时、统一重试、统一日志。
 */
export async function executeTool<I, O>(
  tool: Tool<I, O>,
  input: I,
  ctx: ToolContext,
  options?: ExecuteToolOptions,
): Promise<ToolCallResult<O>> {
  const retryTimes = Math.max(0, options?.retryTimes ?? 0);
  const retryDelayMs = Math.max(0, options?.retryDelayMs ?? 300);
  let retryCount = 0;
  let lastError: unknown = null;
  while (retryCount <= retryTimes) {
    const startedAt = Date.now();
    try {
      console.info('[agent:tool-executor] tool call start', {
        taskId: ctx.taskId,
        sessionId: ctx.sessionId,
        toolName: tool.name,
        retryCount,
      });
      const output = await tool.call(input, ctx);
      const durationMs = Date.now() - startedAt;
      console.info('[agent:tool-executor] tool call end', {
        taskId: ctx.taskId,
        sessionId: ctx.sessionId,
        toolName: tool.name,
        retryCount,
        durationMs,
        success: true,
      });
      return {
        output,
        durationMs,
        retryCount,
      };
    } catch (err) {
      lastError = err;
      const durationMs = Date.now() - startedAt;
      const reason = err instanceof Error ? err.message : String(err);
      console.warn('[agent:tool-executor] tool call failed', {
        taskId: ctx.taskId,
        sessionId: ctx.sessionId,
        toolName: tool.name,
        retryCount,
        durationMs,
        success: false,
        reason,
      });
      if (retryCount >= retryTimes) {
        break;
      }
      retryCount += 1;
      if (options?.onRetry) {
        options.onRetry(retryCount, reason);
      }
      await delay(retryDelayMs);
    }
  }
  throw lastError;
}
