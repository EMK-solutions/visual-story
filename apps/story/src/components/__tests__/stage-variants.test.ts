import { assembleKeyFrames, blendSnapshots, DEFAULT_PALETTE, holdStart, KEY_FRAMES_VARIANTS_FIXTURE, type Project } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Stage } from '../Stage';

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

  it('draws no picked edge in k1', () => {
    for (const style of heldIn('k1').values()) expect(edgeWidth(style)).not.toBe(8);
  });
});
