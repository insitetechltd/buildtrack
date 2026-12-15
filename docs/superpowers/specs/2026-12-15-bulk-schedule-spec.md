# Bulk schedule on web or tablet

**Date:** 2026-12-15
**Status:** Design spec. No build. No schema.
**Where it lives:** The web admin (`M-WEB-01`) or a tablet layout of that same screen. It does not go on the phone task dock.

## Who it is for

A project manager who already knows the jobs for a project and wants to put many of them on Taskr at once. The phone stays the place a worker takes a photo and moves one task. Planning a whole job happens at a desk or on a tablet.

Same-company rules stay as they are. The planner can only schedule tasks on a project they can already create tasks on. A partner company does not see another company’s plan. That wall is `M-AUTHZ-02` and is not redesigned here.

## What the screen does

One project is open. The screen is a table, not a form that repeats.

Each row is one top-level task:

| Column | Maps to |
| --- | --- |
| Title | `tasks.title` |
| Finish | `tasks.due_date` |
| Assignee | the same people the Create Task picker already offers |
| Share of project | `tasks.project_weight` (`M-WEIGHT-01`) |
| Location on site | `tasks.location_on_site` |

The planner can type rows, paste a block from a spreadsheet, or bring in a file. Save writes the rows as normal Taskr tasks. It does not create a second schedule that the phone has to learn.

A row with no assignee is allowed only if Create Task already allows it. A row with no title is refused. Share follows `M-WEIGHT-01`: whole numbers 1–100, top-level tasks only, and the project total cannot go over 100. The screen shows the same line the phone will show: `72% assigned · 28% still has no task`.

## What the first version does not do

Taskr is not a critical-path tool. The first version does not draw a Gantt, does not level resources, and does not store predecessors. A file that contains those fields is still imported. The extra fields are listed after import as “left out,” so the planner can see that dependencies did not come across.

There is no start-date column on a task today. Finish becomes the due date. A start date is a later schema decision, not part of this spec’s first build.

Issue reports are not rows on this screen. A report is still filed from the phone.

## File import

Two file types, in this order:

1. **MSPDI XML.** This is the file Project desktop writes with Save As → XML. It is text. A parser can read task name, start, finish, and percent complete without opening a binary `.mpp`.
2. **CSV.** Columns: title, finish, assignee email or name, share, location. This is the path when the planner does not have Project desktop.

A binary `.mpp` is not a practical import. Do not promise it.

After a file is read, nothing is written until the planner sees the table and confirms. Unknown assignees are flagged on the row and left blank. Dates that cannot be read are flagged. Share that would pass 100 is flagged, and those rows are not saved until the planner lowers them.

## Microsoft Project Server — viability (checked 2026-12-15)

A live connection from Taskr to Project Server is not a viable first version.

| Source | Can Taskr read it? |
| --- | --- |
| **Project Online** | No. Microsoft retired it on 30 September 2026. The Project Web App, the OData feed (`ProjectData`), and the REST / CSOM / JSOM APIs stopped with it. New tenants were already blocked from 1 April 2026. There is nothing to connect to. |
| **Project Server Subscription Edition** | Not from the app. Microsoft removed the Project OData reporting service. Reporting is the `pjrep` SQL schema, filled by snapshots. That is a database on the customer’s server, not an API the tablet can call. |
| **Project Server 2016 / 2019** | Extended support ended 14 July 2026. Those boxes can still expose the old OData feed if a customer has not turned them off. Building a product feature on an unsupported server is not the plan. |
| **Project desktop** | Still supported. The viable export is MSPDI XML, covered above. |
| **Microsoft Planner (Graph)** | A different product. Buckets and checklist items are not a Project schedule. Do not treat a Planner connection as a Project Server connection. |

If a customer still runs Project Server, the later phase is a job on their server that writes MSPDI or CSV, which this screen already imports. Taskr does not store their server password and does not call Project Web App.

## Build order when this is picked up

1. Table on the web spike (`cursor/m-web-01-spike-20261016`) for one project: add, edit, and save many tasks through the existing task create path.
2. CSV import into that table, with a confirm step.
3. MSPDI XML import into the same table. Map name and finish. List dependencies as left out.
4. Share of project column, only after `M-WEIGHT-01` is on `main` and the `project_weight` column exists on the destination.

Tablet is the same screen at a wide width. A separate tablet app is not required for the first version.

## Open point

This spec does not choose web versus a dedicated tablet shell. The web spike is the place to try the table, because that code already exists off `main`. A tablet shell is only needed if the table cannot be used on an iPad browser.
