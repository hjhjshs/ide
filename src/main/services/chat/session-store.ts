import fs from 'node:fs';
import { getChatMessagesPath, getChatSessionsPath } from './paths';
import type { ChatMessage, ChatSession } from './types';

type SessionMap = Record<string, ChatMessage[]>;

function nowTs(): number {
  return Date.now();
}

function randomId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readJson<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error('[chat:session-store] 读取 JSON 失败，使用默认值:', filePath, err);
    return fallback;
  }
}

function writeJson(filePath: string, value: unknown): void {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function readSessions(): ChatSession[] {
  return readJson<ChatSession[]>(getChatSessionsPath(), []);
}

function writeSessions(sessions: ChatSession[]): void {
  writeJson(getChatSessionsPath(), sessions);
}

function readMessageMap(): SessionMap {
  return readJson<SessionMap>(getChatMessagesPath(), {});
}

function writeMessageMap(map: SessionMap): void {
  writeJson(getChatMessagesPath(), map);
}

export function listChatSessions(): ChatSession[] {
  return readSessions().sort((a, b) => b.updatedAt - a.updatedAt);
}

export function createChatSession(name: string | undefined, modelSnapshot: string): ChatSession {
  const now = nowTs();
  const session: ChatSession = {
    id: randomId('session'),
    name: name && name.trim() ? name.trim() : '新会话',
    createdAt: now,
    updatedAt: now,
    modelSnapshot: modelSnapshot.trim(),
  };
  const sessions = readSessions();
  sessions.unshift(session);
  writeSessions(sessions);

  const map = readMessageMap();
  map[session.id] = [];
  writeMessageMap(map);
  console.log('[chat:session-store] 会话已创建:', session.id);
  return session;
}

export function renameChatSession(sessionId: string, name: string): ChatSession {
  const nextName = name.trim();
  if (!nextName) {
    throw new Error('会话名称不能为空');
  }
  const sessions = readSessions();
  const idx = sessions.findIndex((s) => s.id === sessionId);
  if (idx < 0) {
    throw new Error('会话不存在');
  }
  const updated: ChatSession = {
    ...sessions[idx],
    name: nextName,
    updatedAt: nowTs(),
  };
  sessions[idx] = updated;
  writeSessions(sessions);
  console.log('[chat:session-store] 会话已重命名:', sessionId, '->', nextName);
  return updated;
}

export function listChatMessages(sessionId: string): ChatMessage[] {
  const map = readMessageMap();
  return map[sessionId] ?? [];
}

export function appendUserMessage(sessionId: string, content: string): ChatMessage {
  const map = readMessageMap();
  const history = map[sessionId] ?? [];
  const now = nowTs();
  const message: ChatMessage = {
    id: randomId('user'),
    sessionId,
    role: 'user',
    content,
    status: 'done',
    createdAt: now,
    updatedAt: now,
  };
  history.push(message);
  map[sessionId] = history;
  writeMessageMap(map);
  return message;
}

export function createAssistantMessage(sessionId: string): ChatMessage {
  const map = readMessageMap();
  const history = map[sessionId] ?? [];
  const now = nowTs();
  const message: ChatMessage = {
    id: randomId('assistant'),
    sessionId,
    role: 'assistant',
    content: '',
    status: 'streaming',
    createdAt: now,
    updatedAt: now,
  };
  history.push(message);
  map[sessionId] = history;
  writeMessageMap(map);
  return message;
}

export function patchAssistantMessage(
  sessionId: string,
  messageId: string,
  patch: Partial<Pick<ChatMessage, 'content' | 'status' | 'errorMessage'>>,
): ChatMessage {
  const map = readMessageMap();
  const history = map[sessionId] ?? [];
  const idx = history.findIndex((m) => m.id === messageId);
  if (idx < 0) {
    throw new Error('assistant 消息不存在');
  }
  const updated: ChatMessage = {
    ...history[idx],
    ...patch,
    updatedAt: nowTs(),
  };
  history[idx] = updated;
  map[sessionId] = history;
  writeMessageMap(map);
  return updated;
}

export function touchSession(sessionId: string, modelSnapshot: string): void {
  const sessions = readSessions();
  const idx = sessions.findIndex((s) => s.id === sessionId);
  if (idx < 0) {
    return;
  }
  sessions[idx] = {
    ...sessions[idx],
    modelSnapshot: modelSnapshot.trim(),
    updatedAt: nowTs(),
  };
  writeSessions(sessions);
}

