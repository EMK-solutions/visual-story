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

/**
 * Names of the tests that run: `it('name', fn)` and `test('name', fn)`, also with `.only`,
 * `.concurrent` or `.each(table)`. Not counted: a test that is, or sits in a suite that is,
 * marked `skip`, `todo`, `skipIf`, `runIf` or `fails` (in the chain or in the options); one
 * without a function; one with an empty `each` table. A name in a comment or a string is no test.
 *
 * Not seen: `ctx.skip()` or an early `return` inside a test's body, an `if` around a test, a
 * suite skipped through a variable (`describe.skip('x', sharedTests)`), and a table that is
 * empty only at run time.
 */
export function testNames(source: string): string[] {
  const names: string[] = [];
  const visit = (node: ts.Node): void => {
    const chain = ts.isCallExpression(node) ? chainOf(node.expression) : undefined;
    if (!chain || !ts.isCallExpression(node)) return ts.forEachChild(node, visit);
    if (DISABLED_ROOTS.has(chain.root)) return undefined;
    const isTest = TESTS.has(chain.root);
    if (!isTest && !SUITES.has(chain.root)) return ts.forEachChild(node, visit);
    if (!chain.modifiers.every(modifierRuns) || !argumentsRun(node.arguments)) return undefined;
    // A test inside a test does not run, so its body is not read.
    if (!isTest) return node.arguments.forEach(visit);
    const name = nameOf(node.arguments[0]);
    if (name !== undefined) names.push(name);
    return undefined;
  };
  visit(ts.createSourceFile('source.test.ts', source, ts.ScriptTarget.Latest, true));
  return names;
}
