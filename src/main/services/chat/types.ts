export type ChatProviderConfig = {
  id: string;
  name: string;
  provider: 'openai-compatible' | 'anthropic';
  baseURL: string;
  apiKey: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  createdAt: number;
  updatedAt: number;
};

export type ChatModelProfilesState = {
  activeProfileId: string | null;
  profiles: ChatProviderConfig[];
};

export type ChatSession = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  modelSnapshot: string;
};

export type ChatMessage = {
  id: string;
  sessionId: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  status: 'streaming' | 'done' | 'error';
  createdAt: number;
  updatedAt: number;
  errorMessage?: string;
};

export type StreamEventPayload = {
  requestId: string;
  sessionId: string;
  messageId: string;
  delta?: string;
  errorMessage?: string;
};

export type ChatSendMessageInput = {
  sessionId: string;
  content: string;
  workspaceRoot?: string;
};

