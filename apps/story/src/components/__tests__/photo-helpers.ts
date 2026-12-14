import { vi } from 'vitest';

/** Every address an `Image` was asked for. */
export const asked: string[] = [];

/** A stand-in for the browser's `Image`: files whose name has `missing` in it can't be had. */
class FakeImage {
  src = '';

  async decode(): Promise<void> {
    asked.push(this.src);
    if (this.src.includes('missing')) throw new Error('not found');
  }
}

export const fakeImages = (): void => void vi.stubGlobal('Image', FakeImage);
