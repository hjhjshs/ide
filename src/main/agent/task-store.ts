import type { AgentTask, TaskStatus, TaskUsage } from '../../shared/agent-contracts/tasks';
import type { AgentError } from '../../shared/agent-contracts/errors';

type UpdateTaskPatch = {
  status?: TaskStatus;
  result?: unknown;
  error?: AgentError;
  usage?: TaskUsage;
  requestId?: string;
  messageId?: string;
};

/**
 * 任务状态单一数据源：所有状态迁移都必须通过这里，便于统一日志和追踪。
 */
class TaskStore {
  private readonly tasks = new Map<string, AgentTask>();

  createTask(input: { id: string; sessionId: string; status?: TaskStatus }): AgentTask {
    const now = Date.now();
    const task: AgentTask = {
      id: input.id,
      sessionId: input.sessionId,
      status: input.status ?? 'queued',
      createdAt: now,
      updatedAt: now,
    };
    this.tasks.set(task.id, task);
    console.info('[agent:task-store] create task', {
      taskId: task.id,
      sessionId: task.sessionId,
      stateTo: task.status,
    });
    return task;
  }

  updateTask(taskId: string, patch: UpdateTaskPatch): AgentTask | null {
    const current = this.tasks.get(taskId);
    if (!current) {
      console.warn('[agent:task-store] update miss task', { taskId });
      return null;
    }
    const next: AgentTask = {
      ...current,
      ...patch,
      updatedAt: Date.now(),
    };
    this.tasks.set(taskId, next);
    if (patch.status && patch.status !== current.status) {
      console.info('[agent:task-store] task state changed', {
        taskId,
        sessionId: current.sessionId,
        stateFrom: current.status,
        stateTo: patch.status,
      });
    }
    return next;
  }

  getTask(taskId: string): AgentTask | null {
    return this.tasks.get(taskId) ?? null;
  }

  listTasks(): AgentTask[] {
    return Array.from(this.tasks.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }
}

export const agentTaskStore = new TaskStore();
