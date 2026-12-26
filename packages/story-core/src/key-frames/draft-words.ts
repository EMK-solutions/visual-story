/** The words of an update request that differ for an animated draft (ADR-022): it has moves, and no hints or key visuals. */

/** What is said about the moves of fixed key frames, where a storyboard speaks of hints. */
export const DRAFT_FIXED_WORDS = {
  frames: 'The move into each of them stays as it was too, with the stills it passes through ("via"), unless the key frame before it changed; its "reveal" always stays.',
  takesOver: 'Send its move in "transitions" only when the key frame before it changed.',
};

export const DRAFT_HOW_TO = [
  'How to carry out the notes:',
  '- A note on a key frame changes that frame, the move into it, or both; it may add a key frame next to it, or remove it. The segments of a removed key frame go to a key frame next to it that is not fixed. The beats say which key frames are shown and in which order, so send the scene too when you add one. To remove one, put its id in "remove" and send its scene without its beat.',
  '- A note about motion (how something comes, goes or moves) on a key frame is about the move into it: change or add the entry of "transitions" whose "toSnapshotId" is that frame, or the reveal of the frame.',
  '- A new key frame needs a transition from the frame before it and one to the frame after it.',
  '- A note on a scene may change the key frames of that scene that are not fixed. A note on the whole story may change every key frame that is not fixed.',
  '- A note on a building block changes that element ("element:<id>"), or that template in "templates" ("template:<name>") and so every copy made from it, and so every key frame they are in. A building block seen in a fixed key frame cannot change its look: list such a note in "notApplied" and name the fixed key frame.',
  '- An entry you send takes the place of the one with the same id, so keep the ids; a new key frame, element or transition gets a new id.',
  '- The words are the author\'s: every segment stays, exactly once, in order, in its scene.',
  '- Never make a different change in place of the one asked. When a note, or a part of it, cannot be carried out, leave that part as it is and list the note in "notApplied" with a short reason the author can act on; "partly": true when the rest of the note was carried out.',
];

/** The words of a run of scenes (`scene-run-request.ts`) that differ for a draft. */
export const DRAFT_RUN_WORDS = {
  lead: 'The JSON above is the story so far: the scenes of the script that keep their pictures and moves. The other scenes of the script have none yet. Make the pictures and the moves for these, and for no others:',
  how: 'The new scenes belong to the same story: the same look, the same kinds of areas, the same things drawn by the same elements. Reuse elements, templates and icons of the story by their ids. New key frames, elements and transitions get ids that the JSON above does not have.',
  moves: 'Every new key frame needs its move in "transitions": from the key frame before it, also when that is a kept one ("fromSnapshotId" is the last key frame of the kept scene before).',
  joints: 'These kept key frames now come after another key frame. Send a new move into each, a transition whose "toSnapshotId" is that key frame, which fits what is seen before it:',
  frames: 'The move into each of them stays as it was too, with the stills it passes through ("via") and its "reveal".',
  framesButJoints: 'The move into each of them stays as it was too, with the stills it passes through ("via"), but for the key frames listed below; its "reveal" always stays.',
  takesOver: 'Leave its move out.',
  takesOverButJoints: 'Leave its move out; only the key frames listed below need one, in "transitions".',
  example: '{ "elements": [ … ], "snapshots": [ … ], "scenes": [ … ], "transitions": [ … ], "remove": { "snapshots": [], "elements": [] } }',
};

export const DRAFT_ANSWER_LINES = [
  'Answer with your changes only: one JSON object with the fields of your answer above, holding just the entries that are new or changed. Everything you leave out stays as it is. A correction is again all your changes to that answer, not only what you corrected, and never the whole JSON, whatever is said above.',
  '{ "elements": [ … ], "snapshots": [ … ], "transitions": [ … ], "remove": { "snapshots": [], "elements": [], "transitions": [] }, "notApplied": [{ "note": "N2", "partly": false, "reason": "…" }] }',
  '- "elements", "snapshots", "scenes" and "transitions" are lists of complete entries: send the whole entry even when one field changes, a panel with all its children, a scene with all its beats.',
  '- "templates", "icons" and "palette" are objects: send only the names that are new or changed, each complete. Send "title" only when it changes.',
  '- "remove" lists the ids to take out, such as elements that no key frame shows any more. Leaving an entry out does not take it out. Leave "remove" out when nothing goes.',
  '- "notApplied" is [] when every note was carried out.',
];
