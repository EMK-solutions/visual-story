import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/mcp/route';
import { INSTRUCTIONS, STUDIO_TOOLS } from '../server';
import { connectMcp, useTempStudio, type McpTestClient } from './mcp-client';

const DESCRIPTION_LIMIT = 1500;
const FIRST_PARAGRAPH_LIMIT = 512;

useTempStudio();

const ask = (method: string, headers: Record<string, string> = {}) =>
  new Request('http://localhost:3001/api/mcp', { method, headers: { host: 'localhost:3001', ...headers } });

describe('the MCP server', () => {
  let mcp: McpTestClient;
  beforeEach(async () => {
    mcp = await connectMcp();
  });
  afterEach(() => mcp.close());

  it('tells the client its name and how to work with it', () => {
    expect(mcp.client.getServerVersion()).toMatchObject({ name: 'animastory', version: '0.1.0' });
    expect(mcp.client.getInstructions()).toBe(INSTRUCTIONS);
    expect(INSTRUCTIONS.split('\n\n')[0]?.length).toBeLessThanOrEqual(FIRST_PARAGRAPH_LIMIT);
    expect(INSTRUCTIONS).not.toMatch(/made on the studio page/);
    // An open page takes the changes over by itself.
    expect(INSTRUCTIONS).not.toMatch(/reload/i);
    expect(INSTRUCTIONS).toContain('submit_own_model_answer');
  });

  it('approves only what the person says, and says that a draft does not start from the key frames', () => {
    expect(INSTRUCTIONS).toContain('Use approve_frames only when the person says that a key frame is approved or finished');
    expect(INSTRUCTIONS).not.toContain('must stay as they are');
    expect(INSTRUCTIONS).toContain('not from the key frames');
  });

  it('describes every tool and takes no unknown fields', async () => {
    const { tools } = await mcp.client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(STUDIO_TOOLS.map((tool) => tool.name));
    for (const tool of tools) {
      expect(tool.title, tool.name).toBeTruthy();
      expect(tool.description?.length, tool.name).toBeGreaterThan(0);
      expect(tool.description?.length, tool.name).toBeLessThanOrEqual(DESCRIPTION_LIMIT);
      expect(tool.inputSchema, tool.name).toMatchObject({ type: 'object', additionalProperties: false });
    }
  });

  it('marks the tools that only read, those that destroy and the one that asks a paid model', async () => {
    const { tools } = await mcp.client.listTools();
    const hinted = (hint: 'readOnlyHint' | 'destructiveHint' | 'openWorldHint') => tools.filter((tool) => tool.annotations?.[hint]).map((tool) => tool.name);
    expect(hinted('readOnlyHint')).toEqual(STUDIO_TOOLS.filter((tool) => tool.access === 'read').map((tool) => tool.name));
    expect(hinted('destructiveHint')).toEqual(STUDIO_TOOLS.filter((tool) => tool.isDestructive).map((tool) => tool.name));
    expect(hinted('openWorldHint')).toEqual(['start_generation']);
  });

  it('refuses a tool it does not have', async () => {
    await expect(mcp.client.callTool({ name: 'no_such_tool', arguments: {} })).rejects.toThrow('no_such_tool');
  });
});

describe('the MCP route', () => {
  it('answers 405 to a GET', async () => {
    expect((await GET(ask('GET'))).status).toBe(405);
  });

  it('refuses a foreign origin', async () => {
    expect((await POST(ask('POST', { origin: 'https://evil.example' }))).status).toBe(403);
  });

  it('refuses everybody outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await POST(ask('POST'))).status).toBe(401);
  });
});
