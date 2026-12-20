import { assembleKeyFrames, blendSnapshots, DEFAULT_PALETTE, holdStart, KEY_FRAMES_VARIANTS_FIXTURE, type Project } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Stage } from '../Stage';
import { wordColor } from '../theme';

function assembled(): Project {
  const answer = JSON.parse(JSON.stringify(KEY_FRAMES_VARIANTS_FIXTURE.answer)) as unknown;
  const { project } = assembleKeyFrames(answer, KEY_FRAMES_VARIANTS_FIXTURE.segments, 'variants');
  if (project === null) throw new Error('The variants fixture did not assemble.');
  return project;
}

const PROJECT = assembled();
const ACCENT = DEFAULT_PALETTE.accent;

/** The decoded style attribute of each element's article. */
function articleStyles(html: string): Map<string, string> {
  const styles = new Map<string, string>();
  for (const tag of html.match(/<article [^>]*>/g) ?? []) {
    const id = /data-element-id="([^"]*)"/.exec(tag)?.[1];
    const style = /style="([^"]*)"/.exec(tag)?.[1];
    if (id !== undefined && style !== undefined) styles.set(id, style.replaceAll('&#x27;', "'"));
  }
  return styles;
}
const heldIn = (snapshotId: string): Map<string, string> =>
  articleStyles(renderToStaticMarkup(createElement(Stage, { project: PROJECT, timeSeconds: (holdStart(PROJECT, snapshotId) ?? Number.NaN) + 0.2 })));
const posed = (progress: number): Map<string, string> =>
  articleStyles(renderToStaticMarkup(createElement(Stage, { project: PROJECT, timeSeconds: 0, pose: { fromSnapshotId: 'k2', toSnapshotId: 'k3', progress } })));
/** The width of the solid edge a style draws, or null. */
const edgeWidth = (style: string | undefined): number | null => {
  const match = /border:([\d.]+)px solid/.exec(style ?? '');
  return match?.[1] === undefined ? null : Number(match[1]);
};

describe('the stage draws the look a picture picks (TT P5.3)', () => {
  it('draws the active edge and shadow on the marked step of k2, and the group edge on the others', () => {
    const styles = heldIn('k2');
    expect(styles.get('packed')).toContain(`border:8px solid ${ACCENT}`);
    expect(styles.get('packed')).toContain('box-shadow:0 6px 16px rgba(0, 0, 0, 0.3)');
    expect(styles.get('shipped')).toContain('border:3px solid');
  });

  it('blends the edge from one step to the next in a pose between k2 and k3', () => {
    const shares = (progress: number) =>
      ['packed', 'shipped'].map((id) => blendSnapshots(PROJECT, 'k2', 'k3', progress).elements.find((frame) => frame.elementId === id)?.lookMove?.share);
    const progress = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8].find((each) => shares(each).every((share) => share !== undefined && share > 0 && share < 1));
    if (progress === undefined) throw new Error('No pose where both steps are between two looks.');
    const styles = posed(progress);
    for (const id of ['packed', 'shipped']) {
      const width = edgeWidth(styles.get(id));
      expect(width).not.toBeNull();
      expect(width).toBeGreaterThan(3);
      expect(width).toBeLessThan(8);
    }
  });

  /** The decoded style of the caption inside an element's article. */
  const captionStyle = (html: string, id: string): string => {
    const article = new RegExp(`<article [^>]*data-element-id="${id}"[^>]*>[\\s\\S]*?</article>`).exec(html)?.[0] ?? '';
    return (/data-text-kind="caption" style="([^"]*)"/.exec(article)?.[1] ?? '').replaceAll('&#x27;', "'");
  };
  const ACCENT_WORDS = wordColor(PROJECT, ACCENT);
  const heldHtml = (snapshotId: string): string => renderToStaticMarkup(createElement(Stage, { project: PROJECT, timeSeconds: (holdStart(PROJECT, snapshotId) ?? Number.NaN) + 0.2 }));

  it('draws the words of a part in the tone its variant picks (TT P5.fix)', () => {
    expect(captionStyle(heldHtml('k2'), 'packed--number')).toContain(ACCENT_WORDS);
    expect(captionStyle(heldHtml('k1'), 'packed--number')).not.toContain(ACCENT_WORDS);
    const shareOf = (progress: number) => blendSnapshots(PROJECT, 'k2', 'k3', progress).elements.find((frame) => frame.elementId === 'packed--number')?.lookMove?.share;
    const progresses = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
    const early = progresses.find((each) => (shareOf(each) ?? 1) > 0 && (shareOf(each) ?? 1) < 0.5);
    const late = progresses.find((each) => (shareOf(each) ?? 0) >= 0.5 && (shareOf(each) ?? 1) < 1);
    if (early === undefined || late === undefined) throw new Error('No pose in the move of the number.');
    const posedHtml = (progress: number) => renderToStaticMarkup(createElement(Stage, { project: PROJECT, timeSeconds: 0, pose: { fromSnapshotId: 'k2', toSnapshotId: 'k3', progress } }));
    expect(captionStyle(posedHtml(early), 'packed--number')).toContain(ACCENT_WORDS);
    expect(captionStyle(posedHtml(late), 'packed--number')).not.toContain(ACCENT_WORDS);
  });

  it('blends a fill from nothing on a group without paper (TT P5.fix)', () => {
    const bare: Project = { ...PROJECT, story: { ...PROJECT.story, elements: PROJECT.story.elements.map((element) => (element.id === 'packed' ? { ...element, look: { ...element.look, surface: 'none' } } : element)) } };
    const share = (progress: number) => blendSnapshots(bare, 'k2', 'k3', progress).elements.find((frame) => frame.elementId === 'packed')?.lookMove?.share ?? 1;
    const progress = [0.2, 0.3, 0.4, 0.5, 0.6].find((each) => share(each) > 0 && share(each) < 0.5);
    if (progress === undefined) throw new Error('No early pose of the move.');
    const styles = articleStyles(renderToStaticMarkup(createElement(Stage, { project: bare, timeSeconds: 0, pose: { fromSnapshotId: 'k2', toSnapshotId: 'k3', progress } })));
    expect(styles.get('packed')).toContain(DEFAULT_PALETTE.neutral);
  });

  it('draws no picked edge in k1', () => {
    for (const style of heldIn('k1').values()) expect(edgeWidth(style)).not.toBe(8);
  });
});
