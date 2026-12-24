# Technical Architecture Overview

## 1. Architecture Principles

1. **Simplicity First**: Use managed services where possible to minimize ops burden
2. **Serverless-Native**: Leverage edge/serverless for cost efficiency and scalability
3. **React Everywhere**: Next.js frontend + Remotion video = unified React mental model
4. **Type Safety**: TypeScript throughout for reliability and developer experience
5. **Cost-Conscious**: Optimize for startup budget (R2 over S3, Vercel free tier friendly)

---

## 2. Technology Stack

### 2.1. Core Stack Summary

| Layer | Technology | Version | Purpose |
|-------|------------|---------|---------|
| **Monorepo** | Turborepo | 2.x | Build orchestration, caching, task pipelines |
| **Package Manager** | pnpm | 10.x | Fast, strict, workspace-native package management |
| **Frontend** | Next.js | 16.x | App Router, SSR, API routes |
| **Language** | TypeScript | 5.x | Type safety |
| **Styling** | Tailwind CSS | 4.x | Utility-first CSS |
| **UI Components** | Radix UI + CVA | latest | Accessible, customizable components |
| **State** | Zustand | 5.x | Lightweight global state |
| **Animation (web)** | motion (motion.dev) | 12.x | DOM animations, layout transitions, cross-boundary flights |
| **Video Engine** | Remotion | 4.x | React-based video rendering (lazy-loaded) |
| **Database** | PostgreSQL | 15+ | Via Supabase |
| **ORM** | Prisma | 5.x | Type-safe database access |
| **Auth** | Supabase Auth through `@emk/auth` | 0.2.x | Email codes, Google and GitHub ([ADR-019](./adr-019-shared-sign-in.md)) |
| **AI - LLM** | OpenAI | GPT-4o | Script analysis, generation |
| **AI - TTS** | ElevenLabs | v1 | Text-to-speech |
| **Storage** | Cloudflare R2 | - | S3-compatible object storage |
| **Payments** | Stripe | - | Subscriptions, metering |
| **Hosting** | Vercel | - | Frontend + API |
| **Video Render** | Remotion Lambda | - | Serverless video rendering |

### 2.2. Stack Rationale

#### Why Next.js + Remotion + motion.dev?
- **Next.js**: Industry standard for React apps, excellent DX, built-in API routes eliminates need for separate backend
- **Remotion**: Only production-ready React-based video framework; enables reusing React components for video. Isolated in a separate route (`/slide-play-video`) and lazy-loaded via `next/dynamic` to keep the main player bundle small
- **motion.dev**: Powers the web animation layer — cross-boundary element flights, layout animations, and hover micro-interactions. Works alongside (not inside) Remotion: web player uses motion.dev, video export uses Remotion's `interpolate()`
- **Synergy**: Shared `SlideItem` data model consumed by both engines; `flattenItemsAsElements()` bridges the item tree to Remotion's flat rendering

#### Why Supabase over Firebase?
- PostgreSQL = relational queries, better for presentation/slide relationships
- Row-level security for multi-tenant data
- Generous free tier, predictable pricing
- Better TypeScript/Prisma integration

#### Why Cloudflare R2 over AWS S3?
- Zero egress fees (critical for video streaming)
- S3-compatible API (easy migration if needed)
- Global distribution via Cloudflare CDN

#### Alternatives Considered

| Choice | Alternative | Why Not |
|--------|-------------|---------|
| Remotion | FFmpeg + custom | Would require building animation system from scratch |
| Supabase | PlanetScale | MySQL less suited for complex relationships |
| ElevenLabs | AWS Polly | Lower voice quality, less natural |
| Vercel | Railway | Less optimized for Next.js, more ops work |

---

## 3. System Architecture

### 3.1. High-Level Architecture

```mermaid
flowchart TB
    subgraph client [Client Layer]
        Browser[Web Browser]
        Preview[Remotion Player]
    end
    
    subgraph edge [Edge Layer - Vercel]
        NextApp[Next.js App]
        API[API Routes]
        Middleware[Auth Middleware]
    end
    
    subgraph services [Service Layer]
        direction LR
        AIService[AI Service]
        VoiceService[Voice Service]
        RenderService[Render Service]
        BillingService[Billing Service]
    end
    
    subgraph external [External APIs]
        OpenAI[OpenAI API]
        ElevenLabs[ElevenLabs API]
        Stripe[Stripe API]
        RemotionLambda[Remotion Lambda]
    end
    
    subgraph data [Data Layer]
        Supabase[(Supabase PostgreSQL)]
        R2[(Cloudflare R2)]
        Redis[(Upstash Redis)]
    end
    
    Browser --> NextApp
    NextApp --> Preview
    NextApp --> API
    API --> Middleware
    Middleware --> AIService
    Middleware --> VoiceService
    Middleware --> RenderService
    Middleware --> BillingService
    
    AIService --> OpenAI
    VoiceService --> ElevenLabs
    RenderService --> RemotionLambda
    BillingService --> Stripe
    
    API --> Supabase
    API --> R2
    API --> Redis
    RemotionLambda --> R2
```

### 3.2. Component Architecture

```mermaid
flowchart LR
    subgraph pages [Pages]
        Home[Home]
        Dashboard[Dashboard]
        Editor[Editor]
        WebPlayer[Web Player]
        VideoPlayer["Video Player (Remotion, lazy)"]
    end
    
    subgraph features [Feature Modules]
        StoryEditor[Story Editor]
        AnimationEngine[Animation Engine]
        VoiceSync[Voice Sync]
        ExportPublish[Export/Publish]
    end
    
    subgraph shared [Shared]
        UI[UI Components]
        Hooks[Custom Hooks]
        Utils[Utilities]
        Types[Type Definitions]
    end
    
    subgraph state [State Management]
        PresentationStore[Presentation Store]
        UIStore[UI Store]
        UserStore[User Store]
    end
    
    pages --> features
    features --> shared
    features --> state
```

### 3.3. Slide Rendering Architecture (Approach E — Hybrid DOM + Overlay)

The web player uses a three-layer architecture inside a `SlideFrame` container:

```mermaid
graph TB
    subgraph SlideFrame ["SlideFrame (static 16:9, ResizeObserver debounce)"]
        direction TB
        LayoutLayer["Layout Layer (z:0)<br/>DOM flex/grid via ItemRenderer<br/>Renders SlideItem tree recursively"]
        AnimLayer["Animation Layer (z:50)<br/>motion.dev AnimatePresence<br/>Cross-boundary flight clones"]
        HUDLayer["HUD Layer (z:100)<br/>Controls, debug labels, badges"]
    end
    
    subgraph DataModel [Data Model]
        SlideItem["SlideItem (discriminated union)"]
        LayoutItem["LayoutItem — flex/grid/sidebar/split/stack"]
        CardItem["CardItem — styled container"]
        AtomItem["AtomItem — text/icon/shape/image"]
    end
    
    SlideItem --> LayoutItem
    SlideItem --> CardItem
    SlideItem --> AtomItem
    LayoutLayer --> SlideItem
    AnimLayer --> MotionDev["motion.div<br/>initial → animate → exit"]
```

**Key concepts:**

- **SlideItem tree**: Recursive `LayoutItem | CardItem | AtomItem` union replacing the flat `SlideElement[]` array. Layouts hold children, cards group items visually, atoms are leaf content nodes.
- **ItemRenderer**: Recursively walks the tree, rendering layouts as CSS flex/grid, cards as styled containers, atoms as content elements. Uses motion.dev for entrance/focus micro-animations.
- **AnimationLayer**: Renders "flight" clones for cross-boundary animations (e.g., moving an item from a grid to a sidebar). Uses `AnimatePresence` and absolute positioning within the slide frame.
- **SlideAnimationProvider**: React context exposing `promote(flight)` / `dismiss(id)` to any component in the tree.
- **Remotion isolation**: The video player lives at `/slide-play-video` and lazy-loads Remotion via `next/dynamic({ ssr: false })`. It uses `flattenItemsAsElements(slide.items)` to feed the existing frame-based rendering pipeline.
- **Backward compatibility**: `Slide.elements` (deprecated) is kept alongside `Slide.items`. All consumers use `flattenItemsAsElements()` with fallback to `slide.elements`.

---

## 4. Data Architecture

### 4.1. Database Schema (ERD)

```mermaid
erDiagram
    ORGANIZATION ||--o{ ORGANIZATION_MEMBER : has
    USER ||--o{ ORGANIZATION_MEMBER : "is"
    ORGANIZATION ||--o{ WORKSPACE : contains
    WORKSPACE ||--o{ WORKSPACE_MEMBER : has
    USER ||--o{ WORKSPACE_MEMBER : "is"
    WORKSPACE ||--o{ PRESENTATION : owns
    USER ||--o{ PRESENTATION : creates
    USER ||--o{ SUBSCRIPTION : has
    PRESENTATION ||--o{ SLIDE : contains
    PRESENTATION ||--o{ SLIDE_SECTION : "organised by"
    SLIDE ||--o{ SLIDE_ITEM : "contains (tree)"
    SLIDE ||--o{ SCENE : "has scenes (ADR-001)"
    SCENE ||--|| WIDGET_STATE_LAYER : "has behavior"
    SLIDE ||--o{ ELEMENT : "contains (deprecated flat)"
    SLIDE_ITEM ||--o{ SLIDE_ITEM : "children (recursive)"
    PRESENTATION ||--o| VOICE_CONFIG : has
    PRESENTATION ||--o{ EXPORT : generates
    
    USER {
        uuid id PK
        string email UK
        string name
        string avatar_url
        enum plan
        int exports_this_month
        string stripe_customer_id
        timestamp created_at
    }
    
    ORGANIZATION {
        uuid id PK "table tenants"
        string name
        timestamp created_at
        timestamp updated_at
    }

    ORGANIZATION_MEMBER {
        uuid tenant_id PK, FK "table tenant_members"
        uuid user_id PK, FK
        enum role "owner | admin | member"
        timestamp created_at
    }

    WORKSPACE {
        uuid id PK "table workspaces"
        uuid tenant_id FK
        string name
        timestamp created_at
        timestamp updated_at
    }

    WORKSPACE_MEMBER {
        uuid workspace_id PK, FK "table workspace_members"
        uuid user_id PK, FK
        enum role "admin | member | guest"
        timestamp created_at
    }

    PRESENTATION {
        uuid id PK
        uuid workspace_id FK
        uuid created_by_user_id FK
        string name
        text script
        enum intent
        jsonb settings
        enum status
        timestamp created_at
        timestamp updated_at
    }
    
    SLIDE {
        uuid id PK
        uuid presentation_id FK
        int order
        text content
        string template_id
        int duration_ms
        enum transition
        jsonb items_tree "SlideItem[] (new)"
        jsonb animation_config
    }

    SLIDE_ITEM {
        string id PK
        enum item_type "layout | card | atom"
        enum layout_type "grid | flex | sidebar | split | stack"
        enum atom_type "text | icon | shape | image"
        text content
        jsonb position "optional abs x,y"
        jsonb style
        jsonb animation
        jsonb layout_config "columns, gap, direction"
        jsonb global_item "optional {id} ref"
        jsonb children "SlideItem[] (recursive)"
    }
    
    ELEMENT {
        uuid id PK
        uuid slide_id FK
        enum type "deprecated - use SLIDE_ITEM"
        text content
        jsonb position
        jsonb style
        jsonb animation
    }

    SCENE {
        string id PK
        string title
        string icon "optional"
        int order "0-based within slide"
        jsonb widget_state_layer "WidgetStateLayer"
        enum trigger_mode "optional override"
        int duration_ms "optional"
    }

    WIDGET_STATE_LAYER {
        jsonb initial_states "WidgetVisualState[]"
        jsonb enter_behavior "AnimationBehavior"
        jsonb exit_behavior "AnimationBehavior (optional)"
        jsonb interaction_behaviors "InteractionBehavior[]"
        string[] animated_widget_ids "reveal order"
    }

    SLIDE_SECTION {
        string id PK
        string title
        string icon "optional"
        boolean collapsed "UI state"
        string[] slide_ids "ordered"
        jsonb children "sub-sections"
    }
    
    VOICE_CONFIG {
        uuid id PK
        uuid presentation_id FK
        string voice_id
        string audio_url
        jsonb sync_points
    }
    
    EXPORT {
        uuid id PK
        uuid presentation_id FK
        enum type
        enum status
        string output_url
        int duration_ms
        timestamp created_at
    }
    
    SUBSCRIPTION {
        uuid id PK
        uuid user_id FK
        string stripe_subscription_id
        enum status
        timestamp current_period_end
    }
```

> **Note on SLIDE_ITEM**: In the TypeScript codebase this is the `SlideItem` discriminated union stored as a JSON tree in `Slide.items`. The ERD above shows it as a conceptual entity for clarity. The actual storage is a single `jsonb items` column on the SLIDE row containing the recursive tree.

### 4.2. Storage Strategy

| Data Type | Storage | Retention | Access Pattern |
|-----------|---------|-----------|----------------|
| User data | Supabase | Permanent | Frequent read/write |
| Presentation data | Supabase | Permanent | Frequent read/write |
| Generated audio | R2 | 90 days | Read-heavy, CDN cached |
| Exported videos | R2 | 30 days (free) / 1 year (paid) | Read-heavy, CDN cached |
| Temp render files | R2 | 24 hours | Write once, read once |
| Session data | Upstash Redis | 7 days | High frequency |

---

## 5. Key Technical Flows

### 5.1. Script-to-Slides Generation

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend
    participant API as API Route
    participant AI as OpenAI
    participant DB as Supabase
    
    U->>FE: Submit script + intent
    FE->>API: POST /api/presentations/{id}/generate
    API->>AI: Analyze script structure
    AI-->>API: Section breakdown
    
    loop For each section
        API->>AI: Generate slide config
        AI-->>API: Slide + element definitions
    end
    
    API->>DB: Save slides + elements
    DB-->>API: Confirmed
    API-->>FE: Generated project data
    FE->>U: Show slides in editor
```

### 5.2. Voice Generation & Sync

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend
    participant API as API Route
    participant TTS as ElevenLabs
    participant R2 as Cloudflare R2
    participant DB as Supabase
    
    U->>FE: Click "Generate Voice"
    FE->>API: POST /api/presentations/{id}/voice
    API->>TTS: Generate speech with timestamps
    TTS-->>API: Audio + word timestamps
    API->>R2: Upload audio file
    R2-->>API: Audio URL
    API->>API: Calculate sync points
    API->>DB: Save voice config + sync points
    DB-->>API: Confirmed
    API-->>FE: Voice config with sync data
    FE->>U: Play preview with synced animation
```

### 5.3. Video Export

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend
    participant API as API Route
    participant Lambda as Remotion Lambda
    participant R2 as Cloudflare R2
    participant DB as Supabase
    
    U->>FE: Click "Export Video"
    FE->>API: POST /api/presentations/{id}/export
    API->>DB: Create export record (pending)
    API->>Lambda: Trigger render job
    Lambda-->>API: Job ID
    API-->>FE: Export started (job ID)
    
    Note over Lambda,R2: Async rendering (30-60s)
    
    Lambda->>R2: Upload rendered video
    Lambda->>API: Webhook: render complete
    API->>DB: Update export (completed)
    
    FE->>API: Poll export status
    API-->>FE: Export ready + URL
    FE->>U: Download/share link
```

---

## 6. Security Architecture

### 6.1. Authentication Flow

```mermaid
flowchart LR
    subgraph auth [Authentication]
        Login[Login Page]
        OAuth[OAuth Providers]
        Session[Session Management]
    end
    
    subgraph middleware [Middleware]
        AuthCheck[Auth Check]
        RateLimit[Rate Limiting]
        CSRF[CSRF Protection]
    end
    
    subgraph protected [Protected Resources]
        API[API Routes]
        Projects[User Projects]
    end
    
    Login --> OAuth
    OAuth --> Session
    Session --> AuthCheck
    AuthCheck --> RateLimit
    RateLimit --> CSRF
    CSRF --> API
    API --> Projects
```

### 6.2. Security Measures

| Layer | Measure | Implementation |
|-------|---------|----------------|
| Auth | Email codes, OAuth 2.0, JWT | Supabase Auth through `@emk/auth`, with `Secure` cookies on HTTPS |
| API | Rate limiting | Upstash Redis rate limiter |
| Data | Row-level security | Supabase RLS policies |
| Storage | Signed URLs | Time-limited access to R2 objects |
| Payments | Webhook verification | Stripe signature validation |
| Frontend | CSP headers | Next.js security headers |

---

## 7. Scalability Considerations

### 7.1. Expected Load (MVP)

| Metric | Initial | Growth Target |
|--------|---------|---------------|
| DAU | 100 | 1,000 |
| Projects created/day | 50 | 500 |
| Videos exported/day | 20 | 200 |
| Storage (monthly) | 50 GB | 500 GB |

### 7.2. Scaling Strategy

| Component | Scaling Approach |
|-----------|------------------|
| Frontend | Vercel auto-scales (edge) |
| API | Vercel serverless (auto-scale) |
| Database | Supabase Pro tier (connection pooling) |
| Video Render | Remotion Lambda (parallel functions) |
| Storage | R2 (unlimited, pay-per-use) |
| AI Calls | Queue + rate limiting |

---

## 8. Cost Estimation (MVP)

### 8.1. Monthly Costs at 1,000 Users

| Service | Tier | Est. Cost |
|---------|------|-----------|
| Vercel | Pro | $20/month |
| Supabase | Pro | $25/month |
| Cloudflare R2 | Pay-as-you-go | $15/month (500GB) |
| Upstash Redis | Free tier | $0 |
| OpenAI | Pay-as-you-go | $50/month |
| ElevenLabs | Creator | $22/month |
| Remotion Lambda | Pay-per-render | $100/month |
| Stripe | 2.9% + $0.30 | Variable |
| **Total** | | **~$230/month** |

### 8.2. Cost Optimization

- Cache AI responses for common script patterns
- Use Remotion composition caching
- Implement smart garbage collection for R2
- Batch ElevenLabs requests where possible

---

## 9. Development Environment

### 9.1. Local Setup

```bash
# Prerequisites
node >= 20.x
pnpm >= 10.x  (enforced via packageManager field)

# Clone and install
git clone https://github.com/EvgenyEMK/visual-flow.git
cd visual-flow
pnpm install

# Environment setup
cp .env.example apps/web/.env.local
# Fill in API keys

# Database setup (planned)
# pnpm db:push
# pnpm db:seed

# Start development (all apps via Turborepo)
pnpm dev

# Or start only the web app
pnpm dev:web
```

### 9.2. Project Structure

The project is a **Turborepo monorepo** with **pnpm workspaces**. Two products live side by side: the deck (`apps/web`) and the story engine ([ADR-002](./adr-002-story-engine.md)). The feature → code map in the root [`AGENTS.md`](../../AGENTS.md#feature-map) is the maintained index; this tree is an overview.

```
VisualStory/
├── apps/
│   ├── web/                      # @visual-flow/web — Next.js deck app (:3000)
│   │   └── src/
│   │       ├── app/[locale]/
│   │       │   ├── (app)/        # dashboard, editor/[projectId], presentations, slide-editor,
│   │       │   │                 # slide-editor-old, slide-play, slide-play-video (Remotion, lazy),
│   │       │   │                 # demo, transitions-demo, data-structures, ui-components, settings
│   │       │   ├── (marketing)/  # home, pricing
│   │       │   ├── (auth)/, auth/
│   │       │   ├── play/[shareId], embed/[shareId]   # shared web player
│   │       ├── app/api/          # ai, billing, exports, og, presentations, tenants, webhooks, dev
│   │       ├── components/
│   │       │   ├── animation/    # SlideFrame, ItemRenderer, AnimationLayer
│   │       │   ├── slide-editor/ # editor shell; story/ = story frames inside the editor
│   │       │   ├── editor/       # canvas, property panels, slash menu, timeline
│   │       │   ├── slide-ui/     # atoms, molecules, widgets, layouts
│   │       │   ├── slide-play/, player/, slide-play-video/
│   │       │   ├── demo/, transitions-demo/, ai/, auth/, billing/, projects/, presentations/, ui/
│   │       ├── stores/           # editor, player, presentation, undo-redo, smart-list-source
│   │       ├── types/            # deck data model (slide, scene, animation, …)
│   │       ├── lib/              # ai, auth, db, sharing, storage, stripe, supabase, tts, usage
│   │       ├── services/         # animation, export, presentations, projects, smart-lists, sync, translation
│   │       ├── remotion/         # video compositions (lazy-loaded)
│   │       ├── config/           # demo data, widget schemas
│   │       └── i18n/
│   └── story/                    # @visual-flow/story — story preview (:3001) + hyperframes/ export
├── packages/
│   ├── story-core/               # @visual-flow/story-core — story engine (model, timeline, layout,
│   │                             # camera, strokes, sequence recipe) + tests
│   ├── shared/                   # scaffold
│   └── db/                       # scaffold
├── docs/                         # product-summary, product-modules, technical-architecture
├── supabase/
├── turbo.json, pnpm-workspace.yaml, tsconfig.base.json
└── AGENTS.md, CLAUDE.md          # agent rules; nested AGENTS.md files hold folder-scoped rules
```

#### Key Commands

| Command | Description |
|---------|-------------|
| `pnpm dev:web` / `pnpm dev:story` | Start one app |
| `pnpm check` | Lint + typecheck + test |
| `pnpm build` | Build all packages (cached) |
| `pnpm --filter @visual-flow/web add <pkg>` | Add a dependency to the web app |

---

## 10. Related Documentation

- [Architecture Decisions](./architecture-decisions.md)
- [ADR-001: Scenes + Widget State Layers](./adr-001-scenes-widget-state-layers.md)
- [ADR-002: Story engine beside the deck](./adr-002-story-engine.md)
- [Story frame layout](./story-frame-layout.md)
- [Story authoring](./story-authoring.md)
- [Smart cards and menu layouts](./smart-cards-and-menu-layouts.md)
- [Responsive slide sizing](./responsive-slide-sizing.md)
