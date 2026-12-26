import type { Snapshot, ViewBox } from '../types';

/**
 * How a picture shares the output with a speaker (ADR-015). `side`, `speaker` and `corner` say where the speaker is;
 * `share` is the animation's part in percent (`DEFAULT_SHARE` when omitted).
 */
export type Staging =
  | { kind: 'content' }
  | { kind: 'speaker' }
  | { kind: 'beside'; side: 'left' | 'right'; share?: 60 | 70 }
  | { kind: 'stacked'; speaker: 'top' | 'bottom'; share?: 50 | 60 }
  | { kind: 'over'; corner: 'bottom-left' | 'bottom-right' };

export const STAGING_KINDS = ['content', 'speaker', 'beside', 'stacked', 'over'] as const satisfies ReadonlyArray<Staging['kind']>;

/** The staging of a picture that names none: the animation has the whole output. */
export const CONTENT_STAGING: Staging = { kind: 'content' };

/** The animation's part in percent where a staging leaves out `share`. */
export const DEFAULT_SHARE = { beside: 60, stacked: 50 } as const;

/** Where the animation shows and where the speaker is, in output pixels. */
export interface StagingBoxes {
  /** `null` for `speaker`: the picture takes the view of a neighbour (`staging/viewport.ts`). */
  viewport: ViewBox | null;
  /** `null` for `content`: there is no speaker. */
  slot: ViewBox | null;
}

export const stagingOf = ({ staging }: Pick<Snapshot, 'staging'>): Staging => staging ?? CONTENT_STAGING;

/** Whether the speaker fills the picture. Its elements are covered, so the checks of a picture leave it out. */
export const isSpeakerOnly = (snapshot: Pick<Snapshot, 'staging'>): boolean => stagingOf(snapshot).kind === 'speaker';

/** Everything a staging says, with its share written out. */
function stagingKey(staging: Staging): string {
  switch (staging.kind) {
    case 'content':
    case 'speaker':
      return staging.kind;
    case 'beside':
      return `beside ${staging.side} ${staging.share ?? DEFAULT_SHARE.beside}`;
    case 'stacked':
      return `stacked ${staging.speaker} ${staging.share ?? DEFAULT_SHARE.stacked}`;
    case 'over':
      return `over ${staging.corner}`;
  }
}

/** Whether two stagings are the same layout; a share left out is the default one. */
export const sameStaging = (a: Staging, b: Staging): boolean => stagingKey(a) === stagingKey(b);
