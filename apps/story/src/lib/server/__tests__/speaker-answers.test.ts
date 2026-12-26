import { describe, expect, it } from 'vitest';
import { stagingOf } from '@visual-flow/story-core';
import { storyLayout } from '@/lib/story-format';
import { storyboardPlan } from '@/lib/storyboard-scenes';
import { isKnownIcon } from '../icons';
import { checkKeyFramesValue } from '../key-frames-story';
import { SPEAKER_STORIES } from './speaker-answers';

describe('a story with every layout of its shape', () => {
  it.each(SPEAKER_STORIES)('is assembled without a fault in $shape', ({ shape, scenes: script, answer }) => {
    const { segments, scenes, problems } = storyboardPlan(script);
    const layouts = script.map(({ staging }) => staging ?? { kind: 'content' as const });
    const layout = storyLayout(shape, scenes.map(({ first, last }, index) => ({ first, last, staging: layouts[index] ?? { kind: 'content' } })));

    const { project, sheet, faults } = checkKeyFramesValue(answer, segments.map((text, index) => ({ id: `s${index + 1}`, text })), 'speaker', { scenes, isKnownIcon, theme: 'midnight', layout });

    expect(problems).toEqual([]);
    expect(faults).toEqual([]);
    expect(sheet?.rows).toHaveLength(9);
    // One key frame per spoken line, each in the layout of its scene.
    const shown = sheet?.rows.map(({ snapshotId }) => stagingOf(project?.story.snapshots.find(({ id }) => id === snapshotId) ?? {}));
    expect(shown).toEqual(scenes.flatMap(({ first, last }, index) => Array.from({ length: last - first + 1 }, () => layouts[index])));
  });
});
