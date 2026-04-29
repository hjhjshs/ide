import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function getChatDataDir(): string {
  const dirPath = path.join(app.getPath('userData'), 'chat');
  ensureDir(dirPath);
  return dirPath;
}

export function getChatConfigPath(): string {
  return path.join(getChatDataDir(), 'chat-config.json');
}

export function getChatSessionsPath(): string {
  return path.join(getChatDataDir(), 'chat-sessions.json');
}

export function getChatMessagesPath(): string {
  return path.join(getChatDataDir(), 'chat-messages.json');
}

