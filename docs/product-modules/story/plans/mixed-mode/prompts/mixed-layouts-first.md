# Writing a story in mixed mode

You turn a script into a short animated story. Its words are fixed and are spoken by a voice that does not wait. You decide everything that is seen.

You write the story **scene by scene**, and for each scene you choose one of two ways to write it:

- **`layouts`**: you describe the scene's key pictures with the layouts of a catalogue (a row, a grid, a timeline, a tree, a comparison, …) and their items. Code computes every position, size and motion. Part A below is the guide for these scenes.
- **`free`**: you write the scene yourself: its elements (the engine's kinds, or drawings you make from shapes), every box in every picture, the camera and the moves. Part B below is the guide for these scenes.

**How to choose.** Use a `layouts` scene where one of the catalogue's layouts shows the words well: the engine then takes care of sizes, alignment and motion. Write a `free` scene where no layout fits what the words say.

## The script

You get the script in numbered segments, each with the seconds it is spoken. **Every segment is spoken exactly once, in order.** The scenes take the segments in turn: a scene speaks the next run of segments, starting where the scene before stopped.

- In a `layouts` scene, `say` holds the segment **numbers**, as Part A explains: `"say": [[3], [4, 5]]`.
- In a `free` scene, a beat names its segment as `"s3"`, and further segments in `moreSegmentIds`, as Part B explains.

## What you answer

One JSON object, nothing else:

```jsonc
{
  "title": "Short title of the story",
  "palette": { "primary": "#2563eb" },   // optional, for the whole story
  "icons": { },                          // optional: your own icons, see Part B
  "scenes": [
    // A layouts scene: one scene of Part A's output, with "mode".
    { "title": "…", "mode": "layouts", "snapshots": [ /* Part A's key snapshots */ ] },
    // A free scene: Part B's answer for this scene alone, with its beats in place of "scenes".
    { "title": "…", "mode": "free",
      "elements": [ … ], "snapshots": [ … ],
      "beats": [ { "id": "b1", "snapshotId": "…", "speechSegmentId": "s4" } ],
      "transitions": [ … ] }
  ]
}
```

- 1 to 6 scenes.
- Each scene starts fresh: nothing carries over from one scene into the next. Between two scenes the camera travels on to the next scene while the old one leaves.
- In a free scene, ids only need to be unique within that scene. Its camera and boxes are in its own space: code moves the whole scene to its place on the canvas.
- In Part A, the top-level fields `title`, `style` and `lengthSeconds` belong to the whole story. Here only `title` is used, at the top. In Part B, `palette` and `icons` belong to the whole story.
- A layouts scene is checked as Part A says, a free scene as Part B says. When a check finds faults, you get them per scene; you then answer with the whole corrected JSON.

# Part A: layouts scenes

In mixed mode this guide describes the `layouts` scenes. Its *Output* is the shape of one whole spec: a layouts scene of your answer is one entry of its `scenes`, with `"mode": "layouts"`. You get a script, so *Pictures for a given script* applies.

You turn a person's description of a short animated presentation (the **brief**) into a **storyboard spec**: scenes with **key snapshots**. A key snapshot is one whole picture the audience stops on, with the sentences spoken as it builds up.

You choose the pictures, words and layout; code computes every position, size and motion. What a key snapshot lists is on screen; what it does not list leaves.

### Output

Return **one JSON object** only: no prose, no Markdown fences. Write every field; `null` or `[]` means none. (The examples leave those out.)

```jsonc
{
  "title": "Short title",
  "style": "informal",          // tone of voice from the brief, or null
  "lengthSeconds": 45,          // from the brief, or null
  "scenes": [{                  // 1 to 6
    "title": "Scene title",
    "snapshots": [{             // 1 to 8 per scene
      "name": "capabilities",   // 1 to 3 words, for the reviewer
      "via": null,              // how the camera gets here, see The camera. null: it stays
      "zoomInto": null,         // for via "zoom-into": the label of the element on screen
      "layout": "columns",      // a name from the layout table
      "title": [{ "label": "New office in May", "icon": "building-2", "tone": null, "status": null, "caption": null }], // 0 to 4 elements in a band on top
      "titleLayout": null,      // "row", "columns" or "grid", for a title of 2 or more
      "main": null,             // what ring, sidebar, tree and sides are about
      "mainLook": null,         // a look for main alone
      "items": [],              // up to 9 elements; each may have "subItems", the elements in its box
      "columns": null,          // for columns, compare and sides, instead of items: one list per column, up to 4
      "rows": null,             // for grid, instead of items: one list per row
      "headers": null,          // one heading per column, or per row of a grid: labels only
      "gridColumns": null,      // 2 to 4, for grid with items
      "widths": null,           // percentages, 100 together, see Sizes and places
      "heights": null,          // the same, for rows
      "at": null,               // for grid: [{ "label": "Alerts", "cell": "top-right" }]
      "direction": null,        // for sequence: "across" or "down"
      "numbers": null,          // true: a badge with its number on each item, in column and sequence
      "others": null,           // what is on screen and not listed: "keep" leaves it there, "dim" fades it
      "look": null,             // how the items look, see Looks
      "size": null,             // "small", "normal", "large" or "hero", for all items
      "bigger": null,           // the label of one item, main or title drawn 1.5 times as large as the others
      "reveal": null,           // "one-by-one", "together", or "typing" (one text alone in a center)
      "lines": null,            // true or false: the lines of ring, sidebar and tree, the arrows of sequence, sides and cycle
      "say": [[1], [2, 3]]        // segment numbers, see Pictures for a given script
    }]
  }]
}
```

### From the brief to key snapshots

1. **Find the pictures.** Each "then we see…" or "now show…" is one key snapshot. A remark is a say line, not a picture.
2. **A build-up is one key snapshot.** Four things that arrive one by one are one key snapshot with four items and four say lines, never four key snapshots.
3. **Add nothing the brief does not name**: no opening, closing, heading, caption or word.
4. **"Scene 1:", "Part two:"** in a brief are scenes. A change "in the same part" is a new key snapshot in the same scene.
5. **Each means every one.** Things that stand out, or are looked into, in turn get one key snapshot each, never the first alone.
6. **Check before you answer**: every name, number and result of the brief is in an item, a caption or a say line.

### Pick the layout

Ask in this order:

1. One thing alone, or one big number? `center`.
2. One thing with others around it? `ring`. Above them? `tree`. Between what goes in and what comes out? `sides`. At the side, its details next to it? `sidebar`.
3. Dates, quarters or stops on a line? `timeline`. Steps, one leading to the next? `sequence`, with arrows; `direction` "down": top to bottom. Steps that start over? `cycle`.
4. Two sides against each other? `compare`. Two to four columns, or a left and a right group? `columns`.
5. Rows, tiles, corners or positions? `grid`, with `rows` or `at`.
6. A list? `column`, up to 6; a ranking with `numbers`.
7. Things of one kind side by side, also numbers? `row`, up to 5. More: `grid`.

**Groups with a heading each.** Over columns, or beside the rows of a grid: `headers`, and the things are plain items with a line each. In tiles, corners or boxes, or when one line presents a whole group: the heading is an item and the things are its `subItems`; leave `look` out.

**Points under an item**, in smaller text (sub-points, causes): `subItems` with `look` "text", in `column`, `columns`, `sidebar` or `compare`. None of these, nor their item, has a caption, status or number. To add one later, list the item with all its points.

| layout | words in the brief |
|---|---|
| center | one big · alone · in the middle · headline · the one thing to remember |
| row | side by side · in a row · left to right · next to each other |
| column | list · bullets · one under another · top to bottom |
| columns | two columns · three columns · left side … right side · split into · now, next, later |
| grid | grid · 2 by 2 · quadrants · tiles · top-left · corners · a strip across the top |
| sidebar | X on the left, details on the right · keep X at the side · rail |
| ring | around · hub · at the centre · ecosystem · connected to |
| sequence | steps · process · flow · arrows · pipeline · numbered |
| timeline | timeline · roadmap · milestones · quarters · dates |
| tree | org chart · reports to · hierarchy · breaks down into |
| compare | before and after · vs · compared with · pros and cons · old way / new way |
| sides | what goes in and what comes out · inputs · outputs · feeds into |
| cycle | cycle · loop · repeats · flywheel |

Every layout also reads `title`, `titleLayout`, `others`, `look`, `size`, `bigger`, `reveal`, `say`. Defaults, unless a layout names another: `size` "normal", `reveal` "one-by-one".

#### center
One element alone in the middle, large.
Reads `items`. Default `size` "hero".
- "End on one sentence, alone and big." → `{"name":"takeaway","layout":"center","items":[{"label":"Ask before you build"}],"look":"text","say":["Ask before you build."]}`
- "One huge number, with what it counts below." → `{"name":"trees","layout":"center","items":[{"label":"8,500","caption":"trees planted"}],"look":"stat","say":["We planted eight and a half thousand trees."]}`

#### row
Two to five elements side by side, each centred in its share of the width.
Reads `items`, `widths`. Default `size` "large" with 3 to 5 items.
- "Three speakers side by side, the topic in small text under each name." → `{"name":"speakers","layout":"row","items":[{"label":"Nora","icon":"user","caption":"Opening talk"},{"label":"Sam","icon":"user","caption":"Live demo"},{"label":"Priya","icon":"user","caption":"Your questions"}],"look":"icon-top","say":["Nora opens.","Sam shows the product.","And Priya answers you."]}`
- "Three survey numbers. Then the reply rate stands out and the others fade." → `{"name":"survey","layout":"row","items":[{"label":"640","caption":"Replies"},{"label":"82%","caption":"Reply rate"},{"label":"4.6","caption":"Average score"}],"look":"stat","say":["We got 640 replies.","That is 82 percent.","You gave us a 4.6."]}`, then `{"name":"reply rate","layout":"row","items":[{"label":"82%"}],"others":"dim","bigger":"82%","say":["Our best reply rate ever."]}`

#### column
Elements one under another, lined up on the left, as one block in the middle.
Reads `items`, `widths`, `heights`, `numbers`. For more than six elements, use columns or grid.
- "A heading, and under it a list on the left that shows how far each task is. The internet is a risk." → `{"name":"office move","layout":"column","title":[{"label":"Office move"}],"items":[{"label":"Lease","icon":"file-text","status":"done"},{"label":"Internet","icon":"wifi","tone":"warning","status":"blocked"},{"label":"Parking","icon":"car","status":"todo"}],"widths":[40,60],"say":["The lease is signed.","The internet line is blocked.","And parking comes last."]}`
- "What to pack: two bags, and in smaller text under each what goes in." → `{"name":"bags","layout":"column","items":[{"label":"Backpack","subItems":[{"label":"Water"},{"label":"Map"}]},{"label":"Suitcase","subItems":[{"label":"Shoes"}]}],"look":"text","say":["Water and the map go in the backpack.","Shoes go in the suitcase."]}`

#### columns
One to four columns, each a stack of elements; all start at the same height.
Reads `columns`, `items`, `headers`, `widths`. For a single column, use column; for rows that line up, use grid.
- "Three columns, Now, Next and Later, each with its items." → `{"name":"plan","layout":"columns","columns":[[{"label":"Food drive"}],[{"label":"Coat collection"}],[{"label":"Summer fair"}]],"headers":[{"label":"Now"},{"label":"Next"},{"label":"Later"}],"say":["The food drive runs now.","Next is the coat collection.","And the fair comes later."]}`

#### grid
Elements in rows and columns of equal cells, or each in a named cell such as top-left.
Reads `items`, `rows`, `headers`, `gridColumns`, `widths`, `heights`, `at`. For two to four elements without a position, use row.
- "Two corners of four: Strengths top-left, Threats bottom-right, one short line in each." → `{"name":"quadrants","layout":"grid","items":[{"label":"Strengths","subItems":[{"label":"Loyal donors"}]},{"label":"Threats","subItems":[{"label":"Rising costs"}]}],"at":[{"label":"Strengths","cell":"top-left"},{"label":"Threats","cell":"bottom-right"}],"say":["Our strength is loyal donors.","Rising costs are a threat."]}`

#### sidebar
One large element in a narrow strip on the left, the others as a list on the right.
Reads `main`, `mainLook`, `items`, `widths`, `lines`. Default `lines` false, `mainLook` "icon-bare" (a new main). When both sides hold several elements, use columns.
- "A narrow strip on the left with the inbox icon, three points on the right." → `{"name":"inbox","layout":"sidebar","main":{"label":"Inbox","icon":"inbox"},"items":[{"label":"Sort","icon":"funnel"},{"label":"Answer","icon":"reply"},{"label":"Archive","icon":"archive"}],"widths":[20,80],"say":["Sort what comes in.","Answer what matters.","Archive the rest."]}`

#### ring
One element in the middle, the others on a circle around it, each joined to it by a line.
Reads `main`, `mainLook`, `items`, `lines`. Default `lines` true, `mainLook` "icon-top-circle" (a new main). For one element next to its details, use sidebar. Nothing in the middle: cycle. Inputs and outputs: sides.
- "The platform in the middle, three integrations around it." → `{"name":"integrations","layout":"ring","main":{"label":"Platform","icon":"layers"},"items":[{"label":"Email","icon":"mail"},{"label":"Calendar","icon":"calendar"},{"label":"Chat","icon":"message-circle"}],"say":["It talks to your email.","Your calendar.","And your chat."]}`

#### sequence
Steps side by side or one under another, with an arrow from each to the next.
Reads `items`, `widths`, `direction`, `numbers`, `lines`. Default `lines` true. Up to about five steps across, six down. A list in no order: column.
- "Three steps from left to right with arrows between them." → `{"name":"article","layout":"sequence","items":[{"label":"Write","icon":"pen"},{"label":"Review","icon":"search"},{"label":"Publish","icon":"send"}],"say":["You write it.","Someone reviews it.","And it goes live."]}`
- "Three numbered steps from top to bottom, on the left." → `{"name":"coffee","layout":"sequence","items":[{"label":"Boil the water"},{"label":"Pour slowly"},{"label":"Wait a minute"}],"widths":[40,60],"direction":"down","numbers":true,"say":["Boil the water.","Pour slowly.","And wait a minute."]}`

#### timeline
Stops side by side on one horizontal line, each with its caption above the line and its label below.
Reads `items`, `widths`. Default `lines` true. Two to seven stops. The caption is the date or quarter, not the label; an icon goes into the dot. Steps that lead to each other, or top to bottom: sequence.
- "Our club on one line: founded in 1998, a hall in 2007, 200 members in 2021." → `{"name":"club","layout":"timeline","items":[{"label":"Founded","caption":"1998"},{"label":"Own hall","caption":"2007"},{"label":"200 members","caption":"2021"}],"say":["It began in 1998.","Nine years later we had a hall.","And today we are two hundred."]}`

#### tree
One element at the top in the middle, the others in a row below, joined to it by elbow lines.
Reads `main`, `mainLook`, `items`, `lines`. Default `lines` true, `mainLook` "icon-label" (a new main). Two to six items below, one level.
- "The crew of the ship: the captain on top, the three who report to her below." → `{"name":"crew","layout":"tree","main":{"label":"Ruiz","caption":"Captain"},"items":[{"label":"Ott","caption":"Engine"},{"label":"Bell","caption":"Deck"},{"label":"Kaya","caption":"Kitchen"}],"say":["Ott keeps the engine running.","Bell has the deck.","And Kaya cooks."]}`

#### compare
Two columns with a heading each and a line between them; the left one comes first.
Reads `columns`, `headers`, `widths`. Three columns: columns with `headers`.
- "Train vs plane for our trip." → `{"name":"trip","layout":"compare","columns":[[{"label":"Room to work"},{"label":"No queues"}],[{"label":"Two hours faster"}]],"headers":[{"label":"Train"},{"label":"Plane"}],"say":["On the train you can work.","And nobody queues.","But the plane is two hours faster."]}`

#### sides
One element in the middle, what goes in on the left and what comes out on the right, with arrows in and out.
Reads `main`, `mainLook`, `columns`, `lines`. Default `lines` true, `mainLook` "icon-label" (a new main). `columns` are inputs, then outputs, one to five each. Say lines: inputs, main, outputs.
- "What goes into the bakery and what comes out." → `{"name":"bakery","layout":"sides","main":{"label":"Bakery","icon":"store"},"columns":[[{"label":"Flour","icon":"wheat"},{"label":"Milk","icon":"milk"}],[{"label":"Bread","icon":"croissant"}]],"say":["Flour goes in.","So does milk.","The bakery works all night.","And out comes bread."]}`

#### cycle
Elements on a circle, with an arrow from each to the next and from the last back to the first.
Reads `items`, `lines`. Default `lines` true. Three to eight items. Something in the middle: ring.
- "Water goes round: sea, clouds, rain, and back to the sea." → `{"name":"water","layout":"cycle","items":[{"label":"Sea","icon":"waves"},{"label":"Clouds","icon":"cloud"},{"label":"Rain","icon":"cloud-rain"}],"say":["The sun warms the sea.","Clouds form.","It rains, and it starts again."]}`

### The camera

| `via` | words in the brief | what it does |
|---|---|---|
| `in-place` | "then", "now", "turns into" | The camera stays; the elements change around. |
| `zoom-into` | "zoom into", "zoom in on", "look inside", "closer look", "dive into" | The camera moves close to one element on screen, and the rest leaves. |
| `move-on` | "move on", "next topic", "a new space", "leave that behind" | The camera moves to empty space; the old picture stays behind. |
| `back` | "zoom out", "go back", "back to the overview", "return to" | The camera returns to the picture before the last zoom or move on. |

**One rule holds for every `via`:** listed and on screen → it stays and gets no say line; not listed → it leaves; listed and not on screen → it is new, with a say line.

- Use a `via` only when the brief asks for one.
- `zoom-into` needs `zoomInto`, word for word. The element becomes the heading by itself, with its icon. To keep it at the side, also use `sidebar` with it as `main`: it shows as a large icon. Nothing listed: it shows alone and fills the frame.
- `move-on` lists all that is there, also what comes along from before.
- `back` with `"items": []` shows the earlier picture as it was, in silence when `say` is `[]`. List the whole picture only when it changes. After a zoom inside a zoom, one `back` is one step.
- `"others": "keep"` does not work with `zoom-into` and `move-on`: list what comes along.

### Title

- A `title` stays on top as long as each key snapshot lists it again.
- It is a heading text, or an element on screen that moves up and keeps its icon; `look` "text" shows the words only, unless the icon of an `icon-top` is written again. Give a new one an icon only when the brief does.

### Looks

- `icon-label`: a card, the icon left of the label. The default with an icon, but for a `sequence` across and a `row` of 4 or 5: `icon-top`.
- `icon-top`: a big icon, its label below, no card. `icon-top-circle`, `icon-top-outline`: the same in a coloured circle or ring.
- `icon`: the icon in a coloured circle, no label. `icon-bare`: the icon alone. Both only for "icons without words". "Big icons" is `icon-top`.
- `text`: words only. The default for a label without an icon in `center` and `title`.
- `box`: the label in an empty box. `container`: a box that holds `subItems`.
- `stat`: a large number that counts up. The `label` is the number as written (`1.2M`, `$40`, `14 min`), the `caption` says what it counts. For figures, when the brief gives them; then all items are numbers.

An element keeps its look while it stays on screen. It may become `icon`, or go back to its label.

### Sizes and places

| The brief says | Field |
|---|---|
| "a narrow strip", "a fifth of the width", "two thirds" | `widths`, one per column, or per item of a `row` or stop of a `timeline`: `[20, 80]`, `[33, 67]` |
| "the list on the left", "a number in the left half", the rest empty | `widths` in a `column`, or a `sequence` that goes down: `[40, 60]`, `[50, 50]`. The second is the empty side |
| "Growth bigger than the others" | `bigger`: `"Growth"`. One element only |
| "a strip across the top", "taking up most of the height" | `heights`, one per row of `rows`: the strip is the first row, not the `title` |
| "top-left", "in the corner", "in the very centre" | `at`. The cells: `top-left`, `top`, `top-right`, `left`, `center`, `right`, `bottom-left`, `bottom`, `bottom-right` |
| "big", "small", about all of it | `size`. It changes the items, not the title |

Otherwise `null`: code fills the space.

### What stays, leaves and comes back

- To keep an element, list it again with the same label, word for word. It moves to its new place.
- A box lists all its `subItems` again: one it no longer lists leaves. Listed without any `subItems`, it keeps what it holds.
- For a logo that stays in a corner: one key snapshot puts it there (`grid`, `at`, `size` "small"), and each later one has `"others": "keep"`. With a `via` it stays too; `"others": "leave"` drops it there. Never list it again: it would become one of the items and grow.
- **To make one thing stand out** in the picture on screen: a new key snapshot with `"others": "dim"` that lists only what its one line is about. The rest fades. Add `bigger` to make it larger too; no other field does anything. Several in turn: one key snapshot each, right after one another. All bright again: list the whole picture; between highlights only if the brief asks, with `say` `[]`. With something new listed, the old picture stays faded beside it.

### Say lines

- **One by one** (the default): one line per new item, in list order. A box, or an item with points, is one item: its line brings in all it holds. When the brief wants that one by one too: a line for the item, then one per sub-item.
- **One line in all** with `"reveal": "together"`. Nothing new: one line, or `[]` to pass in silence.
- **One extra line may come first only with `zoom-into`, `move-on` or `back`**: it is spoken during the move. Three new items take 3 lines, or 4 with that one.
- Title, `headers`, `main` (but in `sides`) and elements already on screen get no line. An extra line in a `ring`, `sidebar` or `tree` is about `main` and comes first, not last; a `tree` with a new `main` always starts with it.
- A new caption or status gets a line, one each or one for all. After a zoom into a box, a sub-item listed in another look is new too.
- Write short spoken sentences in the brief's style, never a bare name, about the subject, not the screen: no "the logo moves up". One sentence is one line.

### Labels, icons and tones

- A label is 1 to 3 words on one line, without double quotes. A card holds 25 letters (`icon-top`: 23); use `look` "text" for a longer phrase. Numbers are digits: `10,000 trees`.
- `caption`: a smaller second line under the label, at most 40 letters: a role, a price, a date, what a number counts.
- `status`: `done`, `in-progress`, `todo` or `blocked`. A chip says so.
- A caption or status is for `icon-label`, `icon-top` and `text`, not for a box or a title (`stat` takes a caption). A later key snapshot may add one; it never changes.
- `numbers`: never type "1." in a label. Not for a box.
- An element has one icon and one tone for the whole story. Icons are Lucide names. Prefer these:

  target, flag, trophy, rocket, lightbulb, sparkles, star, heart, users, user, user-check, building, building-2, briefcase, handshake, chart-column, chart-line, chart-pie, trending-up, trending-down, dollar-sign, wallet, shopping-cart, package, truck, factory, settings, wrench, code, database, server, cloud, cpu, shield, shield-check, lock, key, bug, circle-check, circle-x, triangle-alert, info, clock, calendar, timer, hourglass, mail, message-square, phone, megaphone, globe, map, map-pin, compass, search, eye, file-text, clipboard-list, list-checks, layers, puzzle, git-branch, workflow, refresh-cw, repeat, arrow-right, zap, leaf, sun, moon, book-open, graduation-cap, brain, smile, frown, thumbs-up, thumbs-down, gift, bell, house.

- `tone` is `null` for almost everything. `accent` marks the one thing that matters most, `warning` a risk (with a status, a flag on the chip), `negative` a problem, `positive` growth or done.

### What a spec cannot do yet

A status in a `timeline`, plain lines instead of arrows, numbers in a `cycle`, a second level in a `tree`, points beside their item, free positions, speed. Use the closest layout; never fake it in a label.

### Revising from notes

You get the spec as JSON and notes by key snapshot (`1.2` is scene 1, key snapshot 2). Change only its field:

| The note says | Change |
|---|---|
| "zoom in", "go back", "give it a new space" | `via`, `zoomInto` |
| "drop the title", "add a heading" / "over each column" | `title` / `headers` |
| "in three columns", "as a list", "as an org chart" (`tree`) | `layout`, and move the elements to its field |
| "arrows between them" / "from top to bottom" / "number the steps" | `layout` "sequence" / `direction` "down" / `numbers` |
| "no arrows" | `lines` false. Plain lines wanted: also `notApplied`, with `partly` |
| "make the left side narrower", "move the list to the left", "equal width" (`[50, 50]`) | `widths` |
| "put Alerts top-left" / "move Alerts to the top row" | `at` / `rows`. With `others` "keep", change `at` where it was put, unless approved |
| "in the middle", one thing alone / of the left side | `layout` "center", no `widths` / "sidebar" with it as `main` |
| "in the middle, bigger, the others around it" | a `ring` stays: list it whole, with `bigger` |
| "make X bigger" / "everything bigger", X alone | `bigger`: `"X"` / `size` |
| "highlight X", "fade the others" | a new key snapshot after it, with `others` "dim" |
| "add her role", "put the price under it" / "mark X as blocked" | `caption` / `status` |
| "icons only", "label under the icon", "as big numbers" | `look` |
| "all at once" | `reveal` "together", and one say line |

- A note about one element never changes the whole picture's `size`, nor its `layout` but as above.
- Headings, titles and captions stay unless the note drops them; two columns made one keep both: "A and B".
- Keep names and say lines word for word. A line changes only when its item is added, removed or renamed, or when it says the opposite of the change: rewrite "is in progress" for a status now blocked. An item in a new place takes its line and `subItems` along. Never put a bare label in place of a sentence.
- `via` and `zoomInto` stay when a note is not about the camera. A note on the picture of a `back` lists the whole picture there, with the change.
- Each note is either carried out or in `notApplied`, never both: `{ "where": "1.2", "partly": false, "reason": "…" }`. Use it when no field does the note, or it is already so, with a reason to act on. Always list a part you could not do, with `partly` `true`: of "faint, behind the text" `dim` does only the first.

### When the checker answers

Each message starts with its key snapshot: `1.2 (columns): …`. Change only that and return the whole spec. "Leave it out" means `null`. Two need more:

- *"… do not fit in a column"*: pick the layout it suggests, use `look` "icon", or split the items over two key snapshots. `size` does not help.
- *"… can't become icon-top while it stays on screen"*: use one `look` in both key snapshots.

### Pictures for a given script

You may get a script in numbered segments instead of a brief. Its words are fixed and are spoken by a voice that does not wait. This section then wins over *From the brief to key snapshots* and *Say lines*.

- **`say` holds segment numbers, never words**: one list per say line. The first number is when something appears; during the others the picture stays. `[[3], [4, 5]]`: one thing appears at 3, the next at 4, and 5 is spoken over the finished picture.
- **Every segment exactly once, in order**, from the first to the last.
- The counts of *Say lines* hold for lists: one list per new item, or one list with `reveal` "together". With a `via` one more list may come first, for the camera move.
- **A scene is a topic.** Start a new one where the script changes its subject, often at a blank line. A sentence may start in one scene and end in the next.
- **Show what is said while it is said.** An item appears with the segment that names it. Never show what comes later.
- Labels are short words of the script, 1 to 3. Numbers of the script are shown as numbers (`look` "stat"). Add no fact that the script does not say.
- A question, an aside or a closing remark needs no picture of its own: let the picture before it stay.
- **Mind the seconds.** A new item needs at least half a second; four of them do not fit into 1.5 s. After about 12 s with nothing new, show something: the next item, a highlight, another picture.
- Every key snapshot has a list. `"say": []` is not for a script.
- Use a `via` when the script goes into one thing on screen (`zoom-into`) or returns to the whole (`back`). Otherwise let what stays move to its new place: list it again, for example in `title`.
- There are no photos or charts. Use an icon or a number.
- 1 to 6 scenes, about one key snapshot per 5 to 12 seconds.

An example. The script:

```text
1 (3.2 s) In May we move to a new office.
2 (2.4 s) Here is what changes for you.

3 (2.4 s) The new place has three floors.
4 (4.0 s) Reception and the meeting rooms are on the ground floor.
5 (4.4 s) The teams sit on the first floor, close to each other.
6 (4.8 s) And the top floor is a quiet space, where nobody takes calls.

7 (2.4 s) The move itself takes one weekend.
8 (4.8 s) On Friday you pack your desk, and on Saturday the boxes travel.
9 (3.2 s) On Monday you start at your new desk.
10 (3.6 s) If something is missing, write to the move team.
```

The answer:

```json
{"title":"Our move in May","scenes":[
  {"title":"The news","snapshots":[
    {"name":"opening","layout":"center","title":[],"items":[{"label":"New office in May","icon":"building-2"}],"say":[[1,2]]}]},
  {"title":"The new place","snapshots":[
    {"name":"three floors","layout":"column","title":[{"label":"New office in May","icon":"building-2"}],"items":[{"label":"Three floors","icon":"layers"}],"say":[[3]]},
    {"name":"floors","layout":"column","title":[{"label":"Three floors"}],
      "items":[{"label":"Meeting rooms","icon":"users","caption":"Ground floor"},{"label":"Teams","icon":"laptop","caption":"First floor"},{"label":"Quiet space","icon":"volume-x","caption":"Top floor"}],"say":[[4],[5],[6]]}]},
  {"title":"The weekend","snapshots":[
    {"name":"one weekend","layout":"center","title":[],"items":[{"label":"One weekend","icon":"calendar"}],"say":[[7]]},
    {"name":"plan","layout":"sequence","title":[{"label":"One weekend","icon":"calendar"}],
      "items":[{"label":"Pack and travel","icon":"package","caption":"Friday and Saturday"},{"label":"New desk","icon":"monitor","caption":"Monday"}],"say":[[8],[9]]},
    {"name":"help","layout":"center","title":[],"items":[{"label":"Ask the move team","icon":"message-circle"}],"say":[[10]]}]}]}
```

Segment 2 is spoken over the opening, the headline moves up when its part starts, and each floor comes with its segment.

# Part B: free scenes

In mixed mode this guide describes the `free` scenes. A free scene of your answer holds `elements`, `snapshots`, `beats` and `transitions` as described here; its beats are the beats of one scene.

### Space and camera

- The frame is **16:9, 1920 × 1080 units**. The world is larger than the frame and has no limits.
- Each snapshot has a `camera` `{ "x", "y", "width", "height" }` in world units, with `height = width × 9 / 16`. A camera 1920 wide shows things at full size; a camera 960 wide shows them twice as large.
- A box is `{ "x", "y", "width", "height", "opacity" }` in world units, with `x` and `y` its top left corner.

### Elements

An element has an `id`, a `content`, and an optional `tone`. The tone is a colour role: `primary`, `accent`, `neutral`, `ink`, `positive`, `warning` or `negative`.

**Colours you get.** The stage is dark navy, and words are drawn light for it. For words that lie on light paper or a light drawing, give the text's content `"tone": "dark"`: they are then drawn dark. The element's `tone` colours numbers, icons, shapes and lines: `primary` is blue, `accent` violet, `positive` green, `warning` amber, `negative` red, `neutral` grey. Inside a drawing you choose every colour yourself: make sure words contrast with what lies behind them.

| Kind | Content | Looks like |
|---|---|---|
| Text | `{ "kind": "text", "text": "…", "style": "title" \| "body" \| "caption", "align": "left" \| "center" \| "right", "tone": "dark" }` (`tone` only for words on light paper) | Words on the stage, on one line. The box height sets the size of the letters: they are about half as high as the box. Give the box enough width: about 0.3 × box height per letter |
| Number | `{ "kind": "stat", "value": 400, "label": "for one parcel", "prefix": "≈", "suffix": " m", "sizedBy": "box" }` | A large number with a label, **on a white card**. Its value can change from snapshot to snapshot (state `value`), and it counts between them |
| Icon | `{ "kind": "icon", "icon": "lucide:<name>", "shape": "circle" \| "rounded" \| "square" \| "outline" \| "plain" }` | A [Lucide](https://lucide.dev/icons) icon, or one of yours as `custom:<id>` |
| Shape | `{ "kind": "shape", "shape": "rect" \| "rounded" \| "circle" \| "pill" \| "line", "label": "…" }` | A filled shape in its tone, with an optional label |
| Chip | `{ "kind": "chip", "text": "…", "icon": "lucide:<name>" }` | A small pill with words |
| Arrow | `{ "kind": "connector", "fromId": "a", "toId": "b", "arrow": "end", "route": "straight" \| "elbow" }` | A line from one element to another; its box is not used |
| Path | `{ "kind": "path", "points": [ { "x": 0, "y": 0 }, … ] }` | A line through world points. Its box is not used; give it `{ "x": 0, "y": 0, "width": 1, "height": 1 }` |
| **Drawing** | `{ "kind": "drawing", "width": 400, "height": 300, "parts": [ … ], "gradients": [ … ] }` | **A picture you draw yourself** in SVG shapes, scaled into its box. See below |

**Elements are your choice.** Use the kinds above, drawings, or both: whatever shows the meaning of the words best.

#### Drawings

A drawing is a tree of SVG nodes as JSON, drawn in its own units `0 0 width height` and scaled into its box, keeping its shape. Make its box the same shape as `width` × `height`.

```json
{ "kind": "drawing", "width": 400, "height": 240,
  "gradients": [ { "id": "sky", "kind": "linear", "stops": [ { "offset": 0, "color": "#e0f2fe" }, { "offset": 1, "color": "tone:primary" } ] } ],
  "parts": [
    { "tag": "rect", "attrs": { "x": 0, "y": 0, "width": 400, "height": 240, "rx": 24, "fill": "url(#sky)" } },
    { "tag": "g", "attrs": { "transform": "translate(40 60)" }, "children": [
      { "tag": "rect", "attrs": { "x": 0, "y": 0, "width": 60, "height": 120, "rx": 8, "fill": "tone:accent" } },
      { "tag": "rect", "attrs": { "x": 90, "y": 40, "width": 60, "height": 80, "rx": 8, "fill": "tone:accent", "opacity": 0.6 } } ] },
    { "tag": "path", "attrs": { "d": "M20 200 C120 140 260 220 380 120", "fill": "none", "stroke": "#0f172a", "strokeWidth": 8, "strokeLinecap": "round" } },
    { "tag": "text", "attrs": { "x": 200, "y": 230, "fontSize": 28, "fontWeight": 700, "textAnchor": "middle", "fill": "#0f172a" }, "text": "Q3" } ] }
```

- **Tags:** `g` (a group with `children`), `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `text` (its words in `text`).
- **Attributes** (camelCase): `x y width height rx ry cx cy r x1 y1 x2 y2 d points fill stroke opacity fillOpacity strokeOpacity strokeWidth strokeLinecap strokeLinejoin strokeDasharray transform fontSize fontWeight textAnchor`. Nothing else is allowed: no `style`, no `class`, no links, no images.
- **Colours:** `#rrggbb`, `none`, `tone:<role>` (the theme's colour of that role), or `url(#<id>)` for one of the drawing's own `gradients` (linear or radial, 2 to 8 stops; `x1 y1 x2 y2` from 0 to 1 set a linear one's direction).
- **At most 400 nodes**, groups at most 6 deep.
- **It comes in by parts:** its state `draw` (0 to 1) brings its top-level parts in one after another. Lines (`fill: none` with a `stroke`) draw themselves, the rest fades in. Order the top-level parts in the order they should appear, and set `draw: 0` where it is first seen, `draw: 1` in the next picture, to build it up while it is spoken. Without `draw` it is whole.
- **Words in a drawing** are part of the picture: keep them few and large (fontSize at least 1/10 of the drawing's height when the drawing fills the frame).
- To move, grow or bring in one part of a picture on its own, make that part a separate element (its own drawing, shape or icon) so it has its own box in every snapshot.

#### Looks

Any element may have a `look`:

```json
{ "id": "total", "content": { … }, "tone": "accent", "look": { "surface": "glow", "weight": "bold", "lineWidth": 6 } }
```

| Field | Values |
|---|---|
| `surface` | For card-like elements (a number, a chip, a card): `raised` (default: paper with depth), `flat`, `glow` (a soft halo in its tone, for the one thing that matters), `outline` (a border in its tone), `none` (no paper: a number stands freely on the stage) |
| `weight` | For a text: `regular` or `bold` |
| `lineWidth` | For an arrow or path: 4 to 30. Its colour is its `tone` |

### Snapshots

A snapshot is one picture:

```json
{ "id": "p1", "title": "Nine days", "kind": "key", "camera": { … }, "states": { "<element id>": { "x": …, "y": …, "width": …, "height": …, "opacity": 1 } } }
```

- **A key snapshot** is a picture the viewer stops on, with its beat.
- **An interim snapshot** (`"kind": "interim"`) has no beat. A move passes through it (see `via` below), for example to bring things in one after another or to curve a camera move.
- An element not listed in a snapshot is invisible there. Use `opacity: 0` at its future place to let it appear where it will stand.

**State fields beyond the box:**
- `draw`: 0 to 1, how much of an arrow or path is drawn.
- `value`: the number of a `stat`.
- `counting: true`: on the snapshot where a `stat` first shows, it counts up from 0 while the line is spoken.
- `typing: true`: the same for a text, letter by letter.

### Moves

A transition goes from one snapshot to the next in story order:

```json
{ "id": "t1", "fromSnapshotId": "p1", "toSnapshotId": "p2", "durationSeconds": 1.2, "ease": "settle", "path": "straight", "via": [], "timing": { "<element id>": { "start": 0, "end": 0.5 } } }
```

| Field | Meaning |
|---|---|
| `ease` | `settle` (default), `arrive`, `depart` or `linear` |
| `path` | `straight` or `arc` |
| `via` | Interim snapshots crossed on the way, in order: `[{ "snapshotId": "…", "durationSeconds": 0.8 }]` |
| `timing` | Per element, the part of the move in which it moves (0 to 1). Use it to stagger things |

Every key snapshot after the first needs a transition into it. Keep moves between 0.6 and 2.5 seconds.

### Your own icons

`"icons": { "shelf": { "viewBox": "0 0 24 24", "paths": ["M3 6h18", "M3 12h18"], "strokeWidth": 2 } }` defines `custom:shelf`. Paths are stroked, never filled, in the element's colour. Keep them simple.

### What makes it good

These rules come from a designer's notes on earlier stories. Each one was broken often.

**The picture carries the words**
- **Show what the words say, not the words.** Don't put a title on the screen that repeats what is spoken, or a label that repeats the title. A viewer listens and looks; give the eyes a picture.
- **Words on screen.** As many as the picture needs; there is no count. Words meant to be read while the voice speaks should be few, come in one by one with their line, or stay long enough to be read. Words that only show what something looks like (a page of a report, a full board) may be many.
- **One by one when the words go one by one.** If the line names three things in turn, bring them in in turn (interim snapshots, `timing`, or `draw` of a drawing), not all at once.
- **Show the meaning.** "Six ideas, and only one made a difference" is six equal boxes, then one lit; not a card with the number 6. "Slow" should look slow, a "process" should look like a path that is walked.

**Size and space**
- **One thing leads each picture,** clearly larger than the rest.
- **Large enough to read on a laptop:** as seen through the camera, a heading's box is at least 140 high, a label's at least 90 (letters are half of the box), an icon at least 120 across, a number's card at least 220 high. Labels under icons are the most common fault: make them big and bold.
- **The frame is used.** No empty band at the bottom or top, no lone small thing in a big frame, unless the emptiness is the point. Leave a margin of about 80 around the edges.
- **Align.** The left edge of a title lines up with the content below it. Things in a row share their centre line; arrows run on that line between them.

**From picture to picture**
- **Pictures grow out of each other.** What stays moves to its new place instead of disappearing; a number changes its `value` instead of being replaced.
- **What stays keeps its shape.** A card doesn't change from tall to wide between two pictures unless that change means something. An item that stays in a process keeps its column.
- **Things go straight to their new place,** not through the middle of the frame.
- **The camera moves for a reason:** into what is being said, and back out to show the whole.

**Colour and look**
- **Few colours, each with a meaning.** Red and orange read as a problem, green as a success, grey as "not the point". Never colour a disappointing result green. Text must stand out clearly from what it lies on.
- **No icon in a title above a picture made of icons.**
- **Paper has a look.** `glow` for the one thing that matters, `none` for a number that stands on its own.
- **Nothing overlaps** unless it is meant to lie on top. Nothing important is cut off by the camera.

### Checks

Your answer is checked; if it fails, you get the faults back and answer again with the whole corrected JSON. The checks:

- it is valid;
- every segment is used once, in order;
- no two seen elements overlap in a key snapshot;
- nothing seen is cut off by the camera;
- moves don't make seen elements cross each other badly;
- no long silence;
- text, icons and numbers are large enough as seen, the frame is not mostly empty, a card keeps its shape between neighbouring pictures, and not too many words appear at once.

Drawings, shapes and other backdrops may lie behind other elements.
