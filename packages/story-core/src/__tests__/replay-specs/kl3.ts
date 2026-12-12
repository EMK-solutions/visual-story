/** From the run `kl6-kl3`. `index.ts` says how to read it. */
export const KL3 = `
== kl3-01-zoom-details-triage: row, zoom, column
# Hospital departments
Style: calm and factual · Length: 40 s

## Departments
### Key snapshot: departments
- layout: row
- items: Admissions (clipboard-list), Triage (heart), Radiology (search), Pharmacy (package)
- look: icon-top · size: large · reveal: one by one
- say:
  - Admissions manages patient intake.
  - Triage assesses patient priority.
  - Radiology provides imaging services.
  - Pharmacy manages medications.
### Key snapshot: triage steps
- via: zoom into Triage
- layout: column
- title: Triage (heart)
- items: Check vitals, Assign priority, Route to a bay
- look: text · reveal: one by one
- say:
  - Check the patient's vitals.
  - Assign a priority.
  - Route the patient to a bay.

== kl3-02-zoom-title-services: row, zoom, column
# IT Services
Style: relaxed · Length: 35 s

## Our services
### Key snapshot: five services
- layout: row
- items: Email (mail), Monitoring (chart-line), VPN (shield), Backups (database), Helpdesk (message-square)
- size: large · reveal: one by one
- say:
  - Email keeps messages moving.
  - Monitoring watches our systems.
  - VPN helps us connect securely.
  - Backups keep our data safe.
  - And Helpdesk is here when you need a hand.
### Key snapshot: monitoring details
- via: zoom into Monitoring
- layout: column
- title: Monitoring (chart-line)
- items: Uptime checks, Alert rules, On-call rota
- look: text · reveal: one by one
- say:
  - Let's take a closer look at Monitoring.
  - We check uptime.
  - We set alert rules.
  - And we keep an on-call rota.

== kl3-03-zoom-alone-payroll: column, zoom
# Board update
Style: formal · Length: 30 s

## Cost areas
### Key snapshot: cost areas
- layout: column
- items: Payroll, Cloud, Marketing, Travel
- look: text · size: normal · reveal: one by one
- say:
  - Payroll is one of our four biggest cost areas.
  - Cloud is another major cost area.
  - Marketing is also among our four biggest cost areas.
  - Travel rounds out the list.
### Key snapshot: payroll
- via: zoom into Payroll
- size: hero · reveal: one by one
- say: Payroll accounts for 62 percent of total spend, and it is the one number to watch this year.

== kl3-04-zoom-sidebar-biology: row, zoom, sidebar
# Term Units
Style: friendly · Length: 60 s

## The term ahead
### Key snapshot: four units
- layout: row
- items: Cells (circle), Genetics (dna), Ecology (leaf), Evolution (trending-up)
- say:
  - First up, Cells.
  - Next up, Genetics.
  - Then, Ecology.
  - And we’ll finish with Evolution.
### Key snapshot: Genetics topics
- via: zoom into Genetics
- layout: sidebar
- main: Genetics (dna)
- main-look: icon-bare
- items: DNA and genes, Inheritance, Mutations, Lab on traits
- widths: 20%, 80%
- look: text · lines: no
- say:
  - Let’s take a closer look at Genetics.
  - We’ll explore DNA and genes.
  - We’ll see how inheritance works.
  - We’ll look at mutations.
  - And we’ll do a small lab on traits.

== kl3-05-move-on-warehouse: row, travel, column
# Operations review
Style: brisk and businesslike · Length: 45 s

## Warehouses
### Key snapshot: warehouse capacity
- layout: row
- items: Rotterdam — Capacity, Lyon — Capacity, Madrid — Capacity
- reveal: one by one
- say:
  - Let's review capacity at Rotterdam.
  - Let's review capacity at Lyon.
  - Let's review capacity at Madrid.

## Delivery routes
### Key snapshot: main routes
- via: move on
- layout: column
- title: Delivery routes
- items: North loop, Coast run, Mountain pass
- reveal: one by one
- say:
  - Now, let's review delivery routes.
  - North loop.
  - Coast run.
  - Mountain pass.

== kl3-06-move-on-keep-goal: center, travel, grid
# Plant 10,000 Trees
Style: energetic · Length: 50 s

## The goal and the funding
### Key snapshot: the goal
- layout: center
- items: Plant 10,000 trees
- look: text · size: hero · reveal: one by one
- say: Our goal: plant ten thousand trees!
### Key snapshot: funding sources
- via: move on
- layout: grid
- items: Plant 10,000 trees, Schools, Local companies, Monthly donors
- grid: 2 columns
- at: Plant 10,000 trees top-left
- look: text · size: small · reveal: one by one
- say:
  - Now, here are the three funding sources!
  - Schools are one source.
  - Local companies are another.
  - And monthly donors make up the third.

== kl3-07-move-on-retail-topic: row, travel, sidebar
# Retail update
Style: casual · Length: 40 s

## Retail update
### Key snapshot: current stores
- layout: row
- items: Berlin (building-2), Hamburg (building-2), Cologne (building-2)
- look: icon-top · size: large · reveal: one by one
- say:
  - First up, our stores in Berlin.
  - We’re also in Hamburg.
  - And Cologne.
### Key snapshot: online launches
- via: move on
- layout: sidebar
- main: Online Shop
- main-look: text
- items: Same-day delivery, Click and collect
- bigger: Online Shop
- look: text · lines: no · reveal: one by one
- say:
  - Right, enough about the stores—let’s slide over to the online shop.
  - We’re launching same-day delivery.
  - And click and collect.

== kl3-08-back-lines-summary: row, zoom, back, zoom, back, zoom, back, row
# Production Lines
Style: dry and to the point · Length: 90 s

## Production lines
### Key snapshot: all lines
- layout: row
- items: Assembly (settings), Painting (paintbrush), Packaging (package)
- look: icon-top · size: large · reveal: one by one
- say:
  - Assembly.
  - Painting.
  - Packaging.
### Key snapshot: assembly
- via: zoom into Assembly
- title: Assembly (settings)
- say: Assembly is the busiest.
### Key snapshot: all lines
- via: back
- say:
### Key snapshot: painting
- via: zoom into Painting
- title: Painting (paintbrush)
- say: Painting is the busiest.
### Key snapshot: all lines
- via: back
- say:
### Key snapshot: packaging
- via: zoom into Packaging
- title: Packaging (package)
- say: Packaging is the busiest.
### Key snapshot: all lines
- via: back
- say:
### Key snapshot: summary
- layout: row
- items: Assembly (settings) — busy, Painting (paintbrush) — slow, Packaging (package) — fine
- look: icon-top · size: large · reveal: one by one
- say:
  - Assembly is busy.
  - Painting is slow.
  - Packaging is fine.

== kl3-09-back-hr-pillars: row, zoom, sequence, back, row
# Welcome to the team
Style: friendly · Length: 55 s

## How we work
### Key snapshot: four pillars
- layout: row
- items: Hiring, Growth, Wellbeing, Pay
- look: text · size: large · reveal: one by one
- say:
  - We’re so glad you’re here. Hiring is how we bring great people together.
  - Growth is how you keep learning and moving forward.
  - Wellbeing matters, too—we want you to feel supported.
  - And Pay should be clear and fair.
### Key snapshot: growth
- via: zoom into Growth
- layout: sequence
- title: Growth
- items: Mentoring, Learning budget
- direction: across · look: text · size: normal · reveal: one by one · lines: yes
- say:
  - Let’s take a closer look at Growth.
  - You’ll have mentoring to help you along.
  - And a learning budget to explore what’s next.
### Key snapshot: growth to remember
- via: back
- layout: row
- items: Hiring, Growth, Wellbeing, Pay
- bigger: Growth
- look: text · size: large · reveal: one by one
- say: And Growth is the one I want you to remember.

== kl3-10-back-saas-whole: ring, zoom, sidebar, back, ring
# Product Demo
Style: upbeat · Length: 45 s

## The platform
### Key snapshot: platform overview
- layout: ring
- main: Platform (layers)
- items: Billing (wallet), Reports (chart-column), Alerts (bell), Users (users)
- say:
  - Billing
  - Reports
  - Alerts
  - Users
### Key snapshot: reports exports
- via: zoom into Reports
- layout: sidebar
- main: Reports (chart-column)
- items: Excel, PDF
- look: text
- say:
  - It exports to Excel.
  - And PDF.
### Key snapshot: whole platform
- via: back
- layout: ring
- main: Platform (layers)
- items: Billing (wallet), Reports (chart-column), Alerts (bell), Users (users)
- bigger: Platform
- reveal: together
- say: Everything works together.
`;
