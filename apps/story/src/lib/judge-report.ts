import type { Mark, Verdict } from './gallery-types';

/** What `judge.json` keeps of one judged version. */
export interface JudgeRecord {
  patternId: string;
  versionId: string;
  verdict: Verdict;
  summary: string;
  issueCount: number;
  model: string;
  costUsd: number | null;
  seconds: number;
}

export interface AgreementRow {
  patternId: string;
  versionId: string;
  author: Verdict | null;
  judge: Verdict;
  /** Null when the author gave no mark. */
  isMatch: boolean | null;
  authorNote: string;
  judgeSummary: string;
}

export interface Agreement {
  rows: AgreementRow[];
  /** Versions with both an author's mark and a judge's verdict. */
  compared: number;
  exact: number;
  /** Good against bad, or bad against good. */
  offByTwo: number;
  markdown: string;
}

const RANK: Record<Verdict, number> = { good: 0, fix: 1, bad: 2 };

const cell = (text: string): string => text.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim();

/** One row per judged version beside the author's mark, and how often the two agree. */
export function agreementReport(records: readonly JudgeRecord[], marks: readonly Mark[], runStamp: string): Agreement {
  const rows = records
    .map((record): AgreementRow => {
      const mark = marks.find((candidate) => candidate.patternId === record.patternId && candidate.versionId === record.versionId);
      return {
        patternId: record.patternId,
        versionId: record.versionId,
        author: mark?.verdict ?? null,
        judge: record.verdict,
        isMatch: mark ? mark.verdict === record.verdict : null,
        authorNote: mark?.note ?? '',
        judgeSummary: record.summary,
      };
    })
    .sort((a, b) => a.patternId.localeCompare(b.patternId) || a.versionId.localeCompare(b.versionId));
  const compared = rows.filter((row) => row.author !== null);
  const exact = compared.filter((row) => row.isMatch).length;
  const offByTwo = compared.filter((row) => row.author !== null && Math.abs(RANK[row.author] - RANK[row.judge]) === 2).length;
  const percent = compared.length === 0 ? 'no marks to compare' : `${Math.round((exact / compared.length) * 100)} %`;
  const cost = records.reduce((sum, record) => sum + (record.costUsd ?? 0), 0);
  const lines = [
    `# Judge against the author, run ${runStamp}`,
    '',
    `Model: ${[...new Set(records.map((record) => record.model))].join(', ') || 'none'} - versions judged: ${records.length} - cost: ${cost.toFixed(4)} USD`,
    '',
    '| Pattern | Version | Author | Judge | Match | Author note | Judge summary |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((row) => `| ${row.patternId} | ${row.versionId} | ${row.author ?? '-'} | ${row.judge} | ${row.isMatch === null ? '-' : row.isMatch ? 'yes' : 'no'} | ${cell(row.authorNote)} | ${cell(row.judgeSummary)} |`),
    '',
    `Agreement: ${exact} of ${compared.length} exact (${percent}). Off by two (good against bad): ${offByTwo}.`,
    '',
  ];
  return { rows, compared: compared.length, exact, offByTwo, markdown: lines.join('\n') };
}
