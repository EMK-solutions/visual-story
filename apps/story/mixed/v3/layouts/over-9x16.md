The room above the speaker is about 920 × 930 under a title, as wide as it is high: two to four flat panels (700 × 230) one under another, two tall things side by side, or one large drawing. Beside the speaker is a cell 440 wide and 640 high for one thing: a short figure, a drawing, an icon, or a logo (`{ "arrange": "center", "ids": ["logo"], "size": 0.4 }`). With nothing for it, leave the whole row empty: write `". ."` for `"total ."` and leave out `total`. Here the speaker is in the bottom right corner; for the left one write `". total"`:

```json
{ "templates": { "stop": { "tone": "{{tone}}", "content": { "kind": "panel", "type": "card", "width": 700, "height": 230, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 40, "y": 45, "width": 140, "height": 140 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "left", "lines": 2, "lineHeight": "tight" }, "box": { "x": 212, "y": 30, "width": 460, "height": 170 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "From order to door", "style": "title", "align": "left" } },
    { "id": "days", "tone": "accent", "look": { "surface": "none" }, "content": { "kind": "figure", "value": 2, "suffix": " days", "label": "in all" } },
    { "id": "check", "use": "stop", "with": { "name": "Credit check", "icon": "lucide:hourglass", "tone": "warning" } },
    { "id": "pack", "use": "stop", "with": { "name": "Pick and pack", "icon": "lucide:package-check", "tone": "primary" } },
    { "id": "ship", "use": "stop", "with": { "name": "On the road", "icon": "lucide:truck", "tone": "primary" } } ],
  "snapshots": [
    { "id": "p2", "title": "Two days", "areas": { "template": ["header header", "main main", "total ."], "columns": ["1fr", "1fr"], "rows": ["auto", "1fr", "38%"] },
      "contents": { "header": { "ids": ["title"] }, "main": { "diagram": "flow", "direction": "down", "ids": ["check", "pack", "ship"], "size": "large" }, "total": { "ids": ["days"] } } } ] }
```
