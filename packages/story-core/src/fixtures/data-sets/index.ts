/**
 * Test data sets for the use-case catalogue: small, invented tables that
 * acceptance criteria and demos share (`docs/product-modules/story/use-cases/acceptance/`).
 * To add one, put `<id>.json` beside this file and add an explicit import below
 * (no file-system access: this runs in tests and in the bundler alike).
 */
import { z } from 'zod';
import customersByCanton from './customers-by-canton.json';
import marketEntry from './market-entry.json';
import offices from './offices.json';
import salesByCountry from './sales-by-country.json';
import salesByState from './sales-by-state.json';
import salesInEurope from './sales-in-europe.json';
import voiceAcrossScenes from './voice-across-scenes.json';
import voiceCleanRead from './voice-clean-read.json';
import voicePauses from './voice-pauses.json';
import voiceQuickList from './voice-quick-list.json';
import voiceStillPicture from './voice-still-picture.json';

export const DATA_COLUMN_TYPES = ['text', 'number', 'year', 'percent'] as const;

const columnSchema = z.object({
  name: z.string().min(1),
  type: z.enum(DATA_COLUMN_TYPES),
  unit: z.string().optional(),
});

const cellSchema = z.union([z.string(), z.number(), z.null()]);

/** `null` is a missing value, kept on purpose: every set holds at least one awkward value. */
export const dataSetSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'id must be kebab-case'),
    title: z.string().min(1),
    note: z.string().min(1),
    isSample: z.literal(true),
    columns: z.array(columnSchema).min(1),
    rows: z.array(z.record(z.string(), cellSchema)).min(1),
  })
  .superRefine((set, ctx) => {
    const types = new Map(set.columns.map((column) => [column.name, column.type]));
    if (types.size !== set.columns.length) ctx.addIssue({ code: 'custom', message: 'duplicate column name', path: ['columns'] });
    set.rows.forEach((row, index) => {
      for (const name of types.keys()) {
        if (!(name in row)) ctx.addIssue({ code: 'custom', message: `column "${name}" is missing (write null for a missing value)`, path: ['rows', index, name] });
      }
      for (const [key, value] of Object.entries(row)) {
        const type = types.get(key);
        if (type === undefined) {
          ctx.addIssue({ code: 'custom', message: `unknown column "${key}"`, path: ['rows', index, key] });
        } else if (value !== null && (type === 'text') !== (typeof value === 'string')) {
          ctx.addIssue({ code: 'custom', message: `"${key}" must be ${type === 'text' ? 'text' : 'a number'}`, path: ['rows', index, key] });
        }
      }
    });
  });

export type DataSet = z.infer<typeof dataSetSchema>;

/** The raw documents; each new set is one `import` line and one entry here. */
const RAW_DATA_SETS: readonly unknown[] = [marketEntry, salesByCountry, salesByState, salesInEurope, offices, customersByCanton, voiceCleanRead, voicePauses, voiceQuickList, voiceStillPicture, voiceAcrossScenes];

export const DATA_SETS: readonly DataSet[] = RAW_DATA_SETS.map((raw) => dataSetSchema.parse(raw));

export function getDataSet(id: string): DataSet | undefined {
  return DATA_SETS.find((set) => set.id === id);
}
