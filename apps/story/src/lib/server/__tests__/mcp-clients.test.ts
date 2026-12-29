import { describe, expect, it } from 'vitest';
import { callbackAddress, clientIdOf, MCP_CLIENTS } from '../mcp-clients';

const HOSTED = 'https://app.animastory.app/api/mcp';

describe('the callback address', () => {
  it('of Claude Code is the same for every server, at localhost', () => {
    expect(callbackAddress('claude-code', HOSTED)).toBe('http://localhost:21418/callback');
    expect(callbackAddress('claude-code', 'http://localhost:3101/api/mcp')).toBe('http://localhost:21418/callback');
  });

  it.each([
    [HOSTED, '7y9S-hOFD4bU'],
    ['http://localhost:3101/api/mcp', '2Al7EjAhuqBf'],
  ])('of Codex at 127.0.0.1 names the server %s', (server, id) => {
    expect(callbackAddress('codex', server)).toBe(`http://127.0.0.1:21419/callback/${id}`);
  });

  it('of Codex does not count a fragment, but the rest of the address', () => {
    expect(callbackAddress('codex', `${HOSTED}#part`)).toBe(callbackAddress('codex', HOSTED));
    expect(callbackAddress('codex', `${HOSTED}/`)).not.toBe(callbackAddress('codex', HOSTED));
  });
});

describe('the id of a client', () => {
  it('comes from its variable, and is null when that is empty', () => {
    const [claude, codex] = MCP_CLIENTS;
    const env = { MCP_CLAUDE_CODE_CLIENT_ID: 'an-id', MCP_CODEX_CLIENT_ID: '' };
    expect(claude && clientIdOf(claude, env)).toBe('an-id');
    expect(codex && clientIdOf(codex, env)).toBeNull();
    expect(codex && clientIdOf(codex, {})).toBeNull();
  });
});
