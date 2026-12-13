/**
 * The names of the tests that run, read from the syntax tree of a test file. Used to
 * check that an acceptance criterion has a test. Pure: source text in, names out.
 *
 * When something can't be read for certain, the test is not counted: a false "no test"
 * is seen at once, a false "tested" is not.
 */
import ts from 'typescript';

const TESTS = new Set(['it', 'test']);
const SUITES = new Set(['describe', 'suite']);
/** `xit(...)`, `xdescribe(...)`: nothing inside them runs. */
const DISABLED_ROOTS = new Set(['xit', 'xtest', 'xdescribe']);
/** Modifiers that leave a test running. Any other (`skip`, `todo`, `skipIf`, `runIf`, `fails`) means: not counted. */
const RUNNING = new Set(['only', 'concurrent', 'sequential', 'shuffle', 'each', 'for']);
const TABLES = new Set(['each', 'for']);
/** Array methods that run their function, so tests made in them count. */
const LOOPS = new Set(['forEach', 'map']);
/** Options that stop a test, or turn its result around. */
const STOPPING_OPTIONS = new Set(['skip', 'todo', 'fails']);
/** Stands for `${…}` in a name. A letter, so that `AC-X-001-1${n}` is not read as `AC-X-001-1`. */
const SUBSTITUTION = 'X';

interface Modifier {
  name: string;
  /** What the modifier was called with: `each([1, 2])`, or the template of a tagged one. */
  args?: readonly ts.Expression[];
  table?: ts.TemplateLiteral;
}

interface Chain {
  root: string;
  modifiers: Modifier[];
}

function unwrap(node: ts.Expression): ts.Expression {
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isNonNullExpression(node)) {
    return unwrap(node.expression);
  }
  return node;
}

/** `describe.concurrent.each(table)` as its root and modifiers; `undefined` when it is another kind of expression. */
function chainOf(expression: ts.Expression): Chain | undefined {
  const node = unwrap(expression);
  if (ts.isIdentifier(node)) return { root: node.text, modifiers: [] };
  if (ts.isPropertyAccessExpression(node)) {
    const chain = chainOf(node.expression);
    return chain && { ...chain, modifiers: [...chain.modifiers, { name: node.name.text }] };
  }
  if (ts.isElementAccessExpression(node)) {
    const chain = chainOf(node.expression);
    const name = ts.isStringLiteralLike(node.argumentExpression) ? node.argumentExpression.text : '?';
    return chain && { ...chain, modifiers: [...chain.modifiers, { name }] };
  }
  if (ts.isCallExpression(node)) return withCall(chainOf(node.expression), { args: node.arguments });
  if (ts.isTaggedTemplateExpression(node)) return withCall(chainOf(node.tag), { table: node.template });
  return undefined;
}

function withCall(chain: Chain | undefined, call: Omit<Modifier, 'name'>): Chain | undefined {
  const last = chain?.modifiers.at(-1);
  if (!chain || !last) return undefined;
  return { ...chain, modifiers: [...chain.modifiers.slice(0, -1), { ...last, ...call }] };
}

function hasRows({ args, table }: Modifier): boolean {
  if (table) return ts.isTemplateExpression(table);
  const rows = args?.[0] && unwrap(args[0]);
  return rows !== undefined && !(ts.isArrayLiteralExpression(rows) && rows.elements.length === 0);
}

function modifierRuns(modifier: Modifier): boolean {
  if (!RUNNING.has(modifier.name)) return false;
  return !TABLES.has(modifier.name) || hasRows(modifier);
}

/** Only `skip: false` (or no such option) lets a test run; options that can't be read count as stopped. */
function optionsRun(node: ts.Expression): boolean {
  const options = unwrap(node);
  if (!ts.isObjectLiteralExpression(options)) return false;
  return options.properties.every((property) => {
    if (ts.isSpreadAssignment(property) || !property.name || ts.isComputedPropertyName(property.name)) return false;
    if (!STOPPING_OPTIONS.has(property.name.text)) return true;
    return ts.isPropertyAssignment(property) && property.initializer.kind === ts.SyntaxKind.FalseKeyword;
  });
}

/** `(name, fn)`, `(name, options, fn)` or `(name, fn, timeout)`, with the function written in place. */
function argumentsRun(args: readonly ts.Expression[]): boolean {
  const rest = args.slice(1);
  const at = rest.findIndex((arg) => {
    const node = unwrap(arg);
    return ts.isArrowFunction(node) || ts.isFunctionExpression(node);
  });
  if (at < 0) return false;
  return rest.every((arg, index) => index === at || (index > at && !ts.isObjectLiteralExpression(unwrap(arg))) || optionsRun(arg));
}

function nameOf(node: ts.Expression | undefined): string | undefined {
  if (!node) return undefined;
  if (ts.isStringLiteralLike(node)) return node.text;
  if (!ts.isTemplateExpression(node)) return undefined;
  return node.head.text + node.templateSpans.map((span) => SUBSTITUTION + span.literal.text).join('');
}

function isRunner(name: ts.Node | undefined): boolean {
  return name !== undefined && ts.isIdentifier(name) && (TESTS.has(name.text) || SUITES.has(name.text));
}

function some(node: ts.Node, matches: (node: ts.Node) => boolean): boolean {
  return matches(node) || (ts.forEachChild(node, (child) => some(child, matches)) ?? false);
}

/** `import { it } from 'vitest'` is fine; another module, or an alias in either direction, is not. */
function importRebinds(node: ts.ImportSpecifier): boolean {
  if (!isRunner(node.name) && !isRunner(node.propertyName)) return false;
  const from = node.parent.parent.parent.moduleSpecifier;
  return node.propertyName !== undefined || !ts.isStringLiteral(from) || from.text !== 'vitest';
}

/** True when the node gives `it`, `test`, `describe` or `suite` another meaning. */
function rebinds(node: ts.Node): boolean {
  if (ts.isImportSpecifier(node)) return importRebinds(node);
  if (ts.isBinaryExpression(node)) {
    return node.operatorToken.kind === ts.SyntaxKind.EqualsToken && some(node.left, isRunner);
  }
  const declares =
    ts.isVariableDeclaration(node) || ts.isBindingElement(node) || ts.isParameter(node) || ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) || ts.isClassDeclaration(node) || ts.isImportClause(node) || ts.isNamespaceImport(node) ||
    ts.isImportEqualsDeclaration(node);
  return declares && isRunner(node.name);
}

function findRebinding(node: ts.Node): ts.Node | undefined {
  if (ts.isTypeNode(node)) return undefined;
  return rebinds(node) ? node : ts.forEachChild(node, findRebinding);
}

/** `.only`, `['only']`, `{ only: … }` (but not `only: false`) or `const { only } = it`. */
function isOnly(node: ts.Node): boolean {
  if (ts.isPropertyAccessExpression(node)) return node.name.text === 'only';
  if (ts.isElementAccessExpression(node)) return ts.isStringLiteralLike(node.argumentExpression) && node.argumentExpression.text === 'only';
  if (ts.isPropertyAssignment(node)) return isNamedOnly(node.name) && node.initializer.kind !== ts.SyntaxKind.FalseKeyword;
  if (ts.isShorthandPropertyAssignment(node)) return isNamedOnly(node.name);
  return ts.isBindingElement(node) && isNamedOnly(node.propertyName ?? node.name);
}

function isNamedOnly(name: ts.Node): boolean {
  return (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) && name.text === 'only';
}

/** Marked with `.only` in the chain or `only: true` in the options. */
function isFocused(chain: Chain, args: readonly ts.Expression[]): boolean {
  return chain.modifiers.some(({ name }) => name === 'only') || args.some((arg) => {
    const options = unwrap(arg);
    return ts.isObjectLiteralExpression(options) && options.properties.some((property) =>
      ts.isPropertyAssignment(property) && isNamedOnly(property.name) && property.initializer.kind === ts.SyntaxKind.TrueKeyword);
  });
}

/** `list.forEach(fn)` and `list.map(fn)`: the function runs, unless the list is written empty. */
function isLoop(call: ts.CallExpression): boolean {
  const callee = unwrap(call.expression);
  return ts.isPropertyAccessExpression(callee) && LOOPS.has(callee.name.text) && hasRows({ name: callee.name.text, args: [callee.expression] });
}

interface FoundTest {
  name: string;
  focused: boolean;
}

function collectTests(source: ts.SourceFile): FoundTest[] {
  const found: FoundTest[] = [];
  const visitCall = (call: ts.CallExpression, focused: boolean): void => {
    const chain = chainOf(call.expression);
    if (chain && DISABLED_ROOTS.has(chain.root)) return;
    const isTest = chain !== undefined && TESTS.has(chain.root);
    if (!chain || (!isTest && !SUITES.has(chain.root))) {
      // Nobody knows whether this call runs the functions it is given.
      visit(call.expression, focused);
      if (isLoop(call)) call.arguments.forEach((arg) => visit(arg, focused));
      return;
    }
    if (!chain.modifiers.every(modifierRuns) || !argumentsRun(call.arguments)) return;
    const marked = focused || isFocused(chain, call.arguments);
    if (!isTest) {
      // An `only` inside a focused suite narrows it further.
      const body = call.arguments.filter((arg) => !ts.isObjectLiteralExpression(unwrap(arg)));
      const narrowed = body.some((arg) => some(arg, isOnly));
      return body.forEach((arg) => visit(arg, marked && !narrowed));
    }
    // A test inside a test does not run, so its body is not read.
    const name = nameOf(call.arguments[0]);
    if (name !== undefined) found.push({ name, focused: marked });
  };
  const visit = (node: ts.Node, focused: boolean): void => {
    if (ts.isCallExpression(node)) return visitCall(node, focused);
    if (ts.isNewExpression(node)) return;
    ts.forEachChild(node, (child) => visit(child, focused));
  };
  visit(source, false);
  return found;
}

export interface TestFileReading {
  names: string[];
  /** Set when the file can't be read for certain; then no test of it counts. */
  problem?: { line: number; message: string };
}

/**
 * The tests that run: `it('name', fn)` and `test('name', fn)`, also with `.only`, `.concurrent`
 * or `.each(table)`, at the top level, in a suite, or in a loop (`for`, `.forEach`, `.map`).
 *
 * Not counted: a test that is, or sits in a suite that is, marked `skip`, `todo`, `skipIf`,
 * `runIf` or `fails` (in the chain or in the options); one without a function written in place;
 * one with an empty `each` table; one inside a function given to any other call, such as
 * `(ci ? describe.skip : describe)(…)` or `const off = describe.skip; off(…)`; every test
 * without `only` in a file that uses `only`; every test of a file that gives `it`, `test`,
 * `describe` or `suite` another meaning or imports one under another name (`problem`). A name
 * in a comment or a string is no test.
 *
 * Not seen, so counted though nothing is checked (the same list is in the use-case README):
 * - an empty test body, or one that checks nothing;
 * - `ctx.skip()` in a test's body or a hook, or an early `return` in a test's body;
 * - an `if`, another condition or an early `return` around a test;
 * - a test in a function nobody calls, or that only a skipped suite uses (`describe.skip('x', sharedTests)`);
 * - a table that is empty only at run time, or a `for` loop over an empty list.
 */
export function readTestFile(source: string): TestFileReading {
  const file = ts.createSourceFile('source.test.ts', source, ts.ScriptTarget.Latest, true);
  const rebinding = findRebinding(file);
  if (rebinding) {
    const line = file.getLineAndCharacterOfPosition(rebinding.getStart(file)).line + 1;
    const message = 'Test file gives it, test, describe or suite another meaning, so none of its tests count: import them from vitest under their own names';
    return { names: [], problem: { line, message } };
  }
  const tests = collectTests(file);
  const counted = some(file, isOnly) ? tests.filter((test) => test.focused) : tests;
  return { names: counted.map((test) => test.name) };
}

/** Names of the tests that run; see `readTestFile` for what counts. */
export function testNames(source: string): string[] {
  return readTestFile(source).names;
}
