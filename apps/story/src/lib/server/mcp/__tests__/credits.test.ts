import { afterEach, expect, it, vi } from 'vitest';
import { creditNote, creditsOf } from '../credits';

afterEach(() => vi.unstubAllEnvs());

it('gives model cost as credits, rounded up', () => {
  expect([null, 0, 0.04, 0.0421].map(creditsOf)).toEqual([null, 0, 40, 43]);
});

it('says what a credit is, and that a server without a log-in counts none', () => {
  vi.stubEnv('NODE_ENV', 'production');
  expect(creditNote()).toBe('1 credit is 0.001 US dollars of model cost.');
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('STORY_REQUIRE_LOGIN', '');
  expect(creditNote()).toContain('This server counts no credits');
});
