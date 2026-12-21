interface MotionOnlySwitchProps {
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}

/** Plays the story without the waits for its speech. */
export function MotionOnlySwitch({ isOn, onChange }: MotionOnlySwitchProps) {
  return (
    <label className="flex items-center gap-1.5 text-sm" title="Plays the animation only: no voice, and no waiting for the speech">
      <input type="checkbox" checked={isOn} onChange={(event) => onChange(event.target.checked)} />
      Motion only
    </label>
  );
}
