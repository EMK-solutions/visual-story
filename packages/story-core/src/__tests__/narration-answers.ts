import type { NarrationDraft, NarrationSnapshot } from '../narration-draft';
import type { DraftBodyItem } from '../spec-draft';
import type { ChatFn, ChatMessage } from '../verbs/generate';
import { FIRST_WEEKS, MEDIA_LIBRARY, QUARTER_REVIEW, WAREHOUSE, type NarrationScript } from './narration-scripts';

/** One invented good answer for each test script: what a model could draft from it, in segment numbers. */

export interface NarrationAnswer extends NarrationScript {
  answer: NarrationDraft;
}

const item = (label: string, icon?: string, caption?: string): DraftBodyItem => ({ label, ...(icon ? { icon } : {}), ...(caption ? { caption } : {}) });
const picture = (name: string, layout: NarrationSnapshot['layout'], items: DraftBodyItem[], say: number[][], fields: Partial<NarrationSnapshot> = {}): NarrationSnapshot => ({ name, layout, title: [], items, say, ...fields });

const LOCAL_AI = item('Local AI', 'cpu');

/** Five items one by one, and the last one stays for one more segment. */
const MEDIA_LIBRARY_ANSWER: NarrationDraft = {
  title: 'Local AI media library',
  scenes: [
    {
      title: 'The question',
      snapshots: [picture('opening', 'center', [LOCAL_AI], [[1]]), picture('private', 'center', [item('Private data', 'lock')], [[2]], { title: [LOCAL_AI] })],
    },
    {
      title: 'What it does',
      snapshots: [
        picture(
          'abilities',
          'grid',
          [item('Plain words', 'search'), item('Faces', 'scan-face'), item('Similar images', 'images'), item('Data', 'file-text'), item('Speech', 'mic')],
          [[3], [4], [5], [6], [7, 8]],
          { title: [LOCAL_AI] },
        ),
      ],
    },
    {
      title: 'The proof',
      snapshots: [picture('challenge', 'center', [item('It worked', 'check')], [[9, 10]]), picture('first', 'center', [item('Faces', 'scan-face')], [[11]])],
    },
  ],
};

const CHECKOUT = item('New checkout', 'shopping-cart');
const MOBILE_APP = item('Mobile app', 'smartphone');

/** All at once, and a highlight. */
const QUARTER_REVIEW_ANSWER: NarrationDraft = {
  title: 'Third quarter',
  scenes: [
    {
      title: 'The result',
      snapshots: [
        picture('opening', 'center', [item('Best quarter yet', 'trending-up')], [[1]]),
        picture('revenue', 'row', [item('18%', undefined, 'Growth'), item('€2.4M', undefined, 'Revenue')], [[2]], { look: 'stat', reveal: 'together' }),
      ],
    },
    {
      title: 'What helped',
      snapshots: [
        picture('three things', 'row', [CHECKOUT, item('Partner program', 'handshake'), item('Faster support', 'headphones')], [[3]], { reveal: 'together' }),
        picture('checkout first', 'row', [CHECKOUT], [[4]], { others: 'dim' }),
        picture('fewer leave', 'row', [item('1 in 3', undefined, 'Before'), item('1 in 5', undefined, 'Now')], [[5], [6, 7]], { title: [CHECKOUT], look: 'text' }),
      ],
    },
    {
      title: 'What did not',
      snapshots: [picture('late', 'center', [MOBILE_APP], [[8, 9]]), picture('new date', 'center', [item('End of November', 'calendar')], [[10]], { title: [MOBILE_APP] })],
    },
    { title: 'Next', snapshots: [picture('priority', 'center', [item('Mobile app first', 'flag')], [[11, 12]])] },
  ],
};

const GOOD_START = item('A good start', 'sparkles');
const TASK = item('A small task', 'check');

/** A zoom with a list for the camera move, and one for what appears there. */
const FIRST_WEEKS_ANSWER: NarrationDraft = {
  title: 'The first weeks',
  scenes: [
    {
      title: 'What is missing',
      snapshots: [
        picture('new colleague', 'center', [item('New colleague', 'user-plus')], [[1, 2]]),
        picture('prepared', 'row', [item('Laptop', 'laptop'), item('Badge', 'id-card'), item('Passwords', 'key')], [[3]], { reveal: 'together' }),
        picture('not told', 'row', [item('Who decides', 'users'), item('Where to look', 'file-text')], [[4], [5]]),
      ],
    },
    { title: 'What it costs', snapshots: [picture('guessing', 'center', [item('A month of guessing', 'circle-help')], [[6, 7]])] },
    {
      title: 'What helps',
      snapshots: [
        picture('good start', 'center', [GOOD_START], [[8]]),
        picture('three things', 'row', [item('A person', 'user'), item('A plan', 'calendar'), TASK], [[9]], { title: [GOOD_START], reveal: 'together' }),
        picture('useful', 'center', [item('Feeling useful', 'heart')], [[10], [11]], { via: 'zoom-into', zoomInto: 'A small task', title: [TASK] }),
      ],
    },
  ],
};

const FINDING = item('Finding', 'search', '5 hours');
const ORDER = item('One order', 'clipboard-list');

/** The sentence of segments 4 to 6 starts in the first scene and ends in the second. */
const WAREHOUSE_ANSWER: NarrationDraft = {
  title: 'One single order',
  scenes: [
    {
      title: 'Every morning',
      snapshots: [
        picture('parcels', 'center', [item('900', undefined, 'Parcels a morning')], [[1]], { look: 'stat' }),
        picture('hours', 'row', [item('Packing', 'package', '2 hours'), FINDING], [[2], [3]]),
        picture('finding first', 'row', [FINDING], [[4]], { others: 'dim' }),
      ],
    },
    {
      title: 'One order',
      snapshots: [
        picture('one order', 'center', [ORDER], [[5, 6]]),
        picture('three items', 'row', [item('Lamp', 'lamp'), item('Cable', 'cable'), item('Screws', 'wrench')], [[7]], { title: [ORDER], reveal: 'together' }),
        picture('where they are', 'row', [item('Lamp', 'lamp', 'Near the door'), item('Cable', 'cable', 'Other end'), item('Screws', 'wrench', 'Upstairs')], [[8], [9], [10]], { title: [ORDER] }),
        picture('the way', 'row', [item('400 m', undefined, 'Today'), item('40 m', undefined, 'Side by side')], [[11], [12]], { look: 'stat' }),
      ],
    },
    { title: 'The change', snapshots: [picture('same shelf', 'center', [item('The same shelf', 'layers')], [[13, 14]])] },
  ],
};

export const NARRATION_ANSWERS: readonly NarrationAnswer[] = [
  { ...MEDIA_LIBRARY, answer: MEDIA_LIBRARY_ANSWER },
  { ...QUARTER_REVIEW, answer: QUARTER_REVIEW_ANSWER },
  { ...FIRST_WEEKS, answer: FIRST_WEEKS_ANSWER },
  { ...WAREHOUSE, answer: WAREHOUSE_ANSWER },
];

/** A chat that gives these answers in turn, the last one again and again, and keeps what it was asked. */
export function chatOf(...answers: NarrationDraft[]): { chat: ChatFn; asked: ChatMessage[][] } {
  const asked: ChatMessage[][] = [];
  const chat: ChatFn = async (messages) => {
    asked.push([...messages]);
    return JSON.stringify(answers[Math.min(asked.length, answers.length) - 1]);
  };
  return { chat, asked };
}

/** The draft with other numbers in its `say` lists. */
export const withSay = (draft: NarrationDraft, change: (say: number[][], where: string) => number[][]): NarrationDraft => ({
  ...draft,
  scenes: draft.scenes.map((scene, sceneIndex) => ({ ...scene, snapshots: scene.snapshots.map((snapshot, index) => ({ ...snapshot, say: change(snapshot.say, `${sceneIndex + 1}.${index + 1}`) })) })),
});
