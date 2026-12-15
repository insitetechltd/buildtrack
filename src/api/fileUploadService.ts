// Use legacy API to avoid deprecation warnings
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { decode } from 'base64-arraybuffer';
import { supabase } from './supabase';
import { insertTaskFile } from '../state/schemaDualPath';
import { perf } from '../utils/performanceInstrumentation';
import { storageObjectFileName } from '../utils/storedFileName';

/** Storage bucket for task evidence (private after M-SUPABASE-03c). */
export const BUILDTRACK_FILES_BUCKET = 'buildtrack-files';

/**
 * Signed URL TTL (seconds). M-SUPABASE-03c D2 default = 3600.
 * Display paths re-sign via cache before expiry; do not treat stored URLs as durable.
 */
export const SIGNED_URL_EXPIRY_SECONDS = 3600;

/** Refresh cached signed URLs this many ms before they expire. */
const SIGNED_URL_REFRESH_MARGIN_MS = 60_000;

export interface FileUploadOptions {
  file: {
    uri: string;
    name: string;
    type: string;
  };
  entityType: 'task' | 'task-update' | 'project' | 'user';
  entityId: string;
  companyId: string;
  userId: string;
  description?: string;
  tags?: string[];
}

export interface FileAttachment {
  id: string;
  file_name: string;
  file_type: 'image' | 'document' | 'video' | 'other';
  file_size: number;
  mime_type: string;
  storage_path: string;
  /**
   * Attachment ref stored by callers.
   * New uploads use the storage object path (durable). Display resolves a signed
   * URL via getFileUrl / attachmentPreviewUri. Legacy rows may still be https.
   */
  public_url: string;
  entity_type: string;
  entity_id: string;
  uploaded_by: string;
  company_id: string;
  description?: string;
  tags?: string[];
  created_at: string;
  updated_at: string;
}

export interface UploadResult {
  success: boolean;
  file?: FileAttachment;
  error?: string;
}

type SignedUrlCacheEntry = {
  url: string;
  expiresAtMs: number;
};

const signedUrlCache = new Map<string, SignedUrlCacheEntry>();
const inflightSignedUrls = new Map<string, Promise<string | null>>();
const signedUrlListeners = new Set<() => void>();

const SIGNED_URL_STORAGE_KEY = '@buildtrack/signed-url-cache-v1';
const SIGNED_URL_PERSIST_MAX = 200;
const SIGNED_URL_PERSIST_DEBOUNCE_MS = 400;
let signedUrlPersistTimer: ReturnType<typeof setTimeout> | null = null;
let signedUrlHydratePromise: Promise<void> | null = null;

async function hydrateSignedUrlCache(): Promise<void> {
  if (signedUrlHydratePromise) {
    return signedUrlHydratePromise;
  }

  signedUrlHydratePromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(SIGNED_URL_STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as Record<string, SignedUrlCacheEntry>;
      const now = Date.now();
      Object.entries(parsed).forEach(([path, entry]) => {
        if (!entry?.url || typeof entry.expiresAtMs !== 'number') {
          return;
        }
        if (entry.expiresAtMs <= now + SIGNED_URL_REFRESH_MARGIN_MS) {
          return;
        }
        if (!signedUrlCache.has(path)) {
          signedUrlCache.set(path, entry);
        }
      });
    } catch {
      // Ignore corrupt cache — next mint will refill.
    }
  })();

  return signedUrlHydratePromise;
}

function persistSignedUrlCacheSoon(): void {
  if (signedUrlPersistTimer) {
    clearTimeout(signedUrlPersistTimer);
  }
  signedUrlPersistTimer = setTimeout(() => {
    signedUrlPersistTimer = null;
    const entries = Array.from(signedUrlCache.entries())
      .sort((left, right) => right[1].expiresAtMs - left[1].expiresAtMs)
      .slice(0, SIGNED_URL_PERSIST_MAX);
    void AsyncStorage.setItem(SIGNED_URL_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  }, SIGNED_URL_PERSIST_DEBOUNCE_MS);
}

void hydrateSignedUrlCache();

function looksLikeJsonBlob(value: string): boolean {
  return (
    (value.startsWith('{') && value.endsWith('}')) ||
    (value.startsWith('[') && value.endsWith(']'))
  );
}

function isLocalAssetRef(value: string): boolean {
  return /^(file:|content:|data:|asset:)/i.test(value);
}

/** Object keys we persist in buildtrack-files — not JSON, not local URIs. */
function isPlausibleStorageObjectKey(value: string): boolean {
  if (!value || value.length > 1024) {
    return false;
  }
  if (looksLikeJsonBlob(value) || isLocalAssetRef(value)) {
    return false;
  }
  if (/[{}"\n]/.test(value)) {
    return false;
  }
  return true;
}

function extractBuildtrackStoragePathFromRecord(record: Record<string, unknown>): string | null {
  const candidates = [
    record.storage_path,
    record.storagePath,
    record.public_url,
    record.publicUrl,
    record.uri,
    record.url,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || !candidate.trim()) {
      continue;
    }
    const found = extractBuildtrackStoragePath(candidate);
    if (found) {
      return found;
    }
  }
  return null;
}

/**
 * Extract a buildtrack-files object path from a storage path or Supabase Storage URL
 * (public or signed). Returns null for non-storage refs (local file URIs, JSON draft
 * blobs, external https).
 */
export function extractBuildtrackStoragePath(pathOrUrl: string): string | null {
  if (typeof pathOrUrl !== "string") {
    return null;
  }
  const trimmed = pathOrUrl.trim();
  if (!trimmed) {
    return null;
  }

  if (looksLikeJsonBlob(trimmed)) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const nested =
            typeof item === 'string'
              ? extractBuildtrackStoragePath(item)
              : item && typeof item === 'object'
                ? extractBuildtrackStoragePathFromRecord(item as Record<string, unknown>)
                : null;
          if (nested) {
            return nested;
          }
        }
        return null;
      }
      if (parsed && typeof parsed === 'object') {
        return extractBuildtrackStoragePathFromRecord(parsed as Record<string, unknown>);
      }
    } catch {
      return null;
    }
    return null;
  }

  if (isLocalAssetRef(trimmed)) {
    return null;
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    const key = trimmed.replace(/^\//, '');
    return isPlausibleStorageObjectKey(key) ? key : null;
  }

  const match = trimmed.match(
    /\/storage\/v1\/object\/(?:public|sign)\/buildtrack-files\/([^?#]+)/i
  );
  if (!match?.[1]) {
    return null;
  }

  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function subscribeSignedUrlCache(listener: () => void): () => void {
  signedUrlListeners.add(listener);
  return () => {
    signedUrlListeners.delete(listener);
  };
}

function notifySignedUrlCache(): void {
  signedUrlListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore listener errors so one subscriber cannot break others.
    }
  });
}

function cacheSignedUrl(storagePath: string, signedUrl: string, expiresInSeconds: number): void {
  signedUrlCache.set(storagePath, {
    url: signedUrl,
    expiresAtMs: Date.now() + expiresInSeconds * 1000,
  });
  persistSignedUrlCacheSoon();
  notifySignedUrlCache();
}

function getFreshCachedSignedUrl(storagePath: string): string | null {
  const cached = signedUrlCache.get(storagePath);
  if (!cached) {
    return null;
  }
  if (cached.expiresAtMs <= Date.now() + SIGNED_URL_REFRESH_MARGIN_MS) {
    return null;
  }
  return cached.url;
}

/**
 * Create (or reuse in-flight) a signed URL for a storage path. Updates the sync cache.
 */
export async function createSignedFileUrl(
  storagePath: string,
  expiresInSeconds: number = SIGNED_URL_EXPIRY_SECONDS
): Promise<string | null> {
  if (!supabase) {
    return null;
  }

  const path = storagePath.replace(/^\//, '');
  if (!path || !isPlausibleStorageObjectKey(path)) {
    return null;
  }

  await hydrateSignedUrlCache();

  const fresh = getFreshCachedSignedUrl(path);
  if (fresh) {
    return fresh;
  }

  const existing = inflightSignedUrls.get(path);
  if (existing) {
    return existing;
  }

  const request = (async (): Promise<string | null> => {
    const { data, error } = await supabase.storage
      .from(BUILDTRACK_FILES_BUCKET)
      .createSignedUrl(path, expiresInSeconds);

    if (error || !data?.signedUrl) {
      if (error?.message?.includes('Object not found')) {
        console.warn('⚠️ [File Upload] Storage object not found:', path);
      } else {
        console.warn('⚠️ [File Upload] createSignedUrl failed:', error?.message || 'no signedUrl');
      }
      return signedUrlCache.get(path)?.url ?? null;
    }

    cacheSignedUrl(path, data.signedUrl, expiresInSeconds);
    return data.signedUrl;
  })().finally(() => {
    inflightSignedUrls.delete(path);
  });

  inflightSignedUrls.set(path, request);
  return request;
}

/**
 * Resolve any photo ref (storage path, legacy public URL, or signed URL) to a usable URI.
 * Local / non-storage https URLs pass through unchanged.
 */
export async function resolveStorageUrl(pathOrUrl: string): Promise<string | null> {
  if (!pathOrUrl) {
    return null;
  }

  if (/^(file:|content:|data:|asset:)/i.test(pathOrUrl)) {
    return pathOrUrl;
  }

  const storagePath = extractBuildtrackStoragePath(pathOrUrl);
  if (!storagePath) {
    return /^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : null;
  }

  return createSignedFileUrl(storagePath);
}

/**
 * Prefetch signed URLs for a batch of path/URL refs (fire-and-forget friendly).
 */
export async function prefetchSignedUrls(pathOrUrls: string[]): Promise<void> {
  const uniquePaths = Array.from(
    new Set(
      pathOrUrls
        .filter((value): value is string => typeof value === "string")
        .map((value) => extractBuildtrackStoragePath(value))
        .filter((value): value is string => Boolean(value))
    )
  );

  await Promise.all(uniquePaths.map((path) => createSignedFileUrl(path)));
}

/**
 * Determine file type from MIME type
 */
function getFileType(mimeType: string): 'image' | 'document' | 'video' | 'other' {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (
    mimeType === 'application/pdf' ||
    mimeType.includes('document') ||
    mimeType.includes('word') ||
    mimeType.includes('excel') ||
    mimeType.includes('spreadsheet') ||
    mimeType === 'text/plain'
  ) {
    return 'document';
  }
  return 'other';
}

/**
 * Upload a file to Supabase Storage and create database record
 */
export async function uploadFile(options: FileUploadOptions): Promise<FileAttachment> {
  if (!supabase) {
    throw new Error('Supabase not configured');
  }

  const { file, entityType, entityId, companyId, userId, description, tags } = options;
  
  const perfKey = `upload-file-${Date.now()}`;
  perf.start(perfKey);

  try {
    console.log(`📤 [File Upload] Starting upload for ${file.name}`);

    // 1. Read file as base64
    perf.mark(perfKey, 'start-read-base64');
    const base64 = await FileSystem.readAsStringAsync(file.uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    perf.mark(perfKey, 'complete-read-base64');

    // 2. Get file info
    perf.mark(perfKey, 'start-get-file-info');
    const fileInfo = await FileSystem.getInfoAsync(file.uri);
    const fileSize = fileInfo.exists ? (fileInfo as any).size || 0 : 0;
    perf.mark(perfKey, 'complete-get-file-info');

    console.log(`📊 [File Upload] File size: ${(fileSize / 1024 / 1024).toFixed(2)}MB`);

    // 3. Generate unique file name
    const timestamp = Date.now();
    const uniqueName = storageObjectFileName(file.name, timestamp);

    // 4. Determine storage path (company isolation preserved)
    const storagePath = `${companyId}/${entityType}s/${entityId}/${uniqueName}`;

    console.log(`📁 [File Upload] Storage path: ${storagePath}`);

    // 5. Upload to Supabase Storage
    perf.mark(perfKey, 'start-storage-upload');
    const { error: uploadError } = await supabase.storage
      .from(BUILDTRACK_FILES_BUCKET)
      .upload(storagePath, decode(base64), {
        contentType: file.type,
        upsert: false,
      });
    perf.mark(perfKey, 'complete-storage-upload');

    if (uploadError) {
      console.error('❌ [File Upload] Upload error:', uploadError);
      throw new Error(`Upload failed: ${uploadError.message}`);
    }

    console.log(`✅ [File Upload] File uploaded successfully`);

    // 6. Signed URL is for display only. Warm the cache in the background.
    // A mint failure must not fail an upload that already reached Storage.
    // M-PERF-04 B2: do not await this before returning.
    void createSignedFileUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS).catch((signError) => {
      console.warn(
        '⚠️ [File Upload] Signed URL deferred (upload already stored):',
        signError?.message || signError,
      );
    });

    // 7. Determine file type
    const fileType = getFileType(file.type);

    // 8. Dual-path NEW metadata: insert task_files when table exists (PROD).
    // DEV without the relation fails soft and keeps attachments[] / activity photos SoT.
    if (
      (entityType === "task" || entityType === "task-update") &&
      supabase
    ) {
      perf.mark(perfKey, 'start-task-files-insert');
      try {
        const fileInsert = await insertTaskFile(supabase, {
          task_id: entityId,
          storage_path: storagePath,
          mime_type: file.type,
          size_bytes: fileSize,
          created_by: userId,
        });
        if (fileInsert.error) {
          console.warn(
            "⚠️ [File Upload] task_files insert failed (non-fatal):",
            fileInsert.error.message,
          );
        }
      } catch (metaError) {
        console.warn("⚠️ [File Upload] task_files dual-path skipped:", metaError);
      }
      perf.mark(perfKey, 'complete-task-files-insert');
    }

    const fileAttachment: FileAttachment = {
      id: `file-${timestamp}`,
      file_name: file.name,
      file_type: fileType,
      file_size: fileSize,
      mime_type: file.type,
      storage_path: storagePath,
      public_url: storagePath,
      entity_type: entityType,
      entity_id: entityId,
      uploaded_by: userId,
      company_id: companyId,
      description,
      tags,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    console.log(`🎉 [File Upload] Complete! Attachment ref is the storage path`);

    perf.end(perfKey);
    
    return fileAttachment;
  } catch (error: any) {
    perf.cancel(perfKey);
    console.error('❌ [File Upload] Failed:', error);
    throw error;
  }
}

/**
 * Delete a file from Supabase Storage
 */
export async function deleteFile(storagePath: string): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase not configured');
  }

  try {
    const { error } = await supabase.storage
      .from(BUILDTRACK_FILES_BUCKET)
      .remove([storagePath]);

    if (error) {
      throw new Error(`Delete failed: ${error.message}`);
    }

    signedUrlCache.delete(storagePath);
    console.log(`🗑️ [File Upload] File deleted: ${storagePath}`);
  } catch (error: any) {
    console.error('❌ [File Upload] Delete failed:', error);
    throw error;
  }
}

/**
 * Sync Image uri for an attachment ref.
 * Local schemes and https pass through (already displayable).
 * A storage object path resolves through the signed-URL cache, or null until
 * that cache is warm — callers should subscribeSignedUrlCache and re-render.
 */
export function attachmentPreviewUri(ref: string): string | null {
  if (!ref) {
    return null;
  }
  if (/^(file:|content:|data:|asset:|ph:|assets-library:)/i.test(ref)) {
    return ref;
  }
  if (/^https?:\/\//i.test(ref)) {
    return ref;
  }
  const storagePath = extractBuildtrackStoragePath(ref);
  if (!storagePath) {
    return ref;
  }
  return getFileUrl(storagePath);
}

/**
 * Sync display URL for a storage path or legacy Supabase Storage URL.
 * Returns a cached signed URL when available; kicks async refresh otherwise.
 * Non-storage https / local URIs pass through.
 */
export function getFileUrl(pathOrUrl: string): string | null {
  if (!pathOrUrl) {
    return null;
  }

  if (/^(file:|content:|data:|asset:)/i.test(pathOrUrl)) {
    return pathOrUrl;
  }

  const storagePath = extractBuildtrackStoragePath(pathOrUrl);
  if (!storagePath) {
    return /^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : null;
  }

  if (!supabase) {
    return null;
  }

  const cached = getFreshCachedSignedUrl(storagePath);
  if (cached) {
    return cached;
  }

  // Stale cache is better than nothing while refresh is in flight
  const stale = signedUrlCache.get(storagePath)?.url ?? null;
  void createSignedFileUrl(storagePath);
  return stale;
}

/**
 * Verify that an uploaded file is accessible
 * Returns true if file can be fetched, false otherwise
 */
export async function verifyUpload(publicUrl: string): Promise<{ success: boolean; error?: string }> {
  try {
    console.log(`🔍 [Upload Verification] Verifying file at: ${publicUrl}`);

    // Try to fetch the file with a HEAD request to check if it exists
    const response = await fetch(publicUrl, {
      method: 'HEAD',
      headers: {
        'Cache-Control': 'no-cache',
      },
    });

    if (response.ok) {
      console.log(`✅ [Upload Verification] File verified successfully`);
      return { success: true };
    } else {
      const error = `File not accessible (HTTP ${response.status})`;
      console.error(`❌ [Upload Verification] ${error}`);
      return { success: false, error };
    }
  } catch (error: any) {
    const errorMessage = error.message || 'Network error during verification';
    console.error(`❌ [Upload Verification] Failed:`, errorMessage);
    return { success: false, error: errorMessage };
  }
}

/**
 * Upload a file with verification
 * Returns UploadResult with success status and file data or error
 */
export async function uploadFileWithVerification(options: FileUploadOptions): Promise<UploadResult> {
  try {
    // Upload the file
    const fileAttachment = await uploadFile(options);

    // HEAD only a real URL. Storage paths are resolved later by getFileUrl;
    // verifying them here would wait on a request the upload no longer needs.
    if (/^https?:\/\//i.test(fileAttachment.public_url)) {
      const verification = await verifyUpload(fileAttachment.public_url);

      if (!verification.success) {
        console.warn(
          `⚠️ [File Upload] Upload completed but signed-URL verification was inconclusive: ${
            verification.error || 'Unknown verification issue'
          }`
        );
      }
    }

    return {
      success: true,
      file: fileAttachment,
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Upload failed',
    };
  }
}

/** @internal test helper — clears signed URL cache between tests */
export function __resetSignedUrlCacheForTests(): void {
  signedUrlCache.clear();
  inflightSignedUrls.clear();
  signedUrlHydratePromise = null;
  if (signedUrlPersistTimer) {
    clearTimeout(signedUrlPersistTimer);
    signedUrlPersistTimer = null;
  }
}
