/** From the run `kl5-r2`. `index.ts` says how to read it. */
export const KL5 = `
== kl5-01-timeline-quarters: timeline
# Roadmap update
Style: formal · Length: 45 s

## Quarterly roadmap
### Key snapshot: quarterly milestones
- layout: timeline
- items: Q1 — Billing rewrite, Q2 — Mobile app beta, Q3 — Partner API, Q4 — Public launch
- widths: 25%, 25%, 25%, 25%
- bigger: Q4
- reveal: one by one · lines: yes
- say:
  - In Q1, we will complete the billing rewrite.
  - In Q2, we will launch the mobile app beta.
  - In Q3, we will deliver the partner API.
  - In Q4, we will launch publicly.

== kl5-02-timeline-history: center, timeline
# Our Food Bank Story
Style: warm · Length: 35 s

## The story over time
### Key snapshot: our story
- layout: center
- items: Our story
- look: text · size: hero · reveal: one by one
- say: Our story.
### Key snapshot: food bank timeline
- layout: timeline
- items: Church basement — 1999, First warehouse — 2006, Mobile pantry van — 2014, Triple the families — 2020, 1 million meals — 2024
- bigger: 1 million meals
- reveal: one by one · lines: yes
- say:
  - We opened in a church basement in 1999.
  - In 2006, we had our first warehouse.
  - In 2014, our mobile pantry van hit the road.
  - By 2020, we were serving three times as many families.
  - And in 2024, we served one million meals.

== kl5-03-timeline-now-next-later: timeline
# Weekly Product Sync
Style: quick and punchy · Length: 30 s

## Product priorities
### Key snapshot: priorities
- layout: timeline
- items: Now — Fix checkout bugs, Next — Saved carts, Later — Loyalty points
- widths: 50%, 30%, 20%
- reveal: one by one · lines: yes
- say:
  - Now, fix checkout bugs.
  - Next, saved carts.
  - Later, loyalty points.

== kl5-04-tree-org-chart: tree
# New Operations Team
Style: friendly · Length: 30 s

## New operations team
### Key snapshot: team
- layout: tree
- main: Dana Kim — Head of Operations
- items: Leo — Logistics, Priya — Procurement, Sam — Facilities, Nina — IT support
- reveal: one by one · lines: yes
- say:
  - Meet Dana Kim, Head of Operations.
  - Meet Leo, who handles logistics.
  - Priya takes care of procurement.
  - And Sam looks after facilities.
  - Nina runs IT support.

== kl5-05-tree-divisions: tree, tree
# Northside Health
Style: calm and clear · Length: 40 s

## Our divisions
### Key snapshot: divisions
- layout: tree
- main: Northside Health
- main-look: text
- items: Hospitals, Outpatient Clinics, Home Care
- look: text · size: large · reveal: one by one · lines: yes
- say:
  - First, Hospitals.
  - Then, Outpatient Clinics.
  - And third, Home Care.
### Key snapshot: directors
- layout: tree
- main: Northside Health
- main-look: text
- items: Hospitals — Own director, Outpatient Clinics — Own director, Home Care — Own director
- look: text · size: large · reveal: together · lines: yes
- say: Every division has its own director.

== kl5-06-tree-modules: tree, center
# Platform Modules
Style: dry, technical · Length: 40 s

## Platform modules
### Key snapshot: module breakdown
- layout: tree
- main: Platform
- items: Auth, Billing, Search, Notifications
- reveal: one by one · lines: yes
- say:
  - Auth.
  - Billing.
  - Search.
  - Notifications.

## Billing
### Key snapshot: billing
- layout: center
- items: Billing
- size: large · reveal: one by one
- say: Billing is the one most people touch first.

== kl5-07-compare-before-after: column, compare
# Before and After
Style: energetic · Length: 30 s

## The difference
### Key snapshot: before
- layout: column
- title: Before
- items: Paper pick lists, Wrong shipments — 3 a week, Returns — 4-hour wait
- look: text · reveal: one by one
- say:
  - We start with paper pick lists.
  - Three wrong shipments every week.
  - And a four-hour wait for returns.
### Key snapshot: after
- layout: compare
- columns: Paper pick lists, Wrong shipments — 3 a week, Returns — 4-hour wait | Handheld scanners, Wrong shipments — Almost none, Returns — Done in 30 minutes
- headers: Before, After
- look: text · reveal: one by one
- say:
  - Handheld scanners change the game.
  - Now there are almost no wrong shipments.
  - And returns are done in thirty minutes.

== kl5-08-compare-old-new: compare
# Onboarding, old and new
Style: casual · Length: 60 s

## Two ways to onboard
### Key snapshot: onboarding ways
- layout: compare
- columns: Pile of forms, Three meetings, Laptop arrives late | Online checklist — One checklist, Welcome call — Just one, Laptop ready — On day one
- headers: Old way, New way
- widths: 50%, 50%
- look: text · reveal: one by one
- say:
  - The old way starts with a pile of forms.
  - Then there are three separate meetings.
  - And the laptop arrives late.
  - The new way starts with one online checklist.
  - There’s a single welcome call.
  - And the laptop is ready on day one.

== kl5-09-compare-pros-cons: compare, center
# Web shop decision
Style: professional · Length: 45 s

## Good points and downsides
### Key snapshot: trade-offs
- layout: compare
- columns: New customers, Open around the clock, Try new products | Delivery costs, Handle returns, Bigger marketing budget
- headers: Good, Downsides
- look: text · reveal: one by one
- say:
  - A web shop can help a small retail chain reach new customers.
  - It can stay open around the clock.
  - And it makes it easy to try new products.
  - On the downside, there are delivery costs.
  - You’ll need to handle returns.
  - And you may need a bigger marketing budget.

## A trial
### Key snapshot: takeaway
- layout: center
- items: Worth a trial
- look: text · size: large · reveal: one by one
- say: Worth a trial.

== kl5-10-sides-pricing-engine: sides
# How Pricing Works
Style: friendly but precise · Length: 40 s

## The pricing engine
### Key snapshot: pricing flow
- layout: sides
- main: Pricing engine
- columns: Cost data, Competitor prices, Demand forecast | Suggested price, Margin report
- reveal: one by one · lines: yes
- say:
  - Cost data goes in.
  - Competitor prices go in too.
  - The demand forecast goes in next.
  - The pricing engine processes those inputs.
  - It produces a suggested price.
  - And a margin report.

== kl5-11-sides-warehouse: sides
# Data warehouse
Style: plain-spoken · Length: 35 s

## Data flow
### Key snapshot: data flow
- layout: sides
- main: Data warehouse (database)
- main-look: icon-top-circle
- columns: CRM (users), Web shop (shopping-cart), Accounting system (briefcase) | Dashboards (chart-column), Monthly board pack (file-text), Auditor export (arrow-right)
- lines: yes
- say:
  - The CRM feeds into the warehouse.
  - The web shop does too.
  - And so does the accounting system.
  - The data warehouse brings it all together.
  - It feeds the dashboards.
  - It also produces the monthly board pack.
  - And an export for auditors.

== kl5-12-sides-support-bot: sides
# How Our Support Bot Works
Style: upbeat · Length: 25 s

## Support bot workflow
### Key snapshot: support flow
- layout: sides
- main: Support Bot (cpu)
- columns: Chat Messages (message-square), Emails (mail), Voicemails (phone) | Instant Answer (zap), Human Ticket (clipboard-list), Refund (dollar-sign)
- reveal: one by one · lines: no
- say:
  - Customers send questions in chat messages.
  - They can also email us.
  - Or leave a voicemail.
  - Our support bot gets to work.
  - It can send an instant answer.
  - It can create a ticket for a human.
  - Or issue a refund.

== kl5-13-bullets-findings: column
# Teacher Survey
Style: sober · Length: 50 s

## Survey findings
### Key snapshot: three findings
- layout: column
- items: Paperwork overload [Duplicate forms, Unread weekly reports], Unclear timetables [Late changes, No shared calendar], Not enough planning time [Covering for absent colleagues]
- look: text · reveal: one by one
- say:
  - Too much paperwork comes from duplicate forms and weekly reports nobody reads.
  - Unclear timetables come from late changes and having no shared calendar.
  - There isn't enough planning time because teachers cover for absent colleagues.

== kl5-14-bullets-agenda: column
# Agenda
Style: short and dry · Length: 30 s

## Quarterly review
### Key snapshot: agenda
- layout: column
- title: Agenda
- items: Results [Revenue, Churn], Customers [Top accounts, Complaints], Plan [Hiring]
- widths: 40%, 60%
- look: text
- say:
  - Results: revenue and churn.
  - Customers: top accounts and complaints.
  - Plan: hiring.

== kl5-15-bullets-risks: column
# Safety briefing
Style: serious but not gloomy · Length: 45 s

## Site risks
### Key snapshot: risks and responses
- layout: column
- items: Machine breakdown [Keep spare parts, Weekly checks], Supplier delay [Second supplier, Month of stock], Staff shortage [Cross-train people, Keep temp-worker list]
- widths: 50%, 50%
- look: text · reveal: one by one
- say:
  - If a machine breaks down, we keep spare parts and run weekly checks.
  - If a supplier is delayed, we have a second supplier and a month of stock.
  - If staff are short, we cross-train people and keep a list of temp workers.

== kl5-16-cycle-feedback: cycle
# Customer Feedback Loop
Style: friendly · Length: 35 s

## Feedback loop
### Key snapshot: feedback loop
- layout: cycle
- items: Listen — to customers, Share — it with the team, Fix — the problem, Tell customers — what changed
- reveal: one by one · lines: yes
- say:
  - First, listen to customers.
  - Share what you hear with the team.
  - Fix the problem.
  - Tell customers what changed, then listen again.

== kl5-17-cycle-pdca: cycle
# Plan, Do, Check, Act
Style: formal · Length: 40 s

## The quality cycle
### Key snapshot: quality cycle
- layout: cycle
- items: Plan, Do, Check, Act
- look: text · size: hero · reveal: together · lines: yes
- say: We plan, do, check, and act, then begin again.

== kl5-18-cycle-flywheel: center, cycle
# The Donor Flywheel
Style: energetic · Length: 30 s

## The flywheel
### Key snapshot: donors
- layout: center
- items: Donors
- size: large · reveal: one by one
- say: It starts with donors.
### Key snapshot: the loop
- layout: cycle
- items: Donors, Programs, Stories
- reveal: one by one · lines: yes
- say:
  - More donors mean more programs.
  - More programs create stories, and those stories bring in more donors. Round it goes again.
`;
