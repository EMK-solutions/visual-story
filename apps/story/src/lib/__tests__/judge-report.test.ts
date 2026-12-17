import { describe, expect, it } from 'vitest';
import type { Mark } from '../gallery-types';
import { agreementReport, type JudgeRecord } from '../judge-report';

const record = (patternId: string, versionId: string, verdict: JudgeRecord['verdict'], summary = 'Summary.'): JudgeRecord => ({ patternId, versionId, verdict, summary, issueCount: 1, model: 'm', costUsd: 0.1, seconds: 5 });
const mark = (patternId: string, versionId: string, verdict: Mark['verdict'], note = 'Note'): Mark => ({ patternId, versionId, verdict, note, at: '2026-12-15T00:00:00Z' });

describe('agreementReport', () => {
  const marks = [mark('GAL-A-01', 'a', 'good'), mark('GAL-A-01', 'b', 'bad', 'Empty | bad'), mark('GAL-A-01', 'c', 'fix')];
  const records = [record('GAL-A-01', 'b', 'good'), record('GAL-A-01', 'a', 'good'), record('GAL-A-01', 'c', 'bad'), record('GAL-A-01', 'd', 'fix')];
  const report = agreementReport(records, marks, 'run-1');

  it('has one row per judged version in order, with match yes, no, and none without a mark', () => {
    expect(report.rows.map((row) => [row.versionId, row.author, row.judge, row.isMatch])).toEqual([
      ['a', 'good', 'good', true],
      ['b', 'bad', 'good', false],
      ['c', 'fix', 'bad', false],
      ['d', null, 'fix', null],
    ]);
  });

  it('counts exact matches and good against bad over the marked versions only', () => {
    expect(report.compared).toBe(3);
    expect(report.exact).toBe(1);
    expect(report.offByTwo).toBe(1);
    expect(report.markdown).toContain('Agreement: 1 of 3 exact (33 %). Off by two (good against bad): 1.');
  });

  it('writes a table row per version and keeps pipes in notes from breaking it', () => {
    expect(report.markdown).toContain('| GAL-A-01 | b | bad | good | no | Empty \\| bad | Summary. |');
    expect(report.markdown).toContain('| GAL-A-01 | d | - | fix | - |');
  });

  it('says so when there is nothing to compare', () => {
    expect(agreementReport([record('GAL-A-01', 'z', 'good')], [], 'run-2').markdown).toContain('no marks to compare');
  });
});
