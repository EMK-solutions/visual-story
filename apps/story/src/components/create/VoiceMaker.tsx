'use client';

import { SPEECH_VOICES, type SpeechVoice } from '@/lib/narration';
import { scenesToMake, voiceEstimate, type SceneVoiceRow } from '@/lib/voice-needs';
import { TEXT_BUTTON } from './option-card';
import { generateWords, makeAllAgainWords, voiceEstimateWords } from './voice-words';

export interface VoiceMakerProps {
  rows: readonly SceneVoiceRow[];
  reader: SpeechVoice;
  onReader: (reader: SpeechVoice) => void;
  /** A run starts or is under way, or the voice is read again after one. */
  isLocked: boolean;
  onGenerate: (sceneIds: string[]) => void;
}

const PRIMARY = 'min-h-10 w-fit rounded-md border border-slate-900 bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40';
const LINE = 'text-[13px] text-slate-600';

/** Some scenes that can be made have the voice of somebody else. */
const hasOtherReader = (rows: readonly SceneVoiceRow[], reader: SpeechVoice): boolean =>
  rows.some((row) => row.hasWords && !row.isOwn && row.voiceSeconds !== null && row.voiceName !== reader);

/** Who reads, and the buttons that make the voice, with what it costs and where the words go. */
export function VoiceMaker({ rows, reader, onReader, isLocked, onGenerate }: VoiceMakerProps) {
  const { needed, all } = scenesToMake(rows, reader);
  const makeAllAgain = () => {
    if (window.confirm(makeAllAgainWords(all.length, voiceEstimate(rows, all)))) onGenerate(all);
  };
  return (
    <div className="flex flex-col gap-3">
      <label className="flex w-fit items-center gap-2 text-sm text-slate-700">
        Read by
        <select
          value={reader}
          disabled={isLocked}
          onChange={(event) => {
            const chosen = SPEECH_VOICES.find((name) => name === event.target.value);
            if (chosen !== undefined) onReader(chosen);
          }}
          className="min-h-[34px] rounded-md border border-slate-400 bg-white px-2 text-sm text-slate-900 disabled:opacity-40"
        >
          {SPEECH_VOICES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {hasOtherReader(rows, reader) ? <p className={LINE}>Scenes read by another voice are made again, so that the story has one speaker.</p> : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {needed.length === 0 ? (
          <p className="text-sm text-slate-700">{all.length === 0 && rows.every(({ hasWords }) => !hasWords) ? 'No scene has words yet.' : 'Every scene has its voice.'}</p>
        ) : (
          <button type="button" disabled={isLocked} onClick={() => onGenerate(needed)} className={PRIMARY}>
            {generateWords(needed.length, all.length)}
          </button>
        )}
        {all.length > needed.length ? (
          <button type="button" disabled={isLocked} onClick={makeAllAgain} className={`${TEXT_BUTTON} disabled:cursor-not-allowed disabled:opacity-40`}>
            Make all again
          </button>
        ) : null}
      </div>
      {needed.length === 0 ? null : <p className={LINE}>{voiceEstimateWords(needed.length, voiceEstimate(rows, needed))}</p>}
      {all.length === 0 ? null : <p className={LINE}>The words go to Google. With a free key it costs nothing, and Google may use the words to improve its products.</p>}
    </div>
  );
}
