### Beside a speaker

The picture is a little wider than it is high; the speaker stands next to it, never in it.

- **One to three things under the title, four at most.** One large drawing is a good picture here, and so is one large figure with a short value (`19 days`); a longer one (`250 orders`) needs a fact or two under it. So are a leading thing over two facts, and three steps.
- **At most three side by side.** Each is then 300 to 370 wide: draw the panel upright (340 × 570), a large icon (200) over a name on two lines. What needs more words goes one under another.
- **The leading thing stands over the rest**, as in the example. `header-main` and `compare` suit too. Asides, `holy-grail` and four columns do not: their columns are too narrow to read.
- **Diagrams:** a `flow` or `timeline` across has at most three items. For four, draw flat panels (900 × 150, the icon 110) and write `"direction": "down"`. A `tree` has at most three items below `main`, a `cycle` at most four in all, a `hub` at most five in all (four around `main`). For these three, and for the two sides of `compare`, draw panels about as wide as high (320 × 360) with an icon of 160: flat ones may come out too small.
- **A title has room for about 28 letters** at full size; a longer one is drawn smaller.

```json
{ "templates": { "cause": { "tone": "{{tone}}", "content": { "kind": "panel", "type": "card", "width": 480, "height": 300, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 170, "y": 30, "width": 140, "height": 140 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "center" }, "box": { "x": 20, "y": 190, "width": 440, "height": 86 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "Where orders wait", "style": "title", "align": "left" } },
    { "id": "wait", "tone": "accent", "look": { "surface": "none" }, "content": { "kind": "figure", "value": 2, "suffix": " days", "label": "for a credit check" } },
    { "id": "papers", "use": "cause", "with": { "name": "Papers missing", "icon": "lucide:file-question-mark", "tone": "warning" } },
    { "id": "person", "use": "cause", "with": { "name": "One person", "icon": "lucide:user", "tone": "neutral" } } ],
  "snapshots": [
    { "id": "p2", "title": "Two days", "areas": { "template": ["header", "main", "causes"], "rows": ["auto", "3fr", "2fr"] },
      "contents": { "header": { "ids": ["title"] }, "main": { "ids": ["wait"] }, "causes": { "arrange": "row", "ids": ["papers", "person"] } } } ] }
```
