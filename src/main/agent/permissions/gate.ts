import type {
  PermissionDecisionPayload,
  PermissionMode,
  PermissionRequestPayload,
} from '../../../shared/agent-contracts/permissions';
import type { ToolSafetyLevel } from '../tools/types';
import { canAutoAllowByMode } from './policy';

type PendingResolver = {
  resolve: (allow: boolean) => void;
  createdAt: number;
};

class PermissionGate {
  private mode: PermissionMode = 'askBeforeWrite';
  private readonly pending = new Map<string, PendingResolver>();
  private seq = 0;

  getMode(): PermissionMode {
    return this.mode;
  }

  setMode(mode: PermissionMode): void {
    this.mode = mode;
    console.info('[agent:permission-gate] mode updated', { mode });
  }

  async authorize(input: {
    taskId: string;
    toolName: string;
    safetyLevel: ToolSafetyLevel;
    summary: string;
    toolInput?: unknown;
    emitRequest: (payload: PermissionRequestPayload) => void;
    timeoutMs?: number;
  }): Promise<boolean> {
    if (canAutoAllowByMode(this.mode, input.safetyLevel)) {
      return true;
    }
    if (input.safetyLevel === 'safe_read') {
      return true;
    }
    const requestId = `perm-${Date.now()}-${this.seq++}`;
    const request: PermissionRequestPayload = {
      requestId,
      taskId: input.taskId,
      toolName: input.toolName,
      safetyLevel: input.safetyLevel as 'write_risk' | 'exec_risk' | 'network_risk',
      summary: input.summary,
      input: input.toolInput,
    };
    input.emitRequest(request);
    console.info('[agent:permission-gate] permission requested', request);
    const timeoutMs = Math.max(5000, input.timeoutMs ?? 60000);
    const decision = await new Promise<boolean>((resolve) => {
      this.pending.set(requestId, { resolve, createdAt: Date.now() });
      setTimeout(() => {
        if (!this.pending.has(requestId)) {
          return;
        }
        this.pending.delete(requestId);
        resolve(false);
      }, timeoutMs);
    });
    return decision;
  }

  decide(input: PermissionDecisionPayload): boolean {
    const pending = this.pending.get(input.requestId);
    if (!pending) {
      return false;
    }
    this.pending.delete(input.requestId);
    pending.resolve(input.allow);
    console.info('[agent:permission-gate] permission decided', {
      requestId: input.requestId,
      allow: input.allow,
    });
    return true;
  }
}

export const agentPermissionGate = new PermissionGate();
