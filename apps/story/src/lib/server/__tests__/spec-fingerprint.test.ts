import { afterEach, describe, expect, it, vi } from 'vitest';
import { specFingerprint } from '../spec-fingerprint';

const guide = vi.hoisted(() => ({ text: 'guide', script: 'script guide' }));
vi.mock('../guide', () => ({ loadSpecGuide: async () => guide.text, loadScriptSpecGuide: async () => guide.script }));

describe('specFingerprint', () => {
  afterEach(() => {
    guide.text = 'guide';
    guide.script = 'script guide';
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

  it('changes with the guide for a given script', async () => {
    const before = await specFingerprint();
    guide.script = 'another script guide';
    expect(await specFingerprint()).not.toBe(before);
  });
});
