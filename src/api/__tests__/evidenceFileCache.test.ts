import * as FileSystem from "expo-file-system/legacy";
import { createSignedFileUrl } from "../fileUploadService";
import {
  clearEvidenceFileCache,
  ensureEvidenceFile,
  forgetEvidenceFile,
} from "../evidenceFileCache";

jest.mock("../fileUploadService", () => ({
  createSignedFileUrl: jest.fn(async () => "https://signed.example/file"),
}));

type FakeFile = { bytes: number; body: string; modified: number };

const mockFiles = new Map<string, FakeFile>();

function resetFiles() {
  mockFiles.clear();
}

jest.mock("expo-file-system/legacy", () => {
  const store = () => mockFiles;
  return {
    cacheDirectory: "file:///cache/",
    documentDirectory: "file:///docs/",
    makeDirectoryAsync: jest.fn(async () => undefined),
    getInfoAsync: jest.fn(async (uri: string) => {
      if (uri.endsWith("/")) {
        const prefix = uri;
        const exists = [...store().keys()].some((key) => key.startsWith(prefix));
        return { exists, isDirectory: exists, uri };
      }
      const file = store().get(uri);
      if (!file) return { exists: false, isDirectory: false, uri };
      return {
        exists: true,
        isDirectory: false,
        uri,
        size: file.bytes,
        modificationTime: file.modified,
      };
    }),
    readDirectoryAsync: jest.fn(async (uri: string) => {
      const prefix = uri.endsWith("/") ? uri : `${uri}/`;
      return [...store().keys()]
        .filter((key) => key.startsWith(prefix) && !key.slice(prefix.length).includes("/"))
        .map((key) => key.slice(prefix.length));
    }),
    readAsStringAsync: jest.fn(async (uri: string) => {
      const file = store().get(uri);
      if (!file) throw new Error("missing");
      return file.body;
    }),
    writeAsStringAsync: jest.fn(async (uri: string, body: string) => {
      store().set(uri, { bytes: body.length, body, modified: Date.now() });
    }),
    downloadAsync: jest.fn(async (_url: string, dest: string) => {
      store().set(dest, { bytes: 40, body: "bytes", modified: Date.now() });
      return { uri: dest, status: 200, headers: {}, md5: null };
    }),
    deleteAsync: jest.fn(async (uri: string) => {
      const prefix = uri.endsWith("/") ? uri : uri;
      for (const key of [...store().keys()]) {
        if (key === uri || key.startsWith(prefix)) store().delete(key);
      }
    }),
  };
});

describe("evidenceFileCache", () => {
  beforeEach(() => {
    resetFiles();
    jest.clearAllMocks();
  });

  it("downloads a missing document once and reopens it from disk", async () => {
    const path = "company-1/tasks/task-1/spec.pdf";
    const first = await ensureEvidenceFile(path, 1_000);
    const second = await ensureEvidenceFile(path, 1_000);

    expect(first).toMatch(/^file:\/\/\/cache\/evidence-files\/.+\.pdf$/);
    expect(second).toBe(first);
    expect(createSignedFileUrl).toHaveBeenCalledTimes(1);
    expect(FileSystem.downloadAsync).toHaveBeenCalledTimes(1);
  });

  it("drops the least recently opened file when the budget is full", async () => {
    (FileSystem.downloadAsync as jest.Mock).mockImplementation(
      async (_url: string, dest: string) => {
        mockFiles.set(dest, { bytes: 60, body: "bytes", modified: Date.now() });
        return { uri: dest, status: 200, headers: {}, md5: null };
      },
    );

    const older = await ensureEvidenceFile("company-1/tasks/task-1/old.pdf", 100);
    const newer = await ensureEvidenceFile("company-1/tasks/task-1/new.pdf", 100);

    expect(older).toBeTruthy();
    expect(newer).toBeTruthy();
    expect(mockFiles.has(older as string)).toBe(false);
    expect(mockFiles.has(newer as string)).toBe(true);
  });

  it("refuses a single file larger than the budget", async () => {
    (FileSystem.downloadAsync as jest.Mock).mockImplementation(
      async (_url: string, dest: string) => {
        mockFiles.set(dest, { bytes: 500, body: "huge", modified: Date.now() });
        return { uri: dest, status: 200, headers: {}, md5: null };
      },
    );

    const local = await ensureEvidenceFile("company-1/tasks/task-1/huge.pdf", 100);
    expect(local).toBeNull();
    expect(createSignedFileUrl).toHaveBeenCalledTimes(1);
  });

  it("forgets a path the server no longer lists and downloads it again if it returns", async () => {
    const path = "company-1/tasks/task-1/spec.pdf";
    await ensureEvidenceFile(path, 1_000);
    await forgetEvidenceFile(path);
    await ensureEvidenceFile(path, 1_000);

    expect(createSignedFileUrl).toHaveBeenCalledTimes(2);
    expect(FileSystem.downloadAsync).toHaveBeenCalledTimes(2);
  });

  it("deletes the drawer on logout", async () => {
    await ensureEvidenceFile("company-1/tasks/task-1/spec.pdf", 1_000);
    await clearEvidenceFileCache();
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith("file:///cache/evidence-files/", {
      idempotent: true,
    });
  });
});
