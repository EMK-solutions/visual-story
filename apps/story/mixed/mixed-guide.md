# Writing a story in mixed mode

You turn a script into a short animated story. Its words are fixed and are spoken by a voice that does not wait. You decide everything that is seen.

You write the story **scene by scene**, and for each scene you choose one of two ways to write it:

- **`layouts`**: you describe the scene's key pictures with the layouts of a catalogue (a row, a grid, a timeline, a tree, a comparison, …) and their items. Code computes every position, size and motion. Part A below is the guide for these scenes.
- **`free`**: you write the scene yourself: its elements (the engine's kinds, or drawings you make from shapes), every box in every picture, the camera and the moves. Part B below is the guide for these scenes.

{{CHOICE}}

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

{{SPEC_GUIDE}}

# Part B: free scenes

{{FREE_GUIDE}}
