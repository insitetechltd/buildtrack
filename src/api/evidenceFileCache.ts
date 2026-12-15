import * as FileSystem from "expo-file-system/legacy";
import { createSignedFileUrl } from "./fileUploadService";

/** Photos, documents, and library thumbs share this ceiling. */
export const EVIDENCE_CACHE_BUDGET_BYTES = 8 * 1024 * 1024 * 1024;

const EVIDENCE_DIR = "evidence-files";
const INDEX_FILE = "index.json";
const LIBRARY_THUMB_DIR = "library-thumbs";

type IndexEntry = {
  path: string;
  fileName: string;
  bytes: number;
  lastOpenedAt: number;
};

type IndexFile = { files: IndexEntry[] };

let writeChain: Promise<void> = Promise.resolve();

function runExclusive<T>(work: () => Promise<T>): Promise<T> {
  const run = writeChain.then(work, work);
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function evidenceDirectory(): string | null {
  if (!FileSystem.cacheDirectory) return null;
  return `${FileSystem.cacheDirectory}${EVIDENCE_DIR}/`;
}

function cacheFileName(storagePath: string): string {
  let hash = 5381;
  for (let i = 0; i < storagePath.length; i += 1) {
    hash = (hash * 33) ^ storagePath.charCodeAt(i);
  }
  const ext = storagePath.split(".").pop()?.toLowerCase() ?? "bin";
  const safeExt = /^[a-z0-9]{1,8}$/.test(ext) ? ext : "bin";
  return `${(hash >>> 0).toString(16)}.${safeExt}`;
}

async function readIndex(directory: string): Promise<IndexFile> {
  const indexUri = `${directory}${INDEX_FILE}`;
  const info = await FileSystem.getInfoAsync(indexUri);
  if (!info.exists) return { files: [] };
  try {
    const raw = await FileSystem.readAsStringAsync(indexUri);
    const parsed = JSON.parse(raw) as IndexFile;
    return Array.isArray(parsed.files) ? parsed : { files: [] };
  } catch {
    return { files: [] };
  }
}

async function writeIndex(directory: string, index: IndexFile): Promise<void> {
  await FileSystem.writeAsStringAsync(`${directory}${INDEX_FILE}`, JSON.stringify(index));
}

async function directoryBytes(directory: string | null): Promise<number> {
  if (!directory) return 0;
  const info = await FileSystem.getInfoAsync(directory);
  if (!info.exists) return 0;
  const names = await FileSystem.readDirectoryAsync(directory);
  let total = 0;
  for (const name of names) {
    const fileInfo = await FileSystem.getInfoAsync(`${directory}${name}`);
    if (fileInfo.exists && !fileInfo.isDirectory) {
      total += fileInfo.size ?? 0;
    }
  }
  return total;
}

async function oldestThumbUris(directory: string | null): Promise<string[]> {
  if (!directory) return [];
  const info = await FileSystem.getInfoAsync(directory);
  if (!info.exists) return [];
  const names = await FileSystem.readDirectoryAsync(directory);
  const files: { uri: string; modified: number }[] = [];
  for (const name of names) {
    const uri = `${directory}${name}`;
    const fileInfo = await FileSystem.getInfoAsync(uri);
    if (fileInfo.exists && !fileInfo.isDirectory) {
      files.push({ uri, modified: fileInfo.modificationTime ?? 0 });
    }
  }
  files.sort((a, b) => a.modified - b.modified);
  return files.map((file) => file.uri);
}

async function prune(
  directory: string,
  index: IndexFile,
  keepPath: string,
  budgetBytes: number,
): Promise<void> {
  const thumbDir = FileSystem.documentDirectory
    ? `${FileSystem.documentDirectory}${LIBRARY_THUMB_DIR}/`
    : null;

  const total = async () => {
    const evidence = index.files.reduce((sum, file) => sum + file.bytes, 0);
    return evidence + (await directoryBytes(thumbDir));
  };

  while ((await total()) > budgetBytes) {
    const victim = [...index.files]
      .filter((file) => file.path !== keepPath)
      .sort((a, b) => a.lastOpenedAt - b.lastOpenedAt)[0];
    if (!victim) break;
    await FileSystem.deleteAsync(`${directory}${victim.fileName}`, { idempotent: true });
    index.files = index.files.filter((file) => file.path !== victim.path);
  }

  if ((await total()) <= budgetBytes) return;

  for (const uri of await oldestThumbUris(thumbDir)) {
    if ((await total()) <= budgetBytes) return;
    await FileSystem.deleteAsync(uri, { idempotent: true });
  }
}

/**
 * Return a local file URI for a storage object, downloading it when missing.
 * Returns null when the file cannot be stored inside the 8 GB budget.
 */
export async function ensureEvidenceFile(
  storagePath: string,
  budgetBytes = EVIDENCE_CACHE_BUDGET_BYTES,
): Promise<string | null> {
  return runExclusive(async () => {
    const directory = evidenceDirectory();
    if (!directory) return null;
    await FileSystem.makeDirectoryAsync(directory, { intermediates: true });

    const index = await readIndex(directory);
    const fileName = cacheFileName(storagePath);
    const localUri = `${directory}${fileName}`;
    const existing = index.files.find((file) => file.path === storagePath);
    const onDisk = await FileSystem.getInfoAsync(localUri);

    if (existing && onDisk.exists) {
      existing.lastOpenedAt = Date.now();
      existing.bytes = onDisk.size ?? existing.bytes;
      await prune(directory, index, storagePath, budgetBytes);
      if (!index.files.some((file) => file.path === storagePath)) {
        await writeIndex(directory, index);
        return null;
      }
      await writeIndex(directory, index);
      return localUri;
    }

    const signedUrl = await createSignedFileUrl(storagePath);
    if (!signedUrl) return null;
    const downloaded = await FileSystem.downloadAsync(signedUrl, localUri);
    const info = await FileSystem.getInfoAsync(downloaded.uri);
    const bytes = info.exists ? (info.size ?? 0) : 0;
    if (bytes > budgetBytes) {
      await FileSystem.deleteAsync(localUri, { idempotent: true });
      return null;
    }

    const next: IndexEntry = {
      path: storagePath,
      fileName,
      bytes,
      lastOpenedAt: Date.now(),
    };
    index.files = index.files.filter((file) => file.path !== storagePath);
    index.files.push(next);
    await prune(directory, index, storagePath, budgetBytes);
    await writeIndex(directory, index);
    return index.files.some((file) => file.path === storagePath) ? localUri : null;
  });
}

/** Drop one stored object after the server no longer lists that path. */
export async function forgetEvidenceFile(storagePath: string): Promise<void> {
  return runExclusive(async () => {
    const directory = evidenceDirectory();
    if (!directory || !storagePath) return;
    const index = await readIndex(directory);
    const entry = index.files.find((file) => file.path === storagePath);
    if (!entry) return;
    await FileSystem.deleteAsync(`${directory}${entry.fileName}`, { idempotent: true });
    index.files = index.files.filter((file) => file.path !== storagePath);
    await writeIndex(directory, index);
  });
}

export async function clearEvidenceFileCache(): Promise<void> {
  return runExclusive(async () => {
    const directory = evidenceDirectory();
    if (!directory) return;
    await FileSystem.deleteAsync(directory, { idempotent: true });
  });
}
