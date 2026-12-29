import { expect, it } from 'vitest';
import { claudeCodeCommand, CODEX_LOGIN, codexSettings } from '../connect-commands';

const URL = 'https://app.animastory.app/api/mcp';
const ID = '5b0c0a52-9a50-4c1c-8a4e-1f6a3c2b7d10';

it('writes the command for Claude Code', () => {
  expect(claudeCodeCommand(URL, { id: ID, port: 21418 })).toBe(`claude mcp add --transport http --client-id ${ID} --callback-port 21418 animastory https://app.animastory.app/api/mcp`);
  expect(claudeCodeCommand(URL, null)).toBe('claude mcp add --transport http animastory https://app.animastory.app/api/mcp');
});

it('writes the settings for Codex, with the address in quotes', () => {
  expect(codexSettings(URL, { id: ID, port: 21419 })).toBe(`[mcp_servers.animastory]
url = "https://app.animastory.app/api/mcp"

[mcp_servers.animastory.oauth]
client_id = "${ID}"
callback_port = 21419`);
  expect(codexSettings(URL, null)).toBe(`[mcp_servers.animastory]
url = "https://app.animastory.app/api/mcp"`);
});

it('logs Codex in to the same server', () => expect(CODEX_LOGIN).toBe('codex mcp login animastory'));
