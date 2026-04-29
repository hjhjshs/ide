import fs from 'node:fs';
import { getChatConfigPath } from './paths';
import type { ChatModelProfilesState, ChatProviderConfig } from './types';

function readJson<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error('[chat:config-store] 读取 JSON 失败:', filePath, err);
    return null;
  }
}

function writeJson(filePath: string, value: unknown): void {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

export function getChatConfig(): ChatProviderConfig | null {
  return getActiveModelProfile();
}

export function saveChatConfig(incoming: ChatProviderConfig): ChatProviderConfig {
  return upsertModelProfile(incoming);
}

function nowTs(): number {
  return Date.now();
}

function randomId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeProfile(incoming: Partial<ChatProviderConfig>): ChatProviderConfig {
  const now = nowTs();
  const createdAt = incoming.createdAt ?? now;
  return {
    id: incoming.id?.trim() || randomId('model'),
    name: incoming.name?.trim() || incoming.model?.trim() || '未命名模型',
    provider: 'openai-compatible',
    baseURL: incoming.baseURL?.trim() ?? '',
    apiKey: incoming.apiKey?.trim() ?? '',
    model: incoming.model?.trim() ?? '',
    temperature: incoming.temperature,
    maxTokens: incoming.maxTokens,
    createdAt,
    updatedAt: now,
  };
}

function toStateFromLegacy(config: ChatProviderConfig): ChatModelProfilesState {
  const normalized = normalizeProfile(config);
  return {
    activeProfileId: normalized.id,
    profiles: [normalized],
  };
}

function readState(): ChatModelProfilesState {
  const filePath = getChatConfigPath();
  const raw = readJson<ChatModelProfilesState | ChatProviderConfig>(filePath);
  if (!raw) {
    return { activeProfileId: null, profiles: [] };
  }
  // 兼容旧格式：直接存一个配置对象。
  if (!('profiles' in raw)) {
    const migrated = toStateFromLegacy(raw);
    writeJson(filePath, migrated);
    console.log('[chat:config-store] 检测到旧配置格式，已迁移');
    return migrated;
  }
  return {
    activeProfileId: raw.activeProfileId ?? null,
    profiles: Array.isArray(raw.profiles) ? raw.profiles.map((p) => normalizeProfile(p)) : [],
  };
}

function writeState(state: ChatModelProfilesState): void {
  const filePath = getChatConfigPath();
  writeJson(filePath, state);
}

export function listModelProfiles(): ChatModelProfilesState {
  return readState();
}

export function getActiveModelProfile(): ChatProviderConfig | null {
  const state = readState();
  if (!state.activeProfileId) {
    return state.profiles[0] ?? null;
  }
  return state.profiles.find((p) => p.id === state.activeProfileId) ?? state.profiles[0] ?? null;
}

export function upsertModelProfile(incoming: Partial<ChatProviderConfig>): ChatProviderConfig {
  const state = readState();
  const normalized = normalizeProfile(incoming);
  const idx = state.profiles.findIndex((p) => p.id === normalized.id);
  if (idx < 0) {
    state.profiles.unshift(normalized);
  } else {
    state.profiles[idx] = {
      ...state.profiles[idx],
      ...normalized,
      id: state.profiles[idx].id,
      createdAt: state.profiles[idx].createdAt,
    };
  }
  if (!state.activeProfileId) {
    state.activeProfileId = normalized.id;
  }
  writeState(state);
  console.log('[chat:config-store] 模型配置已保存:', normalized.name, normalized.id);
  return state.profiles.find((p) => p.id === normalized.id) ?? normalized;
}

export function setActiveModelProfile(profileId: string): ChatModelProfilesState {
  const state = readState();
  const hit = state.profiles.some((p) => p.id === profileId);
  if (!hit) {
    throw new Error('目标模型配置不存在');
  }
  state.activeProfileId = profileId;
  writeState(state);
  return state;
}

export function deleteModelProfile(profileId: string): ChatModelProfilesState {
  const state = readState();
  state.profiles = state.profiles.filter((p) => p.id !== profileId);
  if (state.activeProfileId === profileId) {
    state.activeProfileId = state.profiles[0]?.id ?? null;
  }
  writeState(state);
  return state;
}

