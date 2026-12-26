The room beside the speaker is about 1200 × 770 under a title: three panels side by side (340 × 570), four slim ones (280 × 540), or two or three flat ones (700 × 230) one under another. A `flow` or `timeline` across has three or four items, a `tree` at most three below `main`, a `cycle` at most four in all, a `hub` at most five in all. Here the speaker is in the bottom left corner; for the right one, mirror the rows and the columns (`"main lead"`, `"main ."`, `["1fr", "30%"]`). With nothing above the speaker, write `". main"` for `"lead main"` and leave out `lead`. A logo stands beside a title of at most 25 letters: `"header": { "arrange": "row", "ids": ["title", "logo"] }`. The example:

```json
{ "templates": { "step": { "tone": "{{tone}}", "content": { "kind": "panel", "type": "card", "width": 340, "height": 570, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 75, "y": 60, "width": 190, "height": 190 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "center", "lines": 2, "lineHeight": "tight" }, "box": { "x": 12, "y": 310, "width": 316, "height": 190 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "From order to door", "style": "title", "align": "left" } },
    { "id": "days", "tone": "accent", "look": { "surface": "none" }, "content": { "kind": "figure", "value": 2, "suffix": " days", "label": "in all" } },
    { "id": "check", "use": "step", "with": { "name": "Credit check", "icon": "lucide:hourglass", "tone": "warning" } },
    { "id": "pack", "use": "step", "with": { "name": "Pick and pack", "icon": "lucide:package-check", "tone": "primary" } },
    { "id": "ship", "use": "step", "with": { "name": "On the road", "icon": "lucide:truck", "tone": "primary" } } ],
  "snapshots": [
    { "id": "p2", "title": "Two days", "areas": { "template": ["header header", "lead main", ". main"], "columns": ["30%", "1fr"], "rows": ["auto", "27%", "1fr"] },
      "contents": { "header": { "ids": ["title"] }, "lead": { "ids": ["days"] }, "main": { "diagram": "flow", "ids": ["check", "pack", "ship"], "size": "large" } } } ] }
```
