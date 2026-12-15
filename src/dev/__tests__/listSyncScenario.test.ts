import {
  judgeForcedRefresh,
  judgeQuietRefresh,
  judgeSavedList,
  labelsAfter,
} from "../listSyncScenario";

describe("list sync scenario", () => {
  it("accepts a stamped saved list and rejects a missing one", () => {
    expect(
      judgeSavedList({ snapshot: true, stampMatches: true, taskCount: 12 }).pass,
    ).toBe(true);
    expect(judgeSavedList({ snapshot: false, stampMatches: true, taskCount: 12 }).pass).toBe(
      false,
    );
    expect(judgeSavedList({ snapshot: true, stampMatches: false, taskCount: 12 }).title).toBe(
      "Saved list is for someone else",
    );
  });

  it("passes a quiet window that asks what changed and never downloads the full list", () => {
    expect(
      judgeQuietRefresh({
        labels: ["WHAT CHANGED tasks", "WHAT CHANGED notes", "user_project_assignments"],
      }).pass,
    ).toBe(true);
    expect(judgeQuietRefresh({ labels: ["FULL task list", "WHAT CHANGED tasks"] }).pass).toBe(
      false,
    );
    expect(judgeQuietRefresh({ labels: ["projects", "users"] }).title).toBe(
      "Quiet check did not ask what changed",
    );
  });

  it("requires the forced refresh to download the full list", () => {
    expect(judgeForcedRefresh({ labels: ["FULL task list", "projects", "users"] }).pass).toBe(
      true,
    );
    expect(judgeForcedRefresh({ labels: ["WHAT CHANGED tasks"] }).pass).toBe(false);
  });

  it("reads request labels only after the scenario marker", () => {
    const labels = labelsAfter(
      [
        { event: "request", label: "FULL task list" },
        { event: "scenario", note: "quiet-start" },
        { event: "request", label: "WHAT CHANGED tasks" },
        { event: "scenario", note: "forced-start" },
        { event: "request", label: "FULL task list" },
      ],
      "quiet-start",
    );
    expect(labels).toEqual(["WHAT CHANGED tasks", "FULL task list"]);
    expect(
      labelsAfter(
        [
          { event: "scenario", note: "quiet-start" },
          { event: "request", label: "WHAT CHANGED tasks" },
          { event: "scenario", note: "forced-start" },
          { event: "request", label: "FULL task list" },
        ],
        "forced-start",
      ),
    ).toEqual(["FULL task list"]);
  });
});
