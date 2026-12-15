# List sync and file cache — findings and plan

**Date:** 2026-12-02. Status revised 2026-12-03.
**Status:** The safe slice and the Phase 2 list behavior are in the working tree. Not committed. Phone proof is the evening of 2026-12-03. The sign-in owner-stamp fix was reviewed GO on 2026-12-03. The pre-existing `activityFeed.ts` typecheck error is deferred.
**Reviews:** Three plan reviews on 2026-12-02, all NO-GO on the first draft. Their must-fix items are folded into the plan below. A later review accepted the 8 MB list rail and rejected a saved list with no owner. The stamp fix was sent back on the same brief. Grok 4.6, GLM 5.2, and Kimi K2 all returned GO. No Critical or High must-fix. A foreign list can still paint for a moment before the check clears it. Logout’s disk wipe is not awaited. The next sign-in check is the backstop.

## What this is

One shared Supabase project holds every customer. Before this work, the phone asked for the whole company list while Taskr was on screen. Photos that had already been shown stayed on the phone. Documents did not. The task list was thrown away when the app was killed. The safe slice and the Phase 2 list behavior below change that. A new sign-in still downloads the whole list. That check is not a place to save data.

The desired rule is three limits at once. Database download stays as small as possible. Files on the phone stay inside **8 GB**. The app does not crash: the live task objects are never the thing written to disk, and file bytes are never pulled through a JavaScript string.

## The bill

Pro is HK$400 of product, and the Supabase plan under it is US$25 a month. That plan includes one Micro database, 100 GB of files, 250 GB of downloads, and unlimited API calls. Extra download past 250 GB is US$0.09 per GB.

Today’s invoice is about US$42 because three Micro instances are on: production, dev, and the dev preview branch `insite-sandbox`. The branch is about US$10 and is not covered by the US$10 compute credit. Quotas are under 1 percent. Edge Functions (65 calls) do not move the bill. The minute pull does not move today’s bill either. It is the thing that will, once a company is large and people are in the app.

There is no higher Supabase tier that hedges this. Team is US$599 and includes the same 250 GB, then the same US$0.09. The Pro spend cap stops the overage by refusing the download. It does not stop the hourly compute clock.

## What “the app is open” means

The minute pull runs only while Taskr is the app on screen (`AppState === 'active'`). A phone that still has the app loaded, or is locked, does not keep pulling. Coming back is one pull, not a catch-up of every missed minute.

The 15 seconds is how long the task list is treated as fresh. It is not a timer. The network pull is about once a minute, and only on screen.

## The 30-person, 1,000-project case

Steady use, as stated: 1,000 projects kept for 12 months, about 100 active in a month, 10 updates and 40 photos on each active project, 30 people. Photos are resized to a 1920 px JPEG and refused over 5 MB. Planning size is about 1 MB, so the library is about 48,000 files and about 48 GB. That fits inside 100 GB. Thirty people fit inside 100,000 monthly active users.

The cost that grows is the list, not the pictures.

Before this change, while the app is on screen, `DataRefreshManager` calls `fetchTasks`, `fetchProjects`, `fetchUserProjectAssignments`, and `fetchUsers`. `fetchTasks` loads every open task, then every assignment, every photo path, every star, and five days of activity. At this size that is about 15 MB, and the photo paths (`hydrateAttachmentsFromTaskFiles` for every task) are most of it. One phone on screen for an hour is about 60 of those, about 900 MB. Thirty phones, an hour a day, 22 work days, is about 590 GB of list download. With about 30 GB of real photo views, past the 250 GB allowance, that is about US$35 extra, about HK$270. The all-in Supabase bill is about US$60. If every update is still an open task, the pull is closer to 35 MB and the extra is about US$105.

Fifteen minutes a day on screen stays inside 250 GB. The API call count is not billed.

## Photos and documents

A full refresh reloads the shopping list. It does not reload the items.

| | After the first view | On a later refresh | If the database changes |
|---|---|---|---|
| Photo in the list or on the task | Kept on disk under the storage path (`cachePolicy="memory-disk"`, `cacheKey` is the path) | Path string only. The JPEG stays in the drawer | A new upload is a new path (`Date.now()` in the name, `upsert: false`). Only the new path is fetched |
| Photo opened full screen | Kept under the storage path (`FullScreenImageViewer` `cacheKey`) | Path string only. The JPEG stays | Same as a new path |
| PDF, xlsx, docx, other files | Kept in the 8 GB drawer when the tap succeeds (`TaskDetailFilesSection`) | Not part of the list refresh | A miss downloads once, then opens the local file. A failed download still opens the signed link in the browser |

The signed link is a one-hour permit. It is not the file. List photos, the full-screen photo, and a stored document use the path. An external link with no storage path still opens in the browser.

The open task list is saved as a bounded copy for the signed-in person. The live objects are not what gets written. Query meta is not saved. Archived tasks are not in that copy. A new sign-in, or a saved list with a missing or different owner, throws the copy away and downloads that person's list. Photo and document bytes already on disk are not part of that download. Logout clears the file drawer.

## What we want

Download a list row only when that row changed. Download a file only when its path is not already on the phone.

The phone keeps at most **8 GB** of files. That budget is photos, PDFs, spreadsheets, Word files, and the other evidence, plus the camera-roll thumbs the picker writes under the app. The task list is not part of the 8 GB. It has its own 8 MB ceiling in memory, measured as UTF-8 bytes of the saved copy. The installed app binary is not part of the 8 GB either.

Eight gigabytes holds the busy month. One hundred active projects at about 40 photos of 1 MB is about 4 GB. The 12-month library is about 48 GB, so the rest cannot stay on the phone. When the drawer would pass 8 GB, the files least recently opened are deleted. The next open of a deleted file downloads it once. A file still on the phone, and unchanged on the server, is not downloaded again.

An open counts as a use. Scrolling the list does not, or the cap would treat every flicked thumbnail as fresh.

A file removed on the server is deleted on the phone then, not when the cap fills. Logout clears the drawer. The cache is per app, so the next person on a shared phone would otherwise see the previous files and share the 8 GB.

Because uploads never replace an old object, “changed” for a file means a new storage path. The old path stays valid until the cap or a server delete removes the local copy.

## Plan

No schema. No new Supabase tier. Realtime stays. The 60-second timer stays and still runs only while the app is in front. The cursor is not written to disk by itself.

### List

A full `fetchTasks` is the company snapshot. It sets an in-memory flag and seeds two cursors from the server values it just applied: max `tasks.updated_at`, and max `task_activities.created_at`. `timestamp` on an activity is the phone’s clock and must not be the cursor. Logout clears the flag and both cursors. Removing one task does not.

The delta runs only when that flag is set. A non-empty list from a project-scoped fetch is not a snapshot.

Each delta, on the signed-in client:

1. Tasks with `updated_at >= cursor`, columns `id, updated_at, archived_at, deleted_at, cancelled_at` only.
2. Activities with `created_at >= cursor`, columns `task_id, created_at` only. An activity insert does not bump `tasks.updated_at`.

Ids already applied are skipped. Each remaining id is `fetchTaskById(id, true)`, so the 15-second task cache cannot return the previous copy. Evict only when the delta row is archived, deleted, or cancelled, or when the fetch is a real not-found. A dropped connection keeps the task and does not move the cursor past it. Those ids are tried again next minute.

If either query returns 1,000 rows, or one task’s activity read is cut off at 1,000, run a full `fetchTasks` and reseed. Do not replace a task’s history with a chopped page.

File paths stay on every full `fetchTasks`. Create and report photos are not all inside the five-day activity window. The minute tick no longer calls `fetchTasks`, so this hydrate is the cold start and the pull-to-refresh, not sixty times an hour.

The repair that rewrites tasks stuck at 100% stays on the full fetch only.

| Caller | Download |
|---|---|
| Minute tick, app in front | Delta, plus project membership. Membership has no live channel |
| Return to the app, and reconnect | Delta if a snapshot exists, otherwise full |
| Pull to refresh | Full. A separate argument from resume, because today foreground, reconnect, and pull-to-refresh all call `triggerRefresh({ force: true })` |
| Empty snapshot, project picker, admin, developer settings, after archive | Full, then reseed |

Projects and the user list leave the minute tick. They already have a live connection. Membership stays on the tick.

### Files

First time a photo or a document is needed, write the bytes straight to disk under the storage path. Do not read the file into a JavaScript string. Later opens read that copy. The full-screen photo uses the path, not the signed link. A PDF, spreadsheet, or Word file uses the same drawer instead of the browser’s temporary copy.

The drawer’s hard ceiling is 8 GB. Before a download that would pass it, delete least-recently-opened files until the new file fits. A single file over 8 GB cannot be cached. The list refresh does not walk the drawer and does not count as a use.

The camera-roll thumb folder (`library-thumbs`) counts toward the same 8 GB. When a new evidence file would pass the ceiling, the least recently opened evidence goes first, then the oldest thumbs. The picker’s in-memory list still stops at 200 thumbs. That memory list is separate from the disk ceiling.

### Saved list on disk

The live task objects stay unpersisted. Stringifying those objects, plus query meta, is what aborted Hermes during login. 150 ordinary tasks are about 169 KB. The copy that may be saved is a projection: the fields a row needs, file paths, and up to 20 notes, plus the two cursors and the snapshot flag. It is written only after a real company snapshot, and it is stamped with the signed-in person. Descriptions stay whole unless the copy would pass 8 MB. Past that, notes are dropped and descriptions are cut to 500 characters. If the rows alone cannot fit, nothing is saved and the snapshot flag is cleared, so the next open does one full fetch.

The next cold start uses that copy and then runs a delta. Pull-to-refresh still replaces the list from the server. A missing stamp, or a stamp for someone else, is not a snapshot. The phone drops it and does one full fetch. Logout clears the saved copy as well as the in-memory list. `clearStorage` is not awaited. The stamp check on the next sign-in is the backstop if the app is killed mid-logout. The screen can paint the hydrated rows for a moment before that check runs.

### Acceptance

- A minute with no writes does two queries and zero `fetchTaskById` calls.
- One new update downloads that task only. Its new file path is fetched once. Files already on the phone are not.
- Archive or soft-delete drops the task within a minute. A failed fetch does not.
- Pull-to-refresh still replaces the whole list. Resume and reconnect do not, once a snapshot exists.
- Killing the app and opening it, while the same person is still signed in, does not download the whole list when their stamped copy is present. It does when the copy is absent, unstamped, or stamped for someone else. A new sign-in always downloads the whole list.
- A delta of 1,000 or more rows falls back to a full fetch and reseeds the cursors.
- A document opened twice, with no new path and still inside the 8 GB, is read from the phone the second time.
- The full-screen photo of a file already on disk does not download it again after the signed link expires.
- The evidence drawer, including camera-roll thumbs, never grows past 8 GB. The files deleted to stay under the cap are the least recently opened.
- A file removed on the server is removed on the phone. Logout empties the drawer.
- The 100% repair does not run on the minute path.
- Create-photo paths are still on the task after a cold start.

### Files to change

Shipped in the safe slice:

- `src/components/FullScreenImageViewer.tsx` — cache key is the storage path
- `src/api/evidenceFileCache.ts` — path in, local file out, download only on a miss, 8 GB ceiling shared with `library-thumbs`, least-recently-opened purge, stream to disk
- `src/components/taskDetail/TaskDetailFilesSection.tsx` — a stored document opens the local file; a miss downloads, then opens; a failed download still opens the signed link in the browser
- `src/state/clearWorkspaceSession.ts` — logout, and any other workspace clear, deletes the document drawer

A path removed on the server is forgotten when a delta refresh loads that task and the path is no longer on it.

Phase 2 list behavior, in the working tree, not committed:

- `src/state/taskStore.supabase.ts` — snapshot flag, cursors, `syncTaskChanges`, forced single-task fetch, eviction rules, page-cap fallback, bounded persist
- `src/state/taskPersistBudget.ts` — 8 MB projection, owner stamp, fail closed when the signed-in person has no stamp or a different one
- `src/utils/DataRefreshManager.tsx` — minute tick and foreground call the delta; a foreign or unstamped list is dropped first; membership stays; projects and users leave the tick
- `src/utils/NetworkSyncManager.tsx` — reconnect uses the same delta-unless-no-snapshot rule
- `src/state/clearWorkspaceSession.ts` — logout clears the file drawer, the request coordinator, and the saved task list
- `src/__tests__/integration/syncManagers.test.tsx`, `src/state/__tests__/taskPersistBudget.test.ts`, `src/state/__tests__/taskStore.syncChanges.test.ts` — quiet minute expects a delta, pull-to-refresh still expects a full fetch, a missing stamp is not a match

Still open on 2026-12-03: phone proof that evening, and the pre-existing `activityFeed.ts` typecheck. The stamp-fix review is GO. The typecheck is not part of this slice.

### Checks

Safe slice: `src/api/__tests__/evidenceFileCache.test.ts`, `src/components/taskDetail/__tests__/TaskDetailFilesSection.test.tsx`, `src/state/__tests__/clearWorkspaceSession.test.ts`, and `npx tsc --noEmit`.

Phase 2 Jest so far is the targeted task-persist, sync-changes, workspace-clear, and sync-manager tests. `npm run test:tasks` as a whole script, and `npx tsc --noEmit`, are not the close gate. The typecheck failure is the pre-existing `activityFeed.ts` error and is deferred. No migration. Phone proof on the evening of 2026-12-03: two phones, one posts an update, the other sees that task only; reopen after a kill does not repeat the company download; open the same PDF twice and the second open does not hit Storage.

## Phase 2 — dev and test plan

This slice is the minute delta, the foreground and reconnect split, and the saved task list. The behavior is in the working tree as of 2026-12-03. It is not committed. The owner-stamp review is GO. Close still needs the phone proof that evening. The three plan reviews already returned NO-GO on the first draft. The rules below are the folded must-fix list. The build follows them. It does not reopen the rejected draft.

### Locked behavior

- A quiet minute does not call `fetchTasks`. It asks for task ids whose `updated_at` is at or after the task cursor, and activity rows whose `created_at` is at or after the activity cursor. The activity cursor is `created_at`, not the client `timestamp`.
- The delta task query selects `id, updated_at, archived_at, deleted_at, cancelled_at` only.
- Inclusive `>=` on both cursors. Skip ids already applied.
- A changed open task is loaded with `fetchTaskById(id, true)`.
- Evict only when that row is archived, deleted, or cancelled, or when the single-task fetch is a real not-found. A network error keeps the task and freezes the cursor past that id.
- A page of 1,000 or more rows is not applied. It triggers one full `fetchTasks(true)` and both cursors are reseeded from that fetch. Do not replace a task’s history with a truncated activity page. `mergeTask` replaces activities. `reconcileFetchedTasks` unions tasks.
- Both cursors are seeded from every full fetch and cleared in `clearWorkspaceSessionState`.
- A dedicated in-memory “company snapshot loaded” flag is set only by a full `fetchTasks`. Eviction does not clear it. Do not use `tasks.length`.
- Pull-to-refresh stays a full fetch. Existing tests that expect `fetchTasks(true)` on `{ force: true }` stay true for pull-to-refresh.
- Foreground resume and `NetworkSyncManager` reconnect use the delta once a snapshot exists, and a full fetch when it does not.
- The minute tick still calls `fetchUserProjectAssignments`. Projects and users leave the tick.
- `hydrateAttachmentsFromTaskFiles` stays on every full `fetchTasks`. The delta does not call full fetch, so it does not hydrate every path. The 5-day activity window does not carry every create or report photo path.
- The saved copy is the bounded projection in `taskPersistBudget.ts`, not an id-only index and not the live objects. It includes the row fields, file paths, and up to 20 notes, plus the two cursors, the snapshot flag, and the owner stamp. `partialize` keeps an existing stamp when auth has not rehydrated, and stamps the current person when auth has. If the copy is missing, over budget, unstamped, or stamped for someone else, the next open does one full fetch. A new sign-in always does.
- Do not persist a cursor without the list. Do not lengthen 60 seconds. No schema and no index in this slice.
- Stars may stay stale until the next full fetch.

### Dev loop

Use the same brief for every reviewer. Do not give one model a shorter prompt.

1. Planner writes the implementation notes against this section and names the files. No code in that pass.
2. Gate A. Two reviewers, different models, identical brief: what can fail at runtime that Jest will not see, and which acceptance rows below are unproven. Fold every Critical and High before the first code edit.
3. Builder. One behavior at a time, test first: cursor seed, then quiet delta, then single-task fetch, then eviction, then the refresh split, then the slim index. Stop and return to the plan if the persist shape or the refresh flag needs a new product choice.
4. Reviewer on the diff. Zero Critical, zero High before the slice is called implemented.
5. Test engineer runs the commands in the test plan. Failures go back to the builder.
6. Gate B. One reviewer who did not write the code sees only the change summary, the acceptance list, and the commands that ran. Any named unproven path (resume, reconnect, kill-and-reopen, a failed fetch, a 1,000-row page) is run before the slice is called done.
7. Quality judge. Close only on GO. The judge checks the folded NO-GO rules above, not a reread of the first draft.

### Test plan

Unit, in `src/state` task-store tests:

- A full fetch seeds both cursors and sets the snapshot flag. Evicting one task leaves the flag set.
- A quiet delta applies nothing and does not call `fetchTaskById`.
- One updated task calls `fetchTaskById(id, true)` once. The same id on the next tick is skipped.
- An archived, deleted, or cancelled row leaves the open list. A thrown fetch keeps the task and does not advance the cursor past it.
- A real not-found removes the task.
- A 1,000-row page does not merge. It calls `fetchTasks(true)` and reseeds both cursors.
- `clearWorkspaceSessionState` clears both cursors and the snapshot flag.
- The persisted slice contains the bounded list when a snapshot exists, and an empty list when it does not. A missing or different owner stamp is a miss. The next load is a full fetch.

Integration, in `src/__tests__/integration/syncManagers.test.tsx`:

- The unforced minute tick calls the delta, not `fetchTasks`, and still calls `fetchUserProjectAssignments`. It does not call `fetchProjects` or `fetchUsers`.
- Pull-to-refresh still calls `fetchTasks(true)`.
- Foreground and reconnect call the delta when the snapshot flag is set, and `fetchTasks(true)` when it is not.

Headed, after the unit and integration tests are green, on one simulator:

- Leave the app on screen for two quiet minutes. The task list does not reload from a full fetch.
- Post one update from a second session. The first phone shows that task only.
- Archive that task. It leaves the open list. Turn the network off and archive nothing. The task stays.
- Kill the app and reopen as the same person. The open list is their stamped copy, then a delta, not a full company download. Sign in as someone else and that copy is dropped before a full download.
- Pull to refresh still replaces the list.

Commands: `npm run test:tasks`, the sync-manager integration test, `npx tsc --noEmit`. No migration. No Maestro suite until the headed notes above pass.

## Cost after this

A phone on screen for an hour downloads about a megabyte when the company is active, and almost nothing when it is quiet, instead of about 900 MB. Cold start with a saved list is a delta. Thirty phones on a work month stay well inside 250 GB.

File bytes are paid once per path while the file sits inside the 8 GB. The busy month is about 4 GB, so current work stays. Opening evidence that the cap has already dropped is a second download of that one file. That is the bandwidth cost of the ceiling. It is not the 15 MB list repeated every minute.

## What to charge this client

Pro’s catalog is 12 projects, 800 entries a month, 30 GB, and 18 people, at HK$400. This client is 1,000 projects, about 1,000 updates a month, about 50 GB, and 30 people. Charge people on the existing seats, and charge the retained archive as its own line.

While the full list still downloads every minute, the archive line needs to be about HK$1,000 so an hour-a-day company is covered. People on top of Pro, with twelve extra workers, are HK$640. Together about HK$1,640 a month.

After this plan, the archive line can be HK$400. The same client is about HK$1,040 a month, and that HK$400 is margin. Bill the archive annually. One heavy month on a shared database is the whole organization’s 250 GB, and the spend cap would stop every other customer at the same time.

## Left out

- Do not lengthen the 60 seconds as the fix.
- Do not persist the cursor without the list.
- Do not persist the full task dump. The 8 GB is disk, not the Hermes heap.
- Do not let the evidence drawer grow without a ceiling. 8 GB is the ceiling.
- Do not move files to another database. At this size Supabase Storage is the right place, and it is already inside the 100 GB.
- Do not drop `insite-sandbox` as part of this change. That is an instance delete, about US$10 a month, and it is separate.
- Stars from another phone can wait until the next full fetch. No `task_stars` live channel, and a star does not bump `tasks.updated_at`.
- No index on `tasks.updated_at` in this slice. The filter can scan. Egress is the bill, not that scan.
