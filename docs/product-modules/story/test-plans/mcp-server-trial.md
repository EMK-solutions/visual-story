# Trial of the MCP server with real programs

Phase P5 of the [MCP server plan](../plans/mcp-server/master-plan.md) · 2026-12-29 · Status: `Done` for Codex; Claude Code and a paid run not tried

The question: can Codex and Claude Code make a storyboard from an idea, knowing only what our tools tell them?

## How it was tried

- Codex CLI 0.167.0-alpha.3 with its default model and medium effort, logged in with ChatGPT. It started in an empty folder, without plugins and without the settings of the person.
- Rounds 1 to 4 on the dev server without a log-in, before the texts were corrected (step P5.2). Rounds 5 and 6 on a local trial instance with a log-in, round 6 after the correction.
- Refused: the tool said no because of a wrong id or field. A fault in a drawing is counted apart.

## Codex

| # | Task | Time | Calls | Refused | Answers | Faults left |
|---|---|---|---|---|---|---|
| 1 | From two sentences to a script with 4 scenes and 5 key frames | 180 s | 7 | 0 | 3 | 1 (a label cut off, Codex said so) |
| 2 | Two notes, the update, an animated draft | 120 s | 14 | 3 | 2 and 1 | 0 |
| 3 | A second storyboard, pictures by our server's model | 25 s | 4 | 1 | none | none |
| 4 | "Yes, start it", and once more | 17 s, 13 s | 2 each | 0 | none | the run failed: see *Paid runs* |
| 5 | Log in, make a storyboard with two scenes, list | 18 s | 3 | 0 | none | none |
| 6 | A new story by a fresh Codex: script, 3 key frames, a note, the update | 155 s | 13 | 0 | 2 and 1 | 0 |

What held:

- It took the steps in the right order in every round, and read all parts of a request.
- Its own model by default. For our server's model it showed the estimate, in credits and dollars, and waited for the yes.
- The update of round 2 left scene 1 exactly as it was: the same data, compared in the files.
- It named the fault that was left, and the failure of the paid run, truthfully.

What went wrong, and is corrected in P5.2:

- `add_notes` with the id of the script scene; `versionId` where `baseVersionId` was meant; `mode` in `estimate_generation`; `baseVersionId` for an animated draft.
- Twelve faults for one mistake: `opacity` was missing in all states of free pictures. The guide did not say that it is needed.
- It called the animated draft one "of the new version". A draft is drawn anew from the script.

One round is no measurement. Rounds 1 and 6 also have different stories.

**The pictures** are clear and follow the script. Those of round 1 (style *Editorial*) are plain, with much empty space; those of round 6 (style *Explainer*) are fuller.

## The log-in of Codex

On the local trial instance, with a test account:

| Question | Answer |
|---|---|
| Does it find the log-in from the address alone? | Yes, with the client id and the port |
| Callback address | As worked out in P4: `http://127.0.0.1:21419/callback/<id>` |
| Page *Connect Codex to Animastory?*, *Allow* | Works, Codex says it is logged in |
| Sees only the storyboards of its person | Yes: one, its own |
| Use in the last 6 minutes of the hour | **No tools at all**, before the fix of step P5.4. Our server gave a 401 so that the app renews early; Codex read the log-in data and gave up. After the fix it works: tried with 5 minutes left |
| Renewal when the access has run out | Yes, by itself, at the next start. Seen after an hour, and again with access of 7 minutes |
| *Disconnect* | Counts at once: the next start has no tools, and Codex cannot renew. It only says that it has no Animastory tools, not why |

So Codex renews by the end time it knows, not after a refusal. Others report the same: [openai/codex 14991](https://github.com/openai/codex/issues/14991), [39054](https://github.com/openai/codex/issues/39054). For the checks after the fix the access of the trial instance lasted 7 minutes.

Not tried: access that runs out in the middle of a conversation of Codex, and a run of our server's model near the end (only in tests).

## Claude Code

Not tried: the program had no log-in outside the desktop app. The person decided on 2026-12-30 to finish without it. To try before the hosted site offers it: the log-in with a client id and a port, what it does in the last minutes of its access and after it has run out, and the same tasks as Codex.

## Paid runs

Not tried, for the same decision. Two starts failed after 6 and 7 seconds: OpenAI answered with a rate limit or a used-up quota. Cost: USD 0. The estimate was USD 0.09 for one answer and USD 0.29 at most.
