import { readFileTool } from './read-file-tool';
import { searchTool } from './search-tool';
import type { Tool, ToolInputSchema } from './types';

type ModelToolDefinition = {
  name: string;
  description: string;
  input_schema: ToolInputSchema;
};

const registeredTools: Tool[] = [readFileTool, searchTool];

export function listRegisteredTools(): Tool[] {
  return registeredTools;
}

export function findRegisteredToolByName(name: string): Tool | null {
  const hit = registeredTools.find((tool) => tool.name === name);
  return hit ?? null;
}

export function toModelToolDefinitions(): ModelToolDefinition[] {
  return registeredTools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: tool.inputSchema,
  }));
}
