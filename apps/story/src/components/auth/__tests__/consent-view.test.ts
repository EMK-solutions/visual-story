// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConsentProblem } from '@/lib/server/oauth-consent';
import { ConsentView } from '../ConsentView';

const actions = { allow: vi.fn<(id: string) => Promise<ConsentProblem>>(), deny: vi.fn<(id: string) => Promise<ConsentProblem>>() };
const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const isDisabled = (name: string): boolean => button(name).hasAttribute('disabled');

beforeEach(() => {
  // As in the browser: the page goes away before an answer.
  actions.allow.mockReset().mockReturnValue(new Promise(() => {}));
  actions.deny.mockReset().mockReturnValue(new Promise(() => {}));
  render(createElement(ConsentView, { id: 'abcd1234', clientName: 'Codex', account: 'ann@example.test', logInPage: '/auth/login', ...actions }));
});
afterEach(cleanup);

describe('ConsentView', () => {
  it.each([
    ['Allow', actions.allow, actions.deny],
    ["Don't allow", actions.deny, actions.allow],
  ])('%s sends the id once, also after a double click', async (name, wanted, other) => {
    await userEvent.dblClick(button(name));
    expect(wanted).toHaveBeenCalledExactlyOnceWith('abcd1234');
    expect(other).not.toHaveBeenCalled();
    expect([isDisabled('Allow'), isDisabled("Don't allow")]).toEqual([true, true]);
  });

  it('does not focus Allow by itself', () => expect(document.activeElement).toBe(document.body));

  it('says that the request has run out', async () => {
    actions.allow.mockResolvedValue({ kind: 'expired' });
    await userEvent.click(button('Allow'));
    expect((await screen.findByRole('alert')).textContent).toBe('This request to connect has run out. Start again from your app.');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers another try when the action does not answer', async () => {
    actions.deny.mockRejectedValue(new Error('no network'));
    await userEvent.click(button("Don't allow"));
    expect((await screen.findByRole('alert')).textContent).toBe('This request could not be loaded. Try again in a moment.');
    expect(screen.getByText('Try again').getAttribute('href')).toBe('');
  });
});
