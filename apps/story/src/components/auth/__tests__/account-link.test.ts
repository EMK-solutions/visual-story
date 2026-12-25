// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountControl } from '../AccountControl';
import { PanelAccount } from '../PanelAccount';
import type { Account } from '../use-account';

const mocks = vi.hoisted(() => ({ account: { status: 'out' } as Account }));
vi.mock('../use-account', () => ({ useAccount: () => mocks.account }));

afterEach(cleanup);

describe.each([
  ['AccountControl', AccountControl, 'ann@example.com'],
  ['PanelAccount', PanelAccount, 'Credits of ann@example.com'],
])('%s', (_name, Control, name) => {
  it('leads from the name of the account to its credits', () => {
    mocks.account = { status: 'in', name: 'ann@example.com' };
    render(createElement(Control, { pathname: '/create' }));
    const link = screen.getByRole('link', { name });
    expect(link.textContent).toBe('ann@example.com');
    expect([link.getAttribute('href'), link.title]).toEqual(['/usage', 'Credits of ann@example.com']);
  });

  it('shows no credits without an account', () => {
    mocks.account = { status: 'out' };
    render(createElement(Control, { pathname: '/create' }));
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['Log in']);
  });
});
