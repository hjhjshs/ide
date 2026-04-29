type TaskCancelEntry = {
  controller: AbortController;
  requestId?: string;
};

const cancelRegistry = new Map<string, TaskCancelEntry>();
const requestToTask = new Map<string, string>();

/**
 * 注册任务取消控制器。task runner 必须优先从这里拿 signal。
 */
export function registerTaskController(taskId: string, controller: AbortController): void {
  cancelRegistry.set(taskId, { controller });
  console.info('[agent:cancel-registry] register task controller', { taskId });
}

export function bindTaskRequestId(taskId: string, requestId: string): void {
  const entry = cancelRegistry.get(taskId);
  if (!entry) {
    console.warn('[agent:cancel-registry] bind request miss task', { taskId, requestId });
    return;
  }
  entry.requestId = requestId;
  cancelRegistry.set(taskId, entry);
  requestToTask.set(requestId, taskId);
  console.info('[agent:cancel-registry] bind task request', { taskId, requestId });
}

export function getTaskSignal(taskId: string): AbortSignal | null {
  const entry = cancelRegistry.get(taskId);
  return entry?.controller.signal ?? null;
}

export function cancelTask(taskId: string): boolean {
  const entry = cancelRegistry.get(taskId);
  if (!entry) {
    return false;
  }
  entry.controller.abort();
  if (entry.requestId) {
    requestToTask.delete(entry.requestId);
  }
  cancelRegistry.delete(taskId);
  console.info('[agent:cancel-registry] cancel task', { taskId });
  return true;
}

export function cancelTaskByRequestId(requestId: string): boolean {
  const taskId = requestToTask.get(requestId);
  if (!taskId) {
    return false;
  }
  return cancelTask(taskId);
}

export function clearTaskController(taskId: string): void {
  const entry = cancelRegistry.get(taskId);
  if (entry?.requestId) {
    requestToTask.delete(entry.requestId);
  }
  cancelRegistry.delete(taskId);
  console.info('[agent:cancel-registry] clear task controller', { taskId });
}
