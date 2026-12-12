import { SPEC_LOOKS } from '../spec-fields';
import type { SpecKeySnapshot, SpecLook, StoryboardSpec } from '../storyboard-spec';
import type { CastPicture } from './spec-cast';
import type { CastLook } from './spec-content';
import { eachSnapshot } from './spec-tidy';

interface OtherLook {
  label: string;
  was: CastLook;
  now: CastLook;
}

const isSpecLook = (look: CastLook): look is SpecLook => (SPEC_LOOKS as readonly CastLook[]).includes(look);

/** The snapshot with the look written out where these elements stand in it: `look` for items, `mainLook` for `main`. */
function withLook(picture: CastPicture, snapshot: SpecKeySnapshot, labels: ReadonlySet<string>, look: SpecLook): SpecKeySnapshot {
  const isMain = picture.main !== undefined && labels.has(picture.main.item.label);
  const isItem = picture.items.some(({ item, isMain: isInBody }) => !isInBody && labels.has(item.label));
  const isMiddle = picture.items.some(({ item, isMain: isInBody }) => isInBody && labels.has(item.label));
  return { ...snapshot, ...(isItem ? { look } : {}), ...(isMain || isMiddle ? { mainLook: look } : {}) };
}

/**
 * Where to write the old look of elements that an earlier key snapshot changed, so that an
 * approved picture stays: in that picture, or in the one where they got the new look, which
 * they keep while they are on screen. Only what was tried: `isKept` says whether the changed
 * spec compiles and keeps all it has to. Undefined when neither does.
 */
export function oldLookAdvice(spec: StoryboardSpec, pictures: readonly CastPicture[][], approved: CastPicture, looks: readonly OtherLook[], isKept: (spec: StoryboardSpec) => boolean): string | undefined {
  const was = looks[0]?.was;
  if (was === undefined || !isSpecLook(was) || looks.some((each) => each.was !== was)) return undefined;
  const labels = new Set(looks.map(({ label }) => label));
  const all = pictures.flat();
  const changesThem = ({ items, main }: CastPicture): boolean => [...items, ...(main ? [main] : [])].some((mention) => labels.has(mention.item.label) && looks.some(({ label, now }) => label === mention.item.label && now === mention.look));
  const earlier = all.slice(0, all.indexOf(approved)).filter(changesThem).reverse();
  const place = [approved, ...earlier].find((picture) => isKept(eachSnapshot(spec, (snapshot, scene, index) => (pictures[scene]?.[index] === picture ? withLook(picture, snapshot, labels, was) : snapshot))));
  if (!place) return undefined;
  return place === approved ? `Write the old look out in it (look: ${was})` : `Write look: ${was} in ${place.label}, where they get the new one`;
}
