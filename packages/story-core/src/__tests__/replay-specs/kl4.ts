/** From the run `kl6-kl4`. `index.ts` says how to read it. */
export const KL4 = `
== kl4-01-stat-count-up: center
# New Customers
Style: energetic · Length: 20 s

## Quarterly all-hands
### Key snapshot: customer growth
- layout: center
- items: 12,400 — new customers
- look: stat · size: hero
- say: We signed twelve thousand four hundred new customers this quarter.

== kl4-02-kpi-row-store: row
# Store results
Style: dry and quick · Length: 35 s

## Weekly report
### Key snapshot: weekly results
- layout: row
- title: Store results
- items: 1.2M — Sales, 48K — Footfall, 37 — Basket, 2.1% — Returns
- look: stat · size: large · reveal: one by one
- say:
  - Sales: 1.2 million.
  - Footfall: 48 thousand.
  - Basket: 37.
  - Returns: 2.1 percent.

== kl4-03-number-with-label: center, center
# Clinic operations update
Style: calm and professional · Length: 30 s

## Waiting times
### Key snapshot: front desk
- layout: center
- items: Waiting times
- say: We have been working on waiting times at the front desk.
### Key snapshot: average wait
- layout: center
- items: 14 minutes — "average wait, down from 22"
- look: stat · size: hero · reveal: one by one
- say: The average wait is 14 minutes, down from 22.

== kl4-04-team-with-roles: row
# Welcome to the People Team
Style: warm and friendly · Length: 40 s

## Meet the People Team
### Key snapshot: people team
- layout: row
- items: Maria (user) — Head of People, Tom (user) — Recruiter, Aisha (user) — Payroll, Jon (user) — Learning and Development
- look: icon-top · size: large · reveal: one by one
- say:
  - Maria is our Head of People.
  - Tom is our Recruiter.
  - Aisha takes care of Payroll.
  - And Jon leads Learning and Development.

== kl4-05-workstream-status-risk: column
# Cloud Provider Transition
Style: formal · Length: 45 s

## Steering Group Status
### Key snapshot: workstreams
- layout: column
- title: Cloud Provider Transition
- items: Network (done), Databases (warning, in-progress) — Blocked on licence decision, Applications (blocked), Security review (todo)
- reveal: one by one
- say:
  - As we move to the new cloud provider, the network workstream is complete.
  - The database workstream is in progress, but blocked on a licence decision.
  - The applications workstream is blocked.
  - The security review has not yet started.

== kl4-06-products-price-line: row
# Community Centre Memberships
Style: upbeat · Length: 30 s

## Memberships
### Key snapshot: membership prices
- layout: row
- items: Basic — 5 dollars a month, Family — 12 dollars a month, Supporter — 25 dollars a month
- size: large · reveal: one by one
- say:
  - Basic is 5 dollars a month.
  - Family is 12 dollars a month.
  - Supporter is 25 dollars a month.

== kl4-07-four-steps-arrows: sequence
# How delivery works
Style: friendly · Length: 30 s

## Your delivery
### Key snapshot: delivery steps
- layout: sequence
- items: Order placed, Packed — At warehouse, On the truck, At your door
- direction: down · numbers: yes · size: normal · reveal: one by one · lines: yes
- say:
  - First, you place your order.
  - Then we pack it at our warehouse.
  - Next, it’s on the truck and on its way.
  - Finally, it arrives right at your door.

== kl4-08-numbered-steps-down: sequence
# Student Help
Style: clear and patient · Length: 45 s

## The steps
### Key snapshot: five steps
- layout: sequence
- items: Create an account, Pick your course, Upload your documents, Pay the fee, Confirm by email
- widths: 35%, 65%
- direction: down · numbers: yes · look: text · reveal: one by one
- say:
  - First, create an account.
  - Next, pick your course.
  - Then upload your documents.
  - After that, pay the fee.
  - Finally, confirm by email.

== kl4-09-data-pipeline: sequence
# Data Pipeline
Style: informal · Length: 25 s

## Data pipeline
### Key snapshot: pipeline
- layout: sequence
- items: Sensors, Collector, Cleaning, Dashboard
- direction: across · numbers: no · look: box · size: normal · reveal: one by one · lines: yes
- say:
  - Sensors send data into the pipeline.
  - The Collector gathers it.
  - Cleaning gets it ready.
  - And the Dashboard shows it.

== kl4-10-highlight-each-team: grid, grid, grid, grid, grid, grid, grid, grid
# Annual Review
Style: warm · Length: 60 s

## Our teams
### Key snapshot: four teams
- layout: grid
- rows: Fundraising (accent), Programs (accent) | Volunteers (accent), Communications (accent)
- grid: 2 columns
- reveal: together
- say: Together, our four teams made a real difference this year.
### Key snapshot: fundraising
- items: Fundraising (accent) — Record amount raised
- bigger: Fundraising
- others: dim
- say: Fundraising raised a record amount.
### Key snapshot: teams normal
- layout: grid
- rows: Fundraising (accent) — Record amount raised, Programs (accent) | Volunteers (accent), Communications (accent)
- grid: 2 columns
- reveal: one by one
- say:
### Key snapshot: programs
- items: Programs (accent) — Reached 30 new villages
- bigger: Programs
- others: dim
- say: Programs reached 30 new villages.
### Key snapshot: teams normal
- layout: grid
- rows: Fundraising (accent) — Record amount raised, Programs (accent) — Reached 30 new villages | Volunteers (accent), Communications (accent)
- grid: 2 columns
- reveal: one by one
- say:
### Key snapshot: volunteers
- items: Volunteers (accent) — Doubled
- bigger: Volunteers
- others: dim
- say: Our volunteers doubled.
### Key snapshot: teams normal
- layout: grid
- rows: Fundraising (accent) — Record amount raised, Programs (accent) — Reached 30 new villages | Volunteers (accent) — Doubled, Communications (accent)
- grid: 2 columns
- reveal: one by one
- say:
### Key snapshot: communications
- items: Communications (accent) — Launched the new website
- bigger: Communications
- others: dim
- say: Communications launched our new website.

== kl4-11-keep-pro-bright: row, row
# Choose your plan
Style: confident · Length: 40 s

## The plans
### Key snapshot: four plans
- layout: row
- items: Free, Pro, Team, Enterprise
- look: text · size: normal · reveal: one by one
- say:
  - There’s Free.
  - There’s Pro.
  - There’s Team.
  - And there’s Enterprise.
### Key snapshot: Pro sweet spot
- items: Pro
- others: dim
- say: Pro is the sweet spot for most small businesses.

== kl4-12-end-on-one-sentence: column, row, center
# Safety on the Line
Style: serious but human · Length: 50 s

## Common causes
### Key snapshot: accident causes
- layout: column
- items: Loose clothing, Skipped checks, Rushing
- reveal: one by one
- say:
  - Loose clothing can catch in machinery.
  - Skipped checks can leave hazards unnoticed.
  - Rushing can lead to mistakes.

## Safer habits
### Key snapshot: safety habits
- layout: row
- items: Tie back, Check twice, Slow down
- size: large · reveal: one by one
- say:
  - Tie back loose clothing.
  - Check twice before you start.
  - Slow down and work safely.

## The takeaway
### Key snapshot: final reminder
- layout: center
- items: No shortcut is worth an injury.
- others: dim · look: text · size: large · reveal: one by one
- say: No shortcut is worth an injury.
`;
