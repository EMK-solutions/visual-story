import { MARK_WORDS, type SceneMark } from './review-scenes';

/** *Script changed* or *Removed from the script*, small under the title of a scene. */
export function SceneMarkLine({ mark }: { mark: SceneMark | null }) {
  if (mark === null) return null;
  return <p className={`px-1 text-xs ${mark === 'script-changed' ? 'font-medium text-amber-800' : 'text-slate-600'}`}>{MARK_WORDS[mark]}</p>;
}
