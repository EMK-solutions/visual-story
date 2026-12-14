interface ScriptFilePanelProps {
  names: readonly string[];
  /** The open story, or null for one that is not saved. */
  name: string | null;
  onOpen: (name: string) => void;
  onReload: () => void;
  text: string;
  onTextChange: (text: string) => void;
  saveAs: string;
  onSaveAsChange: (name: string) => void;
  canSave: boolean;
  onSave: () => void;
  /** A draft is under way that will be saved and opened: no other story may be opened or saved meanwhile. */
  isBusy: boolean;
  /** The story is being revised: an edit would be lost. */
  isLocked: boolean;
}

/** Step 3 of the lab: the files of the stories, and the script of the open one as JSON. */
export function ScriptFilePanel({ names, name, onOpen, onReload, text, onTextChange, saveAs, onSaveAsChange, canSave, onSave, isBusy, isLocked }: ScriptFilePanelProps) {
  return (
    <>
      <div className="flex gap-2">
        <select
          aria-label="Script file"
          value={name ?? ''}
          disabled={isBusy}
          onChange={(event) => onOpen(event.target.value)}
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-sm disabled:opacity-40"
        >
          <option value="" disabled>
            {names.length === 0 ? 'No scripts yet' : 'Choose a script'}
          </option>
          {names.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <button type="button" disabled={isBusy} className="rounded-md bg-white px-3 py-1 text-sm disabled:opacity-40" onClick={onReload}>
          Reload
        </button>
      </div>
      <textarea
        aria-label="Script JSON"
        value={text}
        disabled={isLocked}
        onChange={(event) => onTextChange(event.target.value)}
        spellCheck={false}
        className="min-h-72 rounded-md border border-slate-300 bg-white p-2 font-mono text-xs disabled:opacity-60"
      />
      <div className="flex gap-2">
        <input
          aria-label="Save as"
          value={saveAs}
          onChange={(event) => onSaveAsChange(event.target.value)}
          placeholder="file-name"
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
        />
        <button type="button" disabled={!canSave || isBusy || isLocked} onClick={onSave} className="rounded-md bg-white px-3 py-1 text-sm disabled:opacity-40">
          Save
        </button>
      </div>
    </>
  );
}
