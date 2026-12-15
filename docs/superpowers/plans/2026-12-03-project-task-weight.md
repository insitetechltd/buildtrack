# Project share on a task

**Date:** 2026-12-03
**Status:** Plan for review. No code. No schema apply.
**Slot:** User-ordered on 2026-12-15, ahead of leaving EAS. The column is a Human Gate before any live SQL.

## What the client asked for

On a project whose tasks are known up front, each task can carry a percent of that project. As those tasks move forward, the project itself has a completion percent.

## Two different percents

The app already has task completion. The dock circle, the “50% complete” line, and `tasks.completion_percentage` answer “how far is this job?”

The new field answers “how much of the project is this job?” Call it **share of project**. Store it as `project_weight` on the task. It is a whole number from 1 to 100, or empty. Empty means this task is not part of the plan. Zero is not stored. A zero would look like a planned share and add nothing.

These two numbers stay on different controls. The worker’s completion circle does not change the share. The share is edited with the rest of the task, by the same people who can already edit the title and the due date.

## How the project percent is calculated

The project total is always 100. A task with a share keeps that share. A task with no share splits the remaining percent equally with the other tasks that also have no share.

For every task that has a share, is not cancelled, and is not deleted:

`points = share × task completion / 100`

Project completion is the sum of those points.

Worked example:

| Task | Share | Task completion | Points |
| --- | --- | --- | --- |
| Slab | 40 | 50% | 20 |
| Steel | 30 | 100% | 30 |
| Facade | 30 | 0% | 0 |

The project is 50% complete, and 100% of it is on tasks.

Ten tasks and no shares: each carries 10%. One of them finished and the other nine not started: the project is 10%.

Ten tasks, one share set to 50%, and that task finished: the other nine each carry 50/9, which is 5.56%. If those nine are also finished, the project is 100%. If only the 50% task is finished, the project is 50%.

If every task already has a share and those shares add up to less than 100, the gap stays work with no task. The equal split only covers tasks that exist and have no share. Slab at 40 and half done, plus Steel at 30 and finished, with no other task, is still 50% of the project, and 30% has no task yet.

Archived tasks still count. Finishing a task and then archiving it must not drop the project percent. Cancel and delete release that task’s share back to “no task yet.”

A project with tasks and no shares still has a percent: the 100 is split across those tasks, then each slice is multiplied by that task’s completion. No tasks, or every counted task at 0% completion, shows 0%.

The number is computed on the phone from tasks already loaded. It is not a column on the project, and it is not a new query. A share edit updates that task, so the existing minute change-check picks up that one task and the phone adds the points again.

## Which tasks can hold a share

Share sits on a top-level task only. A subtask has a parent, and the parent’s task completion is what moves the project. Giving the child its own share would count the same work twice.

This slice does not change how a parent’s own completion is set. Children do not roll up into the parent by themselves. The person who owns the plan sets the parent’s completion, as they do today, and that completion carries the parent’s share into the project.

Issue reports stay out of the plan until someone turns a report into a task. A report row does not get a share field.

## Form

Create Task and Edit Task are the same screen (`CreateTaskScreen`).

Add an optional field, **Share of project**, after Priority. Whole numbers only. Fat-finger entry: the field shows the number large, with minus and plus, and still accepts a typed number.

Under the field, one line for the selected project:

`72% assigned · 28% still has no task`

Saving is refused when this task’s share would push the assigned total over 100. The line names the overflow. Lowering another task’s share, or lowering this one, is how the plan gets back to 100.

The field is hidden when the task has a parent, and hidden on the report-to form. Edit loads the saved share. Clearing the field removes the share.

## Reporting

The reporting surface is `ReportsScreen`, the Insights list. It is not the issue-report reply box on a task.

The green hero gains the project line when the selected project has any share:

`50% of this project · 30% still has no task`

Each task row already shows “50% complete”. A task with a share also shows “40% of project” on that same row, in words, so the two percents cannot be read as the same thing.

The date filter on this screen does not change the project percent. The percent is the whole plan, not the tasks that happen to fall in the selected dates. The rows below the hero can stay date-filtered. The hero number does not.

## Activity and tasks

Activity is `DashboardScreen`. Tasks is `TasksScreen`. Both use the open project.

When that project has any share, the header shows the same project line as Reports. One sentence, same words, so the three screens cannot drift.

A task row that has a share shows “40% of project” as a fixed label. The activity card keeps today’s completion label for the latest event (“50% complete”). That label stays the task’s progress. It does not become the share.

Opening the task, `TaskDetailInfoCard` gains a row **Share of project**. Edit uses the same form field. The completion dock is unchanged.

When someone sets or changes a share, the task activity list gets one line: “Share of project set to 40% by {name}.” Clearing it says the share was removed. That line does not move task completion.

## Data

One nullable integer on `tasks`:

`project_weight` from 1 to 100, or null.

Check constraint. No default other than null. No index in this slice. No project table change. No RLS change: whoever can update the task can update this column.

Human Gate before the SQL runs on dev or production. The app must not write the column on a database that does not have it. A write against a missing column is the existing `42703` / `PGRST204` failure. Ship the migration on the destination before a binary that sends the field. Until both destinations have the column, the write stays behind the same deferred-column strip the store already uses for unknown task columns.

The saved on-phone task copy (`taskPersistBudget.ts`) includes `projectWeight`, or a restart would drop the share until the next full download.

## Build order

1. Pure function and tests. Given a list of tasks, return the project percent, the assigned percent, and whether the line should show. Cases: partial credit, missing tasks, archive still counts, cancel and delete release the share, no shares hides the line, subtasks are ignored, two projects do not mix.
2. Type, store read, store write, and the on-phone copy. No screen yet.
3. Create and Edit field, the assigned line, and the refuse-over-100 rule.
4. Task detail row, and the activity line when the share changes.
5. Activity header, Tasks header, task-row label, Reports hero, Reports row.

Each step keeps today’s completion circle and today’s “% complete” words meaning task progress.

## Proof

- Unit tests on the pure function and on create/edit refusing a total over 100.
- Adapter tests: Reports hero, task row, and task detail render both phrases when a share exists, and render neither project phrase when no task has a share.
- `npm run test:tasks` for the store mapping.
- Typecheck. The existing `activityFeed.ts` `completionPercentage` error is a separate fix and is not this slice’s close.
- After the Human Gate and the destination migration: one headed pass on Create, Task detail, Activity, Tasks, and Reports. Confirm a subtask has no share field, a second project’s tasks do not move this project’s number, and pull-to-refresh keeps the share.

## Left out

- Rolling child completion up into the parent.
- A share on a subtask.
- Requiring the plan to equal 100 before the project percent appears.
- Counting a task only when it reaches 100% or only when a reviewer accepts it. This plan gives partial credit from the task completion the app already stores.
- A chart of the project percent over time.
- A stored project-completion column.
- Billing. `billingStatus` stays a money flag. It is not a weight.
- Issue-report close, multi-company membership, and the minute-sync work already in the tree.

## Assumption to reject in review

Partial credit against a fixed 100, with the unassigned remainder shown as not done, is the rule. The other rule is “a task adds its whole share only when that task is 100% complete.” Say so if the client wants the second rule. The screens and the column stay the same. Only the points line in the pure function changes.
