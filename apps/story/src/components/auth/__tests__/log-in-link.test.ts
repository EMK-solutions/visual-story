// @vitest-environment jsdom
import type { MouseEvent } from 'react';
import { expect, it } from 'vitest';
import { logInLink } from '../log-in-link';

it('leads back to the page, with its query', () => {
  const link = logInLink('/create');
  expect(link?.href).toBe('/auth/login?next=%2Fcreate');
  window.history.replaceState(null, '', '/create?id=a&step=2');
  const anchor = document.createElement('a');
  link?.onClick({ currentTarget: anchor } as unknown as MouseEvent<HTMLAnchorElement>);
  expect(anchor.getAttribute('href')).toBe(`/auth/login?next=${encodeURIComponent('/create?id=a&step=2')}`);
});

it('is not on the sign-in pages', () => {
  expect(logInLink('/auth/login')).toBeNull();
});
