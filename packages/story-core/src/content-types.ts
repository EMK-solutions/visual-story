/**
 * What an element shows (`SlotContent`) and the small types it uses. Re-exported by `types.ts`; import them from there.
 */

import type { DrawingContent } from './drawing';
import type { ToneRole } from './types';

export type ShapeKind = 'rect' | 'rounded' | 'circle' | 'pill' | 'line';

/**
 * What a slot shows. The preset places and moves the slot; this is the
 * content poured in. A React component is a renderer for one of these kinds,
 * not a value stored in the story.
 *
 * `icon` is a reference `"<set>:<name>"`, for example `lucide:users` or
 * `custom:slide-cut` (drawn in `Project.assets.icons`). A bare name is a legacy
 * built-in glyph.
 */
export type SlotContent =
  | {
      kind: 'icon';
      icon: string;
      /** The backdrop behind the glyph. Omitted: its card's `iconShape`, else `circle`. */
      shape?: IconShape;
    }
  | { kind: 'shape'; shape: ShapeKind; label?: string }
  | { kind: 'icon-label'; icon: string; label: string }
  | { kind: 'detail'; icon: string; title: string; body: string }
  | {
      kind: 'text';
      text: string;
      tone?: 'dark' | 'light';
      /**
       * Omitted: a centred statement scaled to its box. `title`: left-aligned, scaled to
       * its box (a card's title). `body`: left-aligned running text at a fixed size.
       * `caption`: like `title`, smaller and lighter, the second line of a card.
       */
      style?: TextStyle;
      /** Alignment of a `title` or `body` text. Omitted: its card's `align`, else by the card's variant. */
      align?: TextAlign;
      /** The text may wrap onto two lines; its box is then half as high again for the same font (more with a larger `lineHeight`, `twoLineBox`). Not for `body`. Omitted: one line. */
      lines?: 2;
      /** Space from one line to the next, as a Tailwind `leading-*` keyword (`LINE_HEIGHTS`). Omitted (stories made before TT P2): the style's own, 1.15 or a body's 1.35. */
      lineHeight?: LineHeightKeyword;
      /**
       * How it fits as a label in a panel when its words do not: `shrink` lowers its box alone (to 70%, and 56 as seen); `same` takes
       * the smallest share among the copies of its template part in the snapshot; `none` keeps its full size. Then cut with "…".
       * Omitted: `same` for an element made from a template (`Element.template`), else `shrink`. A text alone in an area keeps its own rule.
       */
      fit?: TextFit;
    }
  | { kind: 'copy'; title: string; body: string }
  | { kind: 'plate' }
  | { kind: 'chapter'; icon: string; label: string; title: string; body: string }
  | {
      kind: 'connector';
      fromId: string;
      toId: string;
      /** Omitted means no arrow. */
      arrow?: 'end' | 'none';
      /** Dashes travel from `fromId` toward `toId`. Omitted means the stroke sits still. */
      flow?: 'forward';
      /** `elbow` runs in horizontal and vertical segments, like an org chart. Omitted means `straight`. */
      route?: ConnectorRoute;
    }
  | { kind: 'path'; points: Array<{ x: number; y: number }> }
  /** A picture the model draws itself as SVG nodes (ADR-007), scaled into its box. */
  | DrawingContent
  | { kind: 'lane'; title: string }
  | {
      /**
       * A box that holds other elements (their `parentId` is this group) and moves
       * with them as one. `titleId` names the child shown as its title, in a header
       * band; the other children are laid out below it by `layout` (omitted: column).
       */
      kind: 'group';
      titleId?: string;
      layout?: GroupLayout;
      /** The child shown as an icon beside the title. */
      iconId?: string;
      /** Least natural width, in design pixels, for a long title or an even row of boxes. Omitted: 360. */
      width?: number;
      /** Least natural height while the group shows no children, in design pixels; its title is then centred. */
      height?: number;
    }
  | {
      /**
       * A card made of parts that are its children: an icon, a title and a body,
       * named by id. It moves as one, and `decompose` can take parts out of it.
       * Omitted `variant`: `icon-title-body` with a body, `icon-left` with an icon,
       * else `title-only`.
       */
      kind: 'card';
      variant?: CardVariant;
      iconId?: string;
      titleId?: string;
      bodyId?: string;
      /** A small tag at the card's right end (a `chip` child), e.g. a warning flag. */
      flagId?: string;
      /** A second line under the title (a `text` child with the style `caption`). */
      captionId?: string;
      /** A round badge with the card's number (a `chip` child). */
      numberId?: string;
      /** Variant `stop`: the mark on the line (a `shape` or `icon` child). */
      dotId?: string;
      /** Width of the flag, in design pixels. Omitted: 140. */
      flagWidth?: number;
      /** Alignment of the title and body. Omitted: `center` for `icon-top`, else `left`. */
      align?: TextAlign;
      /** The icon's backdrop. Omitted: `circle`. */
      iconShape?: IconShape;
      /** `none`: no fill or shadow, only the icon and title show. Omitted: `card`. */
      surface?: CardSurface;
      /** The caption may take two lines, in another picture, and has one here: it stands where a caption of one line does. */
      isCaptionOneLine?: true;
      /** A one-row card, or the variant `text`: its status chip (`flagWidth`) stands under the words, not at the right end. */
      isFlagUnder?: true;
      /** Natural width of a one-row or `icon-top` card, in design pixels, for a long title. Omitted: 440, or 320 for `icon-top`. */
      width?: number;
      /** Natural height of a one-row card, in design pixels, its parts centred in it. Omitted: 140, or 120 without an icon. Of an `icon-top` card: its least height, the parts at the top. */
      height?: number;
    }
  | {
      /**
       * A number with a label. The number shown is `ElementState.value` when a still
       * sets it (the `count` verb), else `value`; between stills it is tweened.
       */
      kind: 'stat';
      value: number;
      label: string;
      prefix?: string;
      suffix?: string;
      /** Digits after the decimal point. Omitted means 0. */
      decimals?: number;
      /** `box`: the type follows the height of the box, as in a title. Omitted: a fixed size. */
      sizedBy?: 'box';
      /** With `sizedBy`: its natural width is at least this, in design pixels, so numbers side by side have cards of one width. */
      width?: number;
      /** With `sizedBy`: there is room for a label of two lines, also when it needs one, so numbers side by side stand on one line. Omitted: one line. */
      labelLines?: 2;
    }
  | {
      /**
       * A list whose rows are its children, stacked in story order below the title
       * child (`titleId`). `marker` is drawn before text rows. Omitted: `bullet`.
       */
      kind: 'list';
      titleId?: string;
      marker?: ListMarker;
      /** `none`: no paper, shadow or padding, only the title and the rows show. Omitted: a sheet. */
      surface?: 'none';
    }
  | {
      kind: 'chip';
      text: string;
      icon?: string;
      /** `box`: the type follows the height of the box. Omitted: a fixed size. */
      sizedBy?: 'box';
    }
  | {
      /**
       * A map drawn from boundary data: one quiet backdrop with every region. Only the
       * regions the story acts on are elements of their own, its `map-region` children.
       */
      kind: 'map';
      /** Id of a built-in map, such as `western-europe`. */
      map: string;
      /** The colour scale of regions that have a `value`. */
      scale?: ColorScale;
      /** How high a raised country stands, in pixels of the frame, the same for all. Omitted: 18. */
      raiseHeight?: number;
    }
  | {
      /** One region of a map (a country, a canton, a state), a child of the `map` element. Its labels are its `text` children. Stories saved before the kind had this name say `region`: it is read as `map-region` (`RENAMED_KINDS`). */
      kind: 'map-region';
      /** `<map id>/<code>`, split at the last `/`: `western-europe/CH`. */
      region: string;
      /** Its value on the map's `scale`. `null`: no data. Omitted: not coloured by value. */
      value?: number | null;
      /** File name of a picture that fills it when it is highlighted, instead of its colour: one in the player's folder `photos`. Not together with `value`. */
      photo?: string;
      /** It is filled with its flag: `true` wherever it shows, also while it is quiet; `close` only when a zoom goes into it or it stands off its map, as in a corner. Until then it has its colour, which turns into the flag on the way. Not together with `photo`, and `true` not with a `value`. */
      flag?: MapRegionFlag;
      /** The child that shows its name. */
      nameId?: string;
      /** The child that shows its figure, below the name. */
      figureId?: string;
      /** Size of its name and figure. Omitted: `normal`. */
      nameSize?: NameSize;
    }
  | {
      /** A place on a map, such as an office: a dot whose middle is on it, as large on the frame at every zoom. A child of the `map` element. */
      kind: 'marker';
      /** Degrees east. */
      lon: number;
      /** Degrees north. */
      lat: number;
      /** Diameter in frame pixels. Omitted: 16. */
      size?: number;
      /** Where its label stands. Omitted: `right`. */
      labelAt?: MarkerSide;
      /** The `text` that shows its name: a child of the map, not of the marker, so that it does not grow with it. */
      nameId?: string;
      /** The `text` that shows its figure, also a child of the map. */
      figureId?: string;
      /** Size of its name and figure. Omitted: `normal`. */
      nameSize?: NameSize;
      /** Code of the country it is in, such as `CH`. Omitted: the smallest one on the map whose box holds it. */
      country?: string;
    }
  | {
      /** Explains the colour scale of a map. */
      kind: 'legend';
      /** Element id of the map. */
      mapId: string;
      title?: string;
      prefix?: string;
      suffix?: string;
      /** Digits after the decimal point. Omitted means 0. */
      decimals?: number;
      /** Name of the colour for regions without a value. Omitted: `No data`. */
      noData?: string;
    };

/** A stepped colour scale, light to dark. A value on a limit belongs to the higher step. */
export interface ColorScale {
  min: number;
  max: number;
  /** Lower limits of the steps from the second on, ascending: 2 to 4 of them, so 3 to 5 steps. */
  breaks: number[];
  /** Colour role the steps are made from. Omitted: `primary`. */
  tone?: ToneRole;
}

/** The side of a marker its label stands on. */
export type MarkerSide = 'right' | 'left' | 'above' | 'below';

export type ConnectorRoute = 'straight' | 'elbow';
export type ListMarker = 'bullet' | 'number' | 'none';

export type TextStyle = 'title' | 'body' | 'caption';
/** The Tailwind `leading-*` keywords a text's `lineHeight` takes (ADR-011); `LINE_HEIGHTS` (`text-styles.ts`) gives their multiples. */
export const LINE_HEIGHT_KEYWORDS = ['none', 'tight', 'snug', 'normal', 'relaxed', 'loose'] as const;
export type LineHeightKeyword = (typeof LINE_HEIGHT_KEYWORDS)[number];
/** How a label fits its box when its words do not (TT P3, ADR-011); `labelFit` (`areas/overflow.ts`) reads it. Not the element's `fit` (`ElementFit`, how the renderer paints a moving element). */
export const TEXT_FITS = ['shrink', 'same', 'none'] as const;
export type TextFit = (typeof TEXT_FITS)[number];
/** How large the name and the figure of a region or a marker are, against the size they get by themselves. */
export const NAME_SIZES = ['small', 'normal', 'large'] as const;
export type NameSize = (typeof NAME_SIZES)[number];

/** When a region shows its flag. */
export type MapRegionFlag = true | 'close';

export type TextAlign = 'left' | 'center' | 'right';
/**
 * The backdrop behind an icon: `circle` (filled disc), `rounded` (filled square
 * with rounded corners), `square` (filled, sharp corners), `outline` (a ring in
 * the tone colour, glyph in the tone colour) or `plain` (the glyph alone, in the
 * tone colour).
 */
export type IconShape = 'circle' | 'rounded' | 'square' | 'outline' | 'plain';

/** A card's backdrop: the filled card, or none (its parts alone). */
export type CardSurface = 'card' | 'none';

/** How a card arranges its parts. `stop`: a stop of a timeline, its caption over its dot and its title below. `text`: a title as large as a loose text, or one the size of a card's with room for a caption under it. */
export type CardVariant = 'icon-left' | 'icon-top' | 'icon-title-body' | 'title-only' | 'stop' | 'text';

/** How a group lays out its children below the title. */
export type GroupLayout = 'column' | 'row' | 'grid';
