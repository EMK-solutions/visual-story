Here a figure leads beside a speaker (`p1`); in the whole picture after it (`p2`) it steps aside for three steps:

```json
{ "templates": { "step": { "tone": "primary", "content": { "kind": "panel", "type": "card", "width": 400, "height": 480, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 110, "y": 50, "width": 180, "height": 180 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "center", "lines": 2, "lineHeight": "tight" }, "box": { "x": 16, "y": 260, "width": 368, "height": 180 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "Time to an answer", "style": "title", "align": "left" } },
    { "id": "hours", "tone": "primary", "look": { "surface": "none" }, "content": { "kind": "figure", "value": 4, "suffix": " h", "label": "to a first answer" } },
    { "id": "sort", "use": "step", "with": { "name": "Sorted by topic", "icon": "lucide:layers" } },
    { "id": "team", "use": "step", "with": { "name": "Right team", "icon": "lucide:users" } },
    { "id": "draft", "use": "step", "with": { "name": "Ready draft", "icon": "lucide:file-text" } } ],
  "snapshots": [
    { "id": "p1", "title": "Four hours", "areas": { "template": "header-main" },
      "contents": { "header": { "ids": ["title"] }, "main": { "ids": ["hours"] } } },
    { "id": "p2", "title": "How it runs now", "areas": { "template": ["header header", "total main"], "columns": ["25%", "1fr"] },
      "contents": { "total": { "ids": ["hours"] }, "main": { "arrange": "row", "ids": ["sort", "team", "draft"] } }, "texts": { "title": "How it runs now" } } ] }
```
