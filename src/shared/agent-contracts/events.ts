export type AgentEventType =
  | 'ChatSubmitted'
  | 'FilesDropped'
  | 'SelectionAsked'
  | 'TaskCancelRequested'
  | 'TaskResumeRequested';

export type ChatSubmittedPayload = {
  text: string;
  attachments?: Array<{ path: string; mime?: string; size?: number }>;
  intentHint?: string;
};

export interface AgentEvent {
  id: string;
  type: AgentEventType;
  sessionId: string;
  workspaceId: string;
  payload: Record<string, unknown>;
  createdAt: number;
}
