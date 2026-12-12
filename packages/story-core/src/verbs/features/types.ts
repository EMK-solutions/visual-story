import type { LaterPhase } from '../../layouts/types';
import type { SpecKeySnapshot } from '../../storyboard-spec';
import type { CastPicture } from '../spec-cast';

/**
 * A word of the spec that several layouts read, in a file of its own. What one
 * layout alone checks belongs into its registry entry (`SpecLayoutEntry.check`).
 *
 * Who calls what: `arrivalIssues` and `featureIssues` in `spec-check.ts`,
 * `withTidyFeatures` in `spec-tidy.ts`, `facts` in `spec-compare.ts`. Examples of each
 * are in `__tests__/spec-hooks.test.ts`. What the cast knows of a word is in
 * `CastPicture` (`headers`, `dimmed`, `written`) and `CastMention` (`caption`, `status`,
 * `number`), so a feature need not work out who is who.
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
  /**
   * What is wrong, in the words of the spec and without the number of the key snapshot:
   * `headers: 2 for 3 columns; give one per column`. Asked for every key snapshot, also one
   * that does not use the word, as what it brought can stay on screen; not for a `back`
   * that lists nothing. `before`: the picture this one is compared with, which is the one
   * the camera comes back to with `via: back`. Undefined for the first. `all`: every picture of the story, as another one can be the cause.
   */
  issues?(picture: CastPicture, before: CastPicture | undefined, all: readonly CastPicture[]): string[];
  /**
   * The key snapshot of a new draft without slips that change nothing. Asked where `isUsed`
   * says yes, before the other slips go; never for a revision, where the model must hear of
   * them. `picture`: what the draft shows as it is. It returns the same object when there is
   * nothing to do.
   */
  tidy?(snapshot: SpecKeySnapshot, picture: CastPicture): SpecKeySnapshot;
  /**
   * What a revision compares, by the name a message gives it: when one differs, the picture
   * is another one and an approval of it does not hold. Only for what the cast does not
   * show: `spec-compare.ts` compares the caption, status and number of every element, the
   * headers, the direction and what is dim itself. Asked for every picture.
   */
  facts?(picture: CastPicture): Record<string, unknown>;
}
