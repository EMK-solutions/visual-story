### Above or below a speaker

The picture is small: about as wide as it is high, seen on a phone, with the speaker over or under it. Its `main` has about half the room of a wide picture.

- **One to three things under the title**, in at most two parts: a drawing or a short figure with a short list beside it, a large figure over one or two facts, or before and after.
- **A figure beside a list needs a column of 40%**, as in the example, a short value without a word (`4 h`, `12 %`) and a label of at most 18 letters: write `4` with the label "weeks to the offer". A longer one stands across the whole width, in one `column` with one or two flat panels under it.
- **At most two under one another beside a picture, three across the whole width.** Side by side at most three, each with a name of one short word.
- **Two rows of areas: the header and one more.** `header-main`, `compare` and the grid of the example suit. A footer, an aside or a third row takes height that the content needs.
- **Diagrams:** a `flow` or `timeline` has at most three items; write `"direction": "down"` and draw flat panels (700 × 230) with an icon of 140. Three of them may be shown at 80% of their size, so an icon under 121 comes out too small. A `tree` has at most three items below `main`, a `cycle` at most four. For both, and for the two sides of `compare`, draw panels about as wide as high (320 × 360) with an icon of 160: flat ones come out too small. Leave out `hub` and `in-out`.
- **A name of two or three words stands on two lines** in a box twice as high, so its letters stay large. A title has room for about 26 letters.

```json
{ "templates": { "stop": { "tone": "{{tone}}", "content": { "kind": "panel", "type": "card", "width": 700, "height": 230, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 40, "y": 45, "width": 140, "height": 140 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "left", "lines": 2, "lineHeight": "tight" }, "box": { "x": 212, "y": 30, "width": 460, "height": 170 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "Where orders wait", "style": "title", "align": "left" } },
    { "id": "parcel", "tone": "accent", "content": { "kind": "icon", "icon": "lucide:package", "shape": "circle" } },
    { "id": "check", "use": "stop", "with": { "name": "Credit check", "icon": "lucide:hourglass", "tone": "warning" } },
    { "id": "pack", "use": "stop", "with": { "name": "Pick and pack", "icon": "lucide:package-check", "tone": "primary" } } ],
  "snapshots": [
    { "id": "p2", "title": "Two stops", "areas": { "template": ["header header", "picture main"], "columns": ["40%", "1fr"] },
      "contents": { "header": { "ids": ["title"] }, "picture": { "ids": ["parcel"] }, "main": { "arrange": "column", "ids": ["check", "pack"] } } } ] }
```
