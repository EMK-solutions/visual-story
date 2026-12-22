import { SampleSheet } from '@/components/lab/samples/SampleSheet';
import { parseSheetParams, type SheetSearchParams } from '@/components/lab/samples/sheet-params';

/** Sample pictures of the Storyboard studio in every theme: `?group=`, `?theme=`, `?font=`, `?size=640|420|180`. */
export default async function SamplesRoute({ searchParams }: { searchParams: Promise<SheetSearchParams> }) {
  return <SampleSheet {...parseSheetParams(await searchParams)} />;
}
