import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export interface SaveAndShareOptions {
  filename: string;
  content: string;
  mimeType: string;
  uti?: string;
  dialogTitle: string;
}

export interface SaveAndShareResult {
  uri: string;
  shared: boolean;
}

export function getNativeRandomBytes(length: number): Uint8Array {
  return Crypto.getRandomBytes(length);
}

/**
 * Writes a UTF-8 text file to the app cache directory using Expo SDK 58 File API
 * and opens the native share/save sheet (or triggers a browser download on Web).
 */
export async function saveAndShareTextFileAsync(
  options: SaveAndShareOptions
): Promise<SaveAndShareResult> {
  if (Platform.OS === 'web') {
    const doc = (globalThis as { document?: Document }).document;
    if (doc && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
      const blob = new Blob([options.content], { type: options.mimeType });
      const url = URL.createObjectURL(blob);
      const anchor = doc.createElement('a');
      anchor.href = url;
      anchor.download = options.filename;
      doc.body.appendChild(anchor);
      anchor.click();
      doc.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      return { uri: options.filename, shared: true };
    }
    throw new Error('File download is not supported in this browser environment.');
  }

  const file = new File(Paths.cache, options.filename);
  file.create({ overwrite: true });
  await file.write(options.content);

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: options.mimeType,
      UTI: options.uti,
      dialogTitle: options.dialogTitle,
    });
    return { uri: file.uri, shared: true };
  }

  return { uri: file.uri, shared: false };
}

export type PickBackupResult =
  | { canceled: true }
  | { canceled: false; name: string; content: string; size?: number };

/**
 * Opens the system document picker to select an encrypted PaisaPal backup file
 * and reads its UTF-8 text content via Expo SDK 58 File API.
 */
export async function pickBackupTextFileAsync(): Promise<PickBackupResult> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { canceled: true };
  }

  const asset = result.assets[0];
  let content: string;

  if (Platform.OS === 'web' && asset.file) {
    content = await asset.file.text();
  } else {
    const picked = new File(asset.uri);
    content = await picked.text();
  }

  return {
    canceled: false,
    name: asset.name,
    content,
    size: asset.size,
  };
}
