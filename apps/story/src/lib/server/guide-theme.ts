import { stageLook, THEME_PRESETS, themeOfPreset, type ColourTone, type ThemePresetId } from '@visual-flow/story-core';

/** What the guide tells the model about the author's theme: the {{STAGE}} and {{COLOURS}} slots. Pure. */

export const TONE_MEANINGS: Readonly<Record<ColourTone, string>> = {
  primary: 'the main colour: what the story is about',
  accent: 'what to look at now: one highlight',
  neutral: 'not the point: context, what is done or set aside',
  positive: 'a success, a gain, done',
  warning: 'at risk, waiting, needs care',
  negative: 'a problem, a loss, a failure',
};

const DARK_WORDS = 'words are drawn light unless a text says `"tone": "dark"` (for words on light paper or a light drawing).';

/** The sentence the cores carried before the slot existed. */
const LEGACY_STAGE =
  'An element has an `id`, a `content`, an optional `tone` (`primary` blue, `accent` violet, `positive` green, `warning` amber, `negative` red, `neutral` grey, `ink`) and an optional `look`. The stage is dark navy; ' +
  DARK_WORDS;

/** The drawing tone of words on the stage of a theme: light words on a dark stage, dark words on a light one. */
const onStage = (theme: ThemePresetId): 'light' | 'dark' => (stageLook({ theme: themeOfPreset(theme) }) === 'light' ? 'dark' : 'light');

/** The {{STAGE}} slot. No theme: the sentence the cores carry today, word for word. */
export function stageText(theme?: ThemePresetId): string {
  if (theme === undefined) return LEGACY_STAGE;
  const preset = THEME_PRESETS[theme];
  const tones = (['primary', 'accent', 'positive', 'warning', 'negative', 'neutral'] as const)
    .map((tone) => `\`${tone}\` ${preset.colourWords[tone]} (${TONE_MEANINGS[tone]})`)
    .join(', ');
  const stage =
    stageLook({ theme: themeOfPreset(theme) }) === 'light'
      ? `The stage is ${preset.stageWords}, a light stage: words on it are drawn dark, so a text on the stage needs no \`tone\`.`
      : `The stage is ${preset.stageWords}; ${DARK_WORDS}`;
  return `An element has an \`id\`, a \`content\`, an optional \`tone\` and an optional \`look\`. The tones are the colours of the author's theme, *${preset.title}*: ${tones}, and \`surface\` and \`ink\`, the paper and the words and lines on it. In a drawing the tones are colours too, and so are \`tone:light\` (the theme's near-white), \`tone:dark\` (its near-black) and \`tone:stage\` (the stage colour); words that stand on the stage, not on a shape, take \`tone:${onStage(theme)}\`. ${stage}`;
}

/** The {{COLOURS}} slot: the colours part, trimmed; with a theme, one more bullet. */
export function coloursText(part: string, theme?: ThemePresetId): string {
  const base = part.trim();
  if (theme === undefined) return base;
  return `${base}\n- **The colours are the author's theme, *${THEME_PRESETS[theme].title}*.** Don't write a \`palette\`: the theme replaces it. Give each element the \`tone\` its meaning asks for, and in a drawing colour with \`tone:<role>\` (as \`"fill": "tone:primary"\`), not with hex values of your own. Besides the meaning tones a drawing may use \`tone:light\`, \`tone:dark\` and \`tone:stage\` (in gradient stops too); you choose the colour of every shape and word, so that words show on what is behind them: on the stage that is \`tone:${onStage(theme)}\`, on a colour \`tone:light\` or \`tone:dark\`, whichever shows on it.`;
}
