/** The classes of a radio card in the Brief: the chosen one has a thicker border and less padding, so its size stays. */
export const optionCard = (isChosen: boolean): string =>
  `flex min-w-0 cursor-pointer flex-col gap-1 rounded-lg bg-white text-slate-900 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-slate-500 has-[:focus-visible]:ring-offset-2 ${
    isChosen ? 'border-2 border-slate-900 p-[11px]' : 'border border-slate-300 p-3 hover:border-slate-500'
  }`;

/** A button that looks like underlined text. */
export const TEXT_BUTTON = 'w-fit py-1 text-sm text-slate-700 underline underline-offset-[3px] hover:text-slate-900';
