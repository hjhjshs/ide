export type HistoryMessage =
  | {
      role: 'assistant';
      content: Array<{
        type: 'tool_use';
        id: string;
        name: string;
        input: unknown;
      }>;
    }
  | {
      role: 'user';
      content: Array<{
        type: 'tool_result';
        tool_use_id: string;
        content: string;
      }>;
    };

/**
 * 生成 assistant 侧的 tool_use 消息块。
 */
export function buildToolUseMessage(input: {
  toolUseId: string;
  toolName: string;
  toolInput: unknown;
}): HistoryMessage {
  return {
    role: 'assistant',
    content: [
      {
        type: 'tool_use',
        id: input.toolUseId,
        name: input.toolName,
        input: input.toolInput,
      },
    ],
  };
}

/**
 * 生成 user 侧的 tool_result 消息块。
 */
export function buildToolResultMessage(input: {
  toolUseId: string;
  content: string;
}): HistoryMessage {
  return {
    role: 'user',
    content: [
      {
        type: 'tool_result',
        tool_use_id: input.toolUseId,
        content: input.content,
      },
    ],
  };
}

/**
 * 校验 tool_use 与 tool_result 的配对完整性，避免历史回放错配。
 */
export function validateToolHistoryPairing(messages: HistoryMessage[]): {
  ok: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const toolUseIds = new Set<string>();
  for (const message of messages) {
    if (message.role === 'assistant') {
      for (const part of message.content) {
        if (toolUseIds.has(part.id)) {
          errors.push(`重复的 tool_use id: ${part.id}`);
          continue;
        }
        toolUseIds.add(part.id);
      }
      continue;
    }
    for (const part of message.content) {
      if (!toolUseIds.has(part.tool_use_id)) {
        errors.push(`tool_result 未匹配到 tool_use_id: ${part.tool_use_id}`);
      }
    }
  }
  return {
    ok: errors.length === 0,
    errors,
  };
}
