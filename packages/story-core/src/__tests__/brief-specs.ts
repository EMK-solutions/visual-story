/**
 * The 18 briefs of KL2 (`docs/.../key-snapshot-layouts/tests/kl2-briefs.md`), each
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
];
