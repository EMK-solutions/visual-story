import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PersonAnswer } from '@/lib/auth/server';
import type { ConsentAnswer } from '@/lib/server/oauth-consent';
import { allow, deny } from '../actions';
import ConsentPage, { metadata } from '../page';

const mocks = vi.hoisted(() => ({ person: vi.fn<() => Promise<PersonAnswer>>(), read: vi.fn<(id: unknown) => Promise<ConsentAnswer>>(), decide: vi.fn() }));
vi.mock('@/lib/auth/server', () => ({ currentPerson: mocks.person }));
vi.mock('@/lib/server/oauth-consent', async (original) => ({ ...(await original<object>()), readConsent: mocks.read, decideConsent: mocks.decide }));
// The real one stops the page with an error too.
vi.mock('next/navigation', () => ({
  unstable_rethrow: () => {},
  redirect: (address: string) => {
    throw new Error(`redirect to ${address}`);
  },
}));

const ID = 'abcd1234_-ABCD';
const BACK = 'http://localhost:21418/callback?code=c&state=s';
const page = async (id?: string | string[]): Promise<string> => renderToStaticMarkup(await ConsentPage({ searchParams: Promise.resolve({ authorization_id: id }) }));

beforeEach(() => {
  mocks.person.mockReset().mockResolvedValue({ kind: 'person', id: 'ann' });
  mocks.read.mockReset().mockResolvedValue({ kind: 'ask', clientName: 'Claude Code', account: 'ann@example.test' });
  mocks.decide.mockReset();
});

describe('the consent page', () => {
  it('leads to the log-in page and the whole way back', async () => {
    mocks.person.mockResolvedValue({ kind: 'signed-out' });
    await expect(page(ID)).rejects.toThrow(`redirect to /auth/login?next=${encodeURIComponent(`/oauth/consent?authorization_id=${ID}`)}`);
    expect(mocks.read).not.toHaveBeenCalled();
  });

  it('asks in the name of the app, and names the account', async () => {
    const html = await page(ID);
    expect(html).toContain('Connect Claude Code to Animastory?');
    expect(html).toContain('You are logged in as ann@example.test.');
    expect(html).toContain('Start runs that use your credits, and see how many are left');
    expect(html).toContain('See your presentations or your sound files');
    expect(html).toContain('in Claude Code.');
    expect(html).toMatch(/<a href="\/auth\/login\?next=[^"]*"[^>]*>Use another account<\/a>/);
    expect(mocks.read).toHaveBeenCalledExactlyOnceWith(ID);
  });

  it('shows the name of an app as text', async () => {
    mocks.read.mockResolvedValue({ kind: 'ask', clientName: '<b>Bank</b>', account: 'ann@example.test' });
    const html = await page(ID);
    expect(html).toContain('Connect &lt;b&gt;Bank&lt;/b&gt; to Animastory?');
    expect(html).not.toContain('<b>');
  });

  it('goes on to an app that was allowed before', async () => {
    mocks.read.mockResolvedValue({ kind: 'go-on', address: BACK });
    await expect(page(ID)).rejects.toThrow(`redirect to ${BACK}`);
  });

  it.each([[undefined], [[ID, ID]], ['abc/def-12']])('says of the id %j that the request has run out', async (id) => {
    const html = await page(id);
    expect(html).toContain('This request to connect has run out. Start again from your app.');
    expect(html).not.toContain('Allow');
    expect(mocks.read).not.toHaveBeenCalled();
  });

  it('says that the request has run out', async () => {
    mocks.read.mockResolvedValue({ kind: 'expired' });
    expect(await page(ID)).toContain('This request to connect has run out.');
  });

  it('offers another try when the request or the account could not be loaded', async () => {
    mocks.read.mockResolvedValue({ kind: 'failed' });
    const html = await page(ID);
    expect(html).toContain('This request could not be loaded. Try again in a moment.');
    expect(html).toMatch(/<a href=""[^>]*>Try again<\/a>/);
    mocks.person.mockResolvedValue({ kind: 'failed' });
    expect(await page(ID)).toBe(html);
  });

  it('is not for search engines', () => expect(metadata).toEqual({ title: 'Connect an app', robots: { index: false } }));
});

describe('the actions', () => {
  it.each([
    [allow, 'allow'],
    [deny, 'deny'],
  ] as const)('send the decision and go back to the app', async (action, decision) => {
    mocks.decide.mockResolvedValue({ kind: 'go-on', address: BACK });
    await expect(action(ID)).rejects.toThrow(`redirect to ${BACK}`);
    expect(mocks.decide).toHaveBeenCalledExactlyOnceWith(ID, decision);
  });

  it('give the page what went wrong', async () => {
    mocks.decide.mockResolvedValue({ kind: 'expired' });
    expect(await allow(ID)).toEqual({ kind: 'expired' });
  });
});
