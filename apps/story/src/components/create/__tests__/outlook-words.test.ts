import { describe, expect, it } from 'vitest';
import { ADVISED_SEGMENTS } from '@/lib/storyboard-estimate';
import { nothingTickedLine, outlookLines, type OutlookBase } from '../outlook-words';
import type { RunOutlook } from '../scene-ticks';
import { rowOf } from './scene-rows';

const outlook = (over: Partial<RunOutlook> = {}): RunOutlook => ({ sceneIds: ['scene-1'], segments: 2, shape: null, notMade: [], kept: 0, keptOld: [], keptLayout: [], approved: [], noted: [], removed: 0, ...over });
const base = (over: Partial<OutlookBase> = {}): OutlookBase => ({ id: 'v3', isDraft: false, newestId: 'v3', keptStyles: [], newLook: { colours: false, font: false }, ...over });
const OLD_STYLE: OutlookBase['keptStyles'] = [{ number: 2, words: 'the style Business' }];
const NOTHING = { warnings: [], lines: [], details: [] };

describe('outlookLines', () => {
  it('says nothing for a first run, and nothing while nothing is ticked', () => {
    expect(outlookLines(outlook(), null)).toEqual(NOTHING);
    expect(outlookLines(outlook({ sceneIds: [], kept: 2, keptOld: [2], removed: 1 }), base({ keptStyles: OLD_STYLE }))).toEqual(NOTHING);
  });

  it('warns of approved scenes that are made again', () => {
    expect(outlookLines(outlook({ approved: [1] }), base()).warnings).toEqual(['Scene 1 has approved key frames. They will be made again.']);
    expect(outlookLines(outlook({ approved: [1, 3] }), base()).warnings).toEqual(['Scenes 1 and 3 have approved key frames. They will be made again.']);
  });

  it('warns of a long run only above the advised number of segments', () => {
    expect(outlookLines(outlook({ segments: ADVISED_SEGMENTS }), null).warnings).toEqual([]);
    expect(outlookLines(outlook({ segments: ADVISED_SEGMENTS + 1 }), null).warnings).toEqual([
      'This is a lot for one run. It is safer to tick fewer scenes and make the rest after them.',
    ]);
  });

  it('names the moves too on an animated draft', () => {
    const draft = base({ isDraft: true });
    expect(outlookLines(outlook({ kept: 1 }), draft).details).toEqual(['Only the move into a kept scene that follows another scene than before is made again.']);
    expect(outlookLines(outlook(), draft).details).toEqual([]);
    expect(outlookLines(outlook({ kept: 1 }), draft).lines).toEqual(['1 scene keeps its key frames, moves, notes and approvals.']);
    expect(outlookLines(outlook({ kept: 2 }), draft).lines).toEqual(['2 scenes keep their key frames, moves, notes and approvals.']);
    expect(outlookLines(outlook(), draft).lines).toEqual(['This makes a whole new animated draft. Version v3 stays as it is.']);
  });

  it('says what is kept, or that everything is new', () => {
    expect(outlookLines(outlook({ kept: 1 }), base()).lines).toEqual(['1 scene keeps its key frames, notes and approvals.']);
    expect(outlookLines(outlook({ kept: 2 }), base()).lines).toEqual(['2 scenes keep their key frames, notes and approvals.']);
    expect(outlookLines(outlook(), base()).lines).toEqual(['This makes a whole new storyboard. Version v3 stays as it is.']);
  });

  it('has the details in singular', () => {
    expect(outlookLines(outlook({ kept: 1, keptOld: [2], noted: [1], removed: 1 }), base()).details).toEqual([
      'Scene 2 keeps the words it was made with.',
      'The notes on scene 1 stay in version v3 and are not sent.',
      '1 scene is no longer in the script. Its key frames stay in version v3.',
    ]);
  });

  it('has the details in plural, and none without its reason', () => {
    expect(outlookLines(outlook({ kept: 2, keptOld: [2, 4], noted: [1, 3], removed: 2 }), base()).details).toEqual([
      'Scenes 2 and 4 keep the words they were made with.',
      'The notes on scenes 1 and 3 stay in version v3 and are not sent.',
      '2 scenes are no longer in the script. Their key frames stay in version v3.',
    ]);
    expect(outlookLines(outlook({ kept: 1 }), base()).details).toEqual([]);
  });

  it('says from which version it starts when that is not the newest one, before what is kept', () => {
    expect(outlookLines(outlook({ kept: 1 }), base({ newestId: 'v5' })).lines).toEqual(['Starts from version v3, not from the newest one (v5).', '1 scene keeps its key frames, notes and approvals.']);
    expect(outlookLines(outlook(), base({ newestId: 'v5' })).lines).toEqual(['This makes a whole new storyboard. Version v3 stays as it is.']);
  });

  it('says what of a new look the kept scenes get too', () => {
    const details = (kept: number, colours: boolean, font: boolean) => outlookLines(outlook({ kept }), base({ newLook: { colours, font } })).details;
    expect(details(2, true, false)).toEqual(['The kept scenes get the new colours too.']);
    expect(details(1, true, true)).toEqual(['The kept scene gets the new colours and font too.']);
    expect(details(2, false, true)).toEqual(['The kept scenes get the new font too.']);
    expect(details(0, true, true)).toEqual([]);
  });

  it('says that another shape keeps nothing, above every other line', () => {
    const shape = { from: '16:9', to: '9:16' } as const;
    const ALL = 'The story is 9:16 now, and the key frames of v3 are 16:9. Key frames cannot change their shape, so all scenes have to be made again.';
    const of = (over: Partial<RunOutlook>) => outlookLines(outlook({ shape, ...over }), base());
    expect(of({})).toEqual({ warnings: [ALL], lines: ['This makes a whole new storyboard. Version v3 stays as it is.'], details: [] });
    expect(of({ notMade: [4] }).warnings).toEqual([ALL, 'Scene 4 is not ticked: it has no key frames in 9:16 until you make it.']);
    expect(of({ notMade: [4, 5], approved: [1] }).warnings).toEqual([
      ALL,
      'Scenes 4 and 5 are not ticked: they have no key frames in 9:16 until you make them.',
      'Scene 1 has approved key frames. They will be made again.',
    ]);
    expect(of({ sceneIds: [], notMade: [1, 2] })).toEqual(NOTHING);
    expect(outlookLines(outlook({ shape }), null)).toEqual(NOTHING);
  });

  it('names the kept scenes with an old layout, after those with old words', () => {
    const details = (keptOld: number[], keptLayout: number[]) => outlookLines(outlook({ kept: 3, keptOld, keptLayout }), base()).details;
    expect(details([], [2])).toEqual(['Scene 2 keeps the layout it was made with.']);
    expect(details([1], [2, 3])).toEqual(['Scene 1 keeps the words it was made with.', 'Scenes 2 and 3 keep the layouts they were made with.']);
  });

  it('warns of kept scenes in another style or pace, but not when nothing is kept', () => {
    const warnings = (kept: number, keptStyles: OutlookBase['keptStyles']) => outlookLines(outlook({ kept }), base({ keptStyles })).warnings;
    expect(warnings(0, OLD_STYLE)).toEqual([]);
    expect(warnings(1, OLD_STYLE)).toEqual(['Scene 2 stays in the style Business. Tick it too for one style and pace in the whole story.']);
    expect(warnings(3, [...OLD_STYLE, { number: 3, words: 'the style Business' }, { number: 4, words: 'another pace' }])).toEqual([
      'Scenes 2 and 3 stay in the style Business. Tick them too for one style and pace in the whole story.',
      'Scene 4 stays in another pace. Tick it too for one style and pace in the whole story.',
    ]);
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
