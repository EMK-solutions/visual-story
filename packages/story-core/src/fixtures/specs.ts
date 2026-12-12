/**
 * Storyboard specs in their text form, for tests and the lab. The first follows
 * the user's example 1 (AI Media Library, then face detection in detail).
 */
export const MEDIA_LIBRARY_SPEC = `# AI Media Library
Style: informal · Length: 45 s

## Library overview
### Key snapshot: intro
- layout: center
- items: AI Media Library (layers)
- say: Meet the AI Media Library.

### Key snapshot: capabilities
- layout: columns
- title: AI Media Library
- columns: Face detection (scan-face), Search (search) | Analysis (chart-bar), Data extraction (database)
- size: large
- say:
  - It spots faces in photos and videos.
  - It finds any asset in seconds.
  - It analyses what is in each file.
  - And it pulls out the data you need.

## Face detection
### Key snapshot: face detection
- via: zoom into Face detection
- layout: sidebar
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
- layout: center
- items: Platform (layers)
- say: Our platform rests on three pillars.
### Key snapshot: pillars
- layout: ring
- main: Platform
- items: Payments (wallet), Search (search), Mobile (smartphone)
- reveal: together
- say: Payments, search and mobile.
### Key snapshot: payments
- via: zoom into Payments
- layout: row
- items: Checkout (shopping-cart), Refunds (undo-2)
- reveal: together
- say: Payments covers checkout and refunds.
`;

/** Example 2: a question, the capabilities that answer it, then one whole: their icons in a ring around it, under the question. */
export const MEDIA_QUESTION_SPEC = `# One home for your media
Style: informal · Length: 40 s

## The answer
### Key snapshot: question
- layout: center
- items: Where do all your media files live?
- look: text · size: large · reveal: typing
- say: Where do all your media files actually live?

### Key snapshot: capabilities
- layout: columns
- title: Where do all your media files live?
- columns: Upload (upload), Tag (tag), Search (search) | Share (share-2), Archive (archive)
- say:
  - You upload them once.
  - They get tagged for you.
  - You find any of them in seconds.
  - You share them with a link.
  - And old ones are archived, not lost.

### Key snapshot: one library
- layout: ring
- title: Where do all your media files live?
- main: Media library (library)
- items: Upload, Tag, Search, Share, Archive
- look: icon · size: large · reveal: together · lines: no
- say: Together, that is one media library.
`;

/** Example 3: two boxes that grow, box by box, under the question, then a zoom into one. */
export const APP_BOXES_SPEC = `# How our app is built
Style: informal · Length: 45 s

## Two halves
### Key snapshot: question
- layout: center
- items: How is our app built?
- look: text · size: large
- say: So, how is our app actually built?

### Key snapshot: frontend
- layout: row
- title: How is our app built?
- items: Frontend
- look: box
- say: It starts with the frontend.

### Key snapshot: frontend parts
- layout: row
- title: How is our app built?
- items: Frontend [Web app (globe), Mobile app (smartphone)]
- look: container
- say:
  - There is the web app.
  - And the mobile app.

### Key snapshot: backend
- layout: row
- title: How is our app built?
- items: Frontend, Backend [API (server), Database (database), Jobs (timer)]
- look: container
- say:
  - Next to it stands the backend.
  - Behind them, the API answers every request.
  - The database keeps the data.
  - And background jobs do the slow work.

### Key snapshot: closer look
- via: zoom into Backend
- say: Let's look closer at the backend.
`;

/** Example 4: words first, then the containers they become, then what each holds. */
export const APP_CONTAINERS_SPEC = `# Two halves of an app
Style: informal · Length: 40 s

## The halves
### Key snapshot: title
- layout: center
- items: Every app has two halves
- look: text
- say: Every app has two halves.

### Key snapshot: the words
- layout: row
- title: Every app has two halves
- items: Frontend, Backend
- look: box · size: large · reveal: together
- say: The frontend and the backend.

### Key snapshot: containers
- layout: row
- title: Every app has two halves
- items: Frontend, Backend
- look: container
- say: Each one holds its own parts.

### Key snapshot: frontend parts
- layout: row
- title: Every app has two halves
- items: Frontend [Web app (globe), Mobile app (smartphone)], Backend
- look: container
- say:
  - The frontend is the web app.
  - And the mobile app.

### Key snapshot: backend parts
- layout: row
- title: Every app has two halves
- items: Frontend, Backend [API (server), Database (database)]
- look: container
- say:
  - The backend is the API.
  - And the database behind it.
`;
