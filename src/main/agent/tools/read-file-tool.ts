import { readFileUtf8 } from '../../services/read-file-text';
import type { Tool } from './types';

export interface ReadFileToolInput {
  path: string;
}

export interface ReadFileToolOutput {
  content: string;
}

export const readFileTool: Tool<ReadFileToolInput, ReadFileToolOutput> = {
  name: 'ReadFileTool',
  description: '读取本地文件文本内容',
  safetyLevel: 'safe_read',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: '需要读取的文件绝对路径',
      },
    },
    required: ['path'],
    additionalProperties: false,
  },
  async call(input, ctx) {
    if (ctx.signal.aborted) {
      throw new Error('task aborted before ReadFileTool execution');
    }
    const content = readFileUtf8(input.path);
    ctx.onProgress?.(`ReadFileTool 读取完成: ${input.path}`);
    return { content };
  },
};
