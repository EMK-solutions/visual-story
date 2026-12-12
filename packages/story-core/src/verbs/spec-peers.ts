import { chipWidth } from './card-marks';
import { STATUS_WORDS } from './features/status';
import { roomOf, type FitRole, type Fitted } from './spec-fit';
import { specialOf } from './spec-special';

/** What elements side by side share over the whole story: the width of their status chips, and what their special content says. */

const peersOf = (groups: readonly number[][], index: number): readonly number[] => groups.find((group) => group.includes(index)) ?? [index];

/** The width of the status chip of every card that has one: the widest of its peers, so the chips of a list start at one x. */
export function flagWidths(roles: readonly FitRole[], groups: readonly number[][]): Array<number | undefined> {
  const own = (role: FitRole | undefined): number | undefined => (role?.item.status === undefined || role.parent !== undefined ? undefined : chipWidth(STATUS_WORDS[role.item.status]));
  return roles.map((role, index) => (own(role) === undefined ? undefined : Math.max(...peersOf(groups, index).flatMap((peer) => own(roles[peer]) ?? []))));
}

/** What a special element takes over from those it ever stands beside in cells of one size (`SpecialContent.shared`). */
export function sharedFits(roles: readonly FitRole[], groups: readonly number[][]): Array<Fitted | undefined> {
  return roles.map(({ shape }, index) => {
    const peers = peersOf(groups, index).map((peer) => roles[peer] as FitRole);
    const widths = peers.flatMap((peer) => roomOf(peer)?.width ?? []);
    return specialOf(shape)?.shared?.(peers.map(({ item }) => item), widths.length > 0 ? Math.min(...widths) : undefined);
  });
}
