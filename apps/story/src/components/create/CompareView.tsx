'use client';

import { useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { versionNameIn, type VersionName } from '@/lib/version-names';
import type { ComparedEdition } from './compare-variants';
import { CompareRow } from './CompareRow';
import { useLiveTextSteps } from './live-text-steps';
import { compareCandidates, compareVersions, type CompareGroup, type CompareSide } from './storyboard-compare';
import { versionModeText } from './studio-steps';
import { useStoryboardVersion } from './use-storyboard-version';
import { VariantComparison } from './VariantComparison';
import { versionOptionText } from './VersionBar';

export interface CompareViewProps {
  storyboardId: string;
  versions: readonly StoryboardVersion[];
  currentVersionId: string | null;
  /** The shown version ("after"), already loaded. */
  shown: { version: StoryboardVersion; project: Project; answer: string | null };
  /** The other version ("before"). */
  compareWith: string;
  /** The other variants with key frames, and the name of this one. */
  others: readonly ComparedEdition[];
  ownName: string;
  onCompareWith: (versionId: string) => void;
}

/** One scene of the comparison: its name, whether it is new, made again or gone, and its key frames. */
function SceneRows({ group, left, right }: { group: CompareGroup; left: CompareSide; right: CompareSide }) {
  return (
    <li className="py-3">
      <h3 className="text-sm font-semibold text-slate-900">
        {group.label}
        {group.words !== null && <span className="font-normal text-slate-600"> · {group.words}</span>}
      </h3>
      {group.rows.length > 0 && (
        <ol className="divide-y divide-slate-200">
          {group.rows.map((row) => (
            <CompareRow key={row.frameId} row={row} left={{ id: left.version.id, project: left.project }} right={{ id: right.version.id, project: right.project }} />
          ))}
        </ol>
      )}
    </li>
  );
}

/** The comparison itself, once both sides have pictures. */
function Comparison({ left, right, nameOf }: { left: CompareSide; right: CompareSide; nameOf: VersionName }) {
  const { version: leftVersion, project: leftProject, answer: leftAnswer } = left;
  const { version: rightVersion, project: rightProject, answer: rightAnswer } = right;
  const comparison = useMemo(
    () => compareVersions({ version: leftVersion, project: leftProject, answer: leftAnswer }, { version: rightVersion, project: rightProject, answer: rightAnswer }, nameOf),
    [nameOf, leftVersion, leftProject, leftAnswer, rightVersion, rightProject, rightAnswer],
  );
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[2fr_2fr_1fr] gap-4 text-sm font-semibold text-slate-900">
        <p>{`${nameOf(left.version.id)} · ${versionModeText(left.version, nameOf)}`}</p>
        <p>{`${nameOf(right.version.id)} · ${versionModeText(right.version, nameOf)} (shown)`}</p>
      </div>
      <p className="text-sm text-slate-700">{comparison.summary}</p>
      {comparison.lookLine !== null && <p className="text-sm text-slate-700">{comparison.lookLine}</p>}
      {comparison.shapeLine !== null && <p className="text-sm text-slate-700">{comparison.shapeLine}</p>}
      {comparison.keyVisualLines.length > 0 && (
        <ul aria-label="Compared key visuals" className="space-y-0.5 text-sm text-slate-700">
          {comparison.keyVisualLines.map((line, index) => (
            // Two lines can read alike (two elements with the same name).
            <li key={index}>{line}</li>
          ))}
        </ul>
      )}
      <ol aria-label="Compared key frames" className="divide-y divide-slate-200">
        {comparison.groups.map((group) => (
          <SceneRows key={group.key} group={group} left={left} right={right} />
        ))}
      </ol>
    </div>
  );
}

/** The other version as it loads: loading, its failure with *Try again*, no pictures, or the comparison. */
function OtherSide({ storyboardId, compareWith, versions, shown, others, ownName }: Omit<CompareViewProps, 'currentVersionId' | 'onCompareWith'>) {
  const other = useStoryboardVersion(storyboardId, compareWith);
  const nameOf = useMemo(() => versionNameIn(versions), [versions]);
  if (other.status === 'loading') return <p className="text-sm text-slate-600">Loading the version…</p>;
  if (other.status === 'failed') {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-sm text-amber-800">
          {other.message}
        </p>
        <button type="button" onClick={other.retry} className="rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-800 hover:bg-slate-50">
          Try again
        </button>
      </div>
    );
  }
  if (other.project === null) return <p className="text-sm text-slate-600">This version has no pictures.</p>;
  const left = { version: other.version, project: other.project, answer: other.answer };
  if (versions.some(({ id }) => id === compareWith)) return <Comparison left={left} right={shown} nameOf={nameOf} />;
  // Another tab may have made newer key frames there meanwhile: this version is still one of another variant.
  const source = others.find(({ keyFramesId }) => keyFramesId === compareWith);
  return <VariantComparison left={{ ...left, name: source?.name ?? 'Another variant', versionName: source?.keyFramesName ?? compareWith }} right={{ ...shown, name: ownName, versionName: nameOf(shown.version.id) }} />;
}

/** *Compare*: the shown version beside another version, frame by frame, or beside another variant, scene by scene. Read-only: it only reads versions. */
export function CompareView({ storyboardId, versions, currentVersionId, shown, compareWith, others, ownName, onCompareWith }: CompareViewProps) {
  const nameOf = versionNameIn(versions);
  const candidates = compareCandidates(versions, shown.version.id);
  const stepsOf = useLiveTextSteps();
  return (
    <section aria-label="Compare" className="space-y-3">
      <label className="flex items-center gap-2 text-sm text-slate-800">
        <span>Compare with</span>
        <select aria-label="Compare with" value={compareWith} onChange={(event) => onCompareWith(event.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-sm">
          {candidates.map((one) => (
            <option key={one.id} value={one.id}>
              {versionOptionText(one, currentVersionId, nameOf, stepsOf(one.id)?.length)}
            </option>
          ))}
          {[...candidates.map(({ id }) => id), ...others.map(({ keyFramesId }) => keyFramesId)].includes(compareWith) ? null : <option value={compareWith}>Another variant</option>}
          {others.length === 0 ? null : (
            <optgroup label="Other variants">
              {others.map(({ id, name, keyFramesId, keyFramesName = keyFramesId }) => (
                <option key={id} value={keyFramesId}>{`${name} · ${keyFramesName}`}</option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      <OtherSide storyboardId={storyboardId} compareWith={compareWith} versions={versions} shown={shown} others={others} ownName={ownName} />
    </section>
  );
}
