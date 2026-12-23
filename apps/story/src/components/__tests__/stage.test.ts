import { DEMO_FRAME, SCHEMA_VERSION, VERTICAL_FRAME, stateAt, type Element, type ElementState, type Project } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SlotFace } from '../SlotFace';
import { Stage } from '../Stage';

vi.mock('@visual-flow/story-core', async (importOriginal) => {
  const core = await importOriginal<typeof import('@visual-flow/story-core')>();
  return { ...core, stateAt: vi.fn(core.stateAt) };
});

const BOX: ElementState = { x: 100, y: 100, width: 600, height: 300, opacity: 1 };
const PART: ElementState = { x: 0.1, y: 0.1, width: 0.8, height: 0.2, opacity: 1 };

function projectOf(elements: Element[]): Project {
  const states = Object.fromEntries(elements.map(({ id, parentId }) => [id, parentId ? PART : BOX]));
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: [{ id: 'seg', text: 'One line.' }] },
    story: { id: 'one', elements, snapshots: [{ id: 'a', title: 'A', states }], sceneIds: ['s'], scenes: { s: { id: 's', title: 'S', beats: [{ id: 'b', snapshotId: 'a', speechSegmentId: 'seg' }] } }, transitions: [] },
  };
}

const stage = (elements: Element[], wholeText = false): string => renderToStaticMarkup(createElement(Stage, { project: projectOf(elements), timeSeconds: 0.5, wholeText }));
/** The markup of one element, its style first. */
const partOf = (html: string, id: string): string => html.split('<article ').find((part) => part.includes(`data-element-id="${id}"`)) ?? '';

describe('Stage', () => {
  it('draws the edge of a box lighter than its palette colour, so a blue one stands off the dark stage', () => {
    const box: Element = { id: 'box', tone: 'primary', content: { kind: 'group', titleId: 'box-title' } };
    const title: Element = { id: 'box-title', parentId: 'box', content: { kind: 'text', text: 'Sensors' } };
    expect(partOf(stage([box, title]), 'box')).toMatch(/border:3px solid color-mix\(in srgb, color-mix\(in srgb, #2563eb \d+%, white\)/);
  });

  it('draws a caption lighter than the title above it', () => {
    const html = stage([
      { id: 'card', content: { kind: 'card', titleId: 'title', captionId: 'caption' } },
      { id: 'title', parentId: 'card', content: { kind: 'text', text: 'Maria', style: 'title', tone: 'dark' } },
      { id: 'caption', parentId: 'card', content: { kind: 'text', text: 'Head of People', style: 'caption', tone: 'dark' } },
    ]);
    expect(partOf(html, 'caption')).toContain('color-mix(in srgb, #0f172a 80%, transparent)');
    expect(partOf(html, 'caption')).toContain('text-align:left');
    expect(partOf(html, 'title')).toContain('color:#0f172a');
  });

  it('draws a list without a surface without paper, its words for the dark stage', () => {
    const list = (surface?: 'none'): Element[] => [
      { id: 'list', content: { kind: 'list', titleId: 'name', ...(surface ? { surface } : {}) } },
      { id: 'name', parentId: 'list', content: { kind: 'text', text: 'Causes', style: 'title' } },
    ];
    expect(partOf(stage(list()), 'list')).toContain('background:linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%)');
    expect(partOf(stage(list('none')), 'list')).toContain('background:transparent');
    expect(partOf(stage(list('none')), 'list')).toContain('box-shadow:none');
    expect(partOf(stage(list('none')), 'name')).toContain('color:#f8fafc');
  });

  it('draws a text of a stop that may take two lines from the side of its dot, so one line alone stands next to it', () => {
    const text = (id: string, lines?: 2): Element => ({ id, parentId: 'stop', content: { kind: 'text', text: 'Review with the team', style: 'title', ...(lines ? { lines } : {}) } });
    const card = (variant: 'stop' | 'icon-top'): Element => ({ id: 'stop', content: { kind: 'card', variant, titleId: 'title', captionId: 'caption' } });
    const html = stage([card('stop'), text('title', 2), text('caption', 2)]);
    expect(partOf(html, 'title')).toMatch(/justify-content:flex-start;padding:0\.29\d*em 0/);
    expect(partOf(html, 'caption')).toMatch(/justify-content:flex-end;padding:0\.29\d*em 0/);
    expect(partOf(html, 'title')).toContain('box-sizing:border-box');
    expect(partOf(stage([card('stop'), text('title')]), 'title')).toContain('justify-content:center');
    expect(partOf(stage([card('icon-top'), text('title', 2)]), 'title')).toContain('justify-content:center');
  });

  it('draws a label under an icon from the top of its box, and its caption after the lines it takes', () => {
    const text = (id: string, words: string, style: 'title' | 'caption', lines?: 2): Element => ({ id, parentId: 'card', content: { kind: 'text', text: words, style, ...(lines ? { lines } : {}) } });
    const parts = (lines?: 2): Element[] => [
      { id: 'card', content: { kind: 'card', variant: 'icon-top', iconId: 'icon', titleId: 'title', captionId: 'caption' } },
      { id: 'icon', parentId: 'card', content: { kind: 'icon', icon: 'lucide:database' } },
      text('title', 'Connect data', 'title', lines),
      text('caption', 'Two weeks', 'caption'),
    ];
    const below = (y: number) => {
      const project = projectOf(parts(2));
      const states = project.story.snapshots[0]!.states;
      return { ...project, story: { ...project.story, snapshots: [{ ...project.story.snapshots[0]!, states: { ...states, title: { ...PART, y }, caption: { ...PART, y: y + 0.2 } } }] } };
    };
    const html = renderToStaticMarkup(createElement(Stage, { project: below(0.4), timeSeconds: 0.5 }));
    expect(partOf(html, 'title')).toMatch(/justify-content:flex-start;padding-top:0\.38\d*em/);
    // The label once more, unseen, takes as many lines as the browser gives the real one.
    expect(partOf(html, 'caption')).toMatch(/<span aria-hidden="true" style="visibility:hidden[^>]*margin-top:-2\.3em[^>]*>Connect data<\/span>/);
    expect(partOf(html, 'caption')).toContain('overflow:visible');
    const beside = renderToStaticMarkup(createElement(Stage, { project: below(0.1), timeSeconds: 0.5 }));
    expect(partOf(beside, 'title')).toContain('justify-content:center');
    expect(partOf(beside, 'caption')).not.toContain('aria-hidden');
    expect(partOf(stage(parts()), 'title')).toContain('justify-content:center');
  });

  it('slides the words from the middle to the left as the icon goes from over them to beside them', () => {
    const elements: Element[] = [
      { id: 'card', content: { kind: 'card', variant: 'icon-left', iconId: 'icon', titleId: 'title' } },
      { id: 'icon', parentId: 'card', content: { kind: 'icon', icon: 'lucide:database' } },
      { id: 'title', parentId: 'card', content: { kind: 'text', text: 'Connect data', style: 'title' } },
    ];
    const titleAt = (y: number): string => {
      const project = projectOf(elements);
      const [still] = project.story.snapshots;
      return partOf(renderToStaticMarkup(createElement(Stage, { project: { ...project, story: { ...project.story, snapshots: [{ ...still!, states: { ...still!.states, title: { ...PART, y } } }] } }, timeSeconds: 0.5 })), 'title');
    };
    expect(titleAt(0.4)).toContain('text-align:center');
    expect(titleAt(0.1)).toContain('text-align:left');
    expect(titleAt(0.25)).toMatch(/align-items:flex-start[^]*left:25\.?\d*%;transform:translateX\(-25\.?\d*%\)/);
  });

  it('shows how far a number has counted, and all of it in a still at rest', () => {
    const elements: Element[] = [{ id: 'sum', content: { kind: 'stat', value: 1200, label: 'Orders' } }];
    const real = stateAt(projectOf(elements), 0.5);
    vi.mocked(stateAt).mockReturnValue({ ...real, elements: real.elements.map((element) => ({ ...element, counted: 0.5 })) });
    expect(stage(elements)).toContain('>600<');
    expect(stage(elements, true)).toContain('>1,200<');
  });

  it('says the shape of its story, whatever it stands in', () => {
    const vertical = renderToStaticMarkup(createElement(Stage, { project: { ...projectOf([]), frame: VERTICAL_FRAME }, timeSeconds: 0.5 }));
    expect(stage([])).toMatch(/data-testid="stage" style="--stage-ratio:16 \/ 9;--stage-width:1920px;--stage-height:1080px;/);
    expect(vertical).toMatch(/data-testid="stage" style="--stage-ratio:9 \/ 16;--stage-width:1080px;--stage-height:1920px;/);
  });

  it('gives a story without a speaker the whole output, and draws nobody', () => {
    const html = stage([{ id: 'name', content: { kind: 'text', text: 'Plan' } }]);
    expect(html).toContain('<div class="stage-viewport" data-testid="viewport" style="left:0;top:0;width:1920px;height:1080px"><div data-testid="camera"');
    expect(html).not.toContain('data-testid="speaker"');
  });
});

describe('SlotFace', () => {
  const face = (props: Partial<Parameters<typeof SlotFace>[0]> & Pick<Parameters<typeof SlotFace>[0], 'content'>): string => renderToStaticMarkup(createElement(SlotFace, { accent: '#123456', ...props }));

  it('draws a stat with its number, its tweened value and its decimals', () => {
    const content = { kind: 'stat', value: 2.5, label: 'Growth', prefix: '+', suffix: '%', decimals: 1 } as const;
    expect(face({ content })).toContain('+2.5%');
    expect(face({ content, value: 1 })).toContain('+1.0%');
    expect(face({ content, counted: 0 })).toContain('+0.0%');
  });

  it('draws a chip with its icon and word', () => {
    expect(face({ content: { kind: 'chip', text: 'Blocked', icon: 'lucide:flag' } })).toMatch(/<svg[^]*Blocked/);
  });

  it('draws the icon of a chip that follows its box as large as its word', () => {
    expect(face({ content: { kind: 'chip', text: 'Blocked', icon: 'lucide:flag', sizedBy: 'box' }, height: 52 })).toMatch(/width:28px[^]*<svg[^>]*width="100%"/);
  });

  it('gives a number that stands beside one with a long caption the same room for its own', () => {
    const html = face({ content: { kind: 'stat', value: 48, label: 'Visits', sizedBy: 'box', labelLines: 2 }, height: 414 });
    expect(html).toContain('font-size:150px');
    expect(html).toContain('min-height:');
  });
});
