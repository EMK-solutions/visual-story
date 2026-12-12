import { afterEach, describe, expect, it, vi } from 'vitest';
import { specFingerprint } from '../spec-fingerprint';

const guide = vi.hoisted(() => ({ text: 'guide' }));
vi.mock('../guide', () => ({ loadSpecGuide: async () => guide.text }));

describe('specFingerprint', () => {
  afterEach(() => {
    guide.text = 'guide';
  });

  it('is the same for the same guide and code', async () => {
    expect(await specFingerprint()).toBe(await specFingerprint());
    expect(await specFingerprint()).toMatch(/^[0-9a-f]{8}$/);
  });

  it('changes with the guide', async () => {
    const before = await specFingerprint();
    guide.text = 'another guide';
    expect(await specFingerprint()).not.toBe(before);
  });
});
