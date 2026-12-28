import type { ComponentProps, ReactNode } from 'react';
import { LOOK_WEIGHTS, TEXT_STYLES, bodyLines, lineHeightOf, textWeight, type IconShape, type SlotContent, type TextAlign, type TextLook } from '@visual-flow/story-core';
import { ChipFace } from './ChipFace';
import { IconGlyph } from './IconGlyph';
import { StatFace } from './StatFace';
import { INK } from './theme';

/**
 * The colour of the stage around the words, so that a label reads on quiet land, on every colour
 * of a region and over the sea. Around light words: close and then wide. Around dark words a wide
 * one would glow on a strong colour, so it is a tight edge, laid over itself until it is solid.
 */
function halo(color: string, around: 'light' | 'dark', strength: number): string {
  const channels = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16)).join(', ');
  const faint = (share: number): string => `rgba(${channels}, ${Number((share * strength).toFixed(3))})`;
  if (around === 'dark') return [2, 2, 2, 3, 5].map((blur) => `0 0 ${blur}px ${faint(1)}`).join(', ');
  if (strength < 1) return `0 0 3px ${faint(1)}, 0 0 6px ${faint(1)}, 0 1px 14px ${faint(0.85)}`;
  return `0 0 3px ${color}, 0 0 6px ${color}, 0 1px 14px rgba(${channels}, 0.85)`;
}
/** A plate behind words: its colour (`#rrggbb`), and how strong it is, 0 to 1. */
export interface Plate {
  color: string;
  strength: number;
}

/** The most that a plate hides. A little of the flag still shows through. */
const PLATE_OPACITY = 0.82;

/** Words on a plate that is as wide as they are. */
function OnPlate({ plate, children }: { plate: Plate; children: ReactNode }) {
  const background = `color-mix(in srgb, ${plate.color} ${Math.round(plate.strength * PLATE_OPACITY * 100)}%, transparent)`;
  return (
    <span data-plate="" style={{ display: 'inline-block', padding: '0.04em 0.42em 0.08em', borderRadius: '0.32em', background }}>
      {children}
    </span>
  );
}

/** The second line of a card is this much of its title's ink. */
const CAPTION_INK = 80;

/** Lines a two-line text shows before it is cut with "…". */
const TWO_LINES = 2;

/**
 * Cuts the words after `lines` lines with "…" (TM P6.5). A box lower than one line still shows its
 * first line; the article clips it and the checks name the text.
 */
const clampTo = (lines: number) =>
  ({ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: Math.max(1, lines), overflow: 'hidden' }) as const;

/**
 * A two-line text cut after its second line. Its lines fill its box at any line height (`twoLineBox`: a larger line
 * height has smaller letters), so the descenders of the second line reach below it: the clip gets room for them
 * (padding), which a negative margin of the same size takes back, so the lines stay where they were before the
 * clamp. The 0.12 em room still covers the last line's descenders with `none` (about 0.1 em below the box).
 */
const TWO_LINE_CLAMP = {
  ...clampTo(TWO_LINES),
  padding: `${TEXT_STYLES.title.descenders}em 0`,
  margin: `-${TEXT_STYLES.title.descenders}em 0`,
} as const;

export function SlotFace({
  content,
  accent,
  tone = 'dark',
  layout = 'stack',
  value,
  letters,
  counted,
  countFrom,
  height,
  width,
  marker,
  align = 'left',
  slide,
  iconShape = 'circle',
  ink: ownInk,
  haloColor,
  haloStrength = 1,
  haloAround = tone,
  plate,
  weight,
  byHand,
  statByHand,
}: {
  content: SlotContent;
  accent: string;
  tone?: 'dark' | 'light';
  layout?: 'stack' | 'row';
  /** The number a stat shows on this frame (tweened between stills). */
  value?: number;
  /** Share of a typed text's letters shown; omitted means all. */
  letters?: number;
  /** Share of its number a counting stat has reached; omitted means all. */
  counted?: number;
  /** Where that count starts (0 when omitted). */
  countFrom?: number;
  /** Height of the box, for a stat or a chip whose type follows it. */
  height?: number;
  /** Width of the box, for a stat that fits it. */
  width?: number;
  /** The marker before a list row: a bullet or its number. */
  marker?: string;
  /** How a card's title or body lines up. */
  align?: TextAlign;
  /** The words of a card's title or caption on their way between the left (0) and the middle (1) of their box. */
  slide?: number;
  /** The backdrop behind an icon. */
  iconShape?: IconShape;
  /** Colour of the words, for a text with a tone. Omitted: light or dark by `tone`. */
  ink?: string;
  /** A soft edge of this colour (`#rrggbb`) around the words, for a label that lies on any colour of a map. */
  haloColor?: string;
  /** 0 to 1: how strong the edge is. White words on a strong colour have none. */
  haloStrength?: number;
  /** Whether the edge is made for light or for dark words, see `halo`. Omitted: as `tone`. */
  haloAround?: 'light' | 'dark';
  /** A plate behind the words of a title or caption, for a name on a flag or a photo. */
  plate?: Plate;
  /** Weight of a text's letters (`Element.look.weight`). Omitted: by its style. */
  weight?: 'regular' | 'bold';
  /** What the author changed by hand (`ElementLook.text`): a body takes its size and weight from here, a statement its side. */
  byHand?: TextLook;
  /** The same for the number and the label of a stat. */
  statByHand?: ComponentProps<typeof StatFace>['byHand'];
}) {
  const { strong, muted } = INK[tone === 'light' ? 'dark' : 'light'];
  const ink = ownInk ?? strong;
  // A group draws only its frame (Stage); its title and parts are child elements. A map, its regions and its legend have faces of their own.
  if (
    content.kind === 'plate' ||
    content.kind === 'drawing' ||
    content.kind === 'group' ||
    content.kind === 'card' ||
    content.kind === 'list' ||
    content.kind === 'connector' ||
    content.kind === 'path' ||
    content.kind === 'map' ||
    content.kind === 'map-region' ||
    content.kind === 'marker' ||
    content.kind === 'legend'
  ) {
    return null;
  }
  if (content.kind === 'shape') {
    if (!content.label) return null;
    return (
      <span style={{ fontSize: 'inherit', fontWeight: 650, color: tone === 'light' ? '#0f172a' : '#f8fafc', textAlign: 'center' }}>
        {content.label}
      </span>
    );
  }
  if (content.kind === 'lane') {
    return (
      <div style={{ width: '100%', height: '100%', padding: TEXT_STYLES.lane.inset, boxSizing: 'border-box' }}>
        <span data-text-kind="lane" style={{ fontSize: TEXT_STYLES.lane.size, fontWeight: TEXT_STYLES.lane.weight, color: '#e2e8f0' }}>{content.title}</span>
      </div>
    );
  }
  if (content.kind === 'stat') {
    return <StatFace content={content} accent={accent} muted={muted} value={value} counted={counted} {...(countFrom != null ? { countFrom } : {})} height={height} {...(width !== undefined ? { width } : {})} {...(statByHand ? { byHand: statByHand } : {})} />;
  }
  // A chip sits on its tone colour: `tone` says whether that colour is light.
  const chipInk = tone === 'light' ? '#0f172a' : '#f8fafc';
  if (content.kind === 'chip') return <ChipFace content={content} ink={chipInk} height={height} />;
  if (content.kind === 'text' && (content.style === 'title' || content.style === 'caption')) {
    const isCaption = content.style === 'caption';
    const kind = isCaption ? 'caption' : 'title';
    return (
      <span
        data-text-kind={kind}
        style={{
          ...(slide === undefined ? { width: '100%' } : { maxWidth: '100%', boxSizing: 'border-box' as const, position: 'relative' as const, left: `${slide * 50}%`, transform: `translateX(${slide * -50}%)` }),
          fontSize: 'inherit',
          fontWeight: textWeight(kind, weight),
          color: isCaption ? `color-mix(in srgb, ${ink} ${CAPTION_INK}%, transparent)` : ink,
          textAlign: align,
          lineHeight: lineHeightOf(kind, content.lineHeight),
          ...(content.lines === 2
            ? { textWrap: 'balance' as const, ...(haloColor ? {} : TWO_LINE_CLAMP) }
            : { whiteSpace: 'nowrap' as const, overflow: 'hidden', textOverflow: 'ellipsis', padding: `${TEXT_STYLES[kind].descenders}em 0` }),
          // Not clipped: the halo is larger than the words.
          ...(haloColor ? { textShadow: haloStrength > 0 ? halo(haloColor, haloAround, haloStrength) : undefined, overflow: 'visible' } : {}),
        }}
      >
        {marker ? <span style={{ color: accent, marginRight: '0.45em' }}>{marker}</span> : null}
        {plate ? <OnPlate plate={plate}><TypedText text={content.text} letters={letters} /></OnPlate> : <TypedText text={content.text} letters={letters} />}
      </span>
    );
  }
  if (content.kind === 'text' && content.style === 'body') {
    return (
      <span
        data-text-kind="body"
        style={{
          width: '100%',
          fontSize: byHand?.size ?? TEXT_STYLES.body.size,
          fontWeight: byHand?.weight === 'bold' ? LOOK_WEIGHTS.bold : TEXT_STYLES.body.weight,
          lineHeight: lineHeightOf('body', content.lineHeight),
          color: ownInk ?? muted,
          textAlign: align,
          // The lines its box holds, as the body-cut check counts them.
          ...(height !== undefined ? clampTo(bodyLines(height, content.lineHeight, byHand?.size)) : {}),
        }}
      >
        <TypedText text={content.text} letters={letters} />
      </span>
    );
  }
  if (content.kind === 'text') {
    return (
      <span data-text-kind="statement" style={{ fontSize: 'inherit', fontWeight: textWeight('statement', weight), color: ink, textAlign: byHand?.align ?? 'center', lineHeight: lineHeightOf('statement', content.lineHeight), ...(content.lines === 2 ? { textWrap: 'balance' as const, ...TWO_LINE_CLAMP } : {}) }}>
        <TypedText text={content.text} letters={letters} />
      </span>
    );
  }
  if (content.kind === 'copy') {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          justifyContent: 'center',
          gap: 28,
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
        }}
      >
        <span style={{ fontSize: 64, fontWeight: 700, color: ink }}>{content.title}</span>
        <span style={{ fontSize: 32, lineHeight: 1.35, color: muted }}>{content.body}</span>
      </div>
    );
  }
  if (content.kind === 'icon') {
    return <IconFace icon={content.icon} accent={accent} shape={iconShape} />;
  }
  if (content.kind === 'chapter') {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          justifyContent: 'center',
          gap: 24,
          padding: 48,
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
        }}
      >
        <Badge accent={accent} icon={content.icon} size={120} />
        <span style={{ fontSize: 56, fontWeight: 700, color: ink }}>{content.title}</span>
        <span style={{ fontSize: 28, lineHeight: 1.35, color: muted }}>{content.body}</span>
      </div>
    );
  }
  if (content.kind === 'detail') {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          justifyContent: 'center',
          gap: 28,
          padding: 56,
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
        }}
      >
        <Badge accent={accent} icon={content.icon} size={96} />
        <span style={{ fontSize: 64, fontWeight: 700, color: ink }}>{content.title}</span>
        <span style={{ fontSize: 32, lineHeight: 1.35, color: muted }}>{content.body}</span>
      </div>
    );
  }
  if (layout === 'row') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 36, padding: '0 48px', width: '100%' }}>
        <Badge accent={accent} icon={content.icon} size={88} />
        <span style={{ fontSize: 42, fontWeight: 650, color: ink }}>{content.label}</span>
      </div>
    );
  }
  return (
    <>
      <Badge accent={accent} icon={content.icon} size={120} />
      <span style={{ fontSize: 48, fontWeight: 650, color: ink }}>{content.label}</span>
    </>
  );
}

function Badge({ accent, icon, size }: { accent: string; icon: string; size: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: 999,
        background: accent,
        display: 'grid',
        placeItems: 'center',
        flex: '0 0 auto',
      }}
    >
      <IconGlyph icon={icon} />
    </span>
  );
}

/** A glyph with no backdrop fills more of its box: this is its scale over a framed glyph. */
const PLAIN_SCALE = 1.8;
const ICON_RADIUS: Record<IconShape, string> = { circle: '50%', rounded: '24%', square: '6%', outline: '50%', plain: '0' };

/**
 * An icon on its backdrop. Filled shapes put a white glyph on the tone colour;
 * `outline` and `plain` draw the glyph in the tone colour (a plain glyph fills
 * more of its box, since no backdrop frames it). In a box that is not square, such as
 * a row of a group, the icon is the largest square in its middle, so a circle stays round.
 */
function IconFace({ icon, accent, shape }: { icon: string; accent: string; shape: IconShape }) {
  const filled = shape === 'circle' || shape === 'rounded' || shape === 'square';
  return (
    <span style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', containerType: 'size' }}>
      <span
        style={{
          width: 'min(100cqw, 100cqh)',
          height: 'min(100cqw, 100cqh)',
          borderRadius: ICON_RADIUS[shape],
          background: filled ? accent : 'transparent',
          border: shape === 'outline' ? `6px solid ${accent}` : undefined,
          boxSizing: 'border-box',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <span
          style={{
            width: '100%',
            height: '100%',
            display: 'grid',
            placeItems: 'center',
            transform: shape === 'plain' ? `scale(${PLAIN_SCALE})` : undefined,
          }}
        >
          <IconGlyph icon={icon} fit {...(filled ? {} : { color: accent })} />
        </span>
      </span>
    </span>
  );
}

/**
 * Text typed in letter by letter. The letters still to come keep their place
 * (hidden), so the line never reflows; the newest letter fades in.
 */
function TypedText({ text, letters }: { text: string; letters: number | undefined }) {
  if (letters == null || letters >= 1) return <>{text}</>;
  const exact = letters * text.length;
  const shown = Math.floor(exact);
  return (
    <>
      {text.slice(0, shown)}
      <span style={{ opacity: exact - shown }}>{text.slice(shown, shown + 1)}</span>
      <span style={{ opacity: 0 }}>{text.slice(shown + 1)}</span>
    </>
  );
}
