export type ToolSafetyLevel = 'safe_read' | 'write_risk' | 'exec_risk' | 'network_risk';

export type ToolInputSchema = {
  type: 'object';
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
};

export interface ToolContext {
  taskId: string;
  sessionId: string;
  workspaceRoot: string;
  signal: AbortSignal;
  onProgress?: (message: string) => void;
}

export interface Tool<I = unknown, O = unknown> {
  name: string;
  description: string;
  safetyLevel: ToolSafetyLevel;
  inputSchema: ToolInputSchema;
  call: (input: I, ctx: ToolContext) => Promise<O>;
}

export interface ToolCallResult<O = unknown> {
  output: O;
  durationMs: number;
  retryCount: number;
}
