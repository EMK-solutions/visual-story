import type { LaterPhase } from '../../layouts/types';
import type { SpecKeySnapshot } from '../../storyboard-spec';
import type { CastPicture } from '../spec-cast';

/**
 * A word of the spec that several layouts read, in a file of its own. What one
 * layout alone checks belongs into its registry entry (`SpecLayoutEntry.check`).
 *
 * KL4.1 asks `arrivesIn` and `isUsed` (`arrivalIssues` in `spec-check.ts`). KL4.4
 * connects `issues`, `tidy` and `facts`; until then nothing calls them.
 */
export interface SpecFeature {
  /** As a message says it: `headers`, `look: stat`. */
  name: string;
  /**
   * The feature is not built yet: a key snapshot that uses it gets `"headers" arrives in KL4`
   * and is not cast. Whoever builds the feature deletes this line in the feature's own file.
   */
  arrivesIn?: LaterPhase;
  /** Whether the key snapshot writes the word. It sees the spec as written, before any check, so it must not throw. */
  isUsed(snapshot: SpecKeySnapshot): boolean;
  /** What is wrong, in the words of the spec and without the number of the key snapshot. `before`: the picture this one is compared with. */
  issues?(picture: CastPicture, before: CastPicture | undefined): string[];
  /** A new draft without slips that change nothing. Never run on a revision. It returns the same object when there is nothing to do. */
  tidy?(snapshot: SpecKeySnapshot): SpecKeySnapshot;
  /** What a revision compares, by the name a message gives it. */
  facts?(picture: CastPicture): Record<string, unknown>;
}
