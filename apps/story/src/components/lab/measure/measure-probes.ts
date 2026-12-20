/**
 * The texts the accuracy check measures: every text of the twelve v3 stories as drawn and as every other kind and
 * weight, plus extra texts, and body line breaks at three widths; and the number and label of every stat. Pure. Text-and-fonts doc: `story/text-and-fonts.md`.
 */
import { measureStat, measureStyle, resolveWorldStates, statHeight, statText, textKindOf, twoLineBox } from '@visual-flow/story-core';
import type { FontId, LookWeight, MeasureStyle, SlotContent, StatContent, StatTextKind, TextKind, TextStyle } from '@visual-flow/story-core';
import { FRAME_AREA_IDS, frameAreaStory } from '@/components/frame-area-demos';
import type { FrameAreaId } from '@/components/frame-area-demos';

/** The text kinds a probe is drawn as: the stats' kinds are not texts of `SlotFace`. */
type ProbeKind = Exclude<TextKind, StatTextKind>;

export interface MeasureProbe {
  source: FrameAreaId | 'extra';
  elementId: string;
  text: string;
  kind: ProbeKind;
  look?: LookWeight;
  /** Height of the box of ONE line (box kinds: the size follows it; fixed kinds ignore it). */
  box: number;
  lines?: 2;
}
export interface MeasureVariant {
  kind: ProbeKind;
  look?: LookWeight;
}
export interface MeasureCase {
  probe: MeasureProbe;
  variant: MeasureVariant;
  isAsDrawn: boolean;
}
export interface WrapCase {
  probe: MeasureProbe;
  width: number;
}

export const CASE_VARIANTS: readonly MeasureVariant[] = [
  { kind: 'statement' },
  { kind: 'statement', look: 'regular' },
  { kind: 'statement', look: 'bold' },
  { kind: 'title' },
  { kind: 'title', look: 'regular' },
  { kind: 'title', look: 'bold' },
  { kind: 'caption' },
  { kind: 'caption', look: 'regular' },
  { kind: 'caption', look: 'bold' },
  { kind: 'body' },
  { kind: 'lane' },
];

/** Scripts, signs and breaks the v3 texts lack. */
export const EXTRA_TEXTS: readonly string[] = [
  'Квартальный обзор: выручка выросла на 12%',
  'Ελληνικά γράμματα και αριθμοί 2026',
  'Tiếng Việt có dấu',
  'Straße, Œuvre, Ångström, Łódź',
  '48,000 ÷ 52 weeks ≈ 923 a week · ½ off × 2',
  'well-known, state-of-the-art, North Rhine-Westphalia',
  'Before—after, 2020–2026, and/or, A/B tests',
  'MMMM WWWW iiii llll 0123456789',
  'Support requests answered over the year, by team and by month, with the share each team took on as the year went on',
  'Ligatures: office, flow, affinity; quotes “like this” and ‘this’',
  'Tabs\tand  double  spaces',
  'Supercalifragilisticexpialidocious',
];
export const EXTRA_BOX = 110;
export const WRAP_WIDTHS: readonly number[] = [240, 480, 720];

/** The height of an element in the first still where it shows (opacity above 0), else the first where it has a box. */
function heightOf(story: ReturnType<typeof frameAreaStory>['story'], elementId: string): number | null {
  const worlds = story.snapshots.map((snapshot) => resolveWorldStates(story.elements, snapshot.states)[elementId]);
  const state = worlds.find((world) => world !== undefined && world.opacity > 0) ?? worlds.find((world) => world !== undefined);
  return state ? state.height : null;
}

function storyProbes(source: FrameAreaId): MeasureProbe[] {
  const { story } = frameAreaStory(source);
  const probes: MeasureProbe[] = [];
  for (const element of story.elements) {
    const { content } = element;
    if (content.kind !== 'text' && content.kind !== 'lane') continue;
    const height = heightOf(story, element.id);
    if (height === null) continue;
    const isTwoLines = content.kind === 'text' && content.lines === 2;
    const base = { source, elementId: element.id, box: height / (isTwoLines && content.kind === 'text' ? twoLineBox(content.lineHeight) : 1) };
    if (content.kind === 'lane') probes.push({ ...base, text: content.title, kind: 'lane' });
    else {
      const look = element.look?.weight;
      probes.push({ ...base, text: content.text, kind: textKindOf(content), ...(look ? { look } : {}), ...(isTwoLines ? { lines: 2 as const } : {}) });
    }
  }
  return probes;
}

/** Every text and lane title of the twelve v3 stories, then the extra texts. */
export function referenceProbes(): MeasureProbe[] {
  const extras = EXTRA_TEXTS.map((text, index): MeasureProbe => ({ source: 'extra', elementId: `x${index + 1}`, text, kind: 'body', box: EXTRA_BOX }));
  return [...FRAME_AREA_IDS.flatMap(storyProbes), ...extras];
}

/** Per probe, the as-drawn case, then every variant that differs from it in kind or look. */
export function measureCases(probes: readonly MeasureProbe[]): MeasureCase[] {
  return probes.flatMap((probe) => {
    const drawn: MeasureVariant = { kind: probe.kind, ...(probe.look ? { look: probe.look } : {}) };
    const others = CASE_VARIANTS.filter((variant) => variant.kind !== drawn.kind || variant.look !== drawn.look);
    return [{ probe, variant: drawn, isAsDrawn: true }, ...others.map((variant) => ({ probe, variant, isAsDrawn: false }))];
  });
}

/** Every probe at each wrap width, measured as `body`. */
export function wrapCases(probes: readonly MeasureProbe[]): WrapCase[] {
  return probes.flatMap((probe) => WRAP_WIDTHS.map((width) => ({ probe, width })));
}

export function variantLabel(variant: MeasureVariant): string {
  return variant.look ? `${variant.kind}/${variant.look}` : variant.kind;
}

export function caseLabel({ probe, variant }: MeasureCase): string {
  return `${probe.source}/${probe.elementId} · ${variantLabel(variant)} · "${probe.text.slice(0, 40)}"`;
}

/** The style the stage draws the case in, with no room (`{ slack: 1 }`), so a measurer gives the words. */
export function caseStyle(probe: MeasureProbe, variant: MeasureVariant, font: FontId): MeasureStyle {
  return measureStyle(variant.kind, font, { box: probe.box, look: variant.look }, { slack: 1 });
}

/** What the stage's `SlotFace` is given for a text drawn as `kind`. */
export function caseContent(probe: MeasureProbe, kind: ProbeKind): SlotContent {
  if (kind === 'lane') return { kind: 'lane', title: probe.text };
  if (kind === 'statement') return { kind: 'text', text: probe.text };
  const style: TextStyle = kind;
  return { kind: 'text', text: probe.text, style };
}

export interface StatProbe {
  source: FrameAreaId | 'extra';
  elementId: string;
  content: StatContent;
}

const extraStat = (stat: Omit<StatContent, 'kind' | 'sizedBy' | 'label'> & { label?: string }): StatContent => ({ kind: 'stat', label: '', sizedBy: 'box', ...stat });

/** Numbers and labels the v3 stats lack: long and short numbers, a decimal, ones only (the narrowest digit), Cyrillic. */
export const EXTRA_STATS: readonly StatContent[] = [
  extraStat({ value: 1234567, prefix: '$' }),
  extraStat({ value: 0.5, decimals: 1, suffix: '%' }),
  extraStat({ value: 1111, label: 'ones only' }),
  extraStat({ value: 8080, suffix: ' px' }),
  extraStat({ value: 42, label: 'Квартальный рост' }),
];

/** Only what the words of a stat depend on: no `width` and no `labelLines`, so each is measured on one line at its natural size. */
function statWords({ value, label, prefix, suffix, decimals, sizedBy }: StatContent): StatContent {
  return { kind: 'stat', value, label, sizedBy, ...(prefix !== undefined ? { prefix } : {}), ...(suffix !== undefined ? { suffix } : {}), ...(decimals !== undefined ? { decimals } : {}) };
}

/** Every stat that follows its box (`sizedBy: 'box'`) in the twelve v3 stories, then the extra stats. */
export function statProbes(): StatProbe[] {
  const stories = FRAME_AREA_IDS.flatMap((source) =>
    frameAreaStory(source).story.elements.flatMap(({ id, content }) => (content.kind === 'stat' && content.sizedBy === 'box' ? [{ source, elementId: id, content: statWords(content) }] : [])),
  );
  const extras = EXTRA_STATS.map((content, index): StatProbe => ({ source: 'extra', elementId: `s${index + 1}`, content }));
  return [...stories, ...extras];
}

export const STAT_PARTS = ['stat-number', 'stat-label'] as const satisfies readonly StatTextKind[];

/** The words of one part: the number at its final value, or the label. */
export function statPartText(content: StatContent, part: StatTextKind): string {
  return part === 'stat-number' ? statText(content) : content.label;
}

/** The style the stage draws a part in at natural size, with no room (`{ slack: 1 }`), so a measurer gives the words. */
export function statCaseStyle(part: StatTextKind, font: FontId): MeasureStyle {
  return measureStyle(part, font, {}, { slack: 1 });
}

/** A box in which the stage draws a stat at natural size with one label line: its natural height, and twice its estimated width. */
export function statProbeBox(content: StatContent): { width: number; height: number } {
  return { width: 2 * measureStat(content).size.width, height: statHeight(content) };
}
