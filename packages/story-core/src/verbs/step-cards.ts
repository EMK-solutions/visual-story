import { layoutEntry } from '../layouts/catalogue';
import { layoutOf } from '../storyboard-spec';
import type { CardShape } from './spec-content';
import { cardPeers, neededBy, shapedFits, standingIn, type FitRole, type Fits, type Spot } from './spec-fit';

/**
 * Steps across, a row of four or more and a tree of five or more have the icon on top
 * when no look is written. That shape belongs to those layouts and not to the element:
 * in a list, or where the labels are larger by it, the icon stands beside its label, as
 * on the cards of that layout. It does so too where such a row stays on screen and
 * something else needs the room. A later picture never changes an earlier one.
 */

/** In this picture or an earlier one the spec says how it looks. */
export const hasWrittenLook = ({ spots }: FitRole, picture: number): boolean =>
  spots.some(({ region, snapshot, picture: at }) => at <= picture && (region === 'body' ? snapshot.look : region === 'main' ? snapshot.mainLook : undefined) !== undefined);

const ACROSS: ReadonlySet<string | undefined> = new Set(['row', 'sequence', 'tree']);
/** The layouts that have the icon on top by default. */
const isAcross = ({ snapshot }: Spot): boolean => ACROSS.has(layoutOf(snapshot)) && snapshot.direction !== 'down';
const isList = ({ snapshot }: Spot): boolean => layoutEntry(snapshot)?.isList === true || snapshot.direction === 'down';
const isOnTop = ({ shape }: FitRole): boolean => shape.kind === 'card' && shape.variant === 'icon-top';

/** In cells the icon stands beside the label only where the type is this much larger by it. */
const BESIDE_GAIN = 1.1;

/** The shape of elements with the icon over their label by default, where they stand in a list or have room for a larger label beside the icon. Undefined: the icon stays on top. `standing`: the roles as one picture shows them. */
export function besideFits(peers: readonly number[], standing: readonly FitRole[]): Fits | undefined {
  const here = peers.filter((index) => (standing[index] as FitRole).spots.length > 0);
  const members = here.map((index) => standing[index] as FitRole);
  if (members.length === 0 || !members.every((role) => isOnTop(role) && role.spots.every((spot) => spot.region === 'body' && !isAcross(spot)))) return undefined;
  const beside = cardPeers(members.map(asCard));
  const top = cardPeers(members);
  const isLarger = beside && top ? beside.scale >= top.scale * BESIDE_GAIN : members.every(({ spots }) => spots.every(isList));
  return isLarger ? shapedBeside(here, members) : undefined;
}

/** The elements on screen that a picture keeps without listing them, when all of their row stays and everything it lists is new to it: the icons go beside the labels and the row leaves more room. By picture. */
export function restingFits(roles: readonly FitRole[]): Map<number, Fits> {
  const pictures = [...new Map(roles.flatMap(({ spots }) => spots.flatMap((spot) => (spot.region === 'body' ? [[spot.picture, spot] as const] : []))))].sort(([a], [b]) => a - b);
  return new Map(pictures.flatMap(([picture, { snapshot }]): Array<[number, Fits]> => {
    if ((snapshot.others !== 'keep' && snapshot.others !== 'dim') || snapshot.via !== undefined) return [];
    const resting = roles.flatMap((role, index) => (isResting(role, picture) && isOnTop(role) && !hasWrittenLook(role, picture) ? [index] : []));
    const last = (index: number): Spot | undefined => lastSpot(roles[index] as FitRole, picture);
    const rows = [...new Set(resting.map((index) => last(index)?.picture ?? -1))];
    return [[picture, rows.flatMap((row) => {
      const peers = resting.filter((index) => last(index)?.picture === row);
      const isWhole = roles.every((role, index) => peers.includes(index) || !role.spots.some((spot) => spot.picture === row && spot.region === 'body'));
      const members = peers.map((index) => standingIn(roles[index] as FitRole, row));
      return isWhole && members.every(({ spots }) => spots.every((spot) => spot.region === 'body' && isAcross(spot))) ? shapedBeside(peers, members) : [];
    })]];
  }));
}

const lastSpot = ({ spots }: FitRole, picture: number): Spot | undefined => spots.filter((spot) => spot.picture < picture).at(-1);
const isResting = ({ parent, shownIn, spots }: FitRole, picture: number): boolean =>
  parent === undefined && shownIn?.some(({ from, to }) => from <= picture && picture <= to) === true && !spots.some((spot) => spot.picture === picture);

const asCard = (role: FitRole): FitRole => ({ ...role, shape: { ...(role.shape as CardShape), variant: 'icon-left', surface: 'card' } });

/** The shape of cards with the icon beside the label. Nothing is drawn behind them, so they are no wider than their words. */
function shapedBeside(indexes: readonly number[], members: readonly FitRole[]): Fits {
  const cards = members.map(asCard);
  const found = cardPeers(cards);
  const shape = cards[0]?.shape as CardShape;
  const need = neededBy(shape, found?.members ?? cards);
  const width = Math.ceil(Math.max(need(2), Math.min(need(1), found ? found.cards.room.width / found.scale : Infinity)));
  return shapedFits(indexes, found?.members ?? cards, shape, { width }).map(([index, fit]) => [index, { ...fit, variant: 'icon-left' }]);
}
