import { readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checksItself, isOpen, loginRequired } from '../access';

const APP = path.resolve(__dirname, '../../../app');

/** The address of every page and route in `src/app`, with a sample value for each parameter. */
function addresses(): string[] {
  return readdirSync(APP, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => /(^|\/)(page|route)\.tsx?$/.test(file))
    .map((file) => `/${path.posix.dirname(file)}`.replace(/^\/\.$/, '/').replace(/\[[^\]]+\]/g, 'x1'));
}

describe('what is open without an account', () => {
  it('is the player, what it reads, the sign-in pages, and where an app finds the log-in', () => {
    const open = addresses().filter((address) => isOpen(address, 'GET'));
    expect(open.sort()).toEqual([
      '/',
      '/.well-known/oauth-protected-resource',
      '/.well-known/oauth-protected-resource/api/mcp',
      '/api/frame-areas',
      '/api/use-cases/v2',
      '/api/use-cases/v2/x1',
      '/auth/callback',
      '/auth/error',
      '/auth/login',
    ]);
    expect(addresses().length).toBeGreaterThan(40);
  });

  it('is not the page with the credits', () => {
    expect(addresses()).toContain('/usage');
    expect(isOpen('/usage', 'GET')).toBe(false);
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])('is never a %s', (method) => {
    expect(addresses().filter((address) => isOpen(address, method))).toEqual([]);
  });

  it.each(['/create', '/create/', '//create', '/lab', '/api/storyboards/a.b', '/api/use-cases/v2/a/b', '/api/frame-areas/x', '/photos/a/b', '/not-made-yet', '/CREATE', '/%63reate', '/.well-known', '/.well-known/oauth-protected-resource/api', '/.well-known/oauth-protected-resource/api/mcp/x'])(
    'is not %s',
    (address) => expect(isOpen(address, 'GET')).toBe(false),
  );

  it('includes the pictures of the demo stories', () => {
    expect(isOpen('/photos/alps.jpg', 'GET')).toBe(true);
  });

  it('includes the icon that browsers ask for on every page', () => {
    expect(isOpen('/icon.svg', 'GET')).toBe(true);
  });
});

describe('what checks who asks itself', () => {
  it('is the MCP endpoint alone, which is not open', () => {
    expect(addresses().filter(checksItself)).toEqual(['/api/mcp']);
    expect(isOpen('/api/mcp', 'GET')).toBe(false);
  });

  it.each(['/api/mcp/', '/api/mcp/x', '/API/mcp', '/api/%6dcp', '//api/mcp', '/api/storyboards', '/'])('is not %s', (address) => expect(checksItself(address)).toBe(false));
});

describe('when the lock is on', () => {
  it.each([
    [{ NODE_ENV: 'production' }, true],
    [{ NODE_ENV: 'production', STORY_REQUIRE_LOGIN: 'off' }, true],
    [{}, true],
    [{ NODE_ENV: 'development' }, false],
    [{ NODE_ENV: 'development', STORY_REQUIRE_LOGIN: 'on' }, true],
  ])('%j: %s', (env, expected) => expect(loginRequired(env)).toBe(expected));
});
