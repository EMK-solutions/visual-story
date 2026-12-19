import { DriftCheck } from '@/components/lab/drift/DriftCheck';
import { EditTimingRun } from '@/components/lab/drift/EditTimingRun';

/** Text drift: every key still of the twelve v3 reference stories drawn in the stored and the measured layout, each drawn text compared with its box (TM P4), and the time of a text edit's layout (TM P7). */
export default function DriftRoute() {
  return (
    <>
      <DriftCheck />
      <EditTimingRun />
    </>
  );
}
