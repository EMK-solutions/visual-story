import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterEach, beforeEach, vi } from 'vitest';
import { GET, POST } from '@/app/api/mcp/route';

const ENDPOINT = 'http://localhost:3001/api/mcp';

/** Each test works on stories in a folder of its own, on a dev server without the lock. */
export function useTempStudio(): void {
  let root = '';
  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), 'mcp-'));
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('STORY_REQUIRE_LOGIN', '');
    vi.spyOn(process, 'cwd').mockReturnValue(root);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  });
}

export interface McpAnswer {
  isError: boolean;
  text: string;
  /** The parsed answer; `{}` for an error and for a text that is not JSON. */
  data: Record<string, unknown>;
}

export interface McpTestClient {
  client: Client;
  call(name: string, args?: Record<string, unknown>): Promise<McpAnswer>;
  close(): Promise<void>;
}

function dataOf(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function routeFetch(url: string | URL, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set('host', new URL(url).host);
  const request = new Request(url, { ...init, headers });
  if (request.method === 'GET') return GET(request);
  if (request.method === 'POST') return POST(request);
  return new Response(null, { status: 405 });
}

/** A real MCP client on the route, without a network. `headers` go with each request. */
export async function connectMcp(headers: Record<string, string> = {}): Promise<McpTestClient> {
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(ENDPOINT), { fetch: routeFetch, requestInit: { headers } }));
  return {
    client,
    async call(name, args = {}) {
      const result = await client.callTool({ name, arguments: args });
      const [first] = result.content;
      const text = first?.type === 'text' ? first.text : '';
      const isError = result.isError === true;
      return { isError, text, data: isError ? {} : dataOf(text) };
    },
    close: () => client.close(),
  };
}
