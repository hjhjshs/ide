export const AGENT_IPC_CHANNELS = {
  AGENT_SUBMIT_EVENT: 'agent:submitEvent',
  AGENT_TASK_STATUS: 'agent:taskStatus',
  AGENT_TOKEN_CHUNK: 'agent:tokenChunk',
  AGENT_TOOL_CALL_START: 'agent:toolCallStart',
  AGENT_TOOL_CALL_END: 'agent:toolCallEnd',
  AGENT_PERMISSION_REQUEST: 'agent:permissionRequest',
  AGENT_PERMISSION_DECISION: 'agent:permissionDecision',
  AGENT_CANCEL_TASK: 'agent:cancelTask',
} as const;
