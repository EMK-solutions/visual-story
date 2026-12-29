import { createHash } from 'node:crypto';

/**
 * The two apps that may connect to the MCP endpoint of a hosted site (ADR-027). They are entered by hand in the Supabase
 * project (`scripts/mcp-oauth/enter-clients.ts`), because nobody can register an app. No imports from `@/`: scripts read it.
 */

export type McpClientKey = 'claude-code' | 'codex';

export interface McpClientSpec {
  key: McpClientKey;
  /** The name in Supabase, which the person reads on the consent page. */
  name: string;
  port: number;
  /** Name of the env variable with the id Supabase gave it. The id is public. */
  idVariable: string;
}

/** Both ports lie below the ranges that Windows, macOS and Linux give out on their own. */
const PORTS: Record<McpClientKey, number> = { 'claude-code': 21418, codex: 21419 };

export const MCP_CLIENTS: readonly McpClientSpec[] = [
  { key: 'claude-code', name: 'Claude Code', port: PORTS['claude-code'], idVariable: 'MCP_CLAUDE_CODE_CLIENT_ID' },
  { key: 'codex', name: 'Codex', port: PORTS.codex, idVariable: 'MCP_CODEX_CLIENT_ID' },
];

const CODEX_ID_BYTES = 9;

/** Codex gives each MCP server a callback of its own: the start of the SHA-256 of the address, without its fragment. */
function codexId(serverUrl: string): string {
  const address = new URL(serverUrl);
  address.hash = '';
  return createHash('sha256').update(address.href).digest().subarray(0, CODEX_ID_BYTES).toString('base64url');
}

/** Where the app waits for the answer. Supabase compares the whole address, so `localhost` and `127.0.0.1` are not the same. */
export function callbackAddress(key: McpClientKey, serverUrl: string): string {
  if (key === 'claude-code') return `http://localhost:${PORTS[key]}/callback`;
  return `http://127.0.0.1:${PORTS[key]}/callback/${codexId(serverUrl)}`;
}

/** Null when the variable is empty. */
export function clientIdOf(spec: McpClientSpec, env: Readonly<Record<string, string | undefined>> = process.env): string | null {
  return env[spec.idVariable]?.trim() || null;
}
