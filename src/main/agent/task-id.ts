/**
 * 统一任务 ID 生成，避免在多个模块散落不同格式。
 */
export function createTaskId(prefix = 'task'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
