import {
  assignedShareLine,
  projectPercentLine,
  projectShareSummary,
  type ProjectShareInput,
} from "../projectShare";

function task(partial: Partial<ProjectShareInput> & { projectWeight: number }): ProjectShareInput {
  return {
    projectId: "p1",
    completionPercentage: 0,
    status: "in_progress",
    ...partial,
  };
}

describe("projectShareSummary", () => {
  it("gives partial credit against a fixed 100", () => {
    const summary = projectShareSummary(
      [
        task({ projectWeight: 40, completionPercentage: 50 }),
        task({ projectWeight: 30, completionPercentage: 100 }),
        task({ projectWeight: 30, completionPercentage: 0 }),
      ],
      "p1",
    );
    expect(summary).toMatchObject({
      show: true,
      projectPercent: 50,
      assignedPercent: 100,
      unassignedPercent: 0,
    });
    expect(projectPercentLine(summary)).toBe("50% of this project · 0% still has no task");
  });

  it("keeps missing work in the total when some share has no task", () => {
    const summary = projectShareSummary(
      [
        task({ projectWeight: 40, completionPercentage: 50 }),
        task({ projectWeight: 30, completionPercentage: 100 }),
      ],
      "p1",
    );
    expect(summary).toMatchObject({
      show: true,
      projectPercent: 50,
      assignedPercent: 70,
      unassignedPercent: 30,
    });
    expect(assignedShareLine(summary)).toBe("70% assigned · 30% still has no task");
  });

  it("hides the line when no task has a share", () => {
    const summary = projectShareSummary(
      [task({ projectWeight: 0 as unknown as number, completionPercentage: 100 })],
      "p1",
    );
    expect(summary.show).toBe(false);
  });

  it("counts an archived task and releases cancel and delete", () => {
    const summary = projectShareSummary(
      [
        task({ projectWeight: 40, completionPercentage: 100, status: "approved" }),
        task({ projectWeight: 30, completionPercentage: 100, cancelledAt: "2026-12-01" }),
        task({ projectWeight: 20, completionPercentage: 100, deletedAt: "2026-12-01" }),
        task({ projectWeight: 10, completionPercentage: 0, status: "cancelled" }),
      ],
      "p1",
    );
    expect(summary).toMatchObject({
      projectPercent: 40,
      assignedPercent: 40,
      unassignedPercent: 60,
    });
  });

  it("ignores subtasks, reports, and other projects", () => {
    const summary = projectShareSummary(
      [
        task({ projectWeight: 40, completionPercentage: 100 }),
        task({ projectWeight: 40, completionPercentage: 100, parentTaskId: "parent" }),
        task({ projectWeight: 40, completionPercentage: 100, status: "reported" }),
        task({ projectWeight: 40, completionPercentage: 100, projectId: "other" }),
      ],
      "p1",
    );
    expect(summary).toMatchObject({
      projectPercent: 40,
      assignedPercent: 40,
      unassignedPercent: 60,
    });
  });
});
