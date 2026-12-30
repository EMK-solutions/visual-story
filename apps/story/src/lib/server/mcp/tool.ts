import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import type { z } from 'zod';
import { EditionError } from '@/lib/server/edition-error';
import { refusedStudio } from '@/lib/server/story-store';
import { publicOrigin } from './resource-metadata';

/** A fault in words the model can act on; its message is what the tool answers. */
export class ToolError extends Error {}

/** An answer that is sent as it is, not as JSON. */
export class TextAnswer {
  constructor(readonly text: string) {}
}

export interface ToolContext {
  /** Address of the app, `http://localhost:3001`; '' when not known: links are then paths. */
  origin: string;
}

/** `change`: refused for a guest of the workspace; `read`: gets `readOnlyHint`. */
type ToolAccess = 'read' | 'change';

interface ToolDefinition<Input extends z.ZodObject> {
  name: string;
  title: string;
  description: string;
  access: ToolAccess;
  isDestructive?: boolean;
  /** Reaches outside of the studio, like a run of a paid model: gets `openWorldHint`. */
  isOpenWorld?: boolean;
  input: Input;
  run(args: z.output<Input>, context: ToolContext): Promise<object>;
}

/** The same with the input type hidden, so that tools of different inputs stand in one list. */
export interface StudioTool {
  name: string;
  title: string;
  description: string;
  access: ToolAccess;
  isDestructive: boolean;
  isOpenWorld: boolean;
  input: z.ZodObject;
  run(args: unknown, context: ToolContext): Promise<object>;
}

export function studioTool<Input extends z.ZodObject>(definition: ToolDefinition<Input>): StudioTool {
  const { name, title, description, access, isDestructive = false, isOpenWorld = false, input } = definition;
  return {
    name,
    title,
    description,
    access,
    isDestructive,
    isOpenWorld,
    input,
    run: async (args, context) => definition.run(definition.input.parse(args), context),
  };
}

const FAILED: Readonly<Record<ToolAccess, string>> = {
  read: 'The storyboard could not be read.',
  change: 'The storyboard could not be saved.',
};

const textResult = (text: string): CallToolResult => ({ content: [{ type: 'text', text }] });
const errorResult = (text: string): CallToolResult => ({ ...textResult(text), isError: true });

/** Runs a tool. The package sends the text of a thrown error to the client, so nothing may be thrown from here. */
export async function runStudioTool(tool: StudioTool, args: unknown, context: ToolContext): Promise<CallToolResult> {
  try {
    const refused = await refusedStudio(tool.access);
    if (refused) return errorResult(((await refused.json()) as { error: string }).error);
    const result = await tool.run(args, context);
    return textResult(result instanceof TextAnswer ? result.text : JSON.stringify(result));
  } catch (error) {
    if (error instanceof ToolError || error instanceof EditionError) return errorResult(error.message);
    console.error(`mcp: ${tool.name} failed`, error);
    return errorResult(FAILED[tool.access]);
  }
}

export function registerStudioTool(server: McpServer, tool: StudioTool): void {
  const { name, title, description, input, access, isDestructive, isOpenWorld } = tool;
  server.registerTool(
    name,
    { title, description, inputSchema: input, annotations: { readOnlyHint: access === 'read', destructiveHint: isDestructive, openWorldHint: isOpenWorld } },
    (args, context) => {
      const request = context.http?.req;
      return runStudioTool(tool, args, { origin: request ? publicOrigin(request) : '' });
    },
  );
}
