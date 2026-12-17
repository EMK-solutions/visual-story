import type { VarietyChange, VarietyReport } from '@visual-flow/story-core';

/** One story of the variety table: a name, and its report or why there is none. */
export interface VarietyRow {
  name: string;
  report: VarietyReport | null;
  /** Why there is no report. */
  note?: string;
  /** Lists every change and every still under the table. */
  detail?: boolean;
}

const HEADERS = [
  'Story', 'Key stills', 'Seconds', 'Changes', 'Builds', 'Carry %', 'Transform %', 'Camera %', 'Replace %', 'Carry or transform %',
  'Zoom in/out/pan/returns', 'Leads', 'Even rows', 'Median fill %', 'Tones', 'Longest same run', 'Move lengths', 'Motion faults',
];
const NOTHING = '-';

const percent = (share: number): string => `${Math.round(share * 100)}`;
const seconds = (value: number): string => value.toFixed(1);

function cellsOf({ name, report }: VarietyRow): string[] {
  if (!report) return [name, ...HEADERS.slice(1).map(() => NOTHING)];
  const { moves, pace } = report;
  return [
    name,
    `${report.keyStills}`,
    seconds(report.seconds),
    `${report.changes.length}`,
    `${report.builds}`,
    percent(report.carry.share),
    percent(report.transform.share),
    percent(report.camera.share),
    percent(report.replace.share),
    percent(report.carryOrTransformShare),
    `${moves.zoomIn}/${moves.zoomOut}/${moves.pan}/${moves.returns}`,
    `${report.leads}/${report.keyStills}`,
    `${report.evenRows}`,
    percent(report.medianFill),
    `${report.palette.tones}`,
    `${pace.longestSameRun}`,
    `${pace.distinctMoveLengths}`,
    `${report.motionFaults}`,
  ];
}

const tableOf = (rows: readonly string[][]): string => rows.map((cells) => `| ${cells.join(' | ')} |`).join('\n');

/** `a 3, b 1`, most used first; a dash for nothing. */
function listOf(counts: Readonly<Record<string, number>> | undefined): string {
  const entries = Object.entries(counts ?? {}).sort((first, second) => second[1] - first[1] || first[0].localeCompare(second[0]));
  return entries.length > 0 ? entries.map(([name, count]) => `${name} ${count}`).join(', ') : NOTHING;
}

const idsOf = (label: string, ids: readonly string[]): string => (ids.length > 0 ? ` ${label} ${ids.join(' ')}` : '');

/** One line per change: where it goes, what it did, and which items stayed, came and went. */
export function changeLine({ fromTitle, toTitle, kinds, stayed, arrived, left, camera, isReturn }: VarietyChange): string {
  const names = [...(kinds.length > 0 ? kinds : ['still']), ...(camera ? [`${camera}${isReturn ? ' (return)' : ''}`] : [])];
  return `  - ${fromTitle} -> ${toTitle}: ${names.join(', ')};${idsOf('stayed', stayed)}${idsOf('arrived', arrived)}${idsOf('left', left)}`;
}

function blockOf({ name, report, note, detail }: VarietyRow): string[] {
  if (!report) return [`**${name}**: ${note ?? 'no story'}`];
  const { spec, script, transforms } = report;
  const lines = [
    `**${name}**`,
    `- layouts: ${listOf(spec?.layouts)}; via: ${listOf(spec?.vias)}; reveals: ${listOf(spec?.reveals)}; look: ${listOf(spec?.looks)}; bigger ${spec?.biggers ?? 0}, others dim ${spec?.dims ?? 0}`,
    `- verbs: ${listOf(script?.verbs)}; enter from: ${listOf(script?.enterFrom)}; enter style: ${listOf(script?.enterStyle)}`,
    `- transforms: resized ${transforms.resized}, counted ${transforms.counted}, opened ${transforms.opened}, emerged ${transforms.emerged}, emphasised ${transforms.emphasised}; count-ups ${report.countUps}`,
    `- kinds on screen: ${listOf(report.palette.kinds)}; hold s ${seconds(report.pace.hold.min)}/${seconds(report.pace.hold.median)}/${seconds(report.pace.hold.max)}; move s ${seconds(report.pace.move.min)}/${seconds(report.pace.move.median)}/${seconds(report.pace.move.max)}`,
  ];
  if (!detail) return lines;
  return [
    ...lines,
    '- changes:',
    ...report.changes.map(changeLine),
    '- stills:',
    ...report.stills.map((still) => `  - ${still.title}: ${still.items} items, ratio ${still.ratio === null ? NOTHING : still.ratio.toFixed(2)}, fill ${percent(still.fill)}%, ${still.leads ? 'leads' : 'no lead'}${still.isSpotlight ? ', spotlight' : ''}${still.isAlone ? ', alone' : ''}`),
  ];
}

/** The rows as a Markdown table, then a short block per story, with the lines of each change when `detail` is set on the row. */
export function varietyTable(rows: readonly VarietyRow[]): string {
  if (rows.length === 0) return 'No story to count.';
  const table = tableOf([HEADERS, HEADERS.map(() => '---'), ...rows.map(cellsOf)]);
  return [table, '', ...rows.flatMap((row) => [...blockOf(row), ''])].join('\n').trimEnd();
}
