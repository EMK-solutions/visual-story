import type { RecordingPart } from '@visual-flow/story-core';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { SceneVoiceChange, VoiceView } from '@/lib/story-voice';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { OutOfDateVoice } from './OutOfDateVoice';
import { SceneVoiceMenu } from './SceneVoiceMenu';
import { playKey, type VoicePlayer } from './use-voice-player';
import { VoiceSceneRow } from './VoiceSceneRow';
import { WordDifferences } from './WordDifferences';

export interface VoiceSceneEntryProps {
  scene: StoryboardScene;
  position: number;
  row: SceneVoiceRow;
  view: VoiceView;
  /** What the scene plays. */
  parts: readonly RecordingPart[];
  player: VoicePlayer;
  /** Recordings are being added, or wait for an answer. */
  isRecordLocked: boolean;
  /** The words that differ are shown. */
  isOpen: boolean;
  onOpen: (isOpen: boolean) => void;
  onRecord: () => void;
  onChange: (change: SceneVoiceChange) => void;
  onSpeech: (speech: string) => void;
}

/** One scene of the Voice panel, with its menu and, when opened, the words that differ. */
export function VoiceSceneEntry({ scene, position, row, view, parts, player, isRecordLocked, isOpen, onOpen, onRecord, onChange, onSpeech }: VoiceSceneEntryProps) {
  const key = playKey.scene(scene.id);
  const change = (next: SceneVoiceChange) => {
    // It would go on with the voice the scene had.
    player.stop(key);
    onChange(next);
  };
  const takeWords = (speech: string) => {
    onOpen(false);
    onSpeech(speech);
  };
  const keep = () => {
    onOpen(false);
    onChange({ acceptedText: scene.speech });
  };
  let differences = null;
  if (isOpen && row.state.kind === 'differs') differences = <WordDifferences scene={scene} view={view} isRecordLocked={isRecordLocked} onUse={takeWords} onRecord={onRecord} />;
  else if (isOpen && row.state.kind === 'out-of-date' && row.hasWords) differences = <OutOfDateVoice scene={scene} view={view} onKeep={keep} onRestore={takeWords} />;
  return (
    <VoiceSceneRow
      scene={scene}
      position={position}
      row={row}
      isPlaying={player.target === key}
      onPlay={() => player.toggle(key, [parts])}
      menu={<SceneVoiceMenu row={row} number={position + 1} isRecordLocked={isRecordLocked} onRecord={onRecord} onChange={change} />}
      differences={differences}
      onDifferences={() => onOpen(!isOpen)}
    />
  );
}
