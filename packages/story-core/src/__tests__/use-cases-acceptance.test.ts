import { describe, expect, it } from 'vitest';
import {
  checkAcceptance,
  criteriaCounts,
  hasTestFor,
  parseAcceptanceFile,
  parseCommonFile,
  testNames,
  type AcceptanceContext,
} from '../../scripts/use-cases/acceptance';
import { parseCategoryFile } from '../../scripts/use-cases/catalogue';
import { buildIndex } from '../../scripts/use-cases/sources';

const CASE_FILE = 'docs/use-cases/maps.md';
const ACCEPTANCE_FILE = 'docs/use-cases/acceptance/maps.md';
const ANCHOR = 'uc-map-001-countries-light-up';

function useCase(id: string, stage: string, engine: string): string {
  return [
    `### ${id}: Countries light up`,
    '',
    '| Field | Value |',
    '|---|---|',
    `| Stage | ${stage} |`,
    `| Engine | \`${engine}\` |`,
    '',
  ].join('\n');
}

function section(id = 'UC-MAP-001', rows = ['| AC-MAP-001-1 | n countries lit | auto |', '| AC-MAP-001-2 | readable | eye |'], link = `../maps.md#${ANCHOR}`, data = '`market-entry`'): string {
  return [`### ${id}`, '', `Use case: [Countries light up](${link}) · Data: ${data}`, '', '| ID | Criterion | Check |', '|---|---|---|', ...rows, ''].join('\n');
}

function run(options: { cases?: string; sections?: string; names?: string[]; common?: string; strict?: string[] }) {
  const cases = parseCategoryFile(CASE_FILE, options.cases ?? useCase('UC-MAP-001', '`Defined (PM, 2026-12-14)`', 'NotYet')).cases;
  const parsed = parseAcceptanceFile(ACCEPTANCE_FILE, options.sections ?? section());
  const common = parseCommonFile('docs/use-cases/acceptance/common.md', options.common ?? '').criteria;
  const ctx: AcceptanceContext = { cases, dataSets: new Set(['market-entry']), testNames: options.names ?? [], strict: options.strict ?? ['MAP'] };
  return [...parsed.issues, ...checkAcceptance(parsed.sections, common, ctx)];
}

const messages = (issues: ReturnType<typeof run>, severity = 'error') => issues.filter((i) => i.severity === severity).map((i) => i.message);

describe('acceptance parsing', () => {
  it('reads sections, link, data sets and criteria', () => {
    const { sections, issues } = parseAcceptanceFile(ACCEPTANCE_FILE, section());
    expect(issues).toEqual([]);
    expect(sections).toHaveLength(1);
    expect(sections[0]).toMatchObject({ id: 'UC-MAP-001', link: `../maps.md#${ANCHOR}`, dataSets: ['market-entry'] });
    expect(sections[0].criteria.map((c) => [c.id, c.check])).toEqual([['AC-MAP-001-1', 'auto'], ['AC-MAP-001-2', 'eye']]);
    expect([...criteriaCounts(sections)]).toEqual([['UC-MAP-001', 2]]);
  });

  it('reports a bad heading, a bad row and a bad check', () => {
    const text = `### Maps\n\n${section('UC-MAP-001', ['| AC-MAP-001-1 | a |', '| AC-MAP-001-2 | b | maybe |'])}`;
    const messagesOf = parseAcceptanceFile(ACCEPTANCE_FILE, text).issues.map((i) => i.message);
    expect(messagesOf).toEqual([
      'Heading is not "### UC-<CODE>-<NNN>": ### Maps',
      'Criterion row must be "| ID | Criterion | Check |"',
      'Check "maybe" is not one of auto, eye',
    ]);
  });

  it('reads common criteria and rejects other IDs', () => {
    const text = '| ID | Criterion | Check |\n|---|---|---|\n| AC-COMMON-1 | plays | auto |\n| AC-X-1 | no | auto |';
    const { criteria, issues } = parseCommonFile('common.md', text);
    expect(criteria).toHaveLength(2);
    expect(issues.map((i) => i.message)).toEqual(['Criterion ID must be AC-COMMON-<n>: AC-X-1']);
  });
});

describe('acceptance checks', () => {
  it('accepts a defined map case with criteria', () => {
    expect(run({})).toEqual([]);
  });

  it('reports an unknown case', () => {
    expect(messages(run({ sections: section('UC-MAP-009') }))).toContain('Acceptance section for unknown use case UC-MAP-009');
  });

  it('reports bad and duplicate criterion IDs', () => {
    const rows = ['| AC-MAP-002-1 | wrong case | auto |', '| AC-MAP-001-01 | leading zero | auto |', '| AC-MAP-001-3 | ok | eye |', '| AC-MAP-001-3 | twice | eye |'];
    const found = messages(run({ sections: section('UC-MAP-001', rows) }));
    expect(found).toEqual([
      'Criterion ID must be AC-MAP-001-<n>: AC-MAP-002-1',
      'Criterion ID must be AC-MAP-001-<n>: AC-MAP-001-01',
      expect.stringContaining('Duplicate criterion ID'),
    ]);
  });

  it('reports a criterion ID that repeats a common ID', () => {
    const common = '| AC-COMMON-1 | plays | eye |';
    const rows = ['| AC-COMMON-1 | wrong | eye |'];
    expect(messages(run({ common, sections: section('UC-MAP-001', rows) }))).toContain('Duplicate criterion ID (first in common.md:1)');
  });

  it('reports an unknown data set and a missing Data line', () => {
    expect(messages(run({ sections: section(undefined, undefined, undefined, '`nope`') }))).toEqual(['Unknown data set "nope"']);
    const noData = section().replace(' · Data: `market-entry`', '');
    expect(messages(run({ sections: noData }))[0]).toContain('Missing "Data:');
    expect(run({ sections: section(undefined, undefined, undefined, '—') })).toEqual([]);
  });

  it('checks that the link points at the same case', () => {
    expect(messages(run({ sections: section(undefined, undefined, '../maps.md#uc-map-002-other') }))).toEqual([
      `Use case link anchor "#uc-map-002-other" should be "#${ANCHOR}"`,
    ]);
    expect(messages(run({ sections: section(undefined, undefined, '../flow.md#' + ANCHOR) }))).toEqual([
      'Use case link points at flow.md, the case is in maps.md',
    ]);
  });

  it('makes a Defined map case without criteria an error', () => {
    expect(messages(run({ sections: '' }))).toEqual(['Defined use case has no acceptance criteria']);
    expect(messages(run({ sections: `### UC-MAP-001\n\nUse case: [x](../maps.md#${ANCHOR}) · Data: —\n` }))).toEqual(['Defined use case has no acceptance criteria']);
  });

  it('makes the same gap in another category one warning per category', () => {
    const cases = ['LIST-001', 'LIST-002', 'TIME-001'].map((id) => useCase(`UC-${id}`, '`Defined (PM, 2026-12-14)`', 'NotYet')).join('\n');
    const issues = run({ cases, sections: '', strict: ['MAP'] });
    expect(messages(issues)).toEqual([]);
    expect(messages(issues, 'warning')).toEqual([
      'LIST: 2 of 2 use cases are Defined or Supported without acceptance criteria',
      'TIME: 1 of 1 use cases are Defined or Supported without acceptance criteria',
    ]);
  });

  it('needs a test for each auto criterion of a Supported case, matched on the whole ID', () => {
    const cases = useCase('UC-MAP-001', '`Defined (PM, 2026-12-14)`', 'Supported');
    expect(messages(run({ cases, names: [] }))).toEqual(['Auto criterion has no test named AC-MAP-001-1']);
    expect(messages(run({ cases, names: ['AC-MAP-001-12 other'] }))).toEqual(['Auto criterion has no test named AC-MAP-001-1']);
    expect(run({ cases, names: ['AC-MAP-001-1 after line n'] }).filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('does not need tests while the case is not Supported', () => {
    expect(run({ names: [] })).toEqual([]);
  });

  it('needs tests for common auto criteria once a strict-category case is Supported', () => {
    const cases = useCase('UC-MAP-001', '`Defined (PM, 2026-12-14)`', 'Supported');
    const common = '| AC-COMMON-1 | plays | auto |\n| AC-COMMON-2 | looks | eye |';
    expect(messages(run({ cases, common, names: ['AC-MAP-001-1 x'] }))).toEqual(['Auto criterion has no test named AC-COMMON-1']);
    expect(messages(run({ cases, common, names: ['AC-MAP-001-1 x', 'AC-COMMON-1 plays'] }))).toEqual([]);
    expect(messages(run({ common, names: [] }))).toEqual([]);
  });
});

describe('test names', () => {
  it('reads it and test names, not comments', () => {
    const source = "// AC-MAP-001-1 in a comment\n/* it('AC-MAP-001-9 in a block comment') */\ndescribe('x', () => {\n  it('AC-MAP-001-2 lit', () => {});\n  test.only(\"AC-MAP-001-3 dim\", () => {});\n});";
    expect(testNames(source)).toEqual(['AC-MAP-001-2 lit', 'AC-MAP-001-3 dim']);
    expect(hasTestFor('AC-MAP-001-1', testNames(source))).toBe(false);
    expect(hasTestFor('AC-MAP-001-9', testNames(source))).toBe(false);
    expect(hasTestFor('AC-MAP-001-2', testNames(source))).toBe(true);
  });

  it('does not count tests that do not run', () => {
    const source = [
      "it.skip('AC-MAP-001-1 skipped', () => {});",
      "test.skip('AC-MAP-001-2 skipped', () => {});",
      "it.todo('AC-MAP-001-3 todo');",
      "test.todo('AC-MAP-001-4 todo');",
      "xit('AC-MAP-001-5 skipped', () => {});",
      "it('AC-MAP-001-6 runs', () => {});",
    ].join('\n');
    expect(testNames(source)).toEqual(['AC-MAP-001-6 runs']);
    expect(hasTestFor('AC-MAP-001-1', testNames(source))).toBe(false);
  });

  it('does not count tests inside a skipped suite, braces and all', () => {
    const source = [
      "describe.skip('off', () => {",
      "  const data = { a: '}' };",
      "  it('AC-MAP-001-1 inside', () => { if (data) { return; } });",
      "  it('AC-MAP-001-2 inside', () => {});",
      "});",
      "describe.todo('AC-MAP-001-3 later');",
      "xdescribe('off too', () => { it('AC-MAP-001-4 inside', () => {}); });",
      "describe('on', () => { it('AC-MAP-001-5 runs', () => {}); });",
    ].join('\n');
    expect(testNames(source)).toEqual(['AC-MAP-001-5 runs']);
  });

  it('counts it.each and test.each, in call and template form', () => {
    const source = [
      "it.each([['a', 1], ['b', (2)]])('AC-MAP-001-1 each %s', () => {});",
      "test.each([1, 2])(\"AC-MAP-001-2 each %s\", () => {});",
      "it.each`\n  a | b\n  ${1} | ${2}\n`('AC-MAP-001-3 each table', () => {});",
      "describe.skip('off', () => { it.each([1])('AC-MAP-001-4 inside', () => {}); });",
      "it.skip.each([1])('AC-MAP-001-5 skipped', () => {});",
    ].join('\n');
    expect(testNames(source)).toEqual(['AC-MAP-001-1 each %s', 'AC-MAP-001-2 each %s', 'AC-MAP-001-3 each table']);
  });

  it('makes a Supported case fail when its only test is skipped', () => {
    const names = testNames("it.skip('AC-MAP-001-1 lit', () => {});");
    const issues = run({ cases: useCase('UC-MAP-001', '`Proposed`', 'Supported'), names });
    expect(messages(issues)).toContain('Auto criterion has no test named AC-MAP-001-1');
  });
});

describe('index acceptance column', () => {
  it('links the number of criteria, or shows a dash', () => {
    const { cases } = parseCategoryFile(CASE_FILE, `${useCase('UC-MAP-001', '`Proposed`', 'NotYet')}\n${useCase('UC-MAP-002', '`Proposed`', 'NotYet')}`);
    const index = buildIndex(cases, [{ code: 'MAP', name: 'Maps', file: 'maps.md' }], new Map([['UC-MAP-001', 3]]));
    expect(index).toContain('| Demo | Acceptance |');
    expect(index).toContain('| — | [3](./acceptance/maps.md#uc-map-001) |');
    expect(index).toMatch(/UC-MAP-002[^\n]*\| — \| — \|$/m);
  });
});
