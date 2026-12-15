import { Alert, Linking } from "react-native";
import * as Sharing from "expo-sharing";
import * as WebBrowser from "expo-web-browser";

import { ensureEvidenceFile } from "@/api/evidenceFileCache";
import { createSignedFileUrl, extractBuildtrackStoragePath } from "@/api/fileUploadService";

function shareOptions(storagePath: string) {
  const ext = storagePath.split(".").pop()?.toLowerCase() ?? "";
  const known: Record<string, { mimeType: string; UTI: string }> = {
    xlsx: {
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      UTI: "org.openxmlformats.spreadsheetml.sheet",
    },
    docx: {
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      UTI: "org.openxmlformats.wordprocessingml.document",
    },
  };
  return known[ext];
}

function isPdfUri(uri: string): boolean {
  return /\.pdf(?:$|[?#])/i.test(uri);
}

export async function openPdf(uri: string) {
  const storagePath = extractBuildtrackStoragePath(uri);
  let signed: string | null = null;
  if (storagePath) {
    try {
      signed = await createSignedFileUrl(storagePath);
    } catch {
      signed = null;
    }
  }
  const remote = signed || (/^https?:/i.test(uri) ? uri : "");
  if (/^https?:/i.test(remote)) {
    await WebBrowser.openBrowserAsync(remote);
    return;
  }
  const localUri = storagePath ? await ensureEvidenceFile(storagePath) : /^file:/i.test(uri) ? uri : "";
  if (localUri) {
    await Linking.openURL(localUri);
    return;
  }
  throw new Error("unavailable");
}

export async function openStoredDocument(uri: string) {
  try {
    const storagePath = extractBuildtrackStoragePath(uri);
    if (storagePath) {
      const localUri = await ensureEvidenceFile(storagePath);
      if (localUri && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(localUri, shareOptions(storagePath));
        return;
      }
    }
    const signed = storagePath ? await createSignedFileUrl(storagePath) : null;
    const target = signed || (/^(https?:|file:|content:)/i.test(uri) ? uri : "");
    if (!target) {
      throw new Error("unavailable");
    }
    if (/^https?:/i.test(target)) {
      await WebBrowser.openBrowserAsync(target);
      return;
    }
    await Linking.openURL(target);
  } catch {
    Alert.alert("Can't open this file", "Try again in a moment.");
  }
}

export async function openTaskFile(uri: string) {
  if (isPdfUri(uri)) {
    await openPdf(uri);
    return;
  }
  await openStoredDocument(uri);
}
