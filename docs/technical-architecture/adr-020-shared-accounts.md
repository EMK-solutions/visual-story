# ADR-020: Organizations and workspaces from a shared package

**Status:** Accepted
**Date:** 2026-12-24

## Context

The first database draft had its own tables for tenants and their members. Nothing used them, and reading the members failed, because a policy of the table read the same table. Every member could change everything, also a viewer. A person could set the own plan. An error in the trigger at the sign-up blocked the sign-up.

Content needs a clear owner before stories move into the database. Invitations and limits will need the same tables.

## Decision

1. The account tables come from [`@emk/accounts`](https://github.com/EMK-solutions/shared-packages), a versioned release of the shared packages. Its command `emk-accounts copy` writes the SQL into `supabase/migrations/`. A copied file is never edited, and `pnpm lint` compares it with the package.
2. A person has an organization and a workspace. Both stay hidden while there is one of each.
3. Content belongs to the workspace, not to the organization and not to a person:

   | Table | Reads | Creates, changes, deletes |
   |---|---|---|
   | `presentations`, `smart_list_sources`, `slides`, `voice_configs` | Everybody in the workspace, also a guest | Workspace admin and member |
   | `published_presentations` | Workspace admin and member | Workspace admin and member |
   | `presentation_views` | Everybody in the workspace | Only the server |
   | `exports` | The person | The person adds, the server changes |

   An owner of the organization who is not in the workspace sees none of its content. Nobody moves a row to another workspace, also not by giving it another presentation: `update` is granted per column.
4. The workspace is created at the first use, not at the sign-up.
5. A profile holds only the name and the picture. Billing will belong to the organization.
6. The change is made of new migrations. The old files stay as they are, so a database that exists keeps its accounts.

## Alternatives

- **Own tables.** Invitations and limits would have to be built again here.
- **Only an organization.** Moving content into workspaces later is hard.
- **A trigger at the sign-up.** An error in it blocks the sign-up.
- **A stricter rule for deleting.** It protects nothing: a member who may change a presentation can already empty it.
- **Rewritten migrations.** Every local database would have to be reset.

## Consequences

- A change to the account tables is a release of the package, then a new copied file.
- The rules are tested on a real database with `pnpm test:db`, which needs Docker.
- The old local rows of presentations and lists are deleted, because their tenant is gone. Nothing in the product created such rows.
