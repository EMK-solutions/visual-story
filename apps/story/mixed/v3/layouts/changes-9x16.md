Here a figure leads above a speaker (`p1`); in the whole tall picture after it (`p2`) it steps up for three steps under it:

```json
{ "templates": { "step": { "tone": "primary", "content": { "kind": "panel", "type": "card", "width": 700, "height": 230, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 40, "y": 45, "width": 140, "height": 140 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "left", "lines": 2, "lineHeight": "tight" }, "box": { "x": 212, "y": 30, "width": 460, "height": 170 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "Time to an answer", "style": "title", "align": "left" } },
    { "id": "hours", "tone": "primary", "look": { "surface": "none" }, "content": { "kind": "figure", "value": 4, "suffix": " h", "label": "to a first answer" } },
    { "id": "sort", "use": "step", "with": { "name": "Sorted by topic", "icon": "lucide:layers" } },
    { "id": "team", "use": "step", "with": { "name": "Right team", "icon": "lucide:users" } },
    { "id": "draft", "use": "step", "with": { "name": "Ready draft", "icon": "lucide:file-text" } } ],
  "snapshots": [
    { "id": "p1", "title": "Four hours", "areas": { "template": "header-main" },
      "contents": { "header": { "ids": ["title"] }, "main": { "ids": ["hours"] } } },
    { "id": "p2", "title": "How it runs now", "areas": { "template": ["header", "total", "main"], "rows": ["auto", "25%", "1fr"] },
      "contents": { "total": { "ids": ["hours"] }, "main": { "diagram": "flow", "direction": "down", "ids": ["sort", "team", "draft"], "size": "large" } }, "texts": { "title": "How it runs now" } } ] }
```
