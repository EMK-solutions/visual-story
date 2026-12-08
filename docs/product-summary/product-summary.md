# 1. Business context

Startup to create SaaS platform that makes it simple for users to
## 1.1. create engaging and visually compelling slides with animation and voice-over (text to voice)
    - each "key message" is represented by one or several visual slides where each slide has few animated elements (visual focus, no overload)
    - AI automated synchronization between voice-over and the animation of elements within the slide or-and transition between slides
    - Each element on the slid has text notes for off-line review
    - one slide may include animation sub-slides to visually show multiple parts of the message with intial, interim and end states of the visual

## 1.2. Link visual elements within slide to data sources
    - Example 1: link group of boxes with text to Jira or Asana ticket, so the text or formatting changes automatically based on ticket field values
    - Example 2: Define legend of item statuses (icon, color) once, so each element within the slide can easily be switched to one of statuses in the legend

## 1.3. Add dynamic context for visual elements on a slide
    - Example 1: slide notes with sub-sections, each section linked to given element on the slide
    - Example 2: additional details of given slide element are shown on click or on hover


# 2. Product Purpose & Vision

> **Key change (2026-12):** VisualStory is an **animation engine where elements are not bound to slides**. The slide-based deck from the 2026-02 vision is parked. See [Change 002](./key-product-changes.md#change-002--animation-engine-not-slides). The 2026-02 widget ideas (click-to-expand, status legends, data links) remain needs, but are now later work on top of the engine.

    Tell a business story as one continuous animation instead of a stack of pages.
    The elements of the story (icons, shapes, labels, links) live for the whole storyline: they move, regroup, grow and connect from one picture to the next, and the camera travels over a canvas larger than the screen to zoom into detail and back out to context.
    Some pictures are "key snapshots": what the audience would see as slides. They structure the storyline, anchor the animation between them, and power a step-through mode for live presenting.
    The whole presentation is a configurable document (JSON) that an AI agent can generate from a script and the user can refine.

# 3. User needs (problem statement)
## 3.1. Manual animation is too complex and time consuming

    Users want professional, story-driven animated slides but:
    - don't know animation principles,
    - don't want to manually configure transitions,
    - struggle to synchronize visuals with narration
    - want to rely on proven animation templates (within and between slides)

## 3.2. Auto-play or recorded animations syncronized with voice in multi-language

    Users need slides that can be reviewed manually slide-by-slide or can be presented in auto-play mode with voice over that is synchronized with animation, including multi-languge scenario.
    - no such tools on the market today
    - too complex to do manually, - must be automated
    - ideally should support two modes: auto-play, and play for selected slide / sub-slide

## 3.3. Automatically proposed visual assets 

    Visually compelling slides often include icons, images, short videos per element or slide backgound.
    Users need the tool to automatically generate / propose such assets based on slide context.
    Users also need the assets to match selected brand guidelins (e.g. color theme)

## 3.4. Content and/or formatting of slide elements linked to data source

    Users want the slide content to reflect the latest status of project, task or similar.
    For example, the slide represents functional structure of elements and colors should indicate current status per element (to do, in-progress, done, issue, at risk, etc.)

## 3.5. Interactive slides with smart widgets for business presentations

> **Added 2026-02** — reflects ICP shift to business users.

    Business users need interactive slides that go beyond static content:
    - Click-to-expand cards: click a compact card (icon+title or stat+trend) to reveal an animated expanded view with rich detail content (task lists, nested cards, formatted text)
    - Reusable widget templates: define status legends, progress indicators, and task lists once, reuse across slides with consistent formatting
    - Inter-linked widgets: a status legend widget defines available icons/colors; task list widgets reference it so status icons stay consistent
    - Auto-present and manual modes: some expanded views are shown during auto-presentation, others are available only on click (e.g., for Q&A during live presentations or offline review)
    - Speaker notes per widget: each expandable card has its own speech text (for TTS) and separate contextual notes

# 4. Target market and Ideal Customer Profile (ICP)

> **Key change (2026-02):** Primary ICP shifted from individual content creators to business users (SMB/corporate). See [key-product-changes.md](./key-product-changes.md) for full rationale.

## 4.1. Primary Target: Business Users (SMB and Mid-Market)

**Who they are:**
- Project managers, team leads, business analysts, and department heads at SMBs and mid-market companies (50-500 employees)
- Professionals who create recurring presentations: weekly status updates, quarterly roadmaps, project proposals, onboarding decks, sales enablement materials
- Teams that need interactive slides — not just static decks — to communicate complex project information effectively

**Demographics:**
- Age: 28-50
- Location: Global (English-speaking markets primary, EU secondary)
- Technical proficiency: Comfortable with SaaS tools (Notion, Jira, Slack), not professional designers

**Pain Points:**
- Spend 3-8+ hours per week creating and updating status presentations manually
- PowerPoint/Google Slides animations are tedious to configure and look outdated
- No existing tool supports interactive drill-down (click a KPI to see task details) within slides
- Status indicators, color legends, and formatting must be manually kept consistent across slides
- Cannot link slide content to project management data without manual copy-paste

**Budget & Willingness to Pay:**
- $29-49/month per user for tools that save significant weekly time
- Team budgets available ($99-199/month for 5-10 seats)
- Evaluate ROI based on hours saved per week, not entertainment value

**Primary Channels:**
- LinkedIn (professional audience, thought leadership)
- Direct search (Google: "interactive presentation tool", "animated business slides")
- Product Hunt / SaaS directories
- Word of mouth within professional communities (Slack groups, industry forums)

## 4.2. Secondary Target: Individual Content Creators

> **Previously primary (pre-2026-02).** Deprioritized but still a valuable segment.

**Who they are:**
- Solo content creators and small teams (1-3 people) building audiences on YouTube, online courses, social media
- Tech-savvy professionals who understand content creation but lack design/animation skills
- Educators, coaches, consultants, and thought leaders who need to communicate complex ideas visually

**Demographics:**
- Age: 25-45
- Location: Global (English-speaking markets primary)
- Technical proficiency: Comfortable with SaaS tools, not professional designers

**Pain Points:**
- Spend 5-10+ hours creating one animated video manually
- Outsourcing to motion designers costs $200-500+ per video
- Existing tools require steep learning curve (After Effects) or produce generic results (Canva)
- Struggle to synchronize voiceover with visual animations

**Budget & Willingness to Pay:**
- $20-50/month for tools that save significant time
- High price sensitivity but willing to pay for clear ROI (time saved)

**Primary Channels:**
- YouTube (explainer videos, tutorials)
- Online course platforms (Udemy, Teachable, Skillshare)
- LinkedIn (thought leadership content)
- Twitter/X (short-form educational content)

## 4.3. Tertiary Personas (Phase 2+)

- **Enterprise teams**: Need data-connected visuals for status updates, roadmaps (requires Jira/Asana integration, SSO, admin controls)
- **Marketing teams at startups**: Need quick turnaround on product demos, pitch decks with brand consistency

## 4.4. Business Model

**Freemium model:**
- **Free tier**: 3 presentations, limited widget library, watermark on exports, basic templates
- **Pro tier** ($29-49/month): Unlimited presentations, all widgets, no watermark, premium templates, priority rendering
- **Team tier** ($99-199/month, 5-10 seats): Collaboration features, shared widget templates, brand kit, team analytics
- **Enterprise tier** (custom pricing): SSO, data integrations (Jira, Asana), admin controls, SLA, dedicated support

# 5. Competitive analysis

See detailed analysis in [competitive-analysis.md](./competitive-analysis.md) 

# 6. MVP - Minimum Viable Product

See detailed MVP specification in [MVP-Minimum-Viable-Product.md](./MVP-Minimum-Viable-Product.md)

# 7. Solution summary - user experience, key product modules and features

## 7.1. User experience

    1. The user provides the story: a script or notes with the intent and the key messages (later: a voice recording or video). VisualStory helps improve it (hook, structure, call to action, closing).
    2. The story is split into scenes (parts of the storyline) and beats (one sentence each). An agent proposes key snapshots, the pictures the audience should see as "slides", and the animation between them, from a library of motion patterns (grow a row, reshape into a cycle, zoom into a part, travel to the next region). Output: a validated project document.
    3. The user adjusts a scene or a snapshot with a prompt or by hand. The agent regenerates that part, ideally with alternatives and a way to roll back. Icons, shapes and text only at this stage.
    4. Timing comes from estimated speech now; later from the user's recording (voice segments extracted) or from text-to-speech with a chosen voice and speed.
    5. Present in the web player: auto-play, or step mode between key snapshots. Video export comes later.

# 8. UX Requirements: Scenes & Animation

> The deck-era UX requirements below are parked. For the story engine's vocabulary, see [Change 002](./key-product-changes.md#change-002--animation-engine-not-slides) and [the story module](../product-modules/story/README.md).


See detailed UX requirements for the Scenes + Widget State Layers architecture in [ux-requirements-scenes.md](./ux-requirements-scenes.md)

# 9. Technology architecture

See detailed technical architecture in [../technical-architecture/overview.md](../technical-architecture/overview.md)
