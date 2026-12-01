import type { SelectedPhoto } from "./usePhotoSelection";

export interface SelectedTaskFile {
  uri: string;
  fileName: string;
  mimeType?: string;
  kind: "file";
}

export type TaskAttachment = string | SelectedPhoto | SelectedTaskFile;

export interface DockFileRef {
  url: string;
  name: string;
}

/** Append uploaded dock files onto task attachments, keeping the picked name. */
export function mergeDockFileAttachments(
  existing: unknown[] | undefined,
  files: DockFileRef[],
): unknown[] {
  const current = Array.isArray(existing) ? existing : [];
  const known = new Set(
    current
      .map((item) => {
        if (typeof item === "string") {
          return item;
        }
        if (item && typeof item === "object") {
          const named = item as { public_url?: string; uri?: string };
          return named.public_url || named.uri || "";
        }
        return "";
      })
      .filter((value) => value.length > 0),
  );
  const incoming = files
    .filter((file) => file.url && !known.has(file.url))
    .map((file) => ({
      public_url: file.url,
      fileName: file.name,
      name: file.name,
    }));
  if (incoming.length === 0) {
    return current;
  }
  return [...current, ...incoming];
}

/** Stable identity for draft photos vs durable URLs. */
export function taskAttachmentKey(attachment: TaskAttachment): string {
  if (typeof attachment === "string") {
    return `url:${attachment}`;
  }
  if ("mediaLibraryAssetId" in attachment && attachment.mediaLibraryAssetId) {
    return `ml:${attachment.mediaLibraryAssetId}`;
  }
  return `uri:${attachment.uri}`;
}

/**
 * Upsert incoming attachments into existing by identity.
 * Preserves existing order; appends truly new items; incoming wins on conflict (edits).
 */
export function mergeUniqueAttachments(
  existing: TaskAttachment[],
  incoming: TaskAttachment[],
): TaskAttachment[] {
  if (incoming.length === 0) {
    return existing;
  }

  const incomingByKey = new Map(
    incoming.map((item) => [taskAttachmentKey(item), item] as const),
  );
  const used = new Set<string>();
  const result: TaskAttachment[] = [];

  for (const item of existing) {
    const key = taskAttachmentKey(item);
    if (incomingByKey.has(key)) {
      result.push(incomingByKey.get(key)!);
      used.add(key);
      continue;
    }
    result.push(item);
  }

  for (const item of incoming) {
    const key = taskAttachmentKey(item);
    if (used.has(key)) {
      continue;
    }
    result.push(item);
    used.add(key);
  }

  if (
    result.length === existing.length &&
    result.every((item, idx) => item === existing[idx])
  ) {
    return existing;
  }

  return result;
}
