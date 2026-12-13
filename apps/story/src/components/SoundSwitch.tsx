interface SoundSwitchProps {
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}

/** Turns the voice off and on. The story goes on as it was. */
export function SoundSwitch({ isOn, onChange }: SoundSwitchProps) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      title={isOn ? 'The voice is on' : 'The voice is off'}
      onClick={() => onChange(!isOn)}
      className={`rounded-md px-3 py-1.5 text-sm ${isOn ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'}`}
    >
      Sound
    </button>
  );
}
