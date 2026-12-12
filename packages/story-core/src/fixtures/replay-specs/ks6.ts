/** From the run `kl5-r2-ks6`. `index.ts` says how to read it. */
export const KS6 = `
== c01-media-library: center, columns, zoom, sidebar
# AI Media Library
Style: informal · Length: 45 s

## The library
### Key snapshot: opening
- layout: center
- items: AI Media Library (layers)
- look: icon-label · size: hero · reveal: one by one
- say: Meet the AI Media Library.
### Key snapshot: capabilities
- layout: columns
- title: AI Media Library
- columns: Face detection (scan-face), Search (search) | Analysis (chart-column), Data extraction (database)
- bigger: AI Media Library
- look: icon-top · size: normal · reveal: one by one
- say:
  - It detects faces.
  - It finds what you need.
  - It analyzes your media.
  - And it extracts the data.

## Face detection
### Key snapshot: face detection
- via: zoom into Face detection
- title: Face detection (scan-face)
- reveal: one by one
- say: Face detection
### Key snapshot: face detection details
- layout: sidebar
- main: Face detection (scan-face)
- main-look: icon-bare
- items: Detect faces in images and videos, Tag faces of known people, Automatically recognize the faces in images
- look: text · size: normal · reveal: one by one · lines: no
- say:
  - It detects faces in images and videos.
  - It tags faces of known people.
  - It automatically recognizes the faces in images.

== c02-departments-org: grid, grid, tree
# Departments and reporting
Style: informal · Length: 45 s

## Departments
### Key snapshot: department icons
- layout: grid
- items: Marketing (megaphone), Sales (handshake), Operations (settings), Finance (dollar-sign)
- grid: 2 columns
- at: Marketing top-left, Sales bottom-left, Operations top-right, Finance bottom-right
- look: icon-bare · size: large · reveal: one by one
- say:
  - Marketing.
  - Sales.
  - Operations.
  - Finance.

## Marketing team
### Key snapshot: marketing header
- layout: grid
- title: Marketing (megaphone)
- items: Sales (handshake), Operations (settings), Finance (dollar-sign)
- grid: 2 columns
- at: Sales bottom-left, Operations top-right, Finance bottom-right
- look: icon-bare · size: large · reveal: one by one
- say:
### Key snapshot: reporting structure
- layout: tree
- title: Marketing (megaphone)
- main: Manager
- main-look: icon-label
- items: Public relations, Market research, Marketing campaigns
- look: text · reveal: one by one · lines: yes
- say:
  - Public relations reports to the manager.
  - Market research reports to the manager.
  - Marketing campaigns reports to the manager.

== c03-onboarding-steps: sequence
# Getting Started
Style: friendly · Length: 30 s

## Getting started
### Key snapshot: getting started
- layout: sequence
- items: Sign up, Connect your data, Invite your team, Your first report
- direction: across · size: normal · reveal: one by one · lines: yes
- say:
  - First, sign up.
  - Then connect your data.
  - Next, invite your team.
  - And then see your first report.

== c04-before-after: column, compare
# Before and After
Style: professional · Length: 40 s

## The comparison
### Key snapshot: before
- layout: column
- title: Before
- items: Spreadsheets — Manual, Email chains — Back and forth, Reports — Take a week
- look: text
- say:
  - Spreadsheets are handled manually.
  - Emails go back and forth.
  - Reports take a week.
### Key snapshot: after
- layout: compare
- columns: Spreadsheets — Manual, Email chains — Back and forth, Reports — Take a week | Shared workspace (positive), Real-time updates (positive), Reports (positive) — In minutes
- headers: Before, After
- look: text
- say:
  - Everything comes together in one shared workspace.
  - Updates happen in real time.
  - Reports are ready in minutes.

== c05-quarterly-kpis: row, center
# Q3 Results
Length: 30 s

## All-hands
### Key snapshot: Q3 numbers
- layout: row
- title: Q3 Results
- items: 24% — Revenue, 1,200 — New customers, 3% — Churn
- look: stat · size: large · reveal: one by one
- say:
  - Revenue is up 24%.
  - We gained 1,200 new customers.
  - Churn is down to 3%.
### Key snapshot: thank you
- layout: center
- items: "Thank you, team"
- look: text · size: hero · reveal: one by one
- say: Thank you, team.

== c06-pricing-tiers: columns
# Our plans
Length: 45 s

## Plans
### Key snapshot: three plans
- layout: columns
- columns: Basic [1 user, 5 projects, Email support] | Pro (accent) [10 users, Unlimited projects, Priority support] | Enterprise [Unlimited users, SSO, Dedicated manager]
- reveal: one by one
- say:
  - Basic gives you 1 user, 5 projects, and email support.
  - Pro is our most popular plan, with 10 users, unlimited projects, and priority support.
  - Enterprise includes unlimited users, SSO, and a dedicated manager.

== c07-web-architecture: row, grid
# Three Parts of an App
Style: informal · Length: 60 s

## The app's parts
### Key snapshot: three parts
- layout: row
- items: Frontend, Backend, Database
- look: text
- say:
  - First, the frontend.
  - Then, the backend.
  - And the database.
### Key snapshot: what goes inside
- layout: grid
- items: Frontend [Web app, Mobile app], Backend [API, Authentication, Background jobs], Database [Postgres, Cache]
- grid: 3 columns
- reveal: one by one
- say:
  - The frontend is the web app.
  - It also includes the mobile app.
  - The backend provides the API.
  - It handles authentication.
  - And it runs background jobs.
  - The database uses Postgres.
  - It also has a cache.

== c08-roadmap: timeline
# Next Year's Roadmap
Length: 40 s

## Next year's roadmap
### Key snapshot: roadmap
- layout: timeline
- items: Mobile app — Q1, Integrations marketplace — Q2, AI assistant — Q3, Enterprise features — Q4
- reveal: one by one · lines: yes
- say:
  - In Q1, we launch the mobile app.
  - In Q2, we open the integrations marketplace.
  - In Q3, we introduce the AI assistant.
  - And in Q4, we add enterprise features.

== c09-problem-solution: center, center, column
# StockSync
Style: confident · Length: 50 s

## The problem
### Key snapshot: lost sales
- layout: center
- items: 20% lost sales (triangle-alert, warning) — Lost to outdated stock
- look: icon-top · size: hero · reveal: one by one
- say: Small shops lose 20% of their sales when stock is out of date.

## The solution
### Key snapshot: StockSync
- layout: center
- items: StockSync (refresh-cw) — Stock in sync on every channel
- look: icon-top · size: hero · reveal: one by one
- say: StockSync keeps your stock in sync across every channel.

## The upside
### Key snapshot: benefits
- layout: column
- items: Fewer lost sales, Less manual work, Happier customers
- look: text · reveal: one by one
- say:
  - You lose fewer sales.
  - Your team spends less time on manual work.
  - And your customers are happier.

== c10-meet-the-team: grid
# Meet the team
Style: warm · Length: 35 s

## Our team
### Key snapshot: team introductions
- layout: grid
- items: Anna (user) — CEO, Ben (user) — CTO, Chloe (user) — Design, David (user) — Sales, Eva (user) — Support
- grid: 3 columns
- look: icon-top · reveal: one by one
- say:
  - Meet Anna, our CEO.
  - Ben is our CTO.
  - Chloe brings design to the team.
  - David leads our sales.
  - And Eva is here to support you.

== c11-platform-ecosystem: ring
# Connected platform
Length: 40 s

## Integrations
### Key snapshot: integrations
- layout: ring
- main: Platform (layers)
- items: Slack (message-square), Salesforce (cloud), Google Drive (folder), Stripe (credit-card), Zapier (zap)
- reveal: one by one · lines: yes
- say:
  - Slack connects to the platform.
  - Salesforce connects too.
  - Google Drive joins in.
  - Stripe connects as well.
  - Zapier connects, and it all works together.

== c12-sales-funnel: sequence, sequence
# Sales funnel
Length: 30 s

## Sales funnel
### Key snapshot: funnel stages
- layout: sequence
- items: 10,000 — Visitors, 1,000 — Leads, 200 — Qualified, 50 — Deals
- direction: down · look: stat · reveal: one by one · lines: yes
- say:
  - 10,000 visitors enter the funnel.
  - 1,000 of them become leads.
  - 200 leads qualify.
  - And 50 turn into deals.
### Key snapshot: deals highlighted
- items: 50 — Deals
- bigger: 50
- others: dim
- say: That leaves us with 50 deals.
`;
