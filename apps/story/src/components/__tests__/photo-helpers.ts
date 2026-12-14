import { vi } from 'vitest';

/** Every address an `Image` was asked for. */
export const asked: string[] = [];

/** Lets the files whose name has `slow` in it arrive. */
export const late = new EventTarget();

/** A stand-in for the browser's `Image`: files whose name has `missing` in it can't be had, and `slow` ones only come with an event on `late`. */
class FakeImage {
  src = '';

  async decode(): Promise<void> {
    asked.push(this.src);
    if (this.src.includes('missing')) throw new Error('not found');
    if (this.src.includes('slow')) await new Promise((resolve) => late.addEventListener('arrive', resolve, { once: true }));
  }
}

export const fakeImages = (): void => void vi.stubGlobal('Image', FakeImage);
