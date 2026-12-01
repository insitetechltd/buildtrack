# R01 Report-to — seed / filter mismatch (2026-12-01)

**Status:** Prepare-only. No filter change without Tristan GO. No headed Maestro tonight.

## Product rule (main tip `18b8d7f` / feature `f496d0e`)

Report create requires a PM recipient. UI label: **Report to**. Validation:
`validation.reportRecipientRequired` → “Choose who to report this issue to”.

Picker membership (`useCreateTaskViewAdapter.ts`):

```ts
projectMembers.filter((member) =>
  isReportRecipientRole(resolveAssigneeRoleFromUser(member)),
);
```

`isReportRecipientRole` (`taskDelegationPermissions.ts` ~L103–108) accepts only
exact `"manager"` or `"supervisor"` after `normalizeAssigneeRoleKey` (lowercase).
Company admins are excluded on purpose.

`resolveAssigneeRoleFromUser` prefers `systemPermission`, then legacy `role`.
It does **not** consult `deployable_seat` or `project_role`.
(`resolveAssigneeCandidateRoleFromUser` maps seat-class `pm` → `"manager"`, but
Report-to does not use that helper.)

## Dual-user / Stage D seed (live DEV probe 2026-12-01)

| User | Email | `system_permission` | `deployable_seat` | Project A `project_role` |
| --- | --- | --- | --- | --- |
| John Manager A | `john.managera@test.com` | **`member`** | **`pm`** | `lead_project_manager` |
| Alice Worker A1 | `alice.workera1@test.com` | `member` | `worker` | `worker` |
| Carol Admin A | `carol.admina@test.com` | `admin` | `worker` | (CA; not a Report-to recipient) |

SoT seed: `scripts/supabase/seed-dev-qa-after-parity.cjs` (John =
`system_permission: "member"`, `deployable_seat: "pm"`).
`ensure-dual-user-project-data.cjs` only repairs UPA rows; it does not set seat.

## Consequence

Under the current filter, **John does not appear** in Alice’s Report-to picker
on Project A. Carol is admin → also excluded. There is **no** dual-user seed
member who satisfies `manager|supervisor` systemPermission on that project.

`maestro/flows/report/R01-alice-create-report.yaml` now opens
`create-task__assignee-picker-trigger` and taps
`create-task__assignee-option-john-managera-at-test-com` before submit so the
flow matches product once a GO path lands. Headed prove will stall on that
option until then.

## GO options (do not implement in this amend)

1. **Filter** — Report-to uses seat-aware candidate role
   (`resolveAssigneeCandidateRoleFromUser` / `seatClassForUser` → pm), keeping
   CA excluded; or
2. **Seed** — Stage D John `system_permission=manager` (or `supervisor`) while
   remaining a field PM (may conflict with CA-vs-field seat assumptions in
   `documentation/MAINTABS_UX_CHECKLIST.md`).

Do **not** widen `REPORT_RECIPIENT_ROLES` to `lead_project_manager` /
`project_manager` / seat slug `pm` without explicit GO.

## Related

- Leave PR #40 (Team Queue / reported-in-New) unmerged — conflicts with
  required-PM + Active listing on current main.
- R01-carol-resolve may keep Carol as resolver (CA resolve ≠ Report-to recipient).
