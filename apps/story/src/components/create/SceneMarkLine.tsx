import { MARK_WORDS, type SceneMark } from './review-scenes';

/** *Script changed*, *Layout changed* or *Removed from the script*, small under the title of a scene. */
export function SceneMarkLine({ mark }: { mark: SceneMark | null }) {
  if (mark === null) return null;
  return <p className={`px-1 text-xs ${mark === 'removed' ? 'text-slate-600' : 'font-medium text-amber-800'}`}>{MARK_WORDS[mark]}</p>;
}
