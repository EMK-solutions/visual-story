import { MAX_RECORDING_SECONDS } from '@/lib/wav';
import { readingSeconds, scenesInRange, withFrom, withTo, type ReadingRange, type ReadingScene } from './record-range';
import { formatDuration } from './scene-list';

export interface RangePickerProps {
  /** The scenes that can be read. */
  offered: readonly ReadingScene[];
  range: ReadingRange;
  /** The microphone is on, or a recording waits: it belongs to these scenes. */
  isLocked: boolean;
  onChange: (range: ReadingRange) => void;
}

interface SceneSelectProps {
  label: string;
  value: string;
  offered: readonly ReadingScene[];
  isLocked: boolean;
  onChange: (sceneId: string) => void;
}

function SceneSelect({ label, value, offered, isLocked, onChange }: SceneSelectProps) {
  return (
    <label className="flex max-w-full items-center gap-2">
      {label}
      <select
        value={value}
        disabled={isLocked}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-[34px] max-w-56 min-w-0 rounded-md border border-slate-400 bg-white px-2 text-sm text-slate-900 disabled:opacity-40"
      >
        {offered.map(({ id, title }) => (
          <option key={id} value={id}>
            {title}
          </option>
        ))}
      </select>
    </label>
  );
}

/** From which scene to which one is read, and about how long that takes. */
export function RangePicker({ offered, range, isLocked, onChange }: RangePickerProps) {
  const seconds = readingSeconds(scenesInRange(offered, range));
  return (
    <div className="flex flex-col gap-1.5 text-sm text-slate-700">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <SceneSelect label="From" value={range.fromId} offered={offered} isLocked={isLocked} onChange={(id) => onChange(withFrom(offered, range, id))} />
        <SceneSelect label="to" value={range.toId} offered={offered} isLocked={isLocked} onChange={(id) => onChange(withTo(offered, range, id))} />
        <span className="text-[13px] text-slate-600">{`about ${formatDuration(seconds)} to read`}</span>
      </div>
      {seconds > MAX_RECORDING_SECONDS ? <p className="text-amber-800">A recording ends at 15 minutes. Choose fewer scenes.</p> : null}
    </div>
  );
}
