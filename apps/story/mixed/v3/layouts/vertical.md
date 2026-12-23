### A whole tall picture

The picture is narrow and very high, seen on a phone, and read from top to bottom.

- **Build it downwards:** the title, the leading thing, then what belongs to it, each across the whole width. Three to five things under the title.
- **At most two side by side**, and never as the only thing under the title: a `row` in a `main` this high stretches its cards into tall strips. Give a row an area of its own (`"rows": ["auto", "30%", "1fr"]`) and put something under it.
- **Use the whole height.** One thing alone is a large drawing or figure with its two or three facts under it.
- `header-main` with a column, and grids of one column, suit. `columns`, `header-columns`, `compare` and asides do not, with two exceptions: columns that hold tall drawings, such as two bars, and a `compare` whose two sides are panels of 320 × 360.
- **Diagrams go down:** a `flow` or `timeline` with `"direction": "down"`, on flat panels (700 × 230, the icon 140): four or five items, or three with a picture above them. A `tree` has at most three items below `main`, a `cycle` at most five. For both, and for the two sides of a `compare`, draw panels about as wide as high (320 × 360) with an icon of 160, not flat ones. Leave out `in-out`.
- **Larger words than on a wide screen:** a name of two or three words on two lines, in a box 170 to 220 high as seen. A title has room for about 26 letters.

```json
{ "templates": { "stop": { "tone": "{{tone}}", "content": { "kind": "panel", "type": "card", "width": 700, "height": 230, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 40, "y": 45, "width": 140, "height": 140 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "left", "lines": 2, "lineHeight": "tight" }, "box": { "x": 212, "y": 30, "width": 460, "height": 170 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "From order to cash", "style": "title", "align": "left" } },
    { "id": "parcel", "tone": "accent", "content": { "kind": "icon", "icon": "lucide:package", "shape": "circle" } },
    { "id": "check", "use": "stop", "with": { "name": "Credit check", "icon": "lucide:hourglass", "tone": "warning" } },
    { "id": "pack", "use": "stop", "with": { "name": "Pick and pack", "icon": "lucide:package-check", "tone": "primary" } },
    { "id": "pay", "use": "stop", "with": { "name": "Customer pays", "icon": "lucide:banknote", "tone": "positive" } } ],
  "snapshots": [
    { "id": "p2", "title": "Three stops", "areas": { "template": ["header", "picture", "main"], "rows": ["auto", "28%", "1fr"] },
      "contents": { "header": { "ids": ["title"] }, "picture": { "ids": ["parcel"] }, "main": { "diagram": "flow", "direction": "down", "ids": ["check", "pack", "pay"], "size": "large" } } } ] }
```
