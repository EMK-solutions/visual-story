import { transcriptSchema, type Transcript } from '../../voice/transcript';
import { getDataSet } from './index';

/** The two readings of *Local AI Media Library*, each with the word times of the whole story. */
export const VOICE_SETS = ['voice-clean-read', 'voice-pauses'] as const;

const COLUMNS = ['word', 'start', 'end'] as const;
/** Silence after the last word, as in a real recording. */
const TAIL_SECONDS = 1;

/** A voice data set in the form a transcription service answers with. */
export function voiceTranscript(id: string): Transcript {
  const set = getDataSet(id);
  if (!set) throw new Error(`Unknown data set "${id}"`);
  const missing = COLUMNS.filter((name) => !set.columns.some((column) => column.name === name));
  if (missing.length > 0) throw new Error(`Data set "${id}" has no word times: column ${missing.join(', ')} is missing`);
  const words = set.rows.map((row) => ({ text: row.word, startSeconds: row.start, endSeconds: row.end }));
  const lastEnd = Number(set.rows[set.rows.length - 1].end);
  return transcriptSchema.parse({ words, durationSeconds: lastEnd + TAIL_SECONDS });
}
