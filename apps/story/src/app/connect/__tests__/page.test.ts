import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PersonAnswer } from '@/lib/auth/server';
import type { ConnectedAppsAnswer } from '@/lib/server/connected-apps';
import { disconnect } from '../actions';
import ConnectRoute, { metadata } from '../page';

const mocks = vi.hoisted(() => ({
  person: vi.fn<() => Promise<PersonAnswer>>(),
  apps: vi.fn<() => Promise<ConnectedAppsAnswer>>(),
  disconnectApp: vi.fn<(id: unknown) => Promise<boolean>>(),
  revalidate: vi.fn(),
  headers: new Headers(),
}));
vi.mock('@/lib/auth/server', () => ({ currentPerson: mocks.person }));
vi.mock('@/lib/server/connected-apps', () => ({ connectedApps: mocks.apps, disconnectApp: mocks.disconnectApp }));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidate }));
vi.mock('next/headers', () => ({ headers: async () => mocks.headers }));
// The real one stops the page with an error too.
vi.mock('next/navigation', () => ({
  redirect: (address: string) => {
    throw new Error(`redirect to ${address}`);
  },
}));

const page = async (): Promise<string> => renderToStaticMarkup(await ConnectRoute());

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('MCP_CLAUDE_CODE_CLIENT_ID', 'claude-id');
  vi.stubEnv('MCP_CODEX_CLIENT_ID', 'codex-id');
  mocks.headers = new Headers({ host: '10.0.0.1:3000', 'x-forwarded-host': 'app.animastory.app', 'x-forwarded-proto': 'https' });
  mocks.person.mockReset().mockResolvedValue({ kind: 'person', id: 'ann' });
  mocks.apps.mockReset().mockResolvedValue({ kind: 'ready', apps: [{ clientId: 'c', name: '<b>Codex</b>', connectedAt: '2027-01-04T23:30:00Z' }] });
  mocks.disconnectApp.mockReset();
  mocks.revalidate.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe('the page /connect', () => {
  it('leads to the log-in page and back', async () => {
    mocks.person.mockResolvedValue({ kind: 'signed-out' });
    await expect(page()).rejects.toThrow('redirect to /auth/login?next=%2Fconnect');
    expect(mocks.apps).not.toHaveBeenCalled();
  });

  it('says that the account was not checked', async () => {
    mocks.person.mockResolvedValue({ kind: 'failed' });
    expect(await page()).toContain('Try again in a moment.');
  });

  it('shows what to type, with the outside address of the site', async () => {
    const html = await page();
    expect(html).toContain('claude mcp add --transport http --client-id claude-id --callback-port 21418 animastory https://app.animastory.app/api/mcp');
    expect(html).toContain('Then type /mcp in Claude Code, choose animastory and log in.');
    expect(html).toContain('client_id = &quot;codex-id&quot;\ncallback_port = 21419');
    expect(html).toContain('codex mcp login animastory');
  });

  it('shows the connected apps, with the name as text', async () => {
    const html = await page();
    expect(html).toContain('&lt;b&gt;Codex&lt;/b&gt;');
    expect(html).toContain('Connected on 4 January 2027');
  });

  it('says it where an app has no id, and keeps the other one', async () => {
    vi.stubEnv('MCP_CLAUDE_CODE_CLIENT_ID', ' ');
    const html = await page();
    expect(html.match(/Not set up on this site yet\./g)).toHaveLength(1);
    expect(html).not.toContain('claude mcp add');
    expect(html).not.toContain('Then type /mcp');
    expect(html).toContain('codex mcp login animastory');
  });

  it('has no ids, no log-in and no list on the dev server without a lock', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('STORY_REQUIRE_LOGIN', '');
    mocks.headers = new Headers({ host: 'localhost:3001' });
    const html = await page();
    expect(html).toContain('claude mcp add --transport http animastory http://localhost:3001/api/mcp');
    expect(html).toContain('url = &quot;http://localhost:3001/api/mcp&quot;');
    expect(html).not.toMatch(/client.id|callback.port|log in|codex mcp login|Connected apps/);
    expect(mocks.person).not.toHaveBeenCalled();
    expect(mocks.apps).not.toHaveBeenCalled();
  });

  it('has its title', () => expect(metadata).toMatchObject({ title: 'Connect', robots: { index: false } }));
});

describe('disconnect', () => {
  it('draws the page again without the app', async () => {
    mocks.disconnectApp.mockResolvedValue(true);
    expect(await disconnect('c')).toBe(true);
    expect(mocks.revalidate).toHaveBeenCalledExactlyOnceWith('/connect');
  });

  it('leaves the page as it is when that did not work', async () => {
    mocks.disconnectApp.mockResolvedValue(false);
    expect(await disconnect('c')).toBe(false);
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});
