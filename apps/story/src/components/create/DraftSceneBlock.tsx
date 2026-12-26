import { sentenceText, type DraftScene, type SceneDraft } from '@/lib/scene-draft';
import { DraftSceneHeading } from './DraftSceneHeading';
import { DraftSentenceRow } from './DraftSentenceRow';
import { wordCount } from './draft-words';
import type { DraftActions } from './use-draft-actions';
import { playKey } from './use-voice-player';

export interface DraftSceneBlockProps {
  scene: DraftScene;
  /** On this page, from 1. */
  number: number;
  draft: SceneDraft;
  /** The name of a recording, by the id of its first sentence. */
  names: ReadonlyMap<string, string>;
  /** What is loading or playing. */
  target: string | null;
  /** The sentence whose words are in a field. */
  editingId: string | null;
  isLocked: boolean;
  actions: DraftActions;
}

/** One new scene with its sentences. */
export function DraftSceneBlock({ scene, number, draft, names, target, editingId, isLocked, actions }: DraftSceneBlockProps) {
  const { id, title, seconds, speech, sentences, parts } = scene;
  return (
    <section aria-label={`Scene ${number}`} className="flex flex-col gap-1">
      <DraftSceneHeading sceneId={id} number={number} title={title} seconds={seconds} words={wordCount(speech)} canPlay={parts.length > 0} isPlaying={target === playKey.drafted(id)} isLocked={isLocked} actions={actions} />
      <ol className="flex flex-col">
        {sentences.map((sentence, index) => (
          <DraftSentenceRow
            key={sentence.id}
            sentence={sentence}
            text={sentenceText(sentence, draft)}
            recording={names.get(sentence.id) ?? null}
            isFirst={index === 0}
            isPlaying={target === playKey.sentence(sentence.id)}
            isEditing={editingId === sentence.id}
            isLocked={isLocked}
            actions={actions}
          />
        ))}
      </ol>
    </section>
  );
}
