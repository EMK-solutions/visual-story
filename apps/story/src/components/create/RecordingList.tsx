import { ownRecordings, recordingUseWords } from './recording-words';
import { recordingRowProps, type RecordingListContext } from './recording-row-props';
import { RecordingRow } from './RecordingRow';

export type RecordingListProps = RecordingListContext;

/** The author's own recordings, in their order. Nothing without one. */
export function RecordingList(context: RecordingListProps) {
  const { scenes, view, recordings } = context;
  const own = ownRecordings(view.voice);
  if (own.length === 0) return null;
  return (
    <ol aria-label="My recordings" className="flex flex-col divide-y divide-slate-200 border-y border-slate-300">
      {own.map((recording, index) => (
        <RecordingRow key={recording.id} {...recordingRowProps(context, recording, index)} use={recordingUseWords(view, scenes, recording.id)} onChooseScenes={() => recordings.chooseScenes(recording.id)} />
      ))}
    </ol>
  );
}
