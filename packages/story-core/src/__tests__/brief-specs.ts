/**
 * The 18 briefs of KL2 and the 10 of KL3 (`docs/.../key-snapshot-layouts/tests/kl2-briefs.md`,
 * `kl3-briefs.md`; their captions are left out), each
 * written by hand as the spec its "Expect (v2)" describes, and the revised key
 * snapshot of each note. They show what the spec can say.
 */
export const BRIEF_SPECS: Readonly<Record<string, string>> = {
  'kl2-01-title-none-icons': `# Store flash
## In store
### Key snapshot: pictures
- layout: row
- items: Baskets (shopping-basket), Price tags (tag), Deliveries (truck)
- look: icon-top · size: large
- say:
  - Grab your baskets!
  - Check those price tags!
  - And watch for deliveries!`,

  'kl2-02-title-stays-above': `# Welcome
## Week one
### Key snapshot: week one
- layout: column
- title: Week one
- items: Laptop setup (laptop), Meet your buddy (users), Team lunch (utensils), Safety training (shield-check)
- say:
  - First, your laptop.
  - Then you meet your buddy.
  - There is a team lunch.
  - And safety training.`,

  'kl2-03-title-dropped-last': `# Quarterly close
## Close
### Key snapshot: steps
- layout: row
- title: Quarterly close
- items: Reconcile accounts, Review accruals, Sign off
- say:
  - Reconcile the accounts.
  - Review the accruals.
  - Sign off.
### Key snapshot: done
- layout: center
- items: Books closed on time
- look: text · size: hero
- say: The books closed on time.`,

  'kl2-04-columns-three-shifts': `# Ward shifts
## Shifts
### Key snapshot: shifts
- layout: columns
- columns: Morning [Handover, Medication round] | Afternoon [Patient visits, Paperwork] | Night [Observation rounds, Handover]
- say:
  - The morning shift.
  - It starts with the handover.
  - Then the medication round.
  - The afternoon.
  - Patient visits.
  - And paperwork.
  - The night shift.
  - Observation rounds.
  - And the handover.`,

  'kl2-05-columns-four-grades': `# School year
## Terms
### Key snapshot: terms
- layout: columns
- columns: Autumn [Settling in, Reading tests] | Winter [Science fair, School play] | Spring [Sports week, Class trip] | Summer [Exams, Graduation]
- say:
  - Autumn.
  - Settling in.
  - Reading tests.
  - Winter.
  - The science fair.
  - The school play.
  - Spring.
  - Sports week.
  - The class trip.
  - Summer.
  - Exams.
  - And graduation.`,

  'kl2-06-columns-now-next-later': `# Volunteers
## Plan
### Key snapshot: plan
- layout: columns
- columns: Now [Food drive, Weekend cleanup] | Next [Winter coat collection] | Later [Summer camp, School supplies, Annual gala]
- say:
  - Now.
  - The food drive.
  - The weekend cleanup.
  - Next.
  - Winter coats.
  - Later.
  - Summer camp.
  - School supplies.
  - And the gala.`,

  'kl2-07-widths-narrow-left': `# Triage
## Triage
### Key snapshot: opening
- layout: center
- items: How we triage tickets
- say: How we triage tickets.
### Key snapshot: rules
- layout: sidebar
- main: Inbox (inbox)
- items: Urgent outages first, Paying customers next, Bugs before questions, Escalate after two days
- widths: 20%, 80%
- say:
  - Urgent outages first.
  - Paying customers next.
  - Bugs before questions.
  - Older than two days gets escalated.`,

  'kl2-08-widths-third-two-thirds': `# Migration
## Servers
### Key snapshot: old and new
- layout: columns
- columns: Single server (server), Manual backups (hand), Slow deploys (snail) | Cloud cluster (cloud), Nightly backups (moon), Deploys in minutes (zap), Auto scaling (chart-line)
- widths: 33%, 67%
- say:
  - One server.
  - Manual backups.
  - Slow deploys.
  - Now a cloud cluster.
  - Nightly backups.
  - Deploys in minutes.
  - And auto scaling.`,

  'kl2-09-widths-wide-middle': `# Frame line
## Line
### Key snapshot: bands
- layout: columns
- columns: Raw steel | Cutting, Welding, Painting, Quality check | Finished frames
- widths: 25%, 50%, 25%
- say:
  - Raw steel comes in.
  - Cutting.
  - Welding.
  - Painting.
  - Quality check.
  - Finished frames go out.`,

  'kl2-10-rows-two-rows': `# Warehouse
## Zones
### Key snapshot: zones
- layout: grid
- rows: Dock, Sorting, Storage | Picking, Packing, Shipping
- say:
  - The dock.
  - Sorting.
  - Storage.
  - Picking.
  - Packing.
  - Shipping.`,

  'kl2-11-rows-uneven': `# Course map
## Topics
### Key snapshot: topics
- layout: grid
- rows: Algebra, Geometry | Functions, Probability, Statistics, Trigonometry
- say:
  - Algebra!
  - Geometry!
  - Functions.
  - Probability.
  - Statistics.
  - And trigonometry.`,

  'kl2-12-rows-thin-top-band': `# Release
## Release 4.2
### Key snapshot: release
- layout: grid
- rows: Release 4.2 (rocket) | Faster search (search), Dark mode (moon), Shared dashboards (layout-dashboard)
- heights: 15%, 85%
- say:
  - Release 4.2 is here.
  - Search is faster.
  - There is a dark mode.
  - And you can share dashboards.`,

  'kl2-13-grid-quadrants': `# Assessment
## Assessment
### Key snapshot: quadrants
- layout: grid
- items: Strengths [Loyal donors], Weaknesses [Small staff], Opportunities [New city grants], Threats [Rising costs]
- at: Strengths top-left, Weaknesses top-right, Opportunities bottom-left, Threats bottom-right
- reveal: one by one
- say:
  - Our strengths.
  - Loyal donors.
  - Our weaknesses.
  - A small staff.
  - Opportunities.
  - New city grants.
  - Threats.
  - Rising costs.`,

  'kl2-14-grid-one-top-right': `# Dashboard
## Tiles
### Key snapshot: tiles
- layout: grid
- items: Users (users), Revenue (banknote), Uptime (activity), Alerts (bell)
- at: Alerts top-right
- say:
  - Users.
  - Revenue.
  - Uptime.
  - And alerts.`,

  'kl2-15-grid-nine-centre': `# Customer
## Channels
### Key snapshot: nine
- layout: grid
- items: Customer (user), Ads, Email, Web, Phone, Mail, Chat, App, Store
- at: Customer center, Ads top-left, Email top, Web top-right, Phone right, Mail bottom-right, Chat bottom, App bottom-left, Store left
- say:
  - The customer!
  - Ads.
  - Email.
  - The web.
  - Phone.
  - Mail.
  - Chat.
  - The app.
  - And the store.`,

  'kl2-16-leftovers-gone': `# Risks
## Risks and fixes
### Key snapshot: risks
- layout: row
- items: Staff shortage (users), Supply delays (truck), Data outage (database)
- say:
  - Staff shortage.
  - Supply delays.
  - A data outage.
### Key snapshot: fixes
- layout: row
- items: Cross-training (repeat), Second supplier (factory), Daily backups (save)
- others: leave
- say:
  - Cross-training.
  - A second supplier.
  - Daily backups.`,

  'kl2-17-leftovers-logo-corner': `# Line 3 upgrade
## Upgrade
### Key snapshot: logo
- layout: center
- items: Northwind (factory)
- look: icon-label
- say: This is Northwind.
### Key snapshot: title
- layout: center
- title: Northwind
- items: Line 3 upgrade
- say: Line 3 gets an upgrade.
### Key snapshot: corner
- layout: grid
- items: Northwind
- at: Northwind bottom-right
- size: small
- say: Here is what changes.
### Key snapshot: upgrades
- layout: row
- items: New press (stamp), Sensors (radar), Safety gates (fence)
- others: keep
- say:
  - A new press.
  - Sensors.
  - And safety gates.`,

  'kl2-18-leftovers-replace-mid-scene': `# Fleet
## Routes
### Key snapshot: problems
- layout: row
- items: Late trucks (truck), Full depots (warehouse), Missing drivers (user-x)
- look: icon-top
- say:
  - Late trucks.
  - Full depots.
  - Missing drivers.
### Key snapshot: plan
- layout: center
- items: One shared route plan
- size: hero
- say: Here is what we do instead.`,

  'kl3-01-zoom-details-triage': `# Hospital patient flow
## Departments
### Key snapshot: departments
- layout: row
- items: Admissions (clipboard-list), Triage (heart-pulse), Radiology (scan-line), Pharmacy (pill)
- look: icon-top · size: large
- say:
  - Patients arrive at Admissions.
  - Then comes Triage.
  - Radiology takes the pictures.
  - And Pharmacy hands out the medicine.
### Key snapshot: triage
- via: zoom into Triage
- layout: column
- items: Check vitals, Assign a priority, Route to a bay
- say:
  - A closer look at Triage.
  - First, check the vitals.
  - Then assign a priority.
  - Then route to a bay.`,

  'kl3-02-zoom-title-services': `# IT services map
## Services
### Key snapshot: services
- layout: row
- items: Email (mail), Monitoring (activity), VPN (lock), Backups (database), Helpdesk (headphones)
- look: icon-top
- say:
  - Email.
  - Monitoring.
  - VPN.
  - Backups.
  - And the helpdesk.
### Key snapshot: monitoring
- via: zoom into Monitoring
- layout: column
- title: Monitoring
- items: Uptime checks, Alert rules, On-call rota
- look: text
- say:
  - So, monitoring.
  - Uptime checks.
  - Alert rules.
  - And the on-call rota.`,

  'kl3-03-zoom-alone-payroll': `# Payroll in focus
## Cost areas
### Key snapshot: cost areas
- layout: row
- items: Payroll (users), Cloud (cloud), Marketing (megaphone), Travel (plane)
- look: icon-top
- say:
  - Payroll.
  - Cloud.
  - Marketing.
  - Travel.
### Key snapshot: payroll
- via: zoom into Payroll
- layout: center
- items: Payroll
- size: hero
- say:
  - Payroll is 62 percent of total spend, the one number to watch this year.`,

  'kl3-04-zoom-sidebar-biology': `# Biology this term
## Units
### Key snapshot: units
- layout: row
- items: Cells (microscope), Genetics (dna), Ecology (leaf), Evolution (bird)
- look: icon-top
- say:
  - Cells.
  - Genetics.
  - Ecology.
  - And evolution.
### Key snapshot: genetics
- via: zoom into Genetics
- layout: sidebar
- main: Genetics
- widths: 25%, 75%
- items: DNA and genes, Inheritance, Mutations, A small lab on traits
- lines: no
- say:
  - We start with Genetics.
  - DNA and genes.
  - Inheritance.
  - Mutations.
  - And a small lab on traits.`,

  'kl3-05-move-on-warehouse': `# Operations review
## Logistics
### Key snapshot: warehouses
- layout: row
- items: Rotterdam (warehouse), Lyon (warehouse), Madrid (warehouse)
- look: icon-top
- say:
  - Rotterdam holds the most.
  - Lyon is half full.
  - Madrid is full.
### Key snapshot: routes
- via: move on
- layout: row
- title: Delivery routes
- items: North loop, Coast run, Mountain pass
- say:
  - Now the delivery routes.
  - The north loop.
  - The coast run.
  - The mountain pass.`,

  'kl3-06-move-on-keep-goal': `# Reforestation update
## Goal
### Key snapshot: goal
- layout: center
- items: Plant 10,000 trees
- size: hero
- say:
  - Our goal: plant ten thousand trees!
### Key snapshot: funding
- via: move on
- layout: row
- title: Plant 10,000 trees
- items: Schools (school), Local companies (building-2), Monthly donors (heart)
- look: icon-top
- say:
  - Who pays for that?
  - Schools!
  - Local companies!
  - And monthly donors!`,

  'kl3-07-move-on-retail-topic': `# Stores to online
## Retail
### Key snapshot: stores
- layout: row
- items: Berlin (store), Hamburg (store), Cologne (store)
- look: icon-top · size: large
- say:
  - Berlin.
  - Hamburg.
  - Cologne.
### Key snapshot: online shop
- via: move on
- layout: sidebar
- main: Online shop
- items: Same-day delivery (truck), Click and collect (shopping-bag)
- say:
  - Enough about the stores. The online shop.
  - Same-day delivery.
  - And click and collect.`,

  'kl3-08-back-lines-summary': `# Production lines
## Plant
### Key snapshot: lines
- layout: row
- items: Assembly (cog), Painting (paintbrush), Packaging (package)
- look: icon-top
- say:
  - Assembly.
  - Painting.
  - Packaging.
### Key snapshot: assembly
- via: zoom into Assembly
- say:
  - Assembly is the busiest.
### Key snapshot: after assembly
- via: back
- say:
  - Back to all three.
### Key snapshot: painting
- via: zoom into Painting
- say:
  - Painting is the slowest.
### Key snapshot: after painting
- via: back
- say:
  - Back to all three.
### Key snapshot: packaging
- via: zoom into Packaging
- say:
  - Packaging is doing fine.
### Key snapshot: after packaging
- via: back
- say:
  - Busy, slow, fine.`,

  'kl3-09-back-hr-pillars': `# How we work
## Pillars
### Key snapshot: pillars
- layout: row
- items: Hiring (user-plus), Growth (sprout), Wellbeing (heart), Pay (wallet)
- look: icon-top
- say:
  - Hiring.
  - Growth.
  - Wellbeing.
  - And pay.
### Key snapshot: growth
- via: zoom into Growth
- layout: row
- items: Mentoring (users), Learning budget (book-open)
- look: icon-top
- say:
  - Mentoring for everybody.
  - And a learning budget.
### Key snapshot: growth first
- via: back
- layout: row
- items: Hiring, Growth, Wellbeing, Pay
- widths: 20%, 40%, 20%, 20%
- size: hero
- say:
  - Four pillars, and Growth is the one to remember.`,

  'kl3-10-back-saas-whole': `# One platform
## Platform
### Key snapshot: platform
- layout: ring
- main: Platform (layers)
- items: Billing (credit-card), Reports (file-text), Alerts (bell), Users (users)
- say:
  - This is our platform.
  - Billing.
  - Reports.
  - Alerts.
  - Users.
### Key snapshot: reports
- via: zoom into Reports
- layout: row
- items: Excel (file-spreadsheet), PDF (file)
- look: icon-top
- say:
  - Reports go to Excel.
  - And to PDF.
### Key snapshot: whole platform
- via: back
- say:
  - Everything works together!`,
};

/** Per note: the brief, what it asks to change, as text in its spec before and after. */
export const BRIEF_NOTES: ReadonlyArray<{ id: string; edits: ReadonlyArray<[before: string, after: string]> }> = [
  { id: 'kl2-03-title-dropped-last', edits: [['- layout: center\n', '- layout: center\n- title: Quarterly close\n']] },
  {
    id: 'kl2-05-columns-four-grades',
    edits: [['[Sports week, Class trip] | Summer', '[Sports week, Class trip], Summer']],
  },
  { id: 'kl2-09-widths-wide-middle', edits: [['25%, 50%, 25%', '30%, 40%, 30%']] },
  {
    id: 'kl2-11-rows-uneven',
    edits: [
      ['Algebra, Geometry | Functions, Probability, Statistics, Trigonometry', 'Algebra, Geometry, Statistics | Functions, Probability, Trigonometry'],
      ['  - Functions.\n  - Probability.\n  - Statistics.\n', '  - Statistics.\n  - Functions.\n  - Probability.\n'],
    ],
  },
  { id: 'kl2-14-grid-one-top-right', edits: [['- at: Alerts top-right', '- at: Alerts top-left, Users top-right']] },
  { id: 'kl2-17-leftovers-logo-corner', edits: [['Northwind bottom-right', 'Northwind top-left']] },
  { id: 'kl3-04-zoom-sidebar-biology', edits: [['25%, 75%', '20%, 80%']] },
  {
    id: 'kl3-10-back-saas-whole',
    edits: [['- via: back\n', '- via: back\n- layout: ring\n- main: Platform\n- items: Billing, Reports, Alerts, Users\n- main-look: icon\n']],
  },
];
