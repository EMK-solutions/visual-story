import { ProposalRow } from './ProposalRow';
import { partWords } from './recording-words';
import { sceneLabel } from './scene-list';
import type { ProposalOptions, ProposalState } from './use-proposal';
import { playKey, type VoicePlayer } from './use-voice-player';

export interface ProposedScenesProps extends Pick<ProposalOptions, 'scenes' | 'view'> {
  player: VoicePlayer;
  state: ProposalState;
}

/** The scenes with what each one would play. A scene that was deleted meanwhile is left out. */
export function ProposedScenes({ scenes, view, player, state }: ProposedScenesProps) {
  const rows = state.proposal?.rows ?? [];
  if (rows.length === 0) return null;
  return (
    <ul aria-label="Scenes this voices" className="flex flex-col divide-y divide-slate-200 border-y border-slate-300">
      {rows.map((row) => {
        const index = scenes.findIndex(({ id }) => id === row.sceneId);
        if (index < 0) return null;
        const label = sceneLabel(scenes[index], index);
        const key = playKey.proposed(row.sceneId);
        return (
          <ProposalRow
            key={row.sceneId}
            row={row}
            number={index + 1}
            title={scenes[index].title.trim() === '' ? label : `${index + 1} ${label}`}
            parts={row.parts.map((part) => partWords(view.voice.recordings, part))}
            isTicked={state.ticked.has(row.sceneId)}
            isPlaying={player.target === key}
            onTick={(isTicked) => state.tick(row.sceneId, isTicked)}
            onPlay={() => player.toggle(key, [row.parts])}
          />
        );
      })}
    </ul>
  );
}
