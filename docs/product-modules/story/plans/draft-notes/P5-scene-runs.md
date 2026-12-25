# P5 (optional): make single scenes of a draft again

Not needed for notes and updates. It is planned in detail only if the product owner asks for it after P3.

## What it takes

A scene run (ADR-014) takes chosen scenes out of the base answer, keeps the others and merges the model's new ones. For a draft it also has to:

- keep the moves inside kept scenes and drop those into or out of removed ones;
- ask the model for the moves inside the new scenes and at both joints;
- let the move into the first kept frame after a new scene change, as `settleJoints` does for hints today;
- number the segments of kept reveal steps anew.

Builds on the merge and comparison of P2. Files: `key-frames/scene-run*.ts`, `lib/server/storyboard-scenes-run.ts`.
