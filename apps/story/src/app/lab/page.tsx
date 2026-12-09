import { ScriptLab } from '@/components/lab/ScriptLab';

export default async function LabPage({ searchParams }: { searchParams: Promise<{ script?: string }> }) {
  const { script } = await searchParams;
  return <ScriptLab initialName={script ?? null} />;
}
