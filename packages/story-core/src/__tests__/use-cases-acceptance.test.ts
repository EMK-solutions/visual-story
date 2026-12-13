import { describe, expect, it } from 'vitest';
import {
  checkAcceptance,
  criteriaCounts,
  hasTestFor,
  parseAcceptanceFile,
  parseCommonFile,
  type AcceptanceContext,
} from '../../scripts/use-cases/acceptance';
import { parseCategoryFile } from '../../scripts/use-cases/catalogue';
import { buildIndex } from '../../scripts/use-cases/sources';
import { readTestFile, testNames } from '../../scripts/use-cases/test-names';

// IDs of the category ZZZ, which does not exist, so nothing here can pass for the test of a real criterion.

const CASE_FILE = 'docs/use-cases/maps.md';
const ACCEPTANCE_FILE = 'docs/use-cases/acceptance/maps.md';
const ANCHOR = 'uc-zzz-001-countries-light-up';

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

function section(id = 'UC-ZZZ-001', rows = ['| AC-ZZZ-001-1 | n countries lit | auto |', '| AC-ZZZ-001-2 | readable | eye |'], link = `../maps.md#${ANCHOR}`, data = '`market-entry`'): string {
  return [`### ${id}`, '', `Use case: [Countries light up](${link}) · Data: ${data}`, '', '| ID | Criterion | Check |', '|---|---|---|', ...rows, ''].join('\n');
}

function run(options: { cases?: string; sections?: string; names?: string[]; common?: string; strict?: string[] }) {
  const cases = parseCategoryFile(CASE_FILE, options.cases ?? useCase('UC-ZZZ-001', '`Defined (PM, 2026-12-14)`', 'NotYet')).cases;
  const parsed = parseAcceptanceFile(ACCEPTANCE_FILE, options.sections ?? section());
  const common = parseCommonFile('docs/use-cases/acceptance/common.md', options.common ?? '').criteria;
  const ctx: AcceptanceContext = { cases, dataSets: new Set(['market-entry']), testNames: options.names ?? [], strict: options.strict ?? ['ZZZ'] };
  return [...parsed.issues, ...checkAcceptance(parsed.sections, common, ctx)];
}

const messages = (issues: ReturnType<typeof run>, severity = 'error') => issues.filter((i) => i.severity === severity).map((i) => i.message);

describe('acceptance parsing', () => {
  it('reads sections, link, data sets and criteria', () => {
    const { sections, issues } = parseAcceptanceFile(ACCEPTANCE_FILE, section());
    expect(issues).toEqual([]);
    expect(sections).toHaveLength(1);
    expect(sections[0]).toMatchObject({ id: 'UC-ZZZ-001', link: `../maps.md#${ANCHOR}`, dataSets: ['market-entry'] });
    expect(sections[0].criteria.map((c) => [c.id, c.check])).toEqual([['AC-ZZZ-001-1', 'auto'], ['AC-ZZZ-001-2', 'eye']]);
    expect([...criteriaCounts(sections)]).toEqual([['UC-ZZZ-001', 2]]);
  });

  it('reports a bad heading, a bad row and a bad check', () => {
    const text = `### Maps\n\n${section('UC-ZZZ-001', ['| AC-ZZZ-001-1 | a |', '| AC-ZZZ-001-2 | b | maybe |'])}`;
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

describe('lost criteria', () => {
  const LOST = 'Line holds a criterion ID but is not a criterion row of a section: ';

  it.each([
    ['a row without its leading bar', section('UC-ZZZ-001', ['| AC-ZZZ-001-1 | a | auto |', 'AC-ZZZ-001-2 | b | auto |']), 'AC-ZZZ-001-2 | b | auto |'],
    ['a list item', `${section()}\n- AC-ZZZ-001-3 in a list`, '- AC-ZZZ-001-3 in a list'],
    ['a row before the first section', `| AC-ZZZ-001-3 | a | auto |\n\n${section()}`, '| AC-ZZZ-001-3 | a | auto |'],
    ['an ID on the use case line', section().replace('Data:', 'AC-ZZZ-001-3 · Data:'), expect.stringContaining('AC-ZZZ-001-3')],
  ])('reports %s', (_label, text, line) => {
    const found = parseAcceptanceFile(ACCEPTANCE_FILE, text).issues.map((i) => i.message);
    expect(found).toEqual([typeof line === 'string' ? LOST + line : line]);
  });

  it('reports a row under a bad heading, after the heading itself', () => {
    const found = parseAcceptanceFile(ACCEPTANCE_FILE, '### Maps\n| AC-ZZZ-001-1 | a | auto |').issues.map((i) => i.message);
    expect(found).toEqual([expect.stringContaining('Heading is not'), `${LOST}| AC-ZZZ-001-1 | a | auto |`]);
  });

  it('reports a lost line in the common file, but not the ID pattern in its text', () => {
    const text = 'IDs are `AC-COMMON-<n>`.\n| AC-COMMON-1 | plays | auto |\nAC-COMMON-2 | looks | eye |';
    expect(parseCommonFile('common.md', text).issues.map((i) => i.message)).toEqual([`${LOST}AC-COMMON-2 | looks | eye |`]);
  });

  it('reports a missing and an empty common file', () => {
    expect(parseCommonFile('common.md', undefined).issues.map((i) => i.message)).toEqual(['File with the common criteria is missing']);
    expect(parseCommonFile('common.md', '# Common\n').issues.map((i) => i.message)).toEqual(['File has no common criteria']);
  });
});

describe('acceptance checks', () => {
  it('accepts a defined map case with criteria', () => {
    expect(run({})).toEqual([]);
  });

  it('reports an unknown case', () => {
    expect(messages(run({ sections: section('UC-ZZZ-009') }))).toContain('Acceptance section for unknown use case UC-ZZZ-009');
  });

  it('reports bad and duplicate criterion IDs', () => {
    const rows = ['| AC-ZZZ-002-1 | wrong case | auto |', '| AC-ZZZ-001-01 | leading zero | auto |', '| AC-ZZZ-001-3 | ok | eye |', '| AC-ZZZ-001-3 | twice | eye |'];
    const found = messages(run({ sections: section('UC-ZZZ-001', rows) }));
    expect(found).toEqual([
      'Criterion ID must be AC-ZZZ-001-<n>: AC-ZZZ-002-1',
      'Criterion ID must be AC-ZZZ-001-<n>: AC-ZZZ-001-01',
      expect.stringContaining('Duplicate criterion ID'),
    ]);
  });

  it('reports a criterion ID that repeats a common ID', () => {
    const common = '| AC-COMMON-1 | plays | eye |';
    const rows = ['| AC-COMMON-1 | wrong | eye |'];
    expect(messages(run({ common, sections: section('UC-ZZZ-001', rows) }))).toContain('Duplicate criterion ID (first in common.md:1)');
  });

  it('reports an unknown data set and a missing Data line', () => {
    expect(messages(run({ sections: section(undefined, undefined, undefined, '`nope`') }))).toEqual(['Unknown data set "nope"']);
    const noData = section().replace(' · Data: `market-entry`', '');
    expect(messages(run({ sections: noData }))[0]).toContain('Missing "Data:');
    expect(run({ sections: section(undefined, undefined, undefined, '—') })).toEqual([]);
  });

  it('checks that the link points at the same case', () => {
    expect(messages(run({ sections: section(undefined, undefined, '../maps.md#uc-zzz-002-other') }))).toEqual([
      `Use case link anchor "#uc-zzz-002-other" should be "#${ANCHOR}"`,
    ]);
    expect(messages(run({ sections: section(undefined, undefined, '../flow.md#' + ANCHOR) }))).toEqual([
      'Use case link points at flow.md, the case is in maps.md',
    ]);
  });

  it('makes a Defined map case without criteria an error', () => {
    expect(messages(run({ sections: '' }))).toEqual(['Defined use case has no acceptance criteria']);
    expect(messages(run({ sections: `### UC-ZZZ-001\n\nUse case: [x](../maps.md#${ANCHOR}) · Data: —\n` }))).toEqual(['Defined use case has no acceptance criteria']);
  });

  it('makes the same gap in another category one warning per category', () => {
    const cases = ['LIST-001', 'LIST-002', 'TIME-001'].map((id) => useCase(`UC-${id}`, '`Defined (PM, 2026-12-14)`', 'NotYet')).join('\n');
    const issues = run({ cases, sections: '', strict: ['ZZZ'] });
    expect(messages(issues)).toEqual([]);
    expect(messages(issues, 'warning')).toEqual([
      'LIST: 2 of 2 use cases are Defined or Supported without acceptance criteria',
      'TIME: 1 of 1 use cases are Defined or Supported without acceptance criteria',
    ]);
  });

  it('needs a test for each auto criterion of a Supported case, matched on the whole ID', () => {
    const cases = useCase('UC-ZZZ-001', '`Defined (PM, 2026-12-14)`', 'Supported');
    expect(messages(run({ cases, names: [] }))).toEqual(['Auto criterion has no test named AC-ZZZ-001-1']);
    expect(messages(run({ cases, names: ['AC-ZZZ-001-12 other'] }))).toEqual(['Auto criterion has no test named AC-ZZZ-001-1']);
    expect(run({ cases, names: ['AC-ZZZ-001-1 after line n'] }).filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('does not need tests while the case is not Supported', () => {
    expect(run({ names: [] })).toEqual([]);
  });

  it('needs tests for common auto criteria once a strict-category case is Supported', () => {
    const cases = useCase('UC-ZZZ-001', '`Defined (PM, 2026-12-14)`', 'Supported');
    const common = '| AC-COMMON-1 | plays | auto |\n| AC-COMMON-2 | looks | eye |';
    expect(messages(run({ cases, common, names: ['AC-ZZZ-001-1 x'] }))).toEqual(['Auto criterion has no test named AC-COMMON-1']);
    expect(messages(run({ cases, common, names: ['AC-ZZZ-001-1 x', 'AC-COMMON-1 plays'] }))).toEqual([]);
    expect(messages(run({ common, names: [] }))).toEqual([]);
  });
});

describe('test names', () => {
  it('reads it and test names, not comments', () => {
    const source = "// AC-ZZZ-001-1 in a comment\n/* it('AC-ZZZ-001-9 in a block comment') */\ndescribe('x', () => {\n  it('AC-ZZZ-001-2 lit', () => {});\n  test(\"AC-ZZZ-001-3 dim\", () => {});\n});";
    expect(testNames(source)).toEqual(['AC-ZZZ-001-2 lit', 'AC-ZZZ-001-3 dim']);
    expect(hasTestFor('AC-ZZZ-001-1', testNames(source))).toBe(false);
    expect(hasTestFor('AC-ZZZ-001-9', testNames(source))).toBe(false);
    expect(hasTestFor('AC-ZZZ-001-2', testNames(source))).toBe(true);
  });

  it('does not count tests that do not run', () => {
    const source = [
      "it.skip('AC-ZZZ-001-1 skipped', () => {});",
      "test.skip('AC-ZZZ-001-2 skipped', () => {});",
      "it.todo('AC-ZZZ-001-3 todo');",
      "test.todo('AC-ZZZ-001-4 todo');",
      "xit('AC-ZZZ-001-5 skipped', () => {});",
      "it('AC-ZZZ-001-6 runs', () => {});",
    ].join('\n');
    expect(testNames(source)).toEqual(['AC-ZZZ-001-6 runs']);
    expect(hasTestFor('AC-ZZZ-001-1', testNames(source))).toBe(false);
  });

  it('does not count tests inside a skipped suite, braces and all', () => {
    const source = [
      "describe.skip('off', () => {",
      "  const data = { a: '}' };",
      "  it('AC-ZZZ-001-1 inside', () => { if (data) { return; } });",
      "  it('AC-ZZZ-001-2 inside', () => {});",
      "});",
      "describe.todo('AC-ZZZ-001-3 later');",
      "xdescribe('off too', () => { it('AC-ZZZ-001-4 inside', () => {}); });",
      "describe('on', () => { it('AC-ZZZ-001-5 runs', () => {}); });",
    ].join('\n');
    expect(testNames(source)).toEqual(['AC-ZZZ-001-5 runs']);
  });

  it('counts it.each and test.each, in call and template form', () => {
    const source = [
      "it.each([['a', 1], ['b', (2)]])('AC-ZZZ-001-1 each %s', () => {});",
      "test.each([1, 2])(\"AC-ZZZ-001-2 each %s\", () => {});",
      "it.each`\n  a | b\n  ${1} | ${2}\n`('AC-ZZZ-001-3 each table', () => {});",
      "describe.skip('off', () => { it.each([1])('AC-ZZZ-001-4 inside', () => {}); });",
      "it.skip.each([1])('AC-ZZZ-001-5 skipped', () => {});",
    ].join('\n');
    expect(testNames(source)).toEqual(['AC-ZZZ-001-1 each %s', 'AC-ZZZ-001-2 each %s', 'AC-ZZZ-001-3 each table']);
  });

  it.each([
    ['a skipped suite with a table', "describe.skip.each([1])('s', () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['describe.skipIf', "describe.skipIf(isCi)('s', () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['describe.runIf', "describe.runIf(isCi)('s', () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['describe.concurrent.skip', "describe.concurrent.skip('s', () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['suite.skip', "suite.skip('s', () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['a suite two levels up', "describe.skip('s', () => { describe('t', () => { it('AC-ZZZ-001-1 x', () => {}); }); });"],
    ['the skip option of a suite', "describe('s', { skip: true }, () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['the todo option of a suite', "describe('s', { todo: true }, () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['a suite with an empty table', "describe.each([])('s', () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['it.skipIf', "it.skipIf(isCi)('AC-ZZZ-001-1 x', () => {});"],
    ['it.runIf', "it.runIf(isCi)('AC-ZZZ-001-1 x', () => {});"],
    ['it.concurrent.skip', "it.concurrent.skip('AC-ZZZ-001-1 x', () => {});"],
    ['it["skip"]', "it['skip']('AC-ZZZ-001-1 x', () => {});"],
    ['it.fails, which passes when the check fails', "it.fails('AC-ZZZ-001-1 x', () => {});"],
    ['the skip option of a test', "it('AC-ZZZ-001-1 x', { skip: true }, () => {});"],
    ['the todo option of a test', "it('AC-ZZZ-001-1 x', { todo: true }, () => {});"],
    ['a skip option decided at run time', "it('AC-ZZZ-001-1 x', { skip: isCi }, () => {});"],
    ['options that can not be read', "it('AC-ZZZ-001-1 x', { ...options }, () => {});"],
    ['a test without a function', "it('AC-ZZZ-001-1 x');"],
    ['a test with undefined for a function', "it('AC-ZZZ-001-1 x', undefined);"],
    ['an empty table', "it.each([])('AC-ZZZ-001-1 x %s', () => {});"],
    ['an empty table with a type', "it.each([] as string[])('AC-ZZZ-001-1 x %s', () => {});"],
    ['an empty template table', "it.each`a | b`('AC-ZZZ-001-1 x $a', () => {});"],
    ['an ID in a string', "const source = \"it('AC-ZZZ-001-1 x', () => {});\";"],
    ['an ID in a template string', "const source = `\nit('AC-ZZZ-001-1 x', () => {});\n`;"],
    ['an ID in a string inside a running test', "it('other', () => { run(\"it('AC-ZZZ-001-1 x', () => {})\"); });"],
    ['a test inside a test', "it('other', () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['an ID in a suite name', "describe('AC-ZZZ-001-1 x', () => { it('other', () => {}); });"],
    ['another function', "check('AC-ZZZ-001-1 x', () => {});"],
    ['a suite chosen by a condition', "(ci ? describe.skip : describe)('s', () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['a suite chosen by a condition, through a variable', "const maybe = ci ? describe.skip : describe; maybe('s', () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['a skipped suite in a variable', "const off = describe.skip; off('s', () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['a test in a function given to another call', "later(() => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['a test in an object given to another call', "later({ run: () => { it('AC-ZZZ-001-1 x', () => {}); } });"],
    ['a test in a function given to a constructor', "new Later(() => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['a loop over an empty list', "[].forEach(() => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['a loop in a skipped suite', "describe.skip('s', () => { cases.forEach(() => { it('AC-ZZZ-001-1 x', () => {}); }); });"],
    ['a test next to it.only', "it('AC-ZZZ-001-1 x', () => {}); it.only('other', () => {});"],
    ['a test next to describe.only', "it('AC-ZZZ-001-1 x', () => {}); describe.only('s', () => { it('other', () => {}); });"],
    ['a test next to the only option', "it('AC-ZZZ-001-1 x', () => {}); it('other', { only: true }, () => {});"],
    ['a test next to it.only in a variable', "const focus = it.only; focus('other', () => {}); it('AC-ZZZ-001-1 x', () => {});"],
    ['a test next to it.only in a focused suite', "describe.only('s', () => { it('AC-ZZZ-001-1 x', () => {}); it.only('other', () => {}); });"],
    ['a format code right after the ID', "it.each([1])('AC-ZZZ-001-1%i x', () => {});"],
    ['a column right after the ID', "it.each([{ n: 1 }])('AC-ZZZ-001-1$n x', () => {});"],
    ['a number built at run time', "it(`AC-ZZZ-001-1${n} x`, () => {});"],
  ])('does not count %s', (_label, source) => {
    expect(hasTestFor('AC-ZZZ-001-1', testNames(source))).toBe(false);
  });

  it.each([
    ['a plain test', "it('AC-ZZZ-001-1 x', () => {});"],
    ['an async function', "test('AC-ZZZ-001-1 x', async function () {});"],
    ['other options', "it('AC-ZZZ-001-1 x', { timeout: 100, skip: false }, () => {});"],
    ['a timeout', "it('AC-ZZZ-001-1 x', () => {}, 5000);"],
    ['a suite with a table', "describe.each([1])('s %s', () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['a suite in a suite', "suite('s', () => { describe.concurrent('t', () => { it('AC-ZZZ-001-1 x', () => {}); }); });"],
    ['a test made in a loop', "for (const c of cases) { it(`AC-ZZZ-001-1 ${c}`, () => {}); }"],
    ['a test made with forEach', "cases.forEach((c) => { it(`AC-ZZZ-001-1 ${c}`, () => {}); });"],
    ['a test made with map', "Object.keys(cases).map((c) => it(`AC-ZZZ-001-1 ${c}`, () => {}));"],
    ['it.only', "it('other', () => {}); it.only('AC-ZZZ-001-1 x', () => {});"],
    ['a test in describe.only', "describe.only('s', () => { it('AC-ZZZ-001-1 x', () => {}); });"],
    ['the only option', "it('AC-ZZZ-001-1 x', { only: true }, () => {});"],
    ['only: false', "it('AC-ZZZ-001-1 x', { only: false }, () => {});"],
    ['the usual import', "import { describe, expect, it } from 'vitest'; it('AC-ZZZ-001-1 x', () => {});"],
    ['a format code later in the name', "it.each([1])('AC-ZZZ-001-1 %i', () => {});"],
    ['a table from a variable', "it.each(cases)('AC-ZZZ-001-1 x %s', () => {});"],
    ['a test after a skipped one', "it.skip('a', () => {}); it('AC-ZZZ-001-1 x', () => {});"],
  ])('counts %s', (_label, source) => {
    expect(hasTestFor('AC-ZZZ-001-1', testNames(source))).toBe(true);
  });

  it.each([
    ['a constant', 'const it = test.skip;'],
    ['a suite constant', 'const describe = ci ? suite.skip : suite;'],
    ['destructuring', 'const { skip: it } = test;'],
    ['a function', 'function it() {}'],
    ['a parameter', 'cases.forEach((test) => {});'],
    ['an assignment', 'it = test.skip;'],
    ['an assignment to a modifier', 'describe.only = describe.skip;'],
    ['an import under a runner name', "import { test as it } from 'vitest';"],
    ['an import of a runner under another name', "import { it as check } from 'vitest';"],
    ['an import from another module', "import { it } from './helpers';"],
    ['a default import', "import test from 'node:test';"],
  ])('counts no test of a file that rebinds a runner: %s', (_label, line) => {
    const reading = readTestFile(`\n${line}\nit('AC-ZZZ-001-1 x', () => {});\ntest('AC-ZZZ-001-2 x', () => {});`);
    expect(reading.names).toEqual([]);
    expect(reading.problem).toEqual({ line: 2, message: expect.stringContaining('another meaning') });
  });

  it('reports no problem for an ordinary file', () => {
    const source = "import { it } from 'vitest';\ntype Run = (test: string) => void;\nit('AC-ZZZ-001-1 x', () => {});";
    expect(readTestFile(source)).toEqual({ names: ['AC-ZZZ-001-1 x'] });
  });

  it('makes a Supported case fail when its only test is skipped', () => {
    const names = testNames("it.skip('AC-ZZZ-001-1 lit', () => {});");
    const issues = run({ cases: useCase('UC-ZZZ-001', '`Proposed`', 'Supported'), names });
    expect(messages(issues)).toContain('Auto criterion has no test named AC-ZZZ-001-1');
  });
});

describe('index acceptance column', () => {
  it('links the number of criteria, or shows a dash', () => {
    const { cases } = parseCategoryFile(CASE_FILE, `${useCase('UC-ZZZ-001', '`Proposed`', 'NotYet')}\n${useCase('UC-ZZZ-002', '`Proposed`', 'NotYet')}`);
    const index = buildIndex(cases, [{ code: 'ZZZ', name: 'Maps', file: 'maps.md' }], new Map([['UC-ZZZ-001', 3]]));
    expect(index).toContain('| Demo | Acceptance |');
    expect(index).toContain('| — | [3](./acceptance/maps.md#uc-zzz-001) |');
    expect(index).toMatch(/UC-ZZZ-002[^\n]*\| — \| — \|$/m);
  });
});
