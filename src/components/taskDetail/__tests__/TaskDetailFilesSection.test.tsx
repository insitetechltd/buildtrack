import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import * as Sharing from "expo-sharing";

import { ensureEvidenceFile } from "@/api/evidenceFileCache";
import TaskDetailFilesSection from "@/components/taskDetail/TaskDetailFilesSection";

jest.mock("expo-sharing", () => ({
  isAvailableAsync: jest.fn(async () => false),
  shareAsync: jest.fn(async () => undefined),
}));

jest.mock("@/api/evidenceFileCache", () => ({
  ensureEvidenceFile: jest.fn(async () => null),
}));
import type { TaskDetailFileModel } from "@/ui/contracts/viewAdapters";

function photo(id: string): TaskDetailFileModel {
  return {
    id,
    name: `${id}.jpg`,
    uri: `https://example.com/${id}.jpg`,
    kind: "image",
  };
}

function layoutStrip(screen: ReturnType<typeof render>) {
  fireEvent(screen.getByTestId("task-detail__files__strip"), "layout", {
    nativeEvent: { layout: { width: 328, height: 80 } },
  });
}

describe("TaskDetailFilesSection", () => {
  it("hides both sections when there is nothing to show", () => {
    const screen = render(
      <TaskDetailFilesSection photosTitle="Photos" filesTitle="Files" files={[]} />,
    );
    expect(screen.queryByTestId("task-detail__files__photos")).toBeNull();
    expect(screen.queryByTestId("task-detail__files__documents")).toBeNull();
  });

  it("shows four photo slots and opens the catalog from +N without photo names", () => {
    const screen = render(
      <TaskDetailFilesSection
        photosTitle="Photos"
        filesTitle="Files"
        files={[photo("a"), photo("b"), photo("c"), photo("d"), photo("e"), photo("f")]}
      />,
    );

    layoutStrip(screen);

    expect(screen.getByText("Photos")).toBeTruthy();
    expect(screen.queryByText("a.jpg")).toBeNull();
    expect(screen.getByTestId("task-detail__files__photo-a")).toBeTruthy();
    expect(screen.getByTestId("task-detail__files__photo-c")).toBeTruthy();
    expect(screen.queryByTestId("task-detail__files__photo-d")).toBeNull();
    expect(screen.getByTestId("task-detail__files__more")).toHaveTextContent("+3");
    expect(screen.queryByTestId("task-detail__files__documents")).toBeNull();

    fireEvent.press(screen.getByTestId("task-detail__files__more"));

    expect(screen.getByTestId("task-detail__files__catalog")).toBeTruthy();
    expect(screen.queryByTestId("task-detail__files__more")).toBeNull();
    expect(screen.getByTestId("task-detail__files__photo-f")).toBeTruthy();
  });

  it("keeps documents in Files and out of the photo strip", () => {
    const screen = render(
      <TaskDetailFilesSection
        photosTitle="Photos"
        filesTitle="Files"
        files={[
          photo("site"),
          {
            id: "spec",
            name: "spec.pdf",
            uri: "https://example.com/spec.pdf",
            kind: "pdf",
          },
        ]}
      />,
    );

    layoutStrip(screen);

    expect(screen.queryByText("site.jpg")).toBeNull();
    expect(screen.getByTestId("task-detail__files__photo-site")).toBeTruthy();
    expect(screen.queryByTestId("task-detail__files__more")).toBeNull();
    expect(screen.getByText("Files")).toBeTruthy();
    expect(screen.getByText("spec.pdf")).toBeTruthy();
  });

  it("opens the black photo viewer and moves between photos", () => {
    const screen = render(
      <TaskDetailFilesSection
        photosTitle="Photos"
        filesTitle="Files"
        files={[photo("a"), photo("b")]}
      />,
    );

    layoutStrip(screen);
    fireEvent.press(screen.getByTestId("task-detail__files__photo-a"));

    expect(screen.getByTestId("fullscreen-image-viewer").props.className).toContain("bg-black/90");
    expect(screen.getByText("1 / 2")).toBeTruthy();

    fireEvent.press(screen.getByTestId("fullscreen-image-viewer__next"));
    expect(screen.getByText("2 / 2")).toBeTruthy();
    expect(screen.getByTestId("fullscreen-image-viewer__image").props.contentFit).toBe("contain");
  });

  it("opens a document from the Files section", async () => {
    const WebBrowser = require("expo-web-browser");
    const openBrowserAsync = jest
      .spyOn(WebBrowser, "openBrowserAsync")
      .mockResolvedValue({ type: "opened" });

    const screen = render(
      <TaskDetailFilesSection
        photosTitle="Photos"
        filesTitle="Files"
        files={[
          {
            id: "spec",
            name: "spec.pdf",
            uri: "https://cdn.example.com/spec.pdf",
            kind: "pdf",
          },
        ]}
      />,
    );

    fireEvent.press(screen.getByTestId("task-detail__files__row-spec"));
    await Promise.resolve();

    expect(openBrowserAsync).toHaveBeenCalledWith("https://cdn.example.com/spec.pdf");
    openBrowserAsync.mockRestore();
  });

  it("opens a stored file through a fresh signed URL", async () => {
    const FileUpload = require("@/api/fileUploadService");
    const WebBrowser = require("expo-web-browser");
    const createSigned = jest
      .spyOn(FileUpload, "createSignedFileUrl")
      .mockResolvedValue("https://signed.example/spec.pdf");
    const openBrowserAsync = jest
      .spyOn(WebBrowser, "openBrowserAsync")
      .mockResolvedValue({ type: "opened" });
    const pointer = "company-1/tasks/task-1/1718524800000-spec.pdf";

    const screen = render(
      <TaskDetailFilesSection
        photosTitle="Photos"
        filesTitle="Files"
        files={[
          {
            id: "spec",
            name: "spec.pdf",
            uri: pointer,
            kind: "pdf",
          },
        ]}
      />,
    );

    fireEvent.press(screen.getByTestId("task-detail__files__row-spec"));
    await Promise.resolve();
    await Promise.resolve();

    expect(createSigned).toHaveBeenCalledWith(pointer);
    expect(openBrowserAsync).toHaveBeenCalledWith("https://signed.example/spec.pdf");
    createSigned.mockRestore();
    openBrowserAsync.mockRestore();
  });

  it("opens a stored document from the phone when the file is already cached", async () => {
    const cached = ensureEvidenceFile as jest.Mock;
    cached.mockResolvedValueOnce("file:///cache/evidence-files/spec.pdf");
    const shareAsync = Sharing.shareAsync as jest.Mock;
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValueOnce(true);
    const pointer = "company-1/tasks/task-1/1718524800000-spec.pdf";

    const screen = render(
      <TaskDetailFilesSection
        photosTitle="Photos"
        filesTitle="Files"
        files={[
          {
            id: "spec",
            name: "spec.pdf",
            uri: pointer,
            kind: "pdf",
          },
        ]}
      />,
    );

    fireEvent.press(screen.getByTestId("task-detail__files__row-spec"));
    await Promise.resolve();
    await Promise.resolve();

    expect(cached).toHaveBeenCalledWith(pointer);
    expect(shareAsync).toHaveBeenCalledWith(
      "file:///cache/evidence-files/spec.pdf",
      expect.objectContaining({ mimeType: "application/pdf" }),
    );
  });

  it("keys the full-screen photo by its storage path", () => {
    const signed =
      "https://example.supabase.co/storage/v1/object/sign/buildtrack-files/company-1/tasks/task-1/photo.jpg?token=abc";
    const screen = render(
      <TaskDetailFilesSection
        photosTitle="Photos"
        filesTitle="Files"
        files={[
          {
            id: "site",
            name: "site.jpg",
            uri: signed,
            kind: "image",
          },
        ]}
      />,
    );

    layoutStrip(screen);
    fireEvent.press(screen.getByTestId("task-detail__files__photo-site"));

    expect(screen.getByTestId("fullscreen-image-viewer__image").props.source).toEqual({
      uri: signed,
      cacheKey: "company-1/tasks/task-1/photo.jpg",
    });
  });
});
