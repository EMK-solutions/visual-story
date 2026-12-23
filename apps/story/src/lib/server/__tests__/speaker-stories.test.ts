import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { VERTICAL_FRAME, resolveTimeline, projectDuration, resolveWorldStates, sameStaging, speakerAt, speakerOf, stagingOf, stateAt, themePresetOf, type Project, type Snapshot, type Staging, type ViewBox } from '@visual-flow/story-core';
import { isFrameAreaId } from '@/components/frame-area-demos';
import { SPEAKER_IDS, SPEAKER_STORIES, isHandAnswerId, isSpeakerId, speakerStory, type SpeakerId } from '@/components/speaker-demos';
import { compileHandStory, compileSpeakerStory, frameAreasDir, handStoryDir } from '../frame-areas';
import { isKnownIcon } from '../icons';

const LEFT: Staging = { kind: 'beside', side: 'left', share: 60 };
const CONTENT: Staging = { kind: 'content' };
const SPEAKER: Staging = { kind: 'speaker' };
const BELOW: Staging = { kind: 'stacked', speaker: 'bottom', share: 50 };
const CORNER: Staging = { kind: 'over', corner: 'bottom-left' };

interface Expected {
  /** What is said, one line per segment (P2-player.md, D10). */
  words: string[];
  /** The key pictures in order, each with its layout. */
  layouts: Array<[string, Staging]>;
  /** How often the layout changes. */
  layoutChanges: number;
  /** The elements that stay, and the pictures in which each is seen. */
  stays: Record<string, string[]>;
  /** Elements that may lie under a speaker in a corner. */
  underSpeaker?: string[];
}

const EXPECTED: Record<SpeakerId, Expected> = {
  'speaker-split-content': {
    words: [
      'Last spring, a customer who wrote to us waited nine hours for a first answer.',
      'Today it takes four.',
      'Here is what changed on the way from question to answer.',
      'A bot reads each request and sorts it by topic.',
      'Each topic goes straight to the team that knows it.',
      'And the team starts from a ready draft.',
      'Next, we bring the same to phone calls.',
    ],
    layouts: [['p1', LEFT], ['p2', LEFT], ['p3', CONTENT], ['p4', LEFT]],
    layoutChanges: 2,
    stays: { title: ['p1', 'p2', 'p3', 'p4'], hours: ['p1', 'p2', 'p3'], sort: ['p3', 'p4'], team: ['p3', 'p4'] },
  },
  'speaker-split-corner': {
    words: [
      'We open our second office in Lyon on the first of June.',
      'The lease is signed.',
      'The first twelve people are hired.',
      'First, in March, we fit out the rooms.',
      'In April the network goes in.',
      'In May the team trains in Paris.',
      'And on the first of June, the doors open.',
      'One thing is still open: who runs the front desk.',
    ],
    layouts: [['p1', LEFT], ['p2', LEFT], ['p3', CORNER], ['p4', LEFT]],
    layoutChanges: 2,
    stays: { title: ['p1', 'p2', 'p3', 'p4'], office: ['p1', 'p2', 'p3', 'p4'] },
  },
  'speaker-open-close': {
    words: [
      'Good morning.',
      'I have one number for you today.',
      'Our forty shops cut their power bill by eighteen percent.',
      'New fridge doors saved the most.',
      'LED lights came second.',
      'Heating that follows the opening hours did the rest.',
      'That was forty shops.',
      'This year the plan goes to all two hundred.',
      'I will show you the first results in May.',
      'Thank you.',
    ],
    layouts: [['p1', SPEAKER], ['p2', { kind: 'beside', side: 'right', share: 70 }], ['p3', CONTENT], ['p4', CONTENT], ['p5', CONTENT], ['p6', SPEAKER]],
    layoutChanges: 3,
    stays: { title: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'], saving: ['p1', 'p2', 'p3'], 'shop-1': ['p4', 'p5', 'p6'], 'shop-20': ['p5', 'p6'] },
  },
  'speaker-over-camera': {
    words: [
      'This is our stand at the spring trade fair.',
      'Visitors come in here, past the new machine.',
      'Two people at this desk answer the first questions.',
      'Serious buyers sit down in the quiet room at the back.',
      'From the door to that room it is twenty steps.',
    ],
    layouts: [['p1', CORNER], ['p2', CORNER], ['p3', CORNER], ['p4', CORNER], ['p5', CORNER]],
    layoutChanges: 0,
    stays: Object.fromEntries(['floor', 'door', 'machine', 'desk', 'room'].map((thing) => [thing, ['p1', 'p2', 'p3', 'p4', 'p5']])),
    underSpeaker: ['floor'],
  },
  'speaker-vertical': {
    words: [
      'Half of our invoices were paid late.',
      'An invoice lands in an inbox.',
      'Then it waits for someone to approve it.',
      'Only then does it get paid.',
      'So we now name the approver on every invoice.',
      'Late payments fell from fifty to twelve percent.',
      'Try it with your next invoice.',
    ],
    layouts: [['p1', BELOW], ['p2', CONTENT], ['p3', BELOW], ['p4', { kind: 'over', corner: 'bottom-right' }]],
    layoutChanges: 3,
    stays: { title: ['p1', 'p2', 'p3', 'p4'], invoice: ['p1', 'p2', 'p3', 'p4'], approval: ['p2', 'p3'] },
  },
};

/** The least room between a speaker in a corner and what must not lie under them, in pixels of the output. */
const CLEAR = 24;
const ROOT = path.join(__dirname, '../../../..');

const snapshotOf = ({ story }: Project, id: string): Snapshot => story.snapshots.find((each) => each.id === id) ?? expect.fail(`no picture ${id}`);
const isStep = ({ id }: Snapshot): boolean => id.includes('--step-');
/** The element a new wording of a text belongs to. */
const ownId = (id: string): string => id.replace(/--text-\d+$/, '');

/** The boxes of what a picture shows, by element, in pixels of the viewport. Lines have none. */
function seenBoxes({ story, frame }: Project, snapshot: Snapshot): Array<[string, ViewBox]> {
  const camera = snapshot.camera ?? { x: 0, y: 0, width: frame.designWidth, height: frame.designHeight };
  const scale = frame.designWidth / camera.width;
  const world = resolveWorldStates(story.elements, snapshot.states);
  return story.elements.flatMap(({ id, content }): Array<[string, ViewBox]> => {
    const state = world[id];
    if (!state || state.opacity < 0.01 || content.kind === 'connector' || content.kind === 'path') return [];
    return [[id, { x: (state.x - camera.x) * scale, y: (state.y - camera.y) * scale, width: state.width * scale, height: state.height * scale }]];
  });
}

const isApart = (a: ViewBox, b: ViewBox, room: number): boolean =>
  a.x + a.width + room <= b.x || b.x + b.width + room <= a.x || a.y + a.height + room <= b.y || b.y + b.height + room <= a.y;

const isInView = (box: ViewBox, { frame }: Project): boolean => !isApart(box, { x: 0, y: 0, width: frame.designWidth, height: frame.designHeight }, 0);

describe('the stories with a speaker', () => {
  it('have a folder and a list of their own', () => {
    expect(SPEAKER_IDS.filter(isFrameAreaId)).toEqual([]);
    expect([isSpeakerId('fa-agenda'), isHandAnswerId('fa-agenda'), isHandAnswerId('speaker-split-corner'), isHandAnswerId('beyond-slides')]).toEqual([false, true, true, false]);
    expect(handStoryDir('speaker-split-corner', ROOT)).toBe(path.join(frameAreasDir(ROOT), 'speaker'));
    expect(handStoryDir('fa-agenda', ROOT)).toBe(frameAreasDir(ROOT));
  });

  it('are compiled like the reference stories, from one place', async () => {
    expect((await compileHandStory('speaker-split-corner', ROOT)).project?.story.id).toBe('speaker-split-corner');
    expect((await compileHandStory('fa-agenda', ROOT)).project?.story.id).toBe('fa-agenda');
  });
});

describe.each(SPEAKER_IDS)('%s', (id) => {
  const project = speakerStory(id);
  const { words, layouts, layoutChanges, stays, underSpeaker = [] } = EXPECTED[id];

  it('has no faults, and the stored project is the compiled one', async () => {
    const { project: compiled, faults } = await compileSpeakerStory(id, ROOT);
    expect(faults).toEqual([]);
    expect(JSON.parse(JSON.stringify(compiled))).toEqual(project);
  });

  it('is in its shape and theme, and speaks the words of the plan', () => {
    expect(project.frame).toEqual(SPEAKER_STORIES[id].frame);
    expect(themePresetOf(project.theme)).toBe(SPEAKER_STORIES[id].theme);
    expect(project.speech.segments.map(({ text }) => text)).toEqual(words);
  });

  it('shows its layouts in order, in 20 to 40 seconds', () => {
    const keys = project.story.snapshots.filter((snapshot) => (snapshot.kind ?? 'key') === 'key' && !isStep(snapshot));
    expect(keys.map((snapshot) => [snapshot.id, stagingOf(snapshot)])).toEqual(layouts);
    expect(projectDuration(project)).toBeGreaterThanOrEqual(20);
    expect(projectDuration(project)).toBeLessThanOrEqual(40);
  });

  it('keeps the elements that carry it', () => {
    for (const [elementId, pictures] of Object.entries(stays)) {
      for (const picture of pictures) {
        const seen = seenBoxes(project, snapshotOf(project, picture)).map(([seenId]) => ownId(seenId));
        expect(seen, `${elementId} in ${picture}`).toContain(elementId);
      }
    }
  });

  it('takes its time for every change of layout', () => {
    const moves = resolveTimeline(project).segments.flatMap((segment) => (segment.kind === 'transition' ? [segment] : []));
    const changes = moves.filter(({ fromSnapshotId, toSnapshotId }) => !sameStaging(stagingOf(snapshotOf(project, fromSnapshotId)), stagingOf(snapshotOf(project, toSnapshotId))));
    expect(changes).toHaveLength(layoutChanges);
    for (const { toSnapshotId, durationSeconds } of changes) expect(durationSeconds, toSnapshotId).toBeGreaterThanOrEqual(0.8);
  });

  it('puts nothing that matters under a speaker in a corner', () => {
    for (const snapshot of project.story.snapshots) {
      for (const clear of speakerOf(project, snapshot)?.keepClear ?? []) {
        const covered = seenBoxes(project, snapshot).filter(([seenId, box]) => !underSpeaker.includes(seenId) && isInView(box, project) && !isApart(box, clear, CLEAR));
        expect(covered.map(([seenId]) => seenId), snapshot.id).toEqual([]);
      }
    }
  });

  it('has only icons the player knows', () => {
    const icons = project.story.elements.flatMap(({ content }) => (content.kind === 'icon' ? [content.icon] : []));
    expect(icons.filter((icon) => !isKnownIcon(icon))).toEqual([]);
  });
});

describe('what each story is there to show', () => {
  it('keeps the last picture still while the speaker comes back over it', () => {
    const project = speakerStory('speaker-open-close');
    const move = resolveTimeline(project).segments.find((segment) => segment.kind === 'transition' && segment.toSnapshotId === 'p6') ?? expect.fail('no move');
    const boxesAt = (share: number) => {
      const seen = stateAt(project, move.startSeconds + move.durationSeconds * share).elements.filter(({ opacity }) => opacity > 0.01);
      return seen.map(({ elementId, x, y, width, height }) => [elementId, x, y, width, height]);
    };
    expect(boxesAt(0).length).toBeGreaterThan(20);
    expect([boxesAt(0.5), boxesAt(1)]).toEqual([boxesAt(0), boxesAt(0)]);
  });

  it('does not tell the number before its line', () => {
    const project = speakerStory('speaker-open-close');
    const start = resolveTimeline(project).segments.find((segment) => segment.kind === 'hold' && segment.snapshotId === 'p2')?.startSeconds ?? expect.fail('no hold');
    const numberAt = (time: number): number => {
      const saving = stateAt(project, time).elements.find(({ elementId }) => elementId === 'saving') ?? expect.fail('no number');
      return (saving.value ?? 18) * (saving.counted ?? 1);
    };
    for (const time of [0, start / 2, start - 1.1, start - 0.6, start - 0.1]) expect(numberAt(time), `${time} s`).toBe(0);
    expect(numberAt(start + 3)).toBe(18);
  });

  it('has one story in 9:16', () => {
    expect(SPEAKER_IDS.filter((id) => speakerStory(id).frame.designHeight > speakerStory(id).frame.designWidth)).toEqual(['speaker-vertical']);
    expect(speakerStory('speaker-vertical').frame).toEqual(VERTICAL_FRAME);
  });

  it('holds the speaker still while the camera moves', () => {
    const project = speakerStory('speaker-over-camera');
    const times = Array.from({ length: 60 }, (_, index) => (projectDuration(project) * index) / 59);
    const slots = new Set(times.map((time) => JSON.stringify(speakerAt(project, time)?.slot)));
    expect(slots.size).toBe(1);
    const cameras = new Set(times.map((time) => JSON.stringify(stateAt(project, time).camera)));
    expect(cameras.size).toBeGreaterThan(4);
  });
});
