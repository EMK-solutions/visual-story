import { expect, it } from 'vitest';
import { creditsOf } from '../credits';

it('gives model cost as credits, rounded up', () => {
  expect([null, 0, 0.04, 0.0421].map(creditsOf)).toEqual([null, 0, 40, 43]);
});
