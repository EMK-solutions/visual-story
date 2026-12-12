import { KL2 } from './kl2';
import { KL3 } from './kl3';
import { KL4 } from './kl4';
import { KL5 } from './kl5';
import { KS6 } from './ks6';

/**
 * The last valid spec of each brief of the KL6 test round, as a model wrote it, so a
 * change of the engine shows without a model call. A spec starts with
 * `== <brief>: <the camera moves and layouts the brief expects, in order>`.
 *
 * Put right by hand, as their notes or layouts were wrong: kl2-05 (the heading Summer),
 * kl2-12 (the band), kl2-17 (the corner), kl3-04 (zoom into Genetics), kl3-07 (a
 * sidebar), kl3-10 (a ring), kl4-03 (the number in the middle). kl5-13 is the draft
 * before its note.
 */
export interface ReplayCase {
  id: string;
  /** Layouts and camera moves (`zoom`, `back`, `travel`) in the order of the story. */
  expected: string;
  spec: string;
}

const HEAD = /^== ([\w-]+): (.+)\n/;

export const REPLAY_CASES: readonly ReplayCase[] = [KL2, KL3, KL4, KL5, KS6]
  .flatMap((set) => set.trim().split(/\n\n(?=== )/))
  .map((text) => {
    const [head = '', id = '', expected = ''] = HEAD.exec(text) ?? [];
    return { id, expected, spec: text.slice(head.length) };
  });
