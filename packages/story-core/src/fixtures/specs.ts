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
