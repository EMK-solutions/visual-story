import { describe, expect, it } from 'vitest';
import {
  duplicateIds,
  parseCategoryFile,
  slug,
  validateUseCase,
  type CatalogueContext,
} from '../../scripts/use-cases/catalogue';
import { buildIndex, currentIndex, parseCategories, parseKinds, parseMilestones, parseVerbs, withIndex } from '../../scripts/use-cases/sources';

const FILE = 'docs/use-cases/lists.md';

const CONTEXT: CatalogueContext = {
  categories: [{ code: 'LIST', name: 'Lists', file: 'lists.md' }],
  labels: new Set(['progressive', 'text']),
  verbs: new Set(['start', 'grow']),
  kinds: new Set(['text', 'icon-label']),
  fixtures: new Set(['pointsStory']),
  milestones: new Set(['M1', 'M2', 'Later']),
  scriptIds: new Set(['focus-child']),
  fileExists: () => false,
};

function entry(fields: Record<string, string>, paragraphs = ['Audience sees', 'Author says'], id = 'UC-LIST-001'): string {
  const rows = Object.entries(fields).map(([key, value]) => `| ${key} | ${value} |`);
  return [`### ${id}: Bullets one at a time`, '', '| Field | Value |', '|-------|-------|', ...rows, '', ...paragraphs.map((p) => `**${p}:** text`), ''].join('\n');
}

const DEFINED = {
  Summary: 'Bullets join one by one',
  Labels: '`progressive`',
  Proposed: 'AI, 2026-12-09',
  Stage: '`Defined (PM, 2026-12-10)`',
  Engine: '`Supported`',
  Frequency: '`High`',
  Complexity: '`S`',
  Milestone: '`M1`',
  Verbs: '`start`, `grow`',
  Elements: '`text`',
  Demo: '`fixture:pointsStory`, `script:focus-child`',
};

function messages(text: string): string[] {
  const { cases, issues } = parseCategoryFile(FILE, text);
  return [...issues, ...cases.flatMap((uc) => validateUseCase(uc, CONTEXT))].map((i) => i.message);
}

describe('use-case catalogue', () => {
  it('accepts a complete defined entry', () => {
    // Arrange
    const text = `# Lists\n\n## Plain\n\n${entry(DEFINED)}`;
    // Act
    const { cases } = parseCategoryFile(FILE, text);
    // Assert
    expect(cases).toHaveLength(1);
    expect(cases[0].fields.get('Engine')?.value).toBe('`Supported`');
    expect(messages(text)).toEqual([]);
  });

  it('reports unknown verbs, kinds, demos, enums and milestones', () => {
    const text = entry({
      ...DEFINED,
      Verbs: '`grow`, `emphasize`',
      Elements: '`stat`, `planned:list`',
      Demo: '`script:nope`, `fixture:missing`, `file:none.json`',
      Frequency: '`Often`',
      Milestone: '`M9`',
      Labels: '`shiny`',
    });
    expect(messages(text)).toEqual(
      expect.arrayContaining([
        'Unknown verb "emphasize" (put planned verbs in Gaps)',
        'Unknown element kind "stat" (prefix planned kinds with "planned:")',
        'No lab script "nope" in apps/story/scripts',
        '"missing" is not exported from story-core',
        'File "none.json" does not exist',
        'Frequency "Often" is not one of High, Medium, Low',
        'Milestone "M9" is not in the roadmap',
        'Unknown label "shiny"',
      ]),
    );
  });

  it('requires gaps unless supported, and the paragraphs once defined', () => {
    const text = entry({ ...DEFINED, Engine: '`Partial`' }, ['Audience sees']);
    expect(messages(text)).toEqual(
      expect.arrayContaining(['Partial needs "Gaps": what is missing', 'Missing paragraph "**Author says:**" (required for Defined)']),
    );
  });

  it('requires who and when on every stage after Proposed, and rejects old values', () => {
    for (const stage of ['`Confirmed`', '`Changed (PM, 2026-12-10)`', '`Defined (PM)`']) {
      expect(messages(entry({ ...DEFINED, Stage: stage }))).toContain(
        'Stage must be Proposed, or Confirmed/Defined/Rejected (<who>, <YYYY-MM-DD>)',
      );
    }
    expect(messages(entry({ ...DEFINED, Level: '`Defined`' }))).toContain('Unknown field "Level"');
  });

  it('needs only the tracking fields before Defined, even with draft detail', () => {
    const { Summary, Proposed, Engine, Frequency, Complexity, Milestone } = DEFINED;
    const base = { Summary, Proposed, Engine, Frequency, Complexity, Milestone };
    expect(messages(entry({ ...base, Stage: '`Confirmed (PM, 2026-12-10)`' }, []))).toEqual(['Supported and High frequency but no demo']);
    expect(messages(entry({ ...base, Stage: '`Proposed`' }, ['Audience sees']))).toEqual(['Supported and High frequency but no demo']);
  });

  it('rejects a bad heading, a wrong category file and duplicate ids', () => {
    const text = `### Bullets\n\n${entry(DEFINED, undefined, 'UC-TIME-001')}${entry(DEFINED, undefined, 'UC-TIME-001')}`;
    const { cases } = parseCategoryFile(FILE, text);
    expect(messages(text)).toEqual(expect.arrayContaining(['Heading is not "### UC-<CODE>-<NNN>: Title": ### Bullets', 'Unknown category code "TIME"']));
    expect(duplicateIds(cases)).toHaveLength(1);
  });

  it('requires a sub-category to match its section', () => {
    const text = `## Plain\n\n${entry({ ...DEFINED, 'Sub-category': 'Plain' })}\n## Status\n\n${entry({ ...DEFINED, 'Sub-category': 'Plain' }, undefined, 'UC-LIST-002')}`;
    expect(messages(text)).toEqual(['Sub-category "Plain" does not match its section "Status"']);
  });

  it('builds a stable index with anchors, and replaces the marked block', () => {
    const { cases } = parseCategoryFile(FILE, entry(DEFINED));
    const index = buildIndex(cases, CONTEXT.categories);
    const readme = withIndex('# R\n<!-- uc-index:start -->\nold\n<!-- uc-index:end -->\n', index);
    expect(index).toContain('[UC-LIST-001](./lists.md#uc-list-001-bullets-one-at-a-time)');
    expect(currentIndex(readme)).toBe(index);
    expect(slug('UC-TIME-003: Now / next / later roadmap')).toBe('uc-time-003-now--next--later-roadmap');
  });

  it('reads categories, verbs and kinds from their sources', () => {
    const readme = '### Categories\n\n| Code | Category | File | Covers |\n|--|--|--|--|\n| LIST | Lists | [lists.md](./lists.md) | x |\n\n### Labels\n';
    expect(parseCategories(readme)).toEqual([{ code: 'LIST', name: 'Lists', file: 'lists.md' }]);
    expect([...parseVerbs("verb: z.literal('grow'), verb: z.literal('zoom')")]).toEqual(['grow', 'zoom', 'start']);
    expect([...parseKinds("export type SlotContent =\n  | { kind: 'icon' }\n  | { kind: 'text' };\n\nkind: 'hold'")]).toEqual(['icon', 'text']);
  });

  it('reads milestones of the roadmap, including the map milestones', () => {
    const roadmap = '| M2 | Name | x |\n| M2a | Sub | x |\n| MP0 | Maps | x |\n| MP12 | y | x |\n| VS2 | v | x |\n| Later | z | x |';
    expect([...parseMilestones(roadmap)]).toEqual(['M2', 'MP0', 'MP12', 'VS2', 'Later']);
  });
});
