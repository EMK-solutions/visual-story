import type { Metadata } from 'next';
import { StoryboardStudio } from '@/components/create/StoryboardStudio';
import { parseStudioParams } from '@/components/create/studio-steps';

export const metadata: Metadata = { title: 'Storyboard studio' };

export default async function CreatePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id, editionId, step } = parseStudioParams(await searchParams);
  return <StoryboardStudio initialId={id} initialEditionId={editionId} initialStep={step} />;
}
