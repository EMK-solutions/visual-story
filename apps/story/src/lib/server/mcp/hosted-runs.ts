import { failOn } from '../story-store';
import { generationRunSchema, RUN_TIMES, type GenerationRun, type RunStore } from './generation-runs';
import { storyRowFinder, type StoryRow } from './story-row';

/**
 * The runs on a hosted site, in the table `story_generation_runs` (ADR-027): a run works in the server that got the
 * request, and the next question may reach another one.
 */

const UNIQUE_VIOLATION = '23505';

interface RunRow {
  state: unknown;
  updated_at: string;
}

const table = ({ owner }: StoryRow) => owner.client.from('story_generation_runs');
const columnsOf = (run: GenerationRun) => ({ run_id: run.id, state: run, is_running: run.outcome === null });

/** The store of one call of a tool, or of one run. */
export function hostedRunStore(): RunStore {
  const findRow = storyRowFinder();
  return {
    async claim(run) {
      const row = await findRow(run.storyboardId);
      if (row === null) throw new Error('The story is gone');
      const first = await table(row).insert({ story_id: row.rowId, ...columnsOf(run) });
      if (first.error === null) return true;
      if (first.error.code !== UNIQUE_VIOLATION) failOn(first.error, 'the run was not started');
      // The database checks this again for the second of two servers, after the first one has the place.
      const silentSince = new Date(Date.now() - RUN_TIMES.silentMs).toISOString();
      const { data, error } = await table(row).update(columnsOf(run)).eq('story_id', row.rowId).or(`is_running.eq.false,updated_at.lt.${silentSince}`).select('story_id');
      failOn(error, 'the run was not started');
      return data?.length === 1;
    },

    async write(run) {
      const row = await findRow(run.storyboardId);
      if (row === null) return;
      // Checked by the database, because a write that was given up can arrive after the next one. As text: a time in
      // milliseconds has 13 digits until the year 2286.
      const { error } = await table(row).update(columnsOf(run)).eq('story_id', row.rowId).eq('run_id', run.id).lte('state->>seenAt', String(run.seenAt));
      failOn(error, 'the run was not written');
    },

    async drop(run) {
      const row = await findRow(run.storyboardId);
      if (row === null) return;
      const { error } = await table(row).delete().eq('story_id', row.rowId).eq('run_id', run.id);
      failOn(error, 'the run was not removed');
    },

    async read(storyboardId) {
      const row = await findRow(storyboardId);
      if (row === null) return null;
      const { data, error } = await table(row).select('state, updated_at').eq('story_id', row.rowId).maybeSingle<RunRow>();
      failOn(error, 'the run was not read');
      return data === null ? null : { ...generationRunSchema.parse(data.state), seenAt: Date.parse(data.updated_at) };
    },
  };
}
