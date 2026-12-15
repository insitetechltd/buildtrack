import { activityFileLinks } from "../activityFileLinks";

describe("activityFileLinks", () => {
  it("reads the file name and address saved on an update", () => {
    expect(
      activityFileLinks({
        files: [{ url: "company/tasks/task-1/spec.pdf", name: "spec.pdf" }],
      }),
    ).toEqual([{ name: "spec.pdf", uri: "company/tasks/task-1/spec.pdf" }]);
  });

  it("ignores updates that have no files", () => {
    expect(activityFileLinks({ photos: ["photo.jpg"] })).toEqual([]);
    expect(activityFileLinks(null)).toEqual([]);
  });
});
