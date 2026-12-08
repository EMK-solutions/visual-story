# Key Product Changes Log

This document tracks significant strategic and product-level changes to VisualFlow's direction, including rationale, impact assessment, and risk analysis.

---

## Change 001 — ICP Shift: Content Creators → Business Users (SMB / Corporate)

**Date:** 2026-02-13
**Status:** Approved
**Severity:** Major — affects target market, MVP scope, pricing, and competitive positioning

---

### 1. What Changed

The **primary Ideal Customer Profile (ICP)** has shifted from:

- **Previous primary**: Individual content creators (YouTubers, course creators, coaches)
- **New primary**: Business users at SMBs and mid-market companies who create presentations for internal and external audiences (status updates, roadmaps, proposals, onboarding decks, sales enablement)

Individual content creators move to a **secondary** persona. Enterprise teams with data-linked slides remain **Phase 2+**.

---

### 2. Why It Changed

#### 2.1. Technical complexity of the original vision

Building animations with many frequently moving and resizing parts per slide (the original "motion designer embedded in the product" vision) proved too complex for an MVP timeline:

- Coordinating free-form multi-element keyframe animations requires a full timeline editor — equivalent to building a simplified After Effects
- Auto-generating such animations from a script with AI is an open research problem with unpredictable quality
- The effort-to-value ratio is poor: users get impressive demos but unreliable day-to-day output

#### 2.2. Larger addressable market in animated business slides

The "animated business slides with smart widgets" space is genuinely underserved:

- **Gamma** (70M+ users, $10/month) proves massive demand for AI-generated presentations but has **no animation engine and no interactivity**
- **Beautiful.ai** auto-layouts slides but has **no AI generation, no voice-over, and no in-slide interactivity**
- **PowerPoint / Google Slides** offer basic transitions and click animations but **no smart widgets, no auto-animation, and painful manual configuration**
- No existing tool offers **click-to-expand cards, data-linked status indicators, or reusable interactive widget templates** within slides

#### 2.3. Higher willingness to pay

- Business users operate with team/department budgets, not personal funds
- SMB buyers evaluate tools on productivity ROI (hours saved per week), not entertainment value
- Team seats and annual contracts provide more predictable revenue than individual creator subscriptions
- Enterprise expansion (Phase 2+) opens $99-499/month price points

#### 2.4. Better product-market fit for smart widgets

The two key differentiators — (1) automated in-slide animations and (2) smart interactive widgets — align naturally with business presentation needs:

- **Card-expand animations**: Click a KPI card to drill into task lists, project details, team metrics
- **Reusable widget templates**: Status legends, progress indicators, task lists with consistent formatting across slides
- **Inter-linked widgets**: A status legend widget defines icon meanings; task list widgets reference it
- **Data-linked widgets (Phase 2+)**: Task lists connected to Jira, status dashboards connected to project management tools

These features solve real daily problems for project managers, team leads, and business analysts who present status updates weekly.

---

### 3. Impact on MVP Scope

| Area | Previous MVP | New MVP |
|------|-------------|---------|
| **Core interaction** | Script → AI generates animated slides → voice-over sync | Smart slide templates with card-expand animations and interactive widgets |
| **Animation focus** | Free-form multi-element entrance/exit animations | Structured card-based animations (expand, list-build, carousel, sidebar) |
| **Voice-over sync** | Core MVP feature (TTS + auto-sync) | Moved to Phase 2 premium feature |
| **Smart widgets** | Not in MVP | Core MVP feature (card-expand, task lists, status legends, linked widgets) |
| **Data source linking** | Phase 2+ | Remains Phase 2+ (but now on a clearer path via widget architecture) |
| **Target content type** | YouTube explainers, course videos, social media | Business presentations, status updates, roadmaps, proposals |
| **Export priority** | Video (MP4) primary | Web player (interactive) primary, video secondary |

---

### 4. Impact on Competitive Positioning

| Aspect | Previous Positioning | New Positioning |
|--------|---------------------|-----------------|
| **Primary competitors** | Synthesia, HeyGen, Pictory (AI video) | Gamma, Beautiful.ai, PowerPoint (AI slides) |
| **Differentiation** | "AI animation + voice sync" (no competitor does both) | "Smart interactive slides with automated animations" (no competitor does this) |
| **Price anchor** | $29-49/month vs. Synthesia $89/month | $29-49/month vs. Gamma $10/month (3-5x premium justified by interactivity + animation) |
| **Value proposition** | "Turn scripts into animated videos in minutes" | "Create interactive animated presentations with smart widgets that go beyond static slides" |

---

### 5. Impact on Pricing

| Tier | Previous | New | Rationale |
|------|----------|-----|-----------|
| **Free** | 2 videos/month, watermark | 3 presentations, limited widgets, watermark on export | Higher free limit to compete with Gamma's generous free tier |
| **Pro** | $29-49/month | $29-49/month | Individual business user; all widgets, unlimited presentations, no watermark |
| **Team** | $99/month | $99-199/month (5-10 seats) | Team collaboration, shared widget templates, brand kit |
| **Enterprise** | Not planned | Custom pricing | SSO, data integrations (Jira, Asana), admin controls, SLA |

---

### 6. Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| **Competing with entrenched slide tools (PowerPoint, Google Slides, Gamma)** | High | High | Differentiate on interactivity + animation — features none of them have. Avoid competing on basic slide creation. |
| **Business users expect integrations (SSO, Jira, Teams) that add scope** | Medium | Medium | MVP ships without integrations; position smart widgets as standalone value. Add integrations in Phase 2 based on demand. |
| **Gamma's $10/month creates pricing pressure** | Medium | Medium | Justify 3-5x premium with interactive widgets, animation, and rich content — Gamma has none of these. |
| **Losing content creator market** | Low | Low | Content creators remain a secondary persona; the product still supports video export and voice-over (Phase 2). |
| **Voice-over delay reduces differentiation** | Medium | Medium | Voice-over moves to Phase 2 but remains on the roadmap; in-slide interactivity is a stronger differentiator for business users. |
| **Smart widgets increase engineering complexity** | Medium | High | Start with one pattern (card-expand) and expand; use existing component library (IconTitleCard, StatCard, ItemsList, StatusLegend). |

---

### 7. Decision Rationale Summary

The shift from content creators to business users is driven by three factors:

1. **Feasibility**: Structured card-based animations are architecturally simpler than free-form multi-element animations, making MVP delivery more realistic
2. **Market size**: The business presentation market is larger ($5B+) and more willing to pay than the individual creator segment
3. **Product-market fit**: Smart interactive widgets (the product's strongest differentiator) solve real, frequent problems for business users who present status updates, roadmaps, and project overviews weekly

The risk of competing with entrenched players (Gamma, PowerPoint) is mitigated by offering capabilities none of them have: in-slide interactivity, automated card-expand animations, reusable widget templates, and (Phase 2) data-linked widgets.

---

## Change 002 — Animation engine, not slides

**Date:** 2026-12-08
**Status:** Approved
**Severity:** Major. It changes what the product is, its core model, and the MVP output.

### 1. What changed

The product is an **animation engine whose elements are not bound to slides**. The slide-based deck (slides, item trees, widget state layers, [ADR-001](../technical-architecture/adr-001-scenes-widget-state-layers.md)) was the first prototype, and it is **not** the solution being built. It is **parked**: kept runnable, given no new work, and likely to be deleted later. Its docs carry a `Parked` banner and status.

The story engine ([ADR-002](../technical-architecture/adr-002-story-engine.md)) is the product line.

### 2. The structure of a presentation

| User's word | Model | What it is |
|-------------|-------|------------|
| Presentation | `Project` | One full story from the user's point of view. Later, one video. |
| Storyline | `Story` | The whole narrative: its elements, snapshots, scenes and moves. |
| Story part | `Scene` | One part of the storyline, with a title. An ordered list of beats. |
| Beat | `Beat` | One use of a snapshot inside one scene, with the sentence spoken there. A beat belongs to exactly one scene. |
| Picture | `Snapshot` | One still: a box per element, optional camera. It belongs to no scene. Several beats, in one scene or several, can use it. |
| Slide | **Key snapshot** (`Snapshot.kind: 'key'`, the default) | A still the author would show the audience as a static slide. The storyline strip shows it as a dot, and step mode stops on it. |
| In-between step | **Interim snapshot** (`kind: 'interim'`) | Helps the author see and shape the animation between two key snapshots. It plays in auto-play and is never a stop. |

Elements live across the whole story. Moving between key snapshots is animation, not a page change. Two kinds of reuse are why a snapshot and a beat are separate:
- **Join:** a scene starts on the picture the previous scene ended on, and the picture is held once.
- **Return:** a later beat goes back to an earlier picture, for example the overview after a drill-down, with a new sentence.

### 3. Output

The **web player comes first**. It has two modes: auto-play, and a limited PowerPoint-like **step mode** that plays the move into the next key snapshot and holds there. **Video export is not in the MVP.** The Hyperframes path stays where it is and is not extended.

### 4. Voice and timing

For now there is no audio. Each speech segment's duration is **estimated from its text** (150 words a minute, at least 1.5 s), unless the author sets one. Voice comes later in two forms:
1. **The user brings a recording or a video.** The engine extracts voice segments (for example with Whisper) and proposes the animation around them.
2. **The user writes the story as text** (with AI help if they want). A voice and a speed are chosen, with defaults, and the segment timings come from the synthesized audio.

Both forms replace the estimated `durationSeconds` and leave the schema unchanged.

### 5. Visual vocabulary

Elements are shapes, icons, text, connectors and paths, coloured by **tone roles** (`primary`, `accent`, `neutral`, `surface`, `ink`, `positive`, `warning`, `negative`) that a project theme maps to colours. Icons are references (`"<set>:<name>"`). The first set is Lucide. A story can also draw its own SVG icon (`custom:<id>` in `Project.assets.icons`) when no preset fits its meaning. More icon sets can be registered later. See [vocabulary and theme](../product-modules/story/vocabulary-and-theme.md).

### 6. Impact

| Area | Before | Now |
|------|--------|-----|
| Core model | Slides with item trees and widget layers | One story of scenes, beats and snapshots on a canvas larger than the frame |
| "Slide" | A page | A key snapshot: a still the camera rests on |
| MVP output | Interactive deck player, then video | Story web player (auto-play and step mode). No video in the MVP |
| Voice | Phase 2 | Estimated timing now; recording-driven or text-to-speech timing later |
| Phase | — | Early experimentation: prove the visuals before authoring UI and AI generation |

### 7. Risks

| Risk | Mitigation |
|------|------------|
| Free camera motion causes motion sickness (the main lesson from Prezi) | Design rules in [competitive analysis §8](./competitive-analysis.md#8-canvas-and-continuity-tools): no rotation, short settle moves, at most one zoom level per beat, return to an overview |
| Audiences expect slides they can step through and print | Key snapshots are slides: step mode now, a static export later |
| Hand-writing boxes is slow, and AI output may be invalid | A validated JSON contract (`validateProject`). Recipes such as `compileSequence` for common shapes |
