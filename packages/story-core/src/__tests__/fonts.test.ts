import { describe, expect, it } from 'vitest';
import { DEFAULT_FONT_ID, FONT_CATALOGUE, FONT_IDS, STAGE_FONT_WEIGHTS, drawnWeight, fontIssues, fontOf, fontStack, isFontId, withFont } from '../fonts';
import { stageBackground } from '../theme';
import { SCHEMA_VERSION, DEMO_FRAME, type Project } from '../types';

function projectWith(theme?: Project['theme']): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: [] },
    story: { id: 'tiny', elements: [], snapshots: [], sceneIds: [], scenes: {}, transitions: [] },
    ...(theme ? { theme } : {}),
  };
}

const SANS_STACK = "ui-sans-serif, system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

describe('font catalogue', () => {
  it('has twelve unique, consistent fonts', () => {
    expect(FONT_IDS).toHaveLength(12);
    expect(new Set(FONT_IDS).size).toBe(12);
    expect(DEFAULT_FONT_ID).toBe('inter');
    for (const id of FONT_IDS) {
      const entry = FONT_CATALOGUE[id];
      expect(entry.id).toBe(id);
      expect(entry.package).toBe(`@fontsource-variable/${id}`);
      expect(entry.family.endsWith(' Variable')).toBe(true);
      expect(entry.scripts).toContain('latin');
      expect(entry.scripts).toContain('cyrillic');
      expect(entry.weights.min).toBeLessThanOrEqual(400);
      expect(entry.weights.max).toBeGreaterThanOrEqual(700);
    }
  });

  it('sorts the fonts into categories', () => {
    const of = (category: string) => FONT_IDS.filter((id) => FONT_CATALOGUE[id].category === category);
    expect(of('sans')).toEqual(['inter', 'roboto', 'open-sans', 'source-sans-3', 'ibm-plex-sans', 'manrope', 'noto-sans']);
    expect(of('display')).toEqual(['montserrat', 'nunito']);
    expect(of('serif')).toEqual(['source-serif-4', 'lora']);
    expect(of('mono')).toEqual(['jetbrains-mono']);
  });

  it('lists the weights the stage draws', () => {
    expect(STAGE_FONT_WEIGHTS).toEqual([400, 450, 500, 600, 650, 700, 750]);
  });
});

describe('fontOf and isFontId', () => {
  it('falls back to Inter', () => {
    expect(fontOf(undefined).id).toBe('inter');
    expect(fontOf({ palette: {} }).id).toBe('inter');
    expect(fontOf({ palette: {}, font: 'comic-sans' }).id).toBe('inter');
    expect(fontOf({ palette: {}, font: 'Lora' }).id).toBe('inter');
    expect(fontOf({ palette: {}, font: '' }).id).toBe('inter');
  });

  it('finds a catalogue id', () => {
    expect(fontOf({ palette: {}, font: 'lora' }).label).toBe('Lora');
  });

  it('knows ids exactly', () => {
    expect(isFontId('lora')).toBe(true);
    expect(isFontId('Lora')).toBe(false);
    expect(isFontId('')).toBe(false);
    expect(isFontId(3)).toBe(false);
  });
});

describe('fontStack and drawnWeight', () => {
  it('builds the font-family value', () => {
    expect(fontStack(FONT_CATALOGUE.lora)).toBe("'Lora Variable', ui-serif, Georgia, 'Times New Roman', serif");
    expect(fontStack(FONT_CATALOGUE.montserrat).endsWith(SANS_STACK)).toBe(true);
    expect(fontStack(FONT_CATALOGUE['jetbrains-mono']).endsWith('monospace')).toBe(true);
  });

  it('clamps a weight to the font axis', () => {
    expect(drawnWeight(FONT_CATALOGUE.lora, 750)).toBe(700);
    expect(drawnWeight(FONT_CATALOGUE.inter, 750)).toBe(750);
    expect(drawnWeight(FONT_CATALOGUE['open-sans'], 200)).toBe(300);
    expect(drawnWeight(FONT_CATALOGUE.nunito, 1000)).toBe(1000);
  });
});

describe('fontIssues', () => {
  it('is quiet for known or missing fonts', () => {
    expect(fontIssues(projectWith())).toEqual([]);
    expect(fontIssues(projectWith({ palette: {} }))).toEqual([]);
    expect(fontIssues(projectWith({ palette: {}, font: 'inter' }))).toEqual([]);
  });

  it('warns once for an unknown font', () => {
    const known = 'inter, roboto, open-sans, source-sans-3, ibm-plex-sans, manrope, noto-sans, montserrat, nunito, source-serif-4, lora, jetbrains-mono';
    expect(fontIssues(projectWith({ palette: {}, font: 'comic-sans' }))).toEqual([`theme.font: unknown font "comic-sans"; the story is drawn in Inter. Known fonts: ${known}`]);
    expect(fontIssues(projectWith({ palette: {}, font: '' }))).toEqual([`theme.font: unknown font ""; the story is drawn in Inter. Known fonts: ${known}`]);
  });
});

describe('withFont', () => {
  it('gives the same project for null', () => {
    const project = projectWith();
    expect(withFont(project, null)).toBe(project);
  });

  it('keeps the theme and sets the font without mutating', () => {
    const theme = Object.freeze({ palette: Object.freeze({ primary: '#112233' }), background: '#f8fafc' });
    const project = Object.freeze({ ...projectWith(), theme }) as Project;
    const changed = withFont(project, 'lora');
    expect(changed.theme).toEqual({ palette: { primary: '#112233' }, background: '#f8fafc', font: 'lora' });
    expect(project.theme).toBe(theme);
    expect(stageBackground(changed)).toBe(stageBackground(project));
  });

  it('makes a theme for a project without one', () => {
    expect(withFont(projectWith(), 'lora').theme).toEqual({ palette: {}, font: 'lora' });
  });
});
