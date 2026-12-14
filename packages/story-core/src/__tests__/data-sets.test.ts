import { describe, expect, it } from 'vitest';
import { DATA_SETS, dataSetSchema, getDataSet } from '../fixtures/data-sets';
import { getMap } from '../maps';
import { linesOf } from './acceptance/demo-scripts';

const SET = {
  id: 'market-entry',
  title: 'Market entry',
  note: 'Invented figures.',
  isSample: true,
  columns: [
    { name: 'country', type: 'text' },
    { name: 'year', type: 'year' },
  ],
  rows: [
    { country: 'France', year: 2019 },
    { country: 'Spain', year: null },
  ],
};

describe('data sets', () => {
  it('parses every registered set, with unique ids', () => {
    const ids = DATA_SETS.map((set) => set.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const set of DATA_SETS) {
      expect(dataSetSchema.safeParse(set).success).toBe(true);
      expect(getDataSet(set.id)).toBe(set);
    }
  });

  it('registers every file of the folder under its file name', () => {
    const files = import.meta.glob('../fixtures/data-sets/*.json', { eager: true, import: 'default' });
    const names = Object.entries(files).map(([path, set]) => [path.split('/').at(-1), `${dataSetSchema.parse(set).id}.json`]);
    for (const [file, expected] of names) expect(file).toBe(expected);
    expect(names.map(([file]) => file).sort()).toEqual(DATA_SETS.map((set) => `${set.id}.json`).sort());
  });

  it('accepts a small sample set with a missing value', () => {
    expect(dataSetSchema.safeParse(SET).success).toBe(true);
  });

  it.each([
    ['not marked as a sample', { ...SET, isSample: false }],
    ['an id that is not kebab-case', { ...SET, id: 'Market Entry' }],
    ['a row with an unknown column', { ...SET, rows: [{ country: 'France', year: 2019, size: 1 }] }],
    ['a number in a text column', { ...SET, rows: [{ country: 5, year: 2019 }] }],
    ['text in a number column', { ...SET, rows: [{ country: 'France', year: 'soon' }] }],
    ['a repeated column name', { ...SET, columns: [SET.columns[0], SET.columns[0]] }],
    ['a row that leaves out a column', { ...SET, rows: [{ country: 'France' }] }],
    ['no rows', { ...SET, rows: [] }],
  ])('rejects %s', (_label, value) => {
    expect(dataSetSchema.safeParse(value).success).toBe(false);
  });
});

type Row = Record<string, string | number | null>;

function rowsOf(id: string): Row[] {
  const set = getDataSet(id);
  if (!set) throw new Error(`missing data set ${id}`);
  return set.rows;
}

const COUNTRIES = [
  'Portugal', 'Spain', 'France', 'Ireland', 'United Kingdom', 'Belgium', 'Netherlands',
  'Luxembourg', 'Germany', 'Switzerland', 'Austria', 'Italy', 'Denmark',
];
const CODES: Record<string, string> = {
  Portugal: 'PT', Spain: 'ES', France: 'FR', Ireland: 'IE', 'United Kingdom': 'GB', Belgium: 'BE', Netherlands: 'NL',
  Luxembourg: 'LU', Germany: 'DE', Switzerland: 'CH', Austria: 'AT', Italy: 'IT', Denmark: 'DK',
};

function kmBetween(a: Row, b: Row): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const [la, lb] = [rad(Number(a.latitude)), rad(Number(b.latitude))];
  const dLon = rad(Number(b.longitude) - Number(a.longitude));
  const cos = Math.sin(la) * Math.sin(lb) + Math.cos(la) * Math.cos(lb) * Math.cos(dLon);
  return 6371 * Math.acos(Math.min(1, cos));
}

describe('data set sales-by-country', () => {
  const rows = rowsOf('sales-by-country');
  const withData = rows.filter((row) => row.revenue !== null);
  const by = (key: string) => [...withData].sort((a, b) => Number(b[key]) - Number(a[key])).map((row) => row.country);

  it('holds the 13 confirmed countries with their ISO codes, once each', () => {
    expect(rows.map((row) => row.country).sort()).toEqual([...COUNTRIES].sort());
    for (const row of rows) expect(row.code).toBe(CODES[String(row.country)]);
  });

  it('has exactly one country without data, with every figure missing', () => {
    const empty = rows.filter((row) => row.revenue === null || row.margin === null || row.growth === null);
    expect(empty).toHaveLength(1);
    expect(empty[0]).toMatchObject({ country: 'Ireland', revenue: null, margin: null, growth: null });
  });

  it('has Germany and France as the two highest revenues', () => {
    expect(by('revenue').slice(0, 2)).toEqual(['Germany', 'France']);
  });

  it('has Switzerland as one of the smaller markets with the highest margin', () => {
    expect(by('margin')[0]).toBe('Switzerland');
    expect(by('revenue').indexOf('Switzerland')).toBeGreaterThanOrEqual(withData.length - 3);
  });

  it('has Luxembourg as the tiny country with the highest growth, not a top revenue', () => {
    expect(by('growth')[0]).toBe('Luxembourg');
    expect(by('revenue').at(-1)).toBe('Luxembourg');
  });

  it('has exactly one negative growth', () => {
    expect(withData.filter((row) => Number(row.growth) < 0).map((row) => row.country)).toEqual(['Italy']);
  });

  it('names its invented figures and awkward values in the note', () => {
    const note = getDataSet('sales-by-country')?.note ?? '';
    for (const word of ['Invented', 'Ireland', 'Italy', 'Luxembourg', 'Switzerland']) expect(note).toContain(word);
  });
});

describe('data set market-entry', () => {
  const rows = rowsOf('market-entry');
  const year = (country: string) => Number(rows.find((row) => row.country === country)?.year);

  it('has France first, then Germany, then Spain in 2026', () => {
    expect(year('France')).toBeLessThan(year('Germany'));
    expect(year('Germany')).toBeLessThan(year('Spain'));
    expect(year('Spain')).toBe(2026);
  });

  it('has three countries entering in one earlier year: Germany, Austria, Switzerland', () => {
    const shared = rows.filter((row) => row.year === year('Germany')).map((row) => row.country).sort();
    expect(shared).toEqual(['Austria', 'Germany', 'Switzerland']);
    expect(year('Germany')).toBeLessThan(2026);
  });

  it('has France alone in its year and ISO codes from the confirmed list', () => {
    expect(rows.filter((row) => row.year === year('France'))).toHaveLength(1);
    for (const row of rows) expect(row.code).toBe(CODES[String(row.country)]);
  });

  it('says in its note that the figures are invented and names the shared year', () => {
    const note = getDataSet('market-entry')?.note ?? '';
    expect(note).toContain('Invented');
    expect(note).toContain('Germany, Austria and Switzerland');
  });
});

describe('data set offices', () => {
  const rows = rowsOf('offices');

  it('has exactly five offices, in confirmed countries with matching ISO codes', () => {
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      expect(COUNTRIES).toContain(row.country);
      expect(row.code).toBe(CODES[String(row.country)]);
    }
  });

  it('has Zurich as the largest headcount', () => {
    const largest = [...rows].sort((a, b) => Number(b.headcount) - Number(a.headcount))[0];
    expect(largest.city).toBe('Zurich');
  });

  it('has exactly one pair of cities close together (under 60 km)', () => {
    const close: string[] = [];
    rows.forEach((a, i) => rows.slice(i + 1).forEach((b) => {
      if (kmBetween(a, b) < 60) close.push(`${a.city}/${b.city}`);
    }));
    expect(close).toEqual(['Brussels/Antwerp']);
  });

  it('has one long city name and real longitude and latitude', () => {
    expect(rows.filter((row) => String(row.city).length > 12).map((row) => row.city)).toEqual(['Frankfurt am Main']);
    for (const row of rows) {
      expect(Math.abs(Number(row.latitude))).toBeGreaterThan(35);
      expect(Math.abs(Number(row.latitude))).toBeLessThan(60);
      expect(Math.abs(Number(row.longitude))).toBeLessThan(15);
    }
    expect(Number(rows.find((row) => row.city === 'Madrid')?.longitude)).toBeLessThan(0);
  });

  it('says in its note which values are awkward', () => {
    const note = getDataSet('offices')?.note ?? '';
    for (const word of ['Invented', 'Brussels', 'Antwerp', 'Frankfurt am Main']) expect(note).toContain(word);
  });
});

describe('data set customers-by-canton', () => {
  const rows = rowsOf('customers-by-canton');
  const customers = (code: string) => Number(rows.find((row) => row.code === code)?.customers);

  it('holds the 26 cantons, once each, with the codes used in Switzerland', () => {
    const codes = rows.map((row) => row.code).sort();
    expect(codes).toEqual('AG AI AR BE BL BS FR GE GL GR JU LU NE NW OW SG SH SO SZ TG TI UR VD VS ZG ZH'.split(' '));
    expect(new Set(rows.map((row) => row.canton)).size).toBe(26);
  });

  it('has Zurich, Bern and Vaud as the three highest, in this order', () => {
    const highest = [...rows].sort((a, b) => Number(b.customers) - Number(a.customers)).slice(0, 3);
    expect(highest.map((row) => row.canton)).toEqual(['Zurich', 'Bern', 'Vaud']);
  });

  it('has exactly one canton without customers, as a real zero, and no missing value', () => {
    expect(rows.filter((row) => row.customers === 0).map((row) => row.code)).toEqual(['AI']);
    expect(rows.every((row) => row.customers !== null)).toBe(true);
  });

  it('has two very small cantons with many customers and the largest canton with few', () => {
    for (const code of ['BS', 'GE']) expect(customers(code)).toBeGreaterThan(500);
    expect(customers('GR')).toBeLessThan(100);
  });

  it('says in its note that the figures are invented and that the zero is no missing value', () => {
    const note = getDataSet('customers-by-canton')?.note ?? '';
    for (const words of ['Invented', 'Appenzell Innerrhoden', 'not a missing one']) expect(note).toContain(words);
  });
});

describe('data set sales-by-state', () => {
  const rows = rowsOf('sales-by-state');

  it('holds the 16 states with the names and codes of the map, in its order', () => {
    expect(rows).toHaveLength(16);
    expect(rows.map(({ state, code }) => ({ name: state, code }))).toEqual(getMap('de/laender')!.regions.map(({ name, code }) => ({ name, code })));
  });

  it('adds up to Germany in sales-by-country', () => {
    const total = rowsOf('sales-by-country').find(({ code }) => code === 'DE')!.revenue;
    expect(total).toBe(412);
    expect(rows.reduce((sum, { revenue }) => sum + Number(revenue ?? 0), 0)).toBe(total);
  });

  it('has one missing number, one real zero, and two tiny states that are strong', () => {
    const codesWith = (revenue: number | null) => rows.filter((row) => row.revenue === revenue).map(({ code }) => code);
    expect([codesWith(null), codesWith(0)]).toEqual([['SL'], ['MV']]);
    for (const code of ['BE', 'HH']) expect(Number(rows.find((row) => row.code === code)!.revenue)).toBeGreaterThan(20);
  });

  it('says in its note that the figures are invented and that the missing number is no zero', () => {
    const note = getDataSet('sales-by-state')?.note ?? '';
    for (const words of ['Invented', 'Saarland has no number (null)', 'not the 0']) expect(note).toContain(words);
  });
});

const LOCAL_AI_LINES = [
  'Can local AI power your photo and video library?',
  'Can your PC do what Google Photos and Apple Photos do, while keeping your data fully private?',
  'Find a photo or video by describing it in plain language.',
  'Detect faces automatically, and recognize family and friends in both photos and videos.',
  'Find similar images.',
  'Analyze images and extract the data, for example from an invoice.',
  'Transcribe speech to text, and then search it.',
  'And even more.',
  "That's the challenge I took on a few months ago, as a proof of concept.",
  "It wasn't as easy as I thought,",
  'but it worked!',
  "Let's start with face detection and recognition.",
];
const PAYMENTS_LINES = [
  'Payments come first this quarter.',
  'The work covers checkout, refunds and fraud, and a few smaller topics.',
  'Checkout gets the most time, because every customer sees it.',
];

/** The text of one line as it was transcribed. */
function spokenLine(rows: Row[], line: number): string {
  return rows.filter((row) => row.line === line).map((row) => row.word).join(' ');
}

/** The silence between the last word of `line` and the first word of the next one. */
function silenceAfter(rows: Row[], line: number): number {
  const end = Math.max(...rows.filter((row) => row.line === line).map((row) => Number(row.end)));
  const next = Math.min(...rows.filter((row) => row.line === line + 1).map((row) => Number(row.start)));
  return next - end;
}

describe.each([
  ['voice-clean-read', LOCAL_AI_LINES, ['Analyze', 'Analyse']],
  ['voice-pauses', LOCAL_AI_LINES, ['Analyze', 'Analyse']],
  ['voice-quick-list', PAYMENTS_LINES, ['refunds', 'refund']],
])('data set %s', (id, lines, [written, transcribed]) => {
  const rows = rowsOf(id);

  it('has words that rise in time and never overlap', () => {
    rows.forEach((row, index) => {
      expect(Number(row.end)).toBeGreaterThan(Number(row.start));
      if (index > 0) expect(Number(row.start)).toBeGreaterThanOrEqual(Number(rows[index - 1].end));
    });
  });

  it('holds every line of the story in order, with one word transcribed differently', () => {
    const order = rows.filter((row) => row.line !== null).map((row) => Number(row.line));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect([...new Set(order)]).toEqual(lines.map((_, index) => index + 1));
    expect(lines.map((_, index) => spokenLine(rows, index + 1))).toEqual(lines.map((line) => line.replace(written, transcribed)));
    expect(lines.join(' ')).toContain(written);
  });

  it('says in its note that the times are invented', () => {
    expect(getDataSet(id)?.note).toContain('Invented');
  });
});

describe.each([
  ['voice-still-picture', 'uc-voice-005'],
  ['voice-still-picture', 'uc-voice-006'],
  ['voice-across-scenes', 'uc-voice-007'],
] as const)('data set %s, read for %s', (id, demoId) => {
  const rows = rowsOf(id);
  const segments = linesOf(demoId);

  it('has words that rise in time and never overlap', () => {
    const times = rows.flatMap((row) => [Number(row.start), Number(row.end)]);
    times.slice(1).forEach((time, index) => expect(time).toBeGreaterThan(times[index]));
  });

  it('holds every speech segment of the demo, in order and word for word', () => {
    const order = rows.map((row) => Number(row.line));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect([...new Set(order)]).toEqual(segments.map((_, index) => index + 1));
    expect(segments.map((_, index) => spokenLine(rows, index + 1))).toEqual(segments);
  });

  it('says in its note that the times are invented', () => {
    expect(getDataSet(id)?.note).toContain('Invented');
  });
});

describe('awkward moments of the voice data sets', () => {
  it('leaves about 2 s without words before the last line of the clean read', () => {
    const rows = rowsOf('voice-clean-read');
    expect(silenceAfter(rows, 11)).toBeCloseTo(2, 1);
    expect(rows.every((row) => row.line !== null)).toBe(true);
  });

  it('has a late start, a 4 s pause, an "um" and a repeated word in the slow read', () => {
    const rows = rowsOf('voice-pauses');
    expect(rows[0].start).toBe(2);
    expect(silenceAfter(rows, 6)).toBeCloseTo(4, 1);
    expect(silenceAfter(rows, 11)).toBeCloseTo(2.5, 1);
    expect(rows.filter((row) => row.line === null).map((row) => row.word)).toEqual(['um,', 'then']);
  });

  it('rests between the topics of the still picture, and never names its icon', () => {
    const rows = rowsOf('voice-still-picture');
    expect([4, 6, 7, 9].map((line) => Number(silenceAfter(rows, line).toFixed(1)))).toEqual([0.7, 0.3, 0.8, 0.9]);
    expect(rows.some((row) => /growth|trend/i.test(String(row.word)))).toBe(false);
  });

  it('runs one sentence over three segments, almost without a pause', () => {
    const rows = rowsOf('voice-across-scenes');
    for (const line of [4, 5]) expect(silenceAfter(rows, line)).toBeCloseTo(0.12, 1);
  });

  it('names three items 0.4 s apart and never names Invoices', () => {
    const rows = rowsOf('voice-quick-list');
    const start = (word: string) => Number(rows.find((row) => row.word === word)?.start);
    expect(start('refund') - start('checkout,')).toBeCloseTo(0.4, 2);
    expect(start('fraud,') - start('refund')).toBeCloseTo(0.4, 2);
    expect(rows.some((row) => /invoice/i.test(String(row.word)))).toBe(false);
  });
});
