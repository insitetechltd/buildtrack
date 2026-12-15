/**
 * Storage object keys are `${timestamp}-${encodeURIComponent(originalName)}`.
 * The timestamp keeps uploads unique. The encoded tail is the name the person picked.
 */
export function storageObjectFileName(originalName: string, timestamp: number): string {
  const base = originalName.split(/[/\\]/).pop()?.trim() || "file";
  return `${timestamp}-${encodeURIComponent(base)}`;
}

/** Label for a stored file. Drops the upload timestamp and decodes the original name. */
export function displayNameFromStoragePointer(pathOrUrl: string): string {
  const trimmed = pathOrUrl.trim();
  if (!trimmed) {
    return "File";
  }

  let leaf = trimmed.split(/[?#]/)[0]?.split("/").pop() || "";
  try {
    leaf = decodeURIComponent(leaf);
  } catch {
    // Keep the raw leaf when the pointer is not percent-encoded.
  }
  leaf = leaf.replace(/^\d{10,}-/, "");
  return leaf.trim() || "File";
}

/** True when a storage path or URL points at a PDF, including a signed URL. */
export function isPdfPointer(pathOrUrl: string): boolean {
  if (!pathOrUrl) {
    return false;
  }
  const leaf = pathOrUrl.split(/[?#]/)[0] ?? "";
  return /\.pdf$/i.test(leaf);
}
