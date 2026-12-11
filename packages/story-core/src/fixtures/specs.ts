/**
 * Storyboard specs in their text form, for tests and the lab. The first follows
 * the user's example 1 (AI Media Library, then face detection in detail).
 */
export const MEDIA_LIBRARY_SPEC = `# AI Media Library
Style: informal · Length: 45 s

## Library overview
### Key snapshot: intro
- pattern: intro
- main: AI Media Library (layers)
- say: Meet the AI Media Library.

### Key snapshot: capabilities
- pattern: title-and-columns
- main: AI Media Library
- columns: Face detection (scan-face), Search (search) | Analysis (chart-bar), Data extraction (database)
- size: large
- say:
  - It spots faces in photos and videos.
  - It finds any asset in seconds.
  - It analyses what is in each file.
  - And it pulls out the data you need.

## Face detection
### Key snapshot: face detection
- pattern: rail-detail
- main: Face detection
- items: Finds every face, Groups the same person, Puts a name on each
- look: text
- say:
  - Let's look at face detection.
  - It finds every face.
  - It groups the same person.
  - And it names them for you.
`;

/** A hub with parts around it, then a closer look at one part. */
export const PLATFORM_SPEC = `# Q4 platform
Length: 30 s

## Three pillars
### Key snapshot: platform
- pattern: intro
- main: Platform (layers)
- say: Our platform rests on three pillars.
### Key snapshot: pillars
- pattern: hub-and-spoke
- main: Platform
- items: Payments (wallet), Search (search), Mobile (smartphone)
- reveal: together
- say: Payments, search and mobile.
### Key snapshot: payments
- pattern: zoom-into
- main: Payments
- items: Checkout (shopping-cart), Refunds (undo-2)
- say: Payments covers checkout and refunds.
`;

/** Example 2: a question, the capabilities that answer it, then one whole (regroup-circle). */
export const MEDIA_QUESTION_SPEC = `# One home for your media
Style: informal · Length: 40 s

## The answer
### Key snapshot: question
- pattern: intro
- main: Where do all your media files live?
- look: text
- size: large
- say: Where do all your media files actually live?

### Key snapshot: capabilities
- pattern: title-and-columns
- main: Where do all your media files live?
- columns: Upload (upload), Tag (tag), Search (search) | Share (share-2), Archive (archive)
- say:
  - You upload them once.
  - They get tagged for you.
  - You find any of them in seconds.
  - You share them with a link.
  - And old ones are archived, not lost.

### Key snapshot: one library
- pattern: regroup-circle
- main: Media library (library)
- items: Upload, Tag, Search, Share, Archive
- size: large
- say: Together, that is one media library.
`;
