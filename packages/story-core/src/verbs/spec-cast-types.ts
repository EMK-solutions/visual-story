import type { SpecItem, SpecKeySnapshot, SpecStatus } from '../storyboard-spec';
import type { ScriptElement } from './cards';
import type { PlaceForm, PlaceShape } from './place-types';
import type { Arrival } from './reveal-beats';
import type { CastLook, LookUse } from './spec-content';
import type { Spot } from './spec-fit';
import type { Marks, PictureMarks } from './spec-marks';
import type { Camera, Screen, Span, View } from './spec-views';

/** What the cast of a storyboard is made of: the pictures it gives out, and what it keeps while it walks the key snapshots. */

export interface CastMention {
  id: string;
  /** The item with the icon and tone the element has in the whole story. Its caption and status are those of the whole story too, also when it gets them later: `caption` and `status` below are what it has here. */
  item: SpecItem;
  isNew: boolean;
  /** The look it has in this picture. */
  look: CastLook;
  /** What is drawn for it, which other key snapshots have a say in. */
  drawn: string;
  /** The form it shows in. */
  shows: PlaceForm;
  /** The same form, when it must be asked for. Omitted: it shows so already, or it enters whole. */
  form?: PlaceForm;
  /** The caption it has by this picture: the first one given. A look that shows no caption does not change it. */
  caption?: string;
  /** It was on screen without a caption, and gets one in this picture. */
  isCaptionNew?: true;
  /** The status it has by this picture: the first one given. */
  status?: SpecStatus;
  /** It was on screen without a status, and gets one in this picture. */
  isStatusNew?: true;
  /** The number on its badge: its place, from 1, in the body of the first picture with `numbers: yes` that lists it while it is on screen. Its place here is its index in `items`. */
  number?: number;
}

export interface CastBodyItem extends CastMention {
  /** The middle of `sides`: an item in the order of the body, with the look of a `main`. */
  isMain?: true;
  /** A text that other pictures show large, or the label of a box, in a list: here it is as large as any line. */
  isListLine: boolean;
  /** A card that shows as its label, outside a list: it is as large as a text of its own. */
  isLoneLabel: boolean;
  /** What appears in it in this picture: sub-items, and a caption or status that an item on screen gets. */
  newChildren: string[];
  /** All sub-items that show in it, by label. */
  holds: string[];
  /** What is drawn for each of them. */
  holdsDrawn: string[];
  /** The same, by id. */
  holdIds: string[];
}

/** An element that stays without being listed: its look, and where it was placed last. */
export interface CastRest {
  label: string;
  look: CastLook;
  /** Its caption, status and number, when it has any. */
  marks?: Marks;
  icon?: string;
  tone?: string;
  from?: Spot;
  /** It is pinned, so it stays bright with `others: dim`. */
  isPinned?: true;
}

export interface CastPicture {
  /** `1.2`. */
  label: string;
  /** With what its `via` leaves out filled in (`shownSnapshot`). */
  snapshot: SpecKeySnapshot;
  /** The key snapshot as it is written, when `snapshot` is the one before it with a spotlight (`spotlightOf`). */
  written?: SpecKeySnapshot;
  /** What the camera does first. Omitted: it stays. */
  camera?: CastCamera;
  /** Number of the picture it is compared with, over the whole story: the one before it, or the one the camera comes back to. -1 for the first. */
  from: number;
  /** A `back` that lists nothing: the earlier picture it shows. */
  again?: CastPicture;
  title: CastMention[];
  /** The element that comes before the items (`mainOf`). The one of `sides` is among the items. */
  main?: CastMention;
  /** The headings, in order: text, silent, and no items. A new one is in no arrival and no unit. */
  headers: CastMention[];
  items: CastBodyItem[];
  /** Ids of `main` and the items that are dim here, as a spotlight lists only the others. What stays unlisted (`rest`) is dim with `others: dim`. */
  dimmed: string[];
  /** Ids of the pinned elements that stay while the others leave, or stay bright while the others go dim. Omitted: `others` holds for all. */
  pinned?: string[];
  /** Others than those were on screen, and leave. */
  hasUnpinned?: boolean;
  /** Id of a listed box → the sub-items that leave it. */
  leaving: Record<string, string[]>;
  /** Id of a box or a sub-item → its shape from this picture on, when that changes. */
  shapes: Record<string, PlaceShape>;
  /** Captions, statuses and numbers that some picture shows their element without (`pictureMarks`). */
  marks: PictureMarks;
  /** What stays on screen unlisted (`others: keep`). */
  rest: CastRest[];
  /** Its items would have the icon over the label by default, and are cards because this one takes another look later. */
  cardsFor?: LookClash;
  /** What each item brings in, by label, for the say lines. */
  arrivals: Arrival[];
  /** The ids that are new, in order: each new item, and each new sub-item, or caption or status of a kept item, right after it. */
  units: string[];
  /** Their labels. A caption is its own. */
  unitLabels: string[];
}

export interface CastCamera {
  move: Camera['move'];
  /** The element it moves into. */
  into?: string;
  /** Ids that keep their place on the frame while it moves: what stays on screen, without the element it moves into. */
  carry: string[];
  /** The earlier picture itself: nothing is listed. */
  isPlain?: true;
}

export interface Cast {
  elements: ScriptElement[];
  /** Per scene, one picture per key snapshot. */
  pictures: CastPicture[][];
  /** The label of every id, parts of elements included. */
  labelOf: ReadonlyMap<string, string>;
  issues: string[];
  /** The icons and tones that differ from picture to picture, each also an issue. */
  restated: readonly Restated[];
}

/** An element that is given an icon or a tone after it showed with another one, or with none. */
export interface Restated {
  label: string;
  key: 'icon' | 'tone';
}

/** A look the spec asks for, and the key snapshot that does. */
export interface StayUse extends LookUse {
  where: string;
  /** Where it stands there. A sub-item stands in its box. */
  spot?: Spot;
}

/** One unbroken time on screen of one element. */
export interface Stay {
  label: string;
  /** Its icon, tone, caption and status are the first ones given. */
  item: SpecItem;
  /** Its place in the first body with `numbers: yes` that lists it. */
  number?: number;
  /** The stay of the box that holds it. */
  parent?: number;
  uses: readonly StayUse[];
  /** Number of the first and last picture it is in, over the whole story. */
  from: number;
  to: number;
  /** The pictures it really shows in: a zoom hides it, and `back` brings it back. */
  spans: readonly Span[];
}

/** A mention before its element is known: which stay it is, and its look before and in this picture. */
export interface Mention {
  stay: number;
  look: CastLook;
  before?: CastLook;
  newChildren: number[];
  goneChildren: number[];
  holds: number[];
  marks: Marks;
  isCaptionNew?: true;
  isStatusNew?: true;
}

export interface BodyMention extends Mention {
  isMain?: true;
}

export interface Picture {
  label: string;
  snapshot: SpecKeySnapshot;
  written?: SpecKeySnapshot;
  title: Mention[];
  main?: Mention;
  headers: Mention[];
  items: BodyMention[];
  /** The stays that are dim, of `main` and the items. */
  dimmed: readonly number[];
  rest: CastRest[];
  camera?: Camera;
  from: number;
  /** The pinned stays that stay though the others leave or go dim. */
  pinned?: readonly number[];
  hasUnpinned?: boolean;
}

/** An element that can't take a look while it stays on screen. */
export interface LookClash {
  label: string;
  look: CastLook;
  where: string;
  /** The number of the picture it entered in. */
  from: number;
}

export interface Walk {
  /** Numbers of the pictures whose items are cards where their layout has the icon over the label by default. */
  cards: ReadonlySet<number>;
  clashes: readonly LookClash[];
  stays: readonly Stay[];
  screen: Screen;
  views: readonly View[];
  pins: ReadonlySet<number>;
  /** Number of the picture on screen: after a `back` that lists nothing, the earlier one. */
  shown: number;
  /** The key snapshots so far as a spotlight on them repeats them, by number. */
  snapshots: readonly SpecKeySnapshot[];
  issues: readonly string[];
  restated: readonly Restated[];
}

export type Region = Spot['region'];

/** What a mention asks for, and where. */
export interface Ask {
  item: SpecItem;
  /** What decides its look. The middle of `sides` has the look of `main`, and its `spot` in the body. */
  region: Region;
  snapshot: SpecKeySnapshot;
  /** The highlight as it is written, when `snapshot` repeats the picture before it. */
  written?: SpecKeySnapshot;
  where: string;
  index: number;
  spot: Spot;
  /** Stays this picture already lists. */
  taken: ReadonlySet<number>;
}
