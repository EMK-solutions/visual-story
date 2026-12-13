# Common acceptance criteria

Apply to every use case that has a demo and are not repeated in the category files. They belong to no case: IDs are `AC-COMMON-<n>`. An *auto* criterion needs a test named by its ID once any case in a strict category is `Supported`; `src/__tests__/acceptance/common.test.ts` in `story-core` runs them over every case that has an acceptance section.

| ID | Criterion | Check |
|---|---|---|
| AC-COMMON-1 | The demo compiles and plays to the end | auto |
| AC-COMMON-2 | Nothing overlaps or is cut off in any still (`crowdedSnapshots`) | auto |
| AC-COMMON-3 | No element crosses another during a move (`motionIssues`) | auto |
| AC-COMMON-4 | No silence over 2.5 s (`silences`) | auto |
| AC-COMMON-5 | By the end of each key snapshot, all text is fully typed and every number has reached its value (no element in `stateAt` has `letters` or `counted` below 1) | auto |
| AC-COMMON-6 | The same time always gives the same picture | auto |
