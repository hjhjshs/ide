import type { ChatProviderConfig, ChatMessage } from './types';

type OpenAiStreamChunk = {
  choices?: Array<{
    delta?: { content?: string };
    finish_reason?: string | null;
  }>;
};

function normalizeBaseUrl(baseURL: string): string {
  return baseURL.replace(/\/+$/, '');
}

function toOpenAiMessages(messages: ChatMessage[]): Array<{ role: string; content: string }> {
  return messages
    .filter((m) => m.role === 'system' || m.role === 'user' || m.role === 'assistant')
    .map((m) => ({
      role: m.role,
      content: m.content,
    }));
}

function parseSseData(chunkText: string): string[] {
  const lines = chunkText.split(/\r?\n/);
  const dataLines: string[] = [];
  for (const line of lines) {
    if (!line.startsWith('data:')) {
      continue;
    }
    const body = line.slice(5).trim();
    if (!body) {
      continue;
    }
    dataLines.push(body);
  }
  return dataLines;
}

export async function streamOpenAiCompatibleCompletion(params: {
  config: ChatProviderConfig;
  history: ChatMessage[];
  signal: AbortSignal;
  onDelta: (delta: string) => void;
}): Promise<void> {
  const { config, history, signal, onDelta } = params;
  const endpoint = `${normalizeBaseUrl(config.baseURL)}/chat/completions`;
  const body = {
    model: config.model,
    stream: true,
    messages: toOpenAiMessages(history),
    temperature: config.temperature,
    max_tokens: config.maxTokens,
  };

  console.log('[chat:openai-client] 开始请求流式补全:', endpoint);
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error('[chat:openai-client] HTTP 错误:', response.status, errText);
    throw new Error(`模型服务请求失败（${response.status}）`);
  }
  if (!response.body) {
    throw new Error('模型服务未返回可读流');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let reading = true;
  while (reading) {
    const { done, value } = await reader.read();
    if (done) {
      reading = false;
      continue;
    }
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) {
      const dataLines = parseSseData(part);
      for (const data of dataLines) {
        if (data === '[DONE]') {
          return;
        }
        try {
          const parsed = JSON.parse(data) as OpenAiStreamChunk;
          const delta = parsed.choices?.[0]?.delta?.content ?? '';
          if (delta) {
            onDelta(delta);
          }
        } catch (err) {
          console.warn('[chat:openai-client] SSE JSON 解析失败，已跳过:', err);
        }
      }
    }
  }
}

