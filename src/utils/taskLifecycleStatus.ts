import type { TaskStatus } from "@/types/buildtrack";

/** Signed-off work (approved path). */
export function isCompletedLifecycleStatus(status: TaskStatus | string | undefined): boolean {
  return status === "approved" || status === "completed" || status === "done";
}

/** Field issue awaiting PM triage. */
export function isTriageStatus(status: TaskStatus | string | undefined): boolean {
  return status === "reported";
}

/** Report closed without promotion (audit retained). */
export function isResolvedReportStatus(status: TaskStatus | string | undefined): boolean {
  return status === "resolved" || status === "dismissed";
}

/** @deprecated Prefer isResolvedReportStatus */
export function isDismissedStatus(status: TaskStatus | string | undefined): boolean {
  return isResolvedReportStatus(status);
}

/**
 * Endpoints that may be decluttered via Archive dock / swipe.
 * Approved sign-off + resolved reports + declined (no rework chosen).
 */
export function isArchivableLifecycleStatus(
  status: TaskStatus | string | undefined,
): boolean {
  return (
    isCompletedLifecycleStatus(status) ||
    isResolvedReportStatus(status) ||
    status === "declined"
  );
}

type ReportActivityLike = {
  activityType?: string | null;
  userId?: string | null;
};

/** A PM (or anyone other than the filer) has already written on the open report. */
export function reportHasRecipientReply(
  activities: ReadonlyArray<ReportActivityLike> | undefined,
  filerId?: string | null,
): boolean {
  const filer = String(filerId ?? "").trim();
  return (activities ?? []).some((activity) => {
    if (activity.activityType !== "assigner_comment") {
      return false;
    }
    const author = String(activity.userId ?? "").trim();
    return author.length > 0 && author !== filer;
  });
}

/**
 * Filer may archive a report while it is still open and unanswered.
 * A recipient reply keeps the report; Resolve is the close.
 */
export function canFilerArchiveOpenReport(args: {
  status?: string | null;
  assignedBy?: string | null;
  viewerUserId?: string | null;
  activities?: ReadonlyArray<ReportActivityLike>;
}): boolean {
  if (args.status !== "reported") {
    return false;
  }
  const viewer = String(args.viewerUserId ?? "").trim();
  const filer = String(args.assignedBy ?? "").trim();
  if (!viewer || viewer !== filer) {
    return false;
  }
  return !reportHasRecipientReply(args.activities, filer);
}

/** Terminal lifecycle status (no further progress updates). */
export function isTerminalTaskStatus(status: TaskStatus | string | undefined): boolean {
  return (
    status === "approved" ||
    status === "completed" ||
    status === "done" ||
    status === "cancelled" ||
    status === "resolved" ||
    status === "dismissed"
  );
}
