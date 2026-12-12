/** From the run `kl6-kl2`. `index.ts` says how to read it. */
export const KL2 = `
== kl2-01-title-none-icons: row
# Store staff clip
Style: energetic · Length: 25 s

## Store staff
### Key snapshot: store essentials
- layout: row
- items: Baskets (shopping-basket), Price tags (tag), Deliveries (truck)
- look: icon-top · size: large · reveal: one by one
- say:
  - Baskets!
  - Price tags!
  - Deliveries!

== kl2-02-title-stays-above: column
# Week one
Style: friendly · Length: 35 s

## Your first week
### Key snapshot: week one
- layout: column
- title: Week one
- items: Laptop setup, Meet your buddy, Team lunch, Safety training
- reveal: one by one
- say:
  - First, we’ll get your laptop set up.
  - Then, you’ll meet your buddy.
  - There’ll be a team lunch, too.
  - And we’ll wrap up with safety training.

== kl2-03-title-dropped-last: sequence, center
# Quarterly close
Style: dry and brief · Length: 40 s

## First part
### Key snapshot: close steps
- layout: sequence
- title: Quarterly close
- items: Reconcile accounts, Review accruals, Sign off
- direction: across · reveal: one by one · lines: yes
- say:
  - Reconcile accounts.
  - Review accruals.
  - Sign off.

## Close complete
### Key snapshot: books closed
- layout: center
- title: Quarterly close
- items: Books closed on time
- look: text · size: hero · reveal: one by one
- say: Books closed on time.

== kl2-04-columns-three-shifts: columns
# Ward Routine
Style: calm · Length: 45 s

## The shifts
### Key snapshot: shift routine
- layout: columns
- columns: Handover, Medication round | Patient visits, Paperwork | Observation rounds, Handover
- headers: Morning, Afternoon, Night
- reveal: one by one
- say:
  - The morning shift begins with handover.
  - Then comes the medication round.
  - In the afternoon, there are patient visits.
  - After that, the paperwork gets done.
  - At night, nurses make observation rounds.
  - The night shift ends with handover.

== kl2-05-columns-four-grades: columns
# The school year
Style: warm and unhurried · Length: 50 s

## The school year
### Key snapshot: term highlights
- layout: columns
- columns: Settling in, Reading tests | Science fair, School play | Sports week, Class trip, Exams, Graduation
- headers: Autumn, Winter, Spring and Summer
- reveal: one by one
- say:
  - Autumn is a time for settling in.
  - And for reading tests.
  - Winter brings the science fair.
  - And the school play.
  - In Spring, there’s sports week.
  - And a class trip.
  - Summer brings exams.
  - And then, graduation.

== kl2-06-columns-now-next-later: columns
# Volunteer Update
Style: friendly · Length: 30 s

## Volunteer update
### Key snapshot: volunteer plans
- layout: columns
- columns: Food drive, Weekend cleanup | Winter coat collection | Summer camp, School supplies, Annual gala
- headers: Now, Next, Later
- reveal: one by one
- say:
  - The food drive is happening now.
  - Join us for the weekend cleanup.
  - Next up is the winter coat collection.
  - Later, we have summer camp.
  - We’ll collect school supplies, too.
  - And our annual gala is coming up.

== kl2-07-widths-narrow-left: center, sidebar
# How we triage tickets
Style: calm and clear · Length: 40 s

## Ticket triage
### Key snapshot: opening
- layout: center
- items: How we triage tickets
- look: text · size: hero · reveal: one by one
- say: How we triage tickets.
### Key snapshot: triage rules
- layout: sidebar
- main: Inbox (inbox)
- main-look: icon-bare
- items: Urgent outages first, Paying customers next, Bugs before questions, Older than two days: escalate
- widths: 20%, 80%
- look: text · reveal: one by one · lines: no
- say:
  - Urgent outages first.
  - Paying customers next.
  - Bugs before questions.
  - Anything older than two days gets escalated.

== kl2-08-widths-third-two-thirds: compare
# Quick IT update
Style: informal · Length: 35 s

## Old and new setup
### Key snapshot: setup comparison
- layout: compare
- columns: Single server, Manual backups, Slow deploys | Cloud cluster, Nightly backups, Deploys in minutes, Auto scaling
- headers: Old setup, New setup
- widths: 33%, 67%
- reveal: one by one
- say:
  - The old setup runs on a single server.
  - Backups are manual.
  - Deploys are slow.
  - The new setup runs on a cloud cluster.
  - Backups happen nightly.
  - Deploys take minutes.
  - And it scales automatically.

== kl2-09-widths-wide-middle: columns
# Plant walkthrough
Style: steady and factual · Length: 45 s

## Plant walkthrough
### Key snapshot: plant stages
- layout: columns
- columns: Raw steel | Cutting, Welding, Painting, Quality check | Finished frames
- widths: 30%, 40%, 30%
- look: text
- say:
  - The process starts with raw steel.
  - The steel is cut.
  - The pieces are welded.
  - The frames are painted.
  - Each frame receives a quality check.
  - Finished frames leave the plant.

== kl2-10-rows-two-rows: grid
# Warehouse Zones
Style: upbeat · Length: 40 s

## Building zones
### Key snapshot: six zones
- layout: grid
- rows: Dock, Sorting, Storage | Picking, Packing, Shipping
- headers: Inbound, Outbound
- grid: 3 columns
- reveal: one by one
- say:
  - Inbound starts at the dock.
  - Then items move to sorting.
  - Next, they go into storage.
  - Outbound begins with picking.
  - Then items are packed.
  - Finally, they’re ready for shipping.

== kl2-11-rows-uneven: grid
# Course Overview
Style: enthusiastic · Length: 45 s

## Course overview
### Key snapshot: course topics
- layout: grid
- rows: Algebra, Geometry, Statistics | Functions, Probability, Trigonometry
- size: large · reveal: one by one
- say:
  - Let’s kick things off with Algebra!
  - And Geometry is right alongside it.
  - We’ll make sense of data with Statistics.
  - Next up, Functions!
  - Then we’ll explore Probability.
  - And we’ll finish this lineup with Trigonometry!

== kl2-12-rows-thin-top-band: grid
# Release 4.2
Style: brisk and cheerful · Length: 30 s

## Release 4.2
### Key snapshot: new features
- layout: grid
- rows: Release 4.2 (rocket) | Faster search, Dark mode, Shared dashboards
- heights: 20%, 80%
- size: normal · reveal: one by one
- say:
  - Release 4.2 is here.
  - Search is faster.
  - Dark mode is here.
  - And now you can share dashboards.

== kl2-13-grid-quadrants: grid
# Strengths and Weaknesses Assessment
Style: formal · Length: 50 s

## Assessment
### Key snapshot: four quadrants
- layout: grid
- items: Strengths [Loyal donors], Weaknesses [Small staff], Opportunities [New city grants], Threats [Rising costs]
- grid: 2 columns
- at: Strengths top-left, Weaknesses top-right, Opportunities bottom-left, Threats bottom-right
- reveal: one by one
- say:
  - Our strengths are loyal donors.
  - Our weakness is a small staff.
  - Our opportunity is new city grants.
  - Our threat is rising costs.

== kl2-14-grid-one-top-right: grid
# Dashboard
Style: casual · Length: 30 s

## Dashboard
### Key snapshot: dashboard tiles
- layout: grid
- items: Alerts, Users, Revenue, Uptime
- grid: 2 columns
- at: Alerts top-left, Users top-right
- look: box · size: normal · reveal: one by one
- say:
  - We’ll start with Alerts, right where your eyes go first.
  - Here’s the Users tile.
  - Next up, Revenue.
  - And there’s Uptime.

== kl2-15-grid-nine-centre: grid
# Retail Strategy
Style: energetic · Length: 45 s

## Reach the customer
### Key snapshot: reach channels
- layout: grid
- items: Customer, Ads, Email, Web, Store, App, Chat, Phone, Mail
- grid: 3 columns
- at: Customer center, Ads top-left, Email top, Web top-right, Store right, App bottom-right, Chat bottom, Phone bottom-left, Mail left
- look: text · reveal: one by one
- say:
  - Customer comes first.
  - Reach them with Ads.
  - Then Email.
  - And Web.
  - Meet them in Store.
  - Connect through the App.
  - Start a conversation in Chat.
  - Give them a call.
  - And reach them by Mail.

== kl2-16-leftovers-gone: row, travel, row
# Clinic Operations Review
Style: serious · Length: 55 s

## Risks
### Key snapshot: three risks
- layout: row
- items: Staff shortage, Supply delays, Data outage
- reveal: one by one
- say:
  - Staff shortage is a risk.
  - Supply delays are a risk.
  - Data outage is a risk.

## Answers
### Key snapshot: three fixes
- via: move on
- layout: row
- items: Cross-training, Second supplier, Daily backups
- reveal: one by one
- say:
  - Now we talk about the answers.
  - The answer is cross-training.
  - The answer is a second supplier.
  - The answer is daily backups.

== kl2-17-leftovers-logo-corner: center, center, grid, row
# Plant manager update
Style: plain and direct · Length: 50 s

## Part one
### Key snapshot: logo
- layout: center
- items: Northwind
- look: text · size: hero · reveal: one by one
- say: Northwind.
### Key snapshot: upgrade title
- layout: center
- title: Line 3 upgrade
- items: Northwind
- look: text · size: hero · reveal: one by one
- say: This is the Line 3 upgrade.

## Part two
### Key snapshot: logo corner
- layout: grid
- title: Line 3 upgrade
- items: Northwind
- at: Northwind top-left
- look: text · size: small · reveal: one by one
- say:
### Key snapshot: upgrades
- layout: row
- title: Line 3 upgrade
- items: New press, Sensors, Safety gates
- others: keep · look: text · size: large · reveal: one by one
- say:
  - First, the new press.
  - Next, sensors.
  - And safety gates.

== kl2-18-leftovers-replace-mid-scene: row, center
# Logistics team call
Style: relaxed · Length: 45 s

## Today's problem
### Key snapshot: today's problems
- layout: row
- items: Late trucks (truck), Full depots (building-2), Missing drivers (user)
- look: icon-top · size: large · reveal: one by one
- say:
  - Late trucks are holding us up.
  - The depots are full.
  - And we're short on drivers.
### Key snapshot: shared plan
- layout: center
- items: One shared route plan
- look: text · size: hero · reveal: one by one
- say: Here is what we do instead.
`;
