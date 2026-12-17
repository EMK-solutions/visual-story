import { JudgeStill } from '@/components/lab/gallery/JudgeStill';

/** One still of a gallery version at 1920 x 1080, with no other page furniture: what the judge's camera draws. `?pattern=&version=&t=`. */
export default async function StillRoute({ searchParams }: { searchParams: Promise<{ pattern?: string; version?: string; t?: string }> }) {
  const { pattern, version, t } = await searchParams;
  return <JudgeStill patternId={pattern ?? ''} versionId={version ?? ''} timeSeconds={Number(t ?? '0') || 0} />;
}
