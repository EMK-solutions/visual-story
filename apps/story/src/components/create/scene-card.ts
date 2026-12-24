/** The border of a scene as a card: in the list of Script, and in the band and the grid of Review. */
export const sceneCard = (isCurrent: boolean): string => `rounded-md border-2 bg-white text-slate-900 ${isCurrent ? 'border-slate-900' : 'border-slate-300'}`;
