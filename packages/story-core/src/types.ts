/** In-memory story document. Loadable from JSON. No database. */

import type { SnapshotArea } from './areas/types';
import type { SlotContent, TextAlign } from './content-types';
import type { Staging } from './staging/types';

export type { CardSurface, CardVariant, ColorScale, ConnectorRoute, GroupLayout, IconShape, LineHeightKeyword, ListMarker, MapRegionFlag, MarkerSide, NameSize, ShapeKind, SlotContent, TextAlign, TextFit, TextStyle } from './content-types';
export { LINE_HEIGHT_KEYWORDS, NAME_SIZES, TEXT_FITS } from './content-types';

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

/** Frame of a story made for a phone. */
export const VERTICAL_FRAME: Frame = {
  aspectRatio: '9:16',
  designWidth: 1080,
  designHeight: 1920,
};

/** A box on the output (`Project.frame`), in output pixels. */
export interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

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
  /**
   * The position an element without a tone takes its colour from, where that is not its own place in the list:
   * an updated animated draft keeps the colours it had (`key-frames/colour-slots.ts`).
   */
  colorSlot?: number;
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
  /** The template this element is a copy of, or a part of (`TemplateLink`). Omitted: made from no template. */
  template?: TemplateLink;
}

/**
 * The template an element was made from (TT P3, ADR-011). Set by `expandTemplates` on every copy and on every element inside it;
 * never written by a model (a written one is dropped). The templates themselves are not stored in the project.
 */
export interface TemplateLink {
  /** The template's name in the answer's `templates`. */
  id: string;
  /**
   * The element's place inside the template: its id with the copy's id and `--` taken off (`label` in `call--label`; a preset's
   * child of a panel `head` in the template: `head--title`). Omitted on the copy itself, the element that wrote `use`.
   */
  part?: string;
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
  /** What the author changed by hand on the words of this text (TE). Never written by a model and never stored: it is laid on when a version is read. */
  text?: TextLook;
  /** The same for the label of a stat, whose number has `text`. */
  label?: LetterLook;
}

/** How a text's words look by the author's hand (TE, ADR-024); each field wins over what its style gives. */
export interface TextLook {
  weight?: 'regular' | 'bold';
  italic?: boolean;
  align?: TextAlign;
  /** Of a `body` only: the size of its letters in design pixels. The letters of other texts follow their box. */
  size?: number;
  /** Of a number with a label only: the size of its letters as a share of what its box gives. Omitted: 1. */
  scale?: number;
  tone?: ToneRole;
}

/** What the author changes on the letters of a stat's number or of its label, which both stand in the middle of one box. */
export type LetterLook = Pick<TextLook, 'weight' | 'italic' | 'tone' | 'scale'>;

/** What a variant may change of an element's look (TT P5, ADR-011 decision 4): the edge, fill, corners and shadow of its paper. */
export type VariantLook = Pick<ElementLook, 'border' | 'fill' | 'corners' | 'shadow'>;

/**
 * A look of an element besides its own, which a picture may pick (TT P5): written once on a template or an element of a
 * free answer as `"variants": { "<name>": { "look"?, "tone"? } }`, and picked by a snapshot's `"variants": { "<id>": "<name>" }`.
 * Read while the answer is assembled; not stored in the project: the picked look is (`ElementState.look`).
 */
export interface ElementVariant {
  look?: VariantLook;
  tone?: ToneRole;
}

/**
 * An element's look in one still whose picture picks a variant for it (TT P5): the variant's name and what it changes, each
 * field the variant's. Fields it leaves out are the element's own (`Element.look`, `Element.tone`).
 */
export interface StateLook extends VariantLook {
  variant: string;
  tone?: ToneRole;
}

/**
 * Part-way through a move between two looks (TT P5): the look at share 0 (null: the element's own) and how far the
 * element's move is, 0 to 1, eased and in its timing window. The frame's `look` is the look at share 1 (omitted: its own).
 */
export interface LookMove {
  from: StateLook | null;
  share: number;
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
  /** The look a still's picture picks for it (`StateLook`, TT P5). Omitted: its own look. Never part of a move's interpolation: `stateAt` gives both ends (`ElementFrameState.lookMove`). */
  look?: StateLook;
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
  /** How this picture shares the output with a speaker. Omitted: `content`. */
  staging?: Staging;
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
  /** Lines without a heard word have captions too, for their time. Omitted: nothing shows for them. */
  captionsUnheard?: true;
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
  /** Part-way through a move between two different looks (`LookMove`); omitted when the look does not change. */
  lookMove?: LookMove;
}

/** Every story element's box at one instant. Absent elements are hidden. */
export interface FrameState {
  timeSeconds: number;
  elements: ElementFrameState[];
  camera: Camera;
  /** The part of the output that the camera fills. The whole output for a story without a speaker. */
  viewport: ViewBox;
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
