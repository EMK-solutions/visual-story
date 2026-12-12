import { everyItem, layoutOf, type SpecItem, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import { eachSnapshot, withItems } from './spec-tidy';

const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const YEAR = '(?:1[89]|20)\\d\\d';
const DAY = '\\d{1,2}(?:st|nd|rd|th)?';
const DATES: readonly RegExp[] = [
  `(?:q[1-4]|h[12])(?:,? ${YEAR})?`,
  `${YEAR}(?: (?:q[1-4]|h[12]))?`,
  `(?:week|day|month|quarter|year) \\d{1,3}`,
  `${MONTH}(?:,? ${YEAR})?`,
  `${MONTH} ${DAY}(?:,? ${YEAR})?`,
  `${DAY} ${MONTH}(?:,? ${YEAR})?`,
  `${YEAR}-\\d\\d(?:-\\d\\d)?`,
  `\\d{1,2}[./]\\d{1,2}[./]${YEAR}`,
  '(?:mon|tues|wednes|thurs|fri|satur|sun)day',
].map((form) => new RegExp(`^${form}$`, 'i'));

/** The whole text is a point in time: a quarter, a year, a month, a week or a day. */
const isDate = (text: string): boolean => DATES.some((form) => form.test(text.trim()));
const keyOf = (text: string): string => text.trim().toLowerCase();
const isTimeline = (snapshot: SpecKeySnapshot): boolean => layoutOf(snapshot) === 'timeline';

/** Stops that are all written the wrong way round: the date as the label, the milestone as the caption. */
function isTurned({ items, ...rest }: SpecKeySnapshot): boolean {
  return isTimeline({ items, ...rest }) && items.length > 1 && items.every(({ label, caption }) => caption !== undefined && isDate(label) && !isDate(caption));
}

/**
 * A timeline shows the caption, its date, above the line and the label below it. Stops that all
 * have the date as their label and something else as their caption get the two the other way round.
 * A label is also the name of its element, so it changes in the whole story, or nowhere: not when a
 * stop is shown in another layout or as a title, nor when the milestone is the name of another element already.
 */
export function withDatesAsCaptions(spec: StoryboardSpec): StoryboardSpec {
  const snapshots = spec.scenes.flatMap((scene) => scene.snapshots);
  const turned = snapshots.filter(isTurned).flatMap(({ items }) => items);
  if (turned.length === 0) return spec;
  const milestones = new Map(turned.map(({ label, caption = '' }) => [keyOf(label), caption]));
  const milestoneOf = ({ label }: SpecItem): string | undefined => milestones.get(keyOf(label));
  const named = new Set(snapshots.flatMap(everyItem).map(({ label }) => keyOf(label)));
  const isOneName = new Set([...milestones.values()].map(keyOf)).size === milestones.size && [...milestones.values()].every((milestone) => !named.has(keyOf(milestone)));
  const isKnown = (item: SpecItem): boolean => milestoneOf(item) !== undefined && (item.caption === undefined || item.caption === milestoneOf(item));
  // The first time, a stop has to stand in a timeline; a highlight then names it in the picture that stays.
  const isClear = snapshots.every((snapshot, index) => {
    const mentions = everyItem(snapshot);
    if (!mentions.some((item) => milestoneOf(item) !== undefined)) return true;
    const isSpotlight = snapshot.others === 'dim' && snapshots.slice(0, index).some(isTurned);
    // A title over the timeline is no stop, as long as it does not have the name of one.
    const others = mentions.filter((item) => !snapshot.items.includes(item));
    return (isTimeline(snapshot) || isSpotlight) && snapshot.items.every(isKnown) && others.every((item) => milestoneOf(item) === undefined);
  });
  if (!isOneName || !isClear) return spec;
  const rename = (label: string): string => milestones.get(keyOf(label)) ?? label;
  return eachSnapshot(spec, (snapshot) => {
    const { via, bigger, at } = snapshot;
    return {
      ...withItems(snapshot, (item) => (milestoneOf(item) === undefined ? item : { ...item, label: rename(item.label), ...(item.caption === undefined ? {} : { caption: item.label }) })),
      ...(via?.move === 'zoom' ? { via: { ...via, into: rename(via.into) } } : {}),
      ...(bigger === undefined ? {} : { bigger: rename(bigger) }),
      ...(at ? { at: at.map((place) => ({ ...place, label: rename(place.label) })) } : {}),
    };
  });
}
