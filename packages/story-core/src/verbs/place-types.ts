import type { MapSide } from './map-side';
import type { GroupLayout, TransitionEase } from '../types';
import type { EnterFields, ExitFields, RevealKeys } from './common';
import type { TypingFields } from './typing';

/** Layouts with a geometry of their own, one file each. The others are tracks, or the ring. */
export type GeometryLayout = 'sequence' | 'timeline' | 'tree' | 'compare' | 'sides' | 'cycle';

/** How the body region lays its items out. */
export type PlaceLayout = 'center' | 'row' | 'column' | 'columns' | 'grid' | 'sidebar' | 'ring' | GeometryLayout;

/** Which way a `sequence` runs. */
export type PlaceDirection = 'across' | 'down';

/** How a title with two or more items lays them out. */
export type TitleLayout = 'row' | 'columns' | 'grid';

/** A named cell of a `grid`. Corner names alone mean a 2×2 grid; any other name means 3×3. */
export type GridCell = 'top-left' | 'top' | 'top-right' | 'left' | 'center' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right';

/**
 * How an element shows: the whole element, one part of it, or (a group) with
 * room for its shown children (`box`) or for all its children (`container`).
 */
export type PlaceForm = 'whole' | 'icon' | 'title' | 'box' | 'container';

/** What happens to the elements on screen that the picture does not list. */
export type OthersRule = 'leave' | 'keep' | 'dim';

export type PlaceReveal = 'one-by-one' | 'together';

/** How large the body items are: a share of the room they have, within limits (`SIZE_RULES`). */
export type PlaceSize = 'small' | 'normal' | 'large' | 'hero';

export interface PlaceTitle {
  items: string[];
  /** Omitted means `row`. */
  layout?: TitleLayout;
  /** Scale of the items that are new in this form, of their natural size. Omitted: 1. One already on screen keeps its size. */
  scale?: number;
  /** One item that is about 1.5 times as large as it would be, as far as the band allows. */
  bigger?: string;
}

/** The body region. `LAYOUT_RULES` says which fields each layout reads. */
export interface PlaceBody {
  layout: PlaceLayout;
  /** The items in reveal order: every layout but those that read `columns`. */
  items?: string[];
  /** `columns` and `compare`: the items of each column. `sides`: the inputs, then the outputs. */
  columns?: string[][];
  /** `grid`, instead of `items`: the items of each row. */
  rows?: string[][];
  /** `sidebar`: the large element on the left. `ring`: the hub. `tree`: the element at the top. `sides`: the one in the middle, in reveal order between the two columns. */
  main?: string;
  /**
   * One element per column, above it, or per row of a grid with `rows`, left of it. They are
   * silent: listed, but without a line. Each enters with the first new item of its column or row,
   * or in the settle still when nothing there is new.
   */
  headers?: string[];
  /** `sequence`. Omitted: `across`. */
  direction?: PlaceDirection;
  /** `compare`: the line between the two columns. Silent as the headers are; it enters with the first beat. */
  divider?: string;
  /** Percentages, one per column track. */
  widths?: number[];
  /** Percentages, one per row track. */
  heights?: number[];
  /** `grid`: 1 to 4. */
  gridColumns?: number;
  /** `grid`: item id → its named cell. */
  at?: Record<string, GridCell>;
  /** The lines of the layout: from `main` to each item, in `sequence` and `cycle` from each item to the next. Omitted: the default of the layout, true for `ring`, false for `sidebar`. */
  connect?: boolean;
  /** Grows or shrinks the items with the room they have, instead of `scale`. Omitted: never above natural size. */
  size?: PlaceSize;
  /** One item, or `main`, that is about 1.5 times as large as the others, which make room for it. */
  bigger?: string;
  /** Largest item scale, of natural size. Omitted: 1. Not together with `size`. */
  scale?: number;
  /** Largest scale of `main`. Omitted: 1.25 for `sidebar`, or `large` with `size`; for `ring` 1.3 times the items, with an icon no smaller than theirs. */
  mainScale?: number;
  /** Group, list or card id → its children that appear in this picture. Of a card: a part it gets later, like its `captionId` or `numberId`; until then the card has the size it has without it. */
  inside?: Record<string, string[]>;
}

/** The natural shape of a card or a group, in design pixels, in place of the one in its content. What it leaves out is the default of its kind. */
export interface PlaceShape {
  width?: number;
  height?: number;
  /** A card: its icon beside its label, or over it. */
  variant?: 'icon-left' | 'icon-top';
  /** A card: its caption may take two lines, and has one from here on. */
  isCaptionOneLine?: true;
  /** A card with its icon beside its label: its status chip stands under the words from here on. Omitted: at its right end. */
  isFlagUnder?: true;
  /** A group: how it lays out its children. */
  layout?: GroupLayout;
}

/** The whole picture: what it lists is on screen; `others` says what happens to the rest. */
export interface PlacePicture {
  title?: PlaceTitle;
  body?: PlaceBody;
  /** Element id → the form it shows in. */
  as?: Record<string, PlaceForm>;
  /** Listed group id → its children on screen that leave in this picture. The group closes the gap; one that shrinks to its title comes back without them. */
  leaving?: Record<string, string[]>;
  /** `picture`: a container has room for the children that show by the end of this picture, and changes size when a later one brings more. Omitted: for all it ever shows. */
  room?: 'picture';
  /** Element id → its natural shape from this picture on. */
  shapes?: Record<string, PlaceShape>;
  /** The title is sized like a new one, also when it is on screen: after a zoom it stands there as large as the camera made it. Without a body, an icon with its label is as large as a title in words. */
  titleSize?: 'new';
  /** Listed texts, and groups in the form `title`, that are drawn at the size of a line in a list here, although other pictures show them large. */
  asList?: string[];
  /** Listed cards in the form `title` that are as large as a text of their own, so they match the texts beside them. */
  asText?: string[];
  /** Listed elements that are drawn faint (`dimOpacity`), with their parts. A listed element that is not among them is at full opacity again. */
  dimmed?: string[];
  /** Ids of `body.inside` that take no line: they come in with the settle still, or with the first beat when there is none. */
  quiet?: string[];
}

export interface PlaceStep extends EnterFields, ExitFields, TypingFields {
  picture: PlacePicture;
  /** Omitted means `leave`. */
  others?: OthersRule;
  /** Elements on screen that stay put at full opacity, whatever `others` says. */
  stay?: string[];
  /** The map on screen moves to this half of the view and stays there, and the picture is laid out in the other one. Omitted: a map stays only when `stay` or `others` says so. */
  mapAt?: MapSide;
  /** Omitted means `one-by-one`. */
  reveal?: PlaceReveal;
  /** One per beat: one per new body item, or a single one with `together` or when nothing is new. Empty: nothing is new, and nobody speaks. */
  lines: string[];
  /** Seconds the picture rests when nobody speaks over it. Omitted: 1.5. */
  rest?: number;
  /** Which beats are key snapshots. Omitted: only the last. */
  keys?: RevealKeys;
  /** Snapshot titles, one per line. */
  titles?: string[];
  /**
   * `quick`, after a silent camera move: the fade is short and the rest moves as the first new item comes, so the audience does not wait for it.
   * `steady`, for a picture that follows another in the same view: the stills before the first word have no hold and the first word comes
   * within 2.5 s. When nothing stays, the new picture comes in as the old one fades out. Elements that would pass through each other change
   * places with a fade.
   */
  pace?: 'quick' | 'steady';
  /** The stats a beat shows first count up from 0 while its line is spoken (`ElementState.counting`). What `typing` is for a text. */
  counting?: boolean;
  /** A line spoken before the body items come, over the title and `main`. */
  opening?: string;
  seconds?: number;
  ease?: TransitionEase;
}
