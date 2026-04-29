import type { ChatMessage, ChatProviderConfig } from './types';

// ── 内容块类型 ─────────────────────────────────────────────
export type AnthropicTextBlock     = { type: 'text'; text: string };
export type AnthropicToolUseBlock  = { type: 'tool_use'; id: string; name: string; input: unknown };
export type AnthropicThinkingBlock = { type: 'thinking'; thinking: string; signature?: string };
export type AnthropicToolResultBlock = { type: 'tool_result'; tool_use_id: string; content: string };

// thinking 块必须原样回传，不可丢弃
export type AnthropicContentBlock = AnthropicTextBlock | AnthropicToolUseBlock | AnthropicThinkingBlock;

// ── API 响应结构 ───────────────────────────────────────────
export type AnthropicTurnResponse = {
  id: string;
  content: AnthropicContentBlock[];
  stop_reason: 'end_turn' | 'tool_use' | 'max_tokens' | 'stop_sequence';
  usage: { input_tokens: number; output_tokens: number };
};

// ── 工具循环消息类型 ───────────────────────────────────────
export type LoopPlainMessage = { role: 'user' | 'assistant'; content: string };

export type LoopToolUseMessage = {
  role: 'assistant';
  content: Array<AnthropicTextBlock | AnthropicToolUseBlock | AnthropicThinkingBlock>;
};

export type LoopToolResultMessage = {
  role: 'user';
  content: AnthropicToolResultBlock[];
};

export type LoopMessage = LoopPlainMessage | LoopToolUseMessage | LoopToolResultMessage;

// ── 工具定义（与 registry.toModelToolDefinitions() 输出一致）──
export type AnthropicToolDefinition = {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
};

// ── 持久化 ChatMessage[] → Anthropic 消息列表 ─────────────
export function buildAnthropicMessages(history: ChatMessage[]): {
  system: string | undefined;
  messages: LoopPlainMessage[];
} {
  const systemParts = history
    .filter((m) => m.role === 'system')
    .map((m) => m.content);

  const messages = history
    .filter(
      (m) =>
        (m.role === 'user' || m.role === 'assistant') &&
        m.status !== 'streaming' &&
        m.content.trim() !== '',
    )
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));

  return {
    system: systemParts.length > 0 ? systemParts.join('\n') : undefined,
    messages,
  };
}

// ── 非流式工具轮请求 ───────────────────────────────────────
export async function createAnthropicTurn(params: {
  config: ChatProviderConfig;
  system?: string;
  messages: LoopMessage[];
  tools: AnthropicToolDefinition[];
  signal: AbortSignal;
}): Promise<AnthropicTurnResponse> {
  const { config, system, messages, tools, signal } = params;
  const baseURL = config.baseURL.replace(/\/+$/, '');
  const endpoint = `${baseURL}/v1/messages`;

  const body: Record<string, unknown> = {
    model: config.model,
    max_tokens: config.maxTokens ?? 4096,
    messages,
  };
  if (system) {
    body.system = system;
  }
  if (tools.length > 0) {
    body.tools = tools;
  }

  console.log('[anthropic-client] turn start', { endpoint, model: config.model, rounds: messages.length });

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Anthropic API 请求失败（${response.status}）: ${errText}`);
  }

  const data = await response.json() as AnthropicTurnResponse;
  console.log('[anthropic-client] turn end', { stop_reason: data.stop_reason, usage: data.usage });
  return data;
}
