import {
  displayNameFromStoragePointer,
  isPdfPointer,
  storageObjectFileName,
} from "../storedFileName";

describe("storedFileName", () => {
  it("keeps the picked name in the object key and shows that name, not the pointer", () => {
    const key = storageObjectFileName("Site Plan.pdf", 1718524800000);
    expect(key).toBe("1718524800000-Site%20Plan.pdf");
    expect(
      displayNameFromStoragePointer(
        `company-1/tasks/task-1/${key}`,
      ),
    ).toBe("Site Plan.pdf");
  });

  it("recognises a pdf path and a signed pdf url", () => {
    expect(isPdfPointer("company-1/tasks/task-1/1718524800000-Site%20Plan.pdf")).toBe(true);
    expect(
      isPdfPointer(
        "https://storage.example/storage/v1/object/sign/buildtrack-files/company-1/tasks/task-1/spec.pdf?token=abc",
      ),
    ).toBe(true);
    expect(isPdfPointer("company-1/tasks/task-1/photo.jpg")).toBe(false);
  });

  it("drops the timestamp from a legacy sanitized pointer", () => {
    expect(
      displayNameFromStoragePointer(
        "company-1/tasks/task-1/1718524800000-Site_Plan.pdf",
      ),
    ).toBe("Site_Plan.pdf");
  });
});
