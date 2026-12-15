export interface ActivityFileLink {
  name: string;
  uri: string;
}

function fileNameFromPointer(uri: string): string {
  const leaf = uri.split("/").pop()?.split("?")[0]?.trim();
  return leaf && leaf.length > 0 ? leaf : "File";
}

/** Files saved on one update, in the order they were attached. */
export function activityFileLinks(data: unknown): ActivityFileLink[] {
  const files = (data as { files?: unknown } | null | undefined)?.files;
  if (!Array.isArray(files)) {
    return [];
  }

  const links: ActivityFileLink[] = [];
  const seen = new Set<string>();
  for (const item of files) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const file = item as {
      url?: unknown;
      name?: unknown;
      public_url?: unknown;
      fileName?: unknown;
    };
    const pointer =
      typeof file.url === "string"
        ? file.url
        : typeof file.public_url === "string"
          ? file.public_url
          : "";
    const uri = pointer.trim();
    if (!uri || seen.has(uri)) {
      continue;
    }
    seen.add(uri);
    const named =
      (typeof file.name === "string" && file.name.trim()) ||
      (typeof file.fileName === "string" && file.fileName.trim()) ||
      fileNameFromPointer(uri);
    links.push({ name: named, uri });
  }
  return links;
}
