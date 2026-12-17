# Visual standard

> **Status:** `InProgress` (first version, 2026-12-14). **The sum of points proved unreliable:** in round 1 it ranked a version above Sol's draft that the author found the worst of three ([verdict](./test-plans/visual-appeal-phase1.md#the-authors-verdict)). Use the lines as reasons in a side-by-side comparison, not as a total; see [next rounds](./plans/visual-appeal/next-rounds.md). Used by the [Phase 1 report](./test-plans/visual-appeal-phase1.md).

What "looks good" means for a story, so that drafts, demos and later changes are judged by the same measure. The standard comes from films and studies **outside** this project. Our own demos are judged by it; they are not part of it.

## The scorecard

Each story gets 0, 1 or 2 points per line, 16 at most.

| # | Criterion | 2 points | 1 point | Checked by |
|---|---|---|---|---|
| 1 | **One thing leads** in each picture | In at least 60% of the key pictures the largest item has twice the area of the next, or the rest is faded | At least 40% | `variety`: *Leads* |
| 2 | **Pictures grow out of each other** | At least 40% of the changes carry or transform an item; or one picture lasts for the whole story and grows; or the camera goes through it | At least 20%; or a film that replaces on purpose, one thing at full contrast each time | `variety`: *Carry or transform*, plus reading |
| 3 | **The camera has a reason** | It goes into what is being said and comes back, or pulls back to show a size | The words need no camera and there is none; or it goes in and never comes back | `variety`: *Zoom, returns*, plus reading |
| 4 | **The shape shows the meaning** | A loop, path, hub, scale or contrast where the words say so | Some pictures do, others are a plain row | Reading |
| 5 | **Things change rather than get replaced** | A number counts on, or a part comes out of its whole, at the main point of the story | Items get bigger, smaller or brighter | `variety`: *Transforms*, plus reading |
| 6 | **The pace varies** | A build-up, a pause and one surprise | Lengths differ, but nothing surprises | `variety`: move lengths, plus watching |
| 7 | **Stills look designed** | Strong size contrast, few colours, the frame well used | One of the three is missing | Watching |
| 8 | **Nothing without meaning** | Every effect shows something the words say | One or two effects are only decoration | Reading |

`variety` is `pnpm --filter @visual-flow/story run-briefs variety --set <set>` or `--demos <ids|all>`, with `--detail` for one line per change. It only counts; it never refuses a story.

### What changed from the first proposal

| Line | Change | Why |
|---|---|---|
| 1 | The limit is a share of pictures (60% and 40%), not "each picture" | Every film has overview pictures in which nothing leads |
| 2 | One lasting picture that grows counts in full | Rosling's whole film is one chart |
| 2 | Replacing on purpose gets 1 point | *Don't Blink* replaces nearly everything and works, because each frame holds one thing |
| 3 | No camera gets 1 point where the words need none | Otherwise every story would need a zoom, which breaks line 8 |
| 7 | Size and use of the frame belong here only | One tiny card alone in the frame "leads" by the numbers, and still looks empty |

## The reference films

I looked at moments of each film as stills in the browser, **without sound**. So rhythm is judged from how pictures follow each other, not from hearing it. Nothing was downloaded, and no stills are stored here.

How sure a note is: **S** = seen by me in the film, **Q** = a source says so, **K** = my own knowledge.

| Film | Part looked at | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | Sum |
|---|---|---|---|---|---|---|---|---|---|---|
| Neil Halloran, [*The Fallen of World War II*](https://www.youtube.com/watch?v=DwKPFT-RioU) | 1:00–2:06, 5:30–6:58 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | **16** |
| Hans Rosling, [*200 Countries, 200 Years*](https://www.youtube.com/watch?v=jbkSRLYSojo) (BBC) | 0:34–4:24 | 2 | 2 | 2 | 2 | 2 | 2 | 1 | 2 | **15** |
| Kurzgesagt, [*How The Immune System ACTUALLY Works*](https://www.youtube.com/watch?v=lXfEK8G8CUI) | 0:20–1:19 | 2 | 2 | 1 | 2 | 2 | 1 | 2 | 2 | **14** |
| Vox, [*Meet the enormous boats that carry your stuff*](https://www.youtube.com/watch?v=FN3VFgG922A) | 0:10–1:38 | 1 | 1 | 2 | 2 | 1 | 1 | 2 | 2 | **12** |
| Apple, *Don't Blink* | 0:02–1:29, in parts | 2 | 1 | 1 | 2 | 0 | 2 | 2 | 1 | **11** |

**Apple:** the official upload that the article links to is private. I saw a copy uploaded by someone else, so the cut may differ a little. The [Motionographer breakdown](https://motionographer.com/2016/09/14/4-ways-dont-blink-is-a-masterclass-of-type-and-rhythm/) fits what I saw.

### 1. One thing leads

- **Halloran:** one red column fills the frame, and everything else is thin or far away. (S)
- **Rosling:** China is one big red bubble while all others are dimmed. (S)
- **Apple:** one word or one thing per frame; a "2" larger than the frame. (S)
- **Vox:** the cheaper of two prices gets a box around it. (S)

### 2. Pictures grow out of each other

- **Rosling:** one chart from start to end. Axes first, then the groups of countries, one after another. (S, Q: [Chezvoila](https://chezvoila.com/blog/rosling2/))
- **Halloran:** one figure multiplies into rows, the rows into columns. (S)
- **Kurzgesagt:** cells fly out and line up into an army, group by group. (S)
- In 284 professional data videos, 23% of the changes carry items over, 20% change the item itself, 15% move the camera and 53% replace the picture. (Q: [Tang et al. 2020](https://ar5iv.labs.arxiv.org/html/2009.05233)) **So replacing is normal. Replacing every time is not.**

### 3. The camera has a reason

- **Halloran:** the camera climbs one column for about 50 seconds, then pulls back so that it dwarfs the rest. The camera *is* the argument. (S)
- **Rosling:** cuts close to a few countries and comes back. (S)
- **Vox:** goes down to the part of the ship that is under water. (S)

### 4. The shape shows the meaning

- **Halloran:** one figure stands for 1,000 people, so a quantity has a size you can see. (S)
- **Vox:** a ship measured against football fields; one container grows into two. (S)
- **Apple:** words act out what they say. (S, Q)

### 5. Things change rather than get replaced

- **Rosling:** the bubble of China splits into its provinces; the year counts on behind the dots. (S)
- **Halloran:** the number at the top climbs with the column. (S)
- **Kurzgesagt:** the same landscape turns from day into fire. (S)

### 6. The pace varies

- **Rosling:** stops in 1948, then replays 200 years in seconds. (S)
- **Halloran:** one move is held far longer than is comfortable. (S)
- **Apple:** words at about 0.2 seconds each, then a sudden stop. (Q)

### 7. Stills look designed

- All five use few colours, and one of them means something: red for China, red for the Soviet dead. (S)
- The size of type goes from tiny to larger than the frame. (S: Apple)
- The things shown fill the frame, or the empty space is clearly on purpose. (S)

### 8. Nothing without meaning

- In four of the five, I saw no move that the words did not call for. Apple has a few pure jokes. (S)
- Extras that don't belong to the message make people learn less (median effect 0.86), and showing a thing while it is said helps (1.22). This is about learning, not beauty. (Q: [Mayer](https://www.cambridge.org/core/services/aop-cambridge-core/content/view/CD5B7AE1279A9AB81F8EEBB53DBEC86E))

## Limits

- One judge (Claude Opus 5.5) gave all the points and knew which story was which. Differences of 1 or 2 points mean nothing.
- The films were made by professionals over weeks or months. They set the direction, not the pass mark.
- Lines 1 and 2 of the films are estimates from stills; `variety` can only count our own stories.
