/** In-memory story document. Loadable from JSON. No database. */

import type { DrawingContent } from './drawing';
import type { SnapshotArea } from './areas/types';

/**
 * 2: `kind` moved from the beat to the snapshot, speech durations may be estimated,
 * and a project may carry a theme and custom icon assets. `loadProject` migrates 1.
 */
export const SCHEMA_VERSION = 2;

export interface Frame {
  aspectRatio: string;
  designWidth: number;
  designHeight: number;
}

/** Desktop frame used by the first stories. */
export const DEMO_FRAME: Frame = {
  aspectRatio: '16:9',
  designWidth: 1920,
  designHeight: 1080,
};

/**
 * Colour role, resolved by the project's theme. Authors and agents pick a role,
 * never a hex value, so a brand kit only swaps the palette.
 */
export type ToneRole = 'primary' | 'accent' | 'neutral' | 'surface' | 'ink' | 'positive' | 'warning' | 'negative';

export const TONE_ROLES: readonly ToneRole[] = [
  'primary',
  'accent',
  'neutral',
  'surface',
  'ink',
  'positive',
  'warning',
  'negative',
];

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
/** How large the name and the figure of a region or a marker are, against the size they get by themselves. */
/** The Tailwind `leading-*` keywords a text's `lineHeight` takes (ADR-011); `LINE_HEIGHTS` (`text-styles.ts`) gives their multiples. */
export const LINE_HEIGHT_KEYWORDS = ['none', 'tight', 'snug', 'normal', 'relaxed', 'loose'] as const;
export type LineHeightKeyword = (typeof LINE_HEIGHT_KEYWORDS)[number];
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

/**
 * A story element, also a filled preset slot. Identity lasts for the whole
 * story, so a transition can carry the same slot across scenes.
 *
 * `focusSnapshotId` names a still this element belongs to. A last frame that
 * stays put and swaps a side panel is the scene menu (`Scene.menu`), or
 * `Story.menu` when the scene does not set its own.
 */
/**
 * How the renderer paints a moving element.
 *
 * - `scale` keeps the HTML at its resting size and moves it with translate and scale.
 *   The inside is a picture of that rest. Right for an icon that must stay a circle.
 * - `reflow` sets the box itself on every frame, including a Hyperframes seek, and the
 *   HTML lays out inside it. Right when the same component has to read at more than one size.
 *
 * Omitted means `scale`.
 */
export type ElementFit = 'scale' | 'reflow';

export interface Element {
  id: string;
  content: SlotContent;
  focusSnapshotId?: string;
  fit?: ElementFit;
  /** Colour role from `Project.theme`. Omitted means the renderer's default for the kind. */
  tone?: ToneRole;
  /** How it looks beyond its kind: paper, weight of its words, width of its line. */
  look?: ElementLook;
  /**
   * The composite this element is part of, such as a `group`. An attached child's
   * state is stored as fractions (0–1) of the parent's box, so it moves with the
   * parent. Its parent's kind must allow children (`KindSpec.canHaveChildren`).
   */
  parentId?: string;
  /** `view`: during a move it stands still on screen while the camera moves (F4 of FA P5). Omitted: `world`. Top-level elements only. */
  anchor?: 'world' | 'view';
}

/** How an element looks beyond its kind (ADR-007). */
export interface ElementLook {
  /**
   * The paper of a card-like element. `raised` (the default): light paper with depth;
   * `flat`: plain paper; `glow`: a soft halo in its tone; `outline`: a border in its tone;
   * `none`: no paper, it stands on the stage.
   */
  surface?: 'raised' | 'flat' | 'glow' | 'outline' | 'none';
  /** Weight of a text's letters. Omitted: by its style. */
  weight?: 'regular' | 'bold';
  /** Width of a connector's or path's line in design pixels. Omitted: 10. Its colour is its tone. */
  lineWidth?: number;
  /** Corner radius of its paper or shape in design pixels; 0 is square. Omitted: by its kind (about 28). */
  corners?: number;
  /** Depth under its paper. Omitted: by its surface. */
  shadow?: 'none' | 'soft' | 'strong';
  /** An edge around its paper: width in design pixels (0 for none) and its tone (omitted: its own tone). */
  border?: { width: number; tone?: ToneRole };
  /** The colour of its paper: a tone and how strongly it shows (0 to 1; omitted: 1). Omitted: by its kind. */
  fill?: { tone?: ToneRole; strength?: number };
}

/**
 * One entry in a last-frame menu. The triggers stay where the frame left
 * them. Choosing an entry reveals its panels and hides the other entries' panels.
 */
export interface MenuChoice {
  id: string;
  label: string;
  triggerIds: string[];
  panelIds: string[];
  /**
   * Still to show for this choice when the menu rearranges.
   * Omitted for a panel swap, which keeps the menu snapshot and changes opacity.
   */
  snapshotId?: string;
  /**
   * Rearrange still keyed by the snapshot being left, when the destination
   * depends on which card is already open. `snapshotId` is the fallback.
   */
  targets?: Record<string, string>;
}

/**
 * Built-in behaviour for the last still of a motion: playback arrives there
 * by animation, and once that still is held the triggers act as a menu.
 * Any frame layout can set this. It is not tied to one preset.
 */
export interface StoryMenu {
  snapshotId: string;
  defaultChoiceId: string;
  choices: MenuChoice[];
  /**
   * `panels` keeps every trigger where the menu still left it and swaps panels.
   * `rearrange` plays the transition between choice stills, forward or backward.
   * Omitted means `panels`.
   */
  presentation?: 'panels' | 'rearrange';
  /**
   * How a rearrange blends the note. `direct` lerps the authored boxes.
   * `return` slides the current note off to the right and the next note in
   * from the right, clear of a rail on the left. Icons still follow their authored boxes.
   * Omitted means `direct`.
   */
  motion?: 'direct' | 'return';
}

/** Box in the frame's coordinate space. The renderer turns a delta into translate and scale. */
export interface ElementState {
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  /** 0 to 1. A ring on this box, for the item that is open. Omitted means none. */
  selection?: number;
  /**
   * How much of a connector or path is painted, along its length.
   * Omitted means fully drawn.
   */
  draw?: number;
  /**
   * Only for a child (`Element.parentId`): the box is in world coordinates instead of
   * fractions of the parent's box, so the child has left its composite. A move
   * between an attached and a detached state interpolates in world space.
   */
  detached?: boolean;
  /** The number a `stat` shows. Interpolated like a box, so a stat counts between stills. */
  value?: number;
  /**
   * A `text` element typed in, letter by letter, while this still's line is spoken.
   * Set it on the still where the text first shows: the text stays empty during the
   * move into the still and is complete before the line ends.
   */
  typing?: boolean;
  /**
   * A `stat` that counts up from 0 while this still's line is spoken. Set it on the
   * still where the number first shows: it stays 0 during the move into the still and
   * has its value before the line ends. What `typing` is for a text.
   */
  counting?: boolean;
  /**
   * Where a `counting` stat starts instead of 0: above its value it counts down (`countFrom: 120`
   * with `value: 0`), below it counts up from there. Shown from the start of the move into the still.
   */
  countFrom?: number;
  /** For a `map-region`: 0 looks like the rest of the map, 1 shows its own colour. For a `marker`: 0 is normal, 1 is emphasised, and its box is larger. Omitted means 0. */
  highlight?: number;
  /** Only for a `map`: 0 is normal, 1 makes the backdrop invisible. Its children keep their opacity. Omitted means 0. */
  dim?: number;
  /** Only for a `map`: 1 when it stands in the left half of the view, -1 in the right one. It is cut off at the middle with a soft edge. Between the two pictures of a move also what lies between. Omitted: it has the whole view. */
  half?: number;
  /**
   * Only for a `map` on its own: degrees it is tipped back, 0 to 55. Boxes stay those of the flat
   * map: see `maps/tilt.ts`. A part that stands off its map or leaves it has a tilt of its own in
   * the world boxes of a picture, never on a stored still. Omitted means 0.
   */
  tilt?: number;
  /** Only for a `map-region` in its place on a tilted map: how high it stands, 0 to 72 px of the frame, as seen from the side. Omitted means 0. */
  raise?: number;
  /** Only for a `map-region`: its labels keep the size of the close view a zoom gave them, although its look says nothing of a zoom any more. Set as long as the camera stays there. */
  closeUp?: boolean;
}

/** The rectangle of the design surface that fills the frame. Omitted on a still means the whole frame. */
export interface Camera {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A grid track: a fixed length in design pixels, or a share of the space left over. */
export type LayoutTrack = number | { fr: number };

/**
 * How a child sits in its cell or on the flex cross axis.
 * In a grid, `justify` is horizontal and `align` is vertical.
 * In a flex frame, `justify` is the main axis and `align` is the cross axis.
 */
export type LayoutAlign = 'start' | 'center' | 'end' | 'stretch';

/**
 * One still described as nested grid and flex, the way the frame is edited
 * and the way it reads when paused. Measurement turns it into element boxes.
 * A frame that is placed by hand omits this and keeps only `states`.
 */
export interface FrameLayout {
  display: 'grid' | 'flex';
  /** Stage box for the root. Nested frames fill the box their parent assigned. */
  box?: { x: number; y: number; width: number; height: number };
  columns?: LayoutTrack[];
  rows?: LayoutTrack[];
  direction?: 'row' | 'column';
  gap?: number;
  padding?: number;
  align?: LayoutAlign;
  justify?: LayoutAlign | 'space-between';
  children: LayoutChild[];
}

export interface LayoutChild {
  /** Story element this child places. Omit when the child is only a nested frame. */
  id?: string;
  width?: number;
  height?: number;
  /** 1-based grid line. Omitted children fill the grid in order. */
  column?: number;
  row?: number;
  columnSpan?: number;
  rowSpan?: number;
  align?: LayoutAlign;
  justify?: LayoutAlign;
  layout?: FrameLayout;
}

/**
 * A held still, also called a frame. No scene id: several beats, including
 * beats in different scenes, may reference one snapshot.
 *
 * A sub-frame sets `parentSnapshotId`. The link is the story outline, not
 * the playback order. An opening frame can have one sub-frame per message
 * (a zoomed card), or a later chapter can be a sub-frame of the picture it
 * drills into. Sibling sub-frames share a parent. A chain of parents is a
 * deeper drill-down. Playback still follows beats.
 */
export interface Snapshot {
  id: string;
  title: string;
  /** Omitted means `key`. See `SnapshotKind`. */
  kind?: SnapshotKind;
  parentSnapshotId?: string;
  /**
   * Grid or flex description of this still. Present when the frame is laid
   * out that way. `states` is the measured result used by playback.
   */
  layout?: FrameLayout;
  states: Record<string, ElementState>;
  /** Window onto this still. Omitted means the whole frame. */
  camera?: Camera;
  /** The areas of a picture of spec v3, measured: for editing, roles and labels. The player ignores it. */
  areas?: SnapshotArea[];
}

/**
 * `key` is a still the author would show the audience as a static slide; step
 * mode stops on it. `interim` helps the author see an in-between step of the
 * animation: it plays, and it is never a stop.
 */
export type SnapshotKind = 'key' | 'interim';

/**
 * One use of a snapshot inside one scene. A beat belongs to exactly one scene;
 * the snapshot it points at may be used by other beats, in this scene or another.
 * The sentence belongs to the beat.
 */
export interface Beat {
  id: string;
  snapshotId: string;
  speechSegmentId: string;
  /** Further speech segments, in order, spoken while the picture stays. Left out when there are none. */
  moreSegmentIds?: string[];
}

/** A part of the storyline: an ordered list of beats. */
export interface Scene {
  id: string;
  /** Name of this part of the storyline. */
  title?: string;
  beats: Beat[];
  /**
   * Optional static board for one still in this scene, usually the last beat.
   * Triggers stay put and the panels swap. This is not a list of beats.
   * When omitted, `Story.menu` is used if its snapshot is one of these beats.
   */
  menu?: StoryMenu;
}

export interface SpeechSegment {
  id: string;
  text: string;
  /** Omitted means estimated from `text` (see `estimateSpeechSeconds`). Real voice timing replaces it. */
  durationSeconds?: number;
}

export interface Speech {
  segments: SpeechSegment[];
}

/**
 * How fast a move spends its time. Omitted means `settle`.
 *
 * - `settle` — already on screen, slow to leave and slow to land.
 * - `arrive` — enters or parks, fast then decelerates.
 * - `depart` — accelerates away. Rare for narration.
 * - `linear` — constant speed. Meters, locked groups, and very short blends.
 * - `glide` — like `settle`, with size and position on one curve, as the camera
 *   moves. What rides along with the camera then stands still on the frame.
 */
export type TransitionEase = 'linear' | 'arrive' | 'settle' | 'depart' | 'glide';

/** Travel path. Omitted means a straight line. `arc` is for a long relocation. */
export type TransitionPath = 'straight' | 'arc';

/** One layout a move passes through without holding it as a beat. */
export interface TransitionVia {
  snapshotId: string;
  durationSeconds: number;
}

/**
 * When one element moves inside a move, as fractions of it (0..1). Outside the
 * window the element waits at its start or end. Used for stagger and ordering,
 * e.g. lines retract first and draw last.
 */
export interface TimingWindow {
  start: number;
  end: number;
  /**
   * `opacity`: only how much of the element shows waits for the window; its box and all else
   * take the whole move. For what is on a map: its size on the frame is right only as long
   * as its box follows the curve of the camera. Omitted: everything.
   */
  only?: 'opacity';
}

/** Move shared elements from one snapshot to another, including across a scene boundary. */
export interface Transition {
  id: string;
  fromSnapshotId: string;
  toSnapshotId: string;
  /**
   * Duration of the last leg, after every `via`.
   * A move with no `via` spends the whole duration on this one leg.
   */
  durationSeconds: number;
  /** Defaults to `settle` when omitted. */
  ease?: TransitionEase;
  /** Defaults to `straight` when omitted. */
  path?: TransitionPath;
  /**
   * Snapshots between `fromSnapshotId` and `toSnapshotId`, in order.
   * Playback crosses each one and does not hold it. The beat list does not show it.
   */
  via?: TransitionVia[];
  /**
   * Per-element windows inside the move (the last leg when `via` exists).
   * Elements not listed use the whole move.
   */
  timing?: Record<string, TimingWindow>;
}

export interface Story {
  id: string;
  elements: Element[];
  snapshots: Snapshot[];
  sceneIds: string[];
  scenes: Record<string, Scene>;
  transitions: Transition[];
  /**
   * Story-wide static board, used when the scene that holds `snapshotId`
   * does not set `Scene.menu`. A scene-owned menu wins.
   */
  menu?: StoryMenu;
}

/** Colours for tone roles. Missing roles fall back to the renderer's defaults. */
export interface Theme {
  palette: Partial<Record<ToneRole, string>>;
  /** Colour of the stage, `#rrggbb`. Words on the stage and maps follow it. Omitted: the dark stage. */
  background?: string;
  /** A font id of the catalogue (`fonts.ts`, `FONT_IDS`). Omitted or unknown: Inter. */
  font?: string;
}

/** A stroked SVG drawn for one story, referenced as `custom:<id>`. */
export interface CustomIcon {
  viewBox: string;
  /** SVG path data, stroked with the element's colour. */
  paths: string[];
  strokeWidth?: number;
}

export interface ProjectAssets {
  icons?: Record<string, CustomIcon>;
}

/** When one word of a beat's line is said. `index` is its position in `lineWords` of the line. */
export interface VoiceWord {
  index: number;
  startSeconds: number;
  endSeconds: number;
}

/** The time in which one new element of a beat's picture arrives. It says when, not why. */
export interface VoiceCue {
  elementId: string;
  startSeconds: number;
  endSeconds: number;
}

/** A further segment of a beat, as it was said. */
export interface VoicePart {
  startSeconds: number;
  /** `index` counts the words of this segment only. Left out: not heard. */
  words?: VoiceWord[];
}

/** `words` and `cues` are those of the first segment. */
export interface VoiceBeat {
  beatId: string;
  /** When the move into the beat's picture starts, lead included. */
  startSeconds: number;
  words?: VoiceWord[];
  /** Left out when nothing waits for its word: everything arrives with the line. */
  cues?: VoiceCue[];
  /** One per further segment, in order. */
  more?: VoicePart[];
}

/**
 * The time of a recorded voice. Beats in playing order; one with a hold that is
 * not listed belongs to the move into the next listed beat. It changes only
 * times, never the story.
 */
export interface ProjectVoice {
  /** Length of the sound. */
  durationSeconds: number;
  beats: VoiceBeat[];
}

export interface Project {
  schemaVersion: number;
  frame: Frame;
  story: Story;
  speech: Speech;
  theme?: Theme;
  assets?: ProjectAssets;
  /** Omitted: the story plays on the time its lines are estimated to take. */
  voice?: ProjectVoice;
}

export interface ElementFrameState extends ElementState {
  elementId: string;
  visible: boolean;
  /** 0 to 1. Present when this connector's dashes travel with the playhead. */
  flowPhase?: number;
  /** Share of a typed text's letters shown, 0 to 1. Omitted means all. */
  letters?: number;
  /** Share of its value a counting stat has reached, 0 to 1. Omitted means all. */
  counted?: number;
}

/** Every story element's box at one instant. Absent elements are hidden. */
export interface FrameState {
  timeSeconds: number;
  elements: ElementFrameState[];
  camera: Camera;
}

export interface HoldSegment {
  kind: 'hold';
  snapshotId: string;
  speechSegmentId: string;
  /** As in the beat. Comes with `moreStartSeconds`, or both are left out. */
  moreSegmentIds?: string[];
  /** Start of each further segment, in seconds of the story. Same length as `moreSegmentIds`. */
  moreStartSeconds?: number[];
  beatId: string;
  sceneId: string;
  startSeconds: number;
  durationSeconds: number;
}

export interface TransitionSegment {
  kind: 'transition';
  transitionId: string;
  fromSnapshotId: string;
  toSnapshotId: string;
  startSeconds: number;
  durationSeconds: number;
  ease: TransitionEase;
  path: TransitionPath;
  timing?: Record<string, TimingWindow>;
}

export type TimelineSegment = HoldSegment | TransitionSegment;

export interface Timeline {
  segments: TimelineSegment[];
  durationSeconds: number;
}

/** Translate and scale from a resting box. Layout properties stay on the resting box. */
export interface RestingTransform {
  translateX: number;
  translateY: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
}
