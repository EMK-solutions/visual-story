import { bodyItems } from '../../storyboard-spec';
import { parseStat } from '../stat-value';
import type { SpecFeature } from './types';

/** A label that is a number, large, with its caption below. */
export const STAT: SpecFeature = {
  name: 'look: stat',
  isUsed: (snapshot) => snapshot.look === 'stat' || snapshot.mainLook === 'stat',
  issues: ({ snapshot }) => {
    const labels = [...(snapshot.look === 'stat' ? bodyItems(snapshot) : []), ...(snapshot.mainLook === 'stat' && snapshot.main ? [snapshot.main] : [])].map(({ label }) => label);
    return labels.filter((label) => !parseStat(label)).map((label) => `look: stat shows a number; "${label}" has none`);
  },
};
