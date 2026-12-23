import { JudgeStill, type StillSource } from '@/components/lab/gallery/JudgeStill';

type StillParams = { pattern?: string; storyboard?: string; version?: string; t?: string };

/**
 * One still at the size of its story, with no other page furniture: what the judge's camera draws. A gallery version:
 * `?pattern=&version=&t=`; a storyboard version of the studio: `?storyboard=&version=&t=`.
 */
export default async function StillRoute({ searchParams }: { searchParams: Promise<StillParams> }) {
  const { pattern, storyboard, version, t } = await searchParams;
  const versionId = version ?? '';
  const source: StillSource = storyboard ? { kind: 'storyboard', storyboardId: storyboard, versionId } : { kind: 'gallery', patternId: pattern ?? '', versionId };
  return <JudgeStill source={source} timeSeconds={Number(t ?? '0') || 0} />;
}
