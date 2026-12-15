import { pickerProgressPercent, pickerStatusKey } from "@/ui/contracts/projectPickerProgress";
import type { ProjectShareInput } from "@/utils/projectShare";

const NOW = Date.parse("2026-12-15T00:00:00.000Z");

function task(partial: Partial<ProjectShareInput> = {}): ProjectShareInput {
  return {
    projectId: "project-1",
    completionPercentage: 0,
    status: "in_progress",
    ...partial,
  };
}

describe("pickerStatusKey", () => {
  it("keeps On-going while the end date is still ahead", () => {
    expect(pickerStatusKey("active", "2027-03-18T00:00:00.000Z", NOW)).toBe("active");
  });

  it("shows Overdue when the end date has passed", () => {
    expect(pickerStatusKey("active", "2026-11-02T00:00:00.000Z", NOW)).toBe("overdue");
  });

  it("keeps Completed and Cancelled after the end date", () => {
    expect(pickerStatusKey("completed", "2026-11-02T00:00:00.000Z", NOW)).toBe("completed");
    expect(pickerStatusKey("cancelled", "2026-11-02T00:00:00.000Z", NOW)).toBe("cancelled");
  });
});

describe("pickerProgressPercent", () => {
  it("shows 0 when the project has no tasks", () => {
    expect(pickerProgressPercent("active", [], "project-1")).toBe(0);
  });

  it("gives each task an equal share when none is specified", () => {
    const tasks = Array.from({ length: 10 }, (_, index) =>
      task({ completionPercentage: index === 0 ? 100 : 0 }),
    );
    expect(pickerProgressPercent("active", tasks, "project-1")).toBe(10);
  });

  it("sums share times task completion against a fixed 100", () => {
    expect(
      pickerProgressPercent(
        "active",
        [
          task({ projectWeight: 40, completionPercentage: 50 }),
          task({ projectWeight: 30, completionPercentage: 100 }),
          task({ projectWeight: 30, completionPercentage: 0 }),
        ],
        "project-1",
      ),
    ).toBe(50);
  });

  it("fills the bar when the project is completed", () => {
    expect(pickerProgressPercent("completed", [task({ projectWeight: 40, completionPercentage: 10 })], "project-1")).toBe(100);
  });
});
