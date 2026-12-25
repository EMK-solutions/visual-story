import { describe, expect, it } from 'vitest';
import { PARCEL_V1 } from '@/components/create/__tests__/parcel-versions';
import { versionKind } from '../version-kind';

const of = (format: 'key-frames' | 'v3') => ({ ...PARCEL_V1.input, format });

describe('versionKind', () => {
  it('goes by the answer format, whatever the mode: a copy of a draft stays animated', () => {
    expect(versionKind({ input: of('key-frames') })).toBe('storyboard');
    expect(versionKind({ input: of('v3') })).toBe('animated');
    const copy = { ...PARCEL_V1, mode: 'copy' as const, input: of('v3') };
    expect(versionKind(copy)).toBe('animated');
  });
});
