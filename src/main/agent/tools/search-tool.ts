import { searchFileContent } from '../../services/search-file-content';
import type { Tool } from './types';

export interface SearchToolInput {
  query: string;
  limit?: number;
}

export interface SearchToolOutput {
  items: Array<{
    filePath: string;
    line: number;
    preview: string;
  }>;
}

export const searchTool: Tool<SearchToolInput, SearchToolOutput> = {
  name: 'SearchTool',
  description: '在当前工作区内按关键词搜索文件内容，rootPath 自动为工作区根目录，无需填写',
  safetyLevel: 'safe_read',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: '搜索关键词',
      },
      limit: {
        type: 'number',
        description: '最多返回条数，默认 20',
      },
    },
    required: ['query'],
    additionalProperties: false,
  },
  async call(input, ctx) {
    if (ctx.signal.aborted) {
      throw new Error('task aborted before SearchTool execution');
    }
    const items = searchFileContent({
      rootPath: ctx.workspaceRoot,
      query: input.query,
      limit: input.limit ?? 20,
    });
    ctx.onProgress?.(`SearchTool 搜索完成: ${input.query} -> ${items.length} 条`);
    return { items };
  },
};
