import { describe, expect, it } from 'vitest';
import { DEMO_STORIES, type FixtureId } from '../demo-stories';
import { SPEAKER_IDS } from '../speaker-demos';
import { FRAME_AREA_IDS, FRAME_AREA_STORIES } from '../frame-area-demos';
import { holdsVersion, LAYOUT_V1, listedRows, listedVersions, placeLabel, placeOf, STORY_SECTIONS, type StoryPlace, type StorySection } from '../story-sections';
import { SECTIONS } from '../../lib/sections';
import { USE_CASES } from '../use-case-versions';

const VOICE: FixtureId[] = ['uc-voice-001', 'uc-voice-002', 'uc-voice-003', 'uc-voice-005', 'uc-voice-006', 'uc-voice-007'];

const sectionOf = (id: string): StorySection => {
  const section = STORY_SECTIONS.find((one) => one.id === id);
  if (!section) throw new Error(`no section ${id}`);
  return section;
};

const placed = (place: StoryPlace | undefined): StoryPlace => {
  if (!place) throw new Error('not listed');
  return place;
};

describe('STORY_SECTIONS', () => {
  it('has the six sections in order, only the last parked', () => {
    expect(STORY_SECTIONS.map((section) => section.id)).toEqual(['patterns', 'combined', 'maps', 'from-speech', 'from-scenes', 'static-presets']);
    expect(STORY_SECTIONS.map((section) => section.title)).toEqual([
      'Patterns',
      'Combined patterns',
      'Maps',
      'Storyboards from speech',
      'Storyboards from scene descriptions',
      'Static-slide presets',
    ]);
    expect(STORY_SECTIONS.map((section) => section.parked)).toEqual([false, false, false, false, false, true]);
    expect(STORY_SECTIONS.map(({ id, title, parked }) => ({ id, title, parked }))).toEqual(SECTIONS);
  });

  it('shows each version of a story once', () => {
    const pairs = listedRows().flatMap(({ row }) => row.versions.map((version) => `${row.id}@${version}`));
    expect(pairs.filter((pair, index) => pairs.indexOf(pair) !== index)).toEqual([]);
  });

  it('names only stories of the player and gives every row a version', () => {
    for (const { row } of listedRows()) {
      expect(row.id in DEMO_STORIES, row.id).toBe(true);
      expect(row.versions.length, row.id).toBeGreaterThan(0);
      expect(new Set(row.versions).size, row.id).toBe(row.versions.length);
      expect([...row.versions].sort(), row.id).toEqual(row.versions);
    }
  });

  it('gives v2 only to use cases, and every use case its v2 in Storyboards from speech', () => {
    const withV2 = listedRows().filter(({ row }) => row.versions.includes('v2'));
    expect(withV2.filter(({ row }) => !USE_CASES.includes(row.id)).map(({ row }) => row.id)).toEqual([]);
    for (const id of USE_CASES) expect(placeOf(id, 'v2')?.section.id, id).toBe('from-speech');
  });

  it('places every story of the player', () => {
    expect(Object.keys(DEMO_STORIES).filter((id) => listedVersions(id as FixtureId).length === 0)).toEqual([]);
  });

  it('lists the v1 of a use case only where the author kept it', () => {
    const withV1 = USE_CASES.filter((id) => listedVersions(id).includes('v1'));
    expect([...withV1].sort()).toEqual([...LAYOUT_V1, ...VOICE, 'c01-media-library', 'c02-departments-org'].sort());
    expect(placeOf('kl3-06-move-on-keep-goal', 'v1')).toBeUndefined();
  });

  it('ends Patterns with the stories with a speaker', () => {
    const last = sectionOf('patterns').groups.at(-1);
    expect(last).toEqual({ title: 'With a speaker', rows: SPEAKER_IDS.map((id) => ({ id, versions: ['v1'] })) });
    expect(placeLabel(placed(placeOf('speaker-split-corner', 'v1')))).toBe('Patterns / With a speaker');
  });

  it('puts the voice stories in Recorded voice with v1 and v2', () => {
    const group = sectionOf('from-speech').groups.find((one) => one.title === 'Recorded voice');
    expect(group?.rows).toEqual(VOICE.map((id) => ({ id, versions: ['v1', 'v2'] })));
  });

  it('brings back the v1 of AI Media Library and Departments in section 5', () => {
    const { groups } = sectionOf('from-scenes');
    expect(groups).toHaveLength(1);
    expect(groups[0]?.title).toBeUndefined();
    expect(groups[0]?.rows).toEqual([
      { id: 'c01-media-library', versions: ['v1'] },
      { id: 'c02-departments-org', versions: ['v1'] },
    ]);
  });

  it('keeps the Frame areas stories in section 6, one group per story', () => {
    const { groups } = sectionOf('static-presets');
    for (const id of FRAME_AREA_IDS) {
      const { label, old } = FRAME_AREA_STORIES[id];
      const [first, ...others] = groups.find((group) => group.title === label)?.rows ?? [];
      expect(first, id).toEqual({ id, versions: ['v1'] });
      for (const row of others) {
        expect(row.versions, row.id).toEqual(['v1']);
        expect((old ?? []).some((one) => one === row.id) && LAYOUT_V1.includes(row.id), row.id).toBe(true);
      }
    }
    const idsOf = (title: string): string[] | undefined => groups.find((group) => group.title === title)?.rows.map((row) => row.id);
    expect(idsOf('Agenda')).toEqual(['fa-agenda', 'kl5-14-bullets-agenda']);
    expect(idsOf('Goal stays visible')).toEqual(['fa-keep-goal']);
    expect(idsOf('Launch review')).toEqual(['fa-launch-review']);
  });

  it('puts the other kept layout v1 last in section 6', () => {
    const section = sectionOf('static-presets');
    const last = section.groups.at(-1);
    expect(last?.title).toBe('Other layout stories');
    expect(last?.rows.map((row) => row.id)).toEqual(['kl4-05-workstream-status-risk', 'c03-onboarding-steps', 'kl5-10-sides-pricing-engine']);
    for (const id of LAYOUT_V1) expect(holdsVersion(section, id, 'v1'), id).toBe(true);
  });

  it('has no empty group, and titles wherever a section has several groups', () => {
    for (const section of STORY_SECTIONS) {
      for (const group of section.groups) expect(group.rows.length, `${section.id} ${group.title ?? ''}`).toBeGreaterThan(0);
      if (section.groups.length > 1) expect(section.groups.filter((group) => !group.title), section.id).toEqual([]);
    }
  });
});

describe('the helpers', () => {
  it('give the place, its label, the versions listed and the section that holds a version', () => {
    expect(placeLabel(placed(placeOf('kl5-02-timeline-history', 'v1')))).toBe('Static-slide presets / Food bank history');
    expect(placeLabel(placed(placeOf('kl5-02-timeline-history', 'v2')))).toBe('Storyboards from speech / Steps and time');
    expect(placeLabel(placed(placeOf('beyond-slides', 'v1')))).toBe('Combined patterns');
    expect(placeOf('beyond-slides', 'v2')).toBeUndefined();
    expect(listedVersions('c01-media-library')).toEqual(['v1', 'v2']);
    expect(listedVersions('kl3-10-back-saas-whole')).toEqual(['v2']);
    expect(holdsVersion(sectionOf('from-scenes'), 'c01-media-library', 'v1')).toBe(true);
    expect(holdsVersion(sectionOf('from-scenes'), 'c01-media-library', 'v2')).toBe(false);
  });

  it('list every row in list order: 112 rows, 118 story versions', () => {
    const rows = listedRows();
    expect(rows).toHaveLength(112);
    expect(rows.flatMap(({ row }) => row.versions)).toHaveLength(118);
    expect(rows[0]?.row.id).toBe('verb-grow');
  });
});
