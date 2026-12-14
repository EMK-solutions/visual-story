/** The four test scripts of the script-to-draft plan (P0), and the segments they must give. */

export interface NarrationScript {
  id: string;
  text: string;
  segments: string[];
}

const MEDIA_LIBRARY_LINES = [
  'Can local AI power your photo and video library?',
  'Can your PC do what Google Photos and Apple Photos do, while keeping your data fully private?',
  'Find a photo or video by describing it in plain language.',
  'Detect faces automatically, and recognize family and friends in both photos and videos.',
  'Find similar images',
  'Analyze images and extract the data, for example from an invoice.',
  'Transcribe speech to text, and then search it.',
  'And even more.',
  "That's the challenge I took on a few months ago, as a proof of concept.",
  "It wasn't as easy as I thought, but it worked!",
  "Let's start with face detection and recognition.",
];

const QUARTER_REVIEW_SEGMENTS = [
  'The third quarter was our best one yet.',
  'Revenue grew by 18 percent, to 2.4 million euros.',
  'Three things made the difference: the new checkout, the partner program and faster support.',
  'The new checkout had the biggest effect.',
  'Before, one in three customers left without paying.',
  'Now it is one in five.',
  'That alone brought in 200,000 euros.',
  'Not everything went well.',
  'The mobile app is six weeks late, because two developers left in July.',
  'We have replaced them, and the new date is the end of November.',
  'So we have one priority for the last quarter.',
  'The mobile app comes first, and everything else waits.',
];

const FIRST_WEEKS_SEGMENTS = [
  'When a new colleague joins a team,',
  'the first weeks often decide whether they stay for years or look for another job after a few months.',
  'Most companies prepare a laptop, a badge and a list of passwords,',
  'but nobody tells the new person who makes decisions,',
  'where the important documents are, or whom to ask when something goes wrong.',
  'So they spend their first month guessing,',
  'which costs the company far more than the few hours it would take to write these things down.',
  'A good start needs only three things:',
  'a person to ask, a plan for the first thirty days, and one small task that can be finished in the first week.',
  'The person gives safety, the plan gives direction, and the small task gives the feeling of being useful,',
  'which is what most people miss at the beginning.',
];

const WAREHOUSE_LINES = [
  'Every morning, our warehouse in Basel sends out about 900 parcels.',
  'Packing them takes two hours.',
  'Finding the right items takes five.',
  "That's why we looked at the shelves first,",
  'and to see what we found there,',
  "let's walk through one single order.",
  'It has three items: a lamp, a cable and a box of screws.',
  'The lamp is near the door. The cable is at the other end of the hall. And the screws are upstairs.',
  'So one person walks 400 meters for one parcel.',
  'If the three items stood side by side, it would be 40.',
  "That's what we want to change:",
  'items that are often ordered together move to the same shelf.',
];

const WAREHOUSE_SEGMENTS = [
  ...WAREHOUSE_LINES.slice(0, 7),
  'The lamp is near the door.',
  'The cable is at the other end of the hall.',
  'And the screws are upstairs.',
  ...WAREHOUSE_LINES.slice(8),
];

export const MEDIA_LIBRARY: NarrationScript = { id: 'script-media-library', text: `${MEDIA_LIBRARY_LINES.join('\n')}\n`, segments: MEDIA_LIBRARY_LINES };

export const QUARTER_REVIEW: NarrationScript = {
  id: 'script-quarter-review',
  text: [
    'The third quarter was our best one yet. Revenue grew by 18 percent, to 2.4 million euros.',
    '',
    'Three things made the difference: the new checkout, the partner program and faster support.',
    '',
    'The new checkout had the biggest effect. Before, one in three customers left without paying. Now it is one in five. That alone brought in 200,000 euros.',
    '',
    'Not everything went well. The mobile app is six weeks late, because two developers left in July. We have replaced them, and the new date is the end of November.',
    '',
    'So we have one priority for the last quarter. The mobile app comes first, and everything else waits.',
    '',
  ].join('\n'),
  segments: QUARTER_REVIEW_SEGMENTS,
};

export const FIRST_WEEKS: NarrationScript = {
  id: 'script-first-weeks',
  text: [
    'When a new colleague joins a team, the first weeks often decide whether they stay for years or look for another job after a few months. Most companies prepare a laptop, a badge and a list of passwords, but nobody tells the new person who makes decisions, where the important documents are, or whom to ask when something goes wrong.',
    '',
    'So they spend their first month guessing, which costs the company far more than the few hours it would take to write these things down.',
    '',
    'A good start needs only three things: a person to ask, a plan for the first thirty days, and one small task that can be finished in the first week. The person gives safety, the plan gives direction, and the small task gives the feeling of being useful, which is what most people miss at the beginning.',
    '',
  ].join('\n'),
  segments: FIRST_WEEKS_SEGMENTS,
};

export const WAREHOUSE: NarrationScript = { id: 'script-warehouse', text: `${WAREHOUSE_LINES.join('\n')}\n`, segments: WAREHOUSE_SEGMENTS };

export const NARRATION_SCRIPTS: readonly NarrationScript[] = [MEDIA_LIBRARY, QUARTER_REVIEW, FIRST_WEEKS, WAREHOUSE];
