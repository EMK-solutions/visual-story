import { describe, expect, it } from 'vitest';
import { ADVISED_SEGMENTS } from '@/lib/storyboard-estimate';
import { nothingTickedLine, outlookLines } from '../outlook-words';
import type { RunOutlook } from '../scene-ticks';
import { rowOf } from './scene-rows';

const outlook = (over: Partial<RunOutlook> = {}): RunOutlook => ({ sceneIds: ['scene-1'], segments: 2, kept: 0, keptOld: [], approved: [], noted: [], removed: 0, ...over });
const NOTHING = { warnings: [], lines: [], details: [] };

describe('outlookLines', () => {
  it('says nothing for a first run, and nothing while nothing is ticked', () => {
    expect(outlookLines(outlook(), null, false)).toEqual(NOTHING);
    expect(outlookLines(outlook({ sceneIds: [], kept: 2, keptOld: [2], removed: 1 }), 'v3', true)).toEqual(NOTHING);
  });

  it('warns of approved scenes that are made again', () => {
    expect(outlookLines(outlook({ approved: [1] }), 'v3', false).warnings).toEqual(['Scene 1 has approved key frames. They will be made again.']);
    expect(outlookLines(outlook({ approved: [1, 3] }), 'v3', false).warnings).toEqual(['Scenes 1 and 3 have approved key frames. They will be made again.']);
  });

  it('warns of a long run only above the advised number of segments', () => {
    expect(outlookLines(outlook({ segments: ADVISED_SEGMENTS }), null, false).warnings).toEqual([]);
    expect(outlookLines(outlook({ segments: ADVISED_SEGMENTS + 1 }), null, false).warnings).toEqual([
      'This is a lot for one run. It is safer to tick fewer scenes and make the rest after them.',
    ]);
  });

  it('says what is kept, or that everything is new', () => {
    expect(outlookLines(outlook({ kept: 1 }), 'v3', false).lines).toEqual(['1 scene keeps its key frames, notes and approvals.']);
    expect(outlookLines(outlook({ kept: 2 }), 'v3', false).lines).toEqual(['2 scenes keep their key frames, notes and approvals.']);
    expect(outlookLines(outlook(), 'v3', false).lines).toEqual(['This makes a whole new storyboard. Version v3 stays as it is.']);
  });

  it('has the details in singular', () => {
    expect(outlookLines(outlook({ kept: 1, keptOld: [2], noted: [1], removed: 1 }), 'v3', true).details).toEqual([
      'Scene 2 keeps the words it was made with.',
      'The notes on scene 1 stay in version v3 and are not sent.',
      '1 scene is no longer in the script. Its key frames stay in version v3.',
      'Style or pace changed. Only the ticked scenes get it.',
    ]);
  });

  it('has the details in plural, and none without its reason', () => {
    expect(outlookLines(outlook({ kept: 2, keptOld: [2, 4], noted: [1, 3], removed: 2 }), 'v3', false).details).toEqual([
      'Scenes 2 and 4 keep the words they were made with.',
      'The notes on scenes 1 and 3 stay in version v3 and are not sent.',
      '2 scenes are no longer in the script. Their key frames stay in version v3.',
    ]);
    expect(outlookLines(outlook({ kept: 1 }), 'v3', false).details).toEqual([]);
  });

  it('says nothing of a new style when nothing is kept', () => {
    expect(outlookLines(outlook(), 'v3', true).details).toEqual([]);
  });
});

describe('nothingTickedLine', () => {
  it('asks for a tick, or says that all is made', () => {
    expect(nothingTickedLine([rowOf(1, 'approved'), rowOf(2, 'no-key-frames')])).toBe('Tick at least one scene.');
    expect(nothingTickedLine([rowOf(1, 'approved'), rowOf(2, 'no-words')])).toBe('Tick at least one scene.');
    expect(nothingTickedLine([rowOf(1, null)])).toBe('Tick at least one scene.');
    expect(nothingTickedLine([rowOf(1, 'approved'), rowOf(2, 'needs-review')])).toBe('Every scene has key frames that fit the script. Tick a scene to make it again.');
  });

  it('says nothing without scenes', () => {
    expect(nothingTickedLine([])).toBeNull();
  });
});
