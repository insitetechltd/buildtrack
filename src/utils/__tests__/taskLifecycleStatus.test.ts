import {
  canFilerArchiveOpenReport,
  isArchivableLifecycleStatus,
  isCompletedLifecycleStatus,
} from "../taskLifecycleStatus";

describe("isCompletedLifecycleStatus", () => {
  it("allows archive only after sign-off", () => {
    expect(isCompletedLifecycleStatus("approved")).toBe(true);
    expect(isCompletedLifecycleStatus("completed")).toBe(true);
    expect(isCompletedLifecycleStatus("done")).toBe(true);
  });

  it("rejects live and aborted work", () => {
    expect(isCompletedLifecycleStatus("new")).toBe(false);
    expect(isCompletedLifecycleStatus("in_progress")).toBe(false);
    expect(isCompletedLifecycleStatus("submitted_for_review")).toBe(false);
    expect(isCompletedLifecycleStatus("declined")).toBe(false);
    expect(isCompletedLifecycleStatus("cancelled")).toBe(false);
    expect(isCompletedLifecycleStatus("resolved")).toBe(false);
  });
});

describe("isArchivableLifecycleStatus", () => {
  it("includes approved sign-off, resolved reports, and declined", () => {
    expect(isArchivableLifecycleStatus("approved")).toBe(true);
    expect(isArchivableLifecycleStatus("resolved")).toBe(true);
    expect(isArchivableLifecycleStatus("dismissed")).toBe(true);
    expect(isArchivableLifecycleStatus("declined")).toBe(true);
    expect(isArchivableLifecycleStatus("in_progress")).toBe(false);
    expect(isArchivableLifecycleStatus("reported")).toBe(false);
  });
});

describe("canFilerArchiveOpenReport", () => {
  it("lets the filer archive an unanswered report", () => {
    expect(
      canFilerArchiveOpenReport({
        status: "reported",
        assignedBy: "filer",
        viewerUserId: "filer",
        activities: [{ activityType: "issue_reported", userId: "filer" }],
      }),
    ).toBe(true);
  });

  it("hides archive from the PM and after a recipient reply", () => {
    expect(
      canFilerArchiveOpenReport({
        status: "reported",
        assignedBy: "filer",
        viewerUserId: "pm",
      }),
    ).toBe(false);
    expect(
      canFilerArchiveOpenReport({
        status: "reported",
        assignedBy: "filer",
        viewerUserId: "filer",
        activities: [{ activityType: "assigner_comment", userId: "pm" }],
      }),
    ).toBe(false);
  });
});
