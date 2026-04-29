export type PermissionMode =
  | 'readOnly'
  | 'planOnly'
  | 'askBeforeWrite'
  | 'askBeforeShell'
  | 'workspaceScoped';

export interface PermissionRequestPayload {
  requestId: string;
  taskId: string;
  toolName: string;
  safetyLevel: 'write_risk' | 'exec_risk' | 'network_risk';
  summary: string;
  input?: unknown;
}

export interface PermissionDecisionPayload {
  requestId: string;
  allow: boolean;
}
