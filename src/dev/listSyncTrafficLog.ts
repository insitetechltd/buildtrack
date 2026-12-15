import * as FileSystem from "expo-file-system/legacy";

/**
 * Simulator-only traffic log for the list-sync check.
 * Release and TestFlight builds compile `__DEV__` to false, and the call
 * sites keep this module behind that flag so the writer is not in the store binary.
 * Lines name the kind of read. They do not include the host, the key, or filter values.
 */

const FILE_NAME = "list-sync-traffic.jsonl";
const MAX_LINES = 400;

export interface ListSyncLogRow {
  t: string;
  event: "request" | "decision" | "scenario";
  label?: string;
  status?: number;
  bytes?: number | null;
  mode?: string;
  note?: string;
}

let chain: Promise<void> = Promise.resolve();

export function listSyncTrafficLogPath(): string | null {
  if (!__DEV__ || !FileSystem.documentDirectory) return null;
  return `${FileSystem.documentDirectory}${FILE_NAME}`;
}

function remember(row: ListSyncLogRow): void {
  if (!__DEV__) return;
  const path = listSyncTrafficLogPath();
  if (!path) return;
  const line = `${JSON.stringify(row)}\n`;
  chain = chain
    .then(async () => {
      const info = await FileSystem.getInfoAsync(path);
      const previous = info.exists ? await FileSystem.readAsStringAsync(path) : "";
      const kept = previous.split("\n").filter(Boolean).slice(-(MAX_LINES - 1));
      kept.push(line.trim());
      await FileSystem.writeAsStringAsync(path, `${kept.join("\n")}\n`);
    })
    .catch(() => undefined);
}

export function recordListSyncRequest(
  label: string,
  status: number,
  bytes: string | null,
): void {
  if (!__DEV__) return;
  const size = bytes ? Number(bytes) : null;
  console.log(`[list-sync] ${status} ${label}${size ? ` ${size}b` : ""}`);
  remember({
    t: new Date().toISOString(),
    event: "request",
    label,
    status,
    bytes: Number.isFinite(size) ? size : null,
  });
}

export function recordListSyncDecision(mode: string, note?: string): void {
  if (!__DEV__) return;
  console.log(`[list-sync] decision ${mode}${note ? ` ${note}` : ""}`);
  remember({
    t: new Date().toISOString(),
    event: "decision",
    mode,
    note,
  });
}

export function recordListSyncScenario(note: string): void {
  if (!__DEV__) return;
  remember({
    t: new Date().toISOString(),
    event: "scenario",
    note,
  });
}

export function flushListSyncTrafficLog(): Promise<void> {
  return chain;
}

export async function readListSyncTrafficLog(): Promise<ListSyncLogRow[]> {
  if (!__DEV__) return [];
  await flushListSyncTrafficLog();
  const path = listSyncTrafficLogPath();
  if (!path) return [];
  const info = await FileSystem.getInfoAsync(path);
  if (!info.exists) return [];
  const text = await FileSystem.readAsStringAsync(path);
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as ListSyncLogRow);
}
