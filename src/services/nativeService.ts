import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';

export const isNativePlatform = (): boolean => {
  return Capacitor.isNativePlatform();
};

export const getPlatform = (): string => {
  return Capacitor.getPlatform(); // 'ios' | 'android' | 'web'
};

const uint8ToBase64 = (bytes: Uint8Array): string => {
  const chunkSize = 0x8000; // 32KB chunks to avoid call stack / string concat limits on iOS JSC
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    chunks.push(String.fromCharCode.apply(null, Array.from(slice)));
  }
  return btoa(chunks.join(''));
};

const sanitizePdfFileName = (name: string): string => {
  const base = (name || 'document.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
};

/**
 * Share or save PDF file using native share sheet on Android / iOS
 */
export const sharePdfFile = async (
  pdfBytes: Uint8Array,
  fileName: string = 'document.pdf',
  title: string = 'PDF Document'
): Promise<void> => {
  const safeName = sanitizePdfFileName(fileName);

  if (isNativePlatform()) {
    try {
      const base64Data = uint8ToBase64(pdfBytes);

      // Write temporarily to app cache
      const savedFile = await Filesystem.writeFile({
        path: safeName,
        data: base64Data,
        directory: Directory.Cache,
      });

      // On iOS, passing both `text` and `url` makes UIActivityViewController share two items,
      // which breaks "Save to Files" and PDF-only targets. Pass `url` only on iOS.
      const sharePayload: Parameters<typeof Share.share>[0] =
        getPlatform() === 'ios'
          ? {
              title,
              url: savedFile.uri,
              dialogTitle: 'Save or Share PDF',
            }
          : {
              title,
              text: `Share ${safeName}`,
              url: savedFile.uri,
              dialogTitle: 'Save or Share PDF',
            };

      await Share.share(sharePayload);
      return;
    } catch (err: any) {
      const msg = String(err?.message || err || '').toLowerCase();
      if (msg.includes('cancel')) {
        // User dismissed the native share sheet; do not trigger browser fallback
        return;
      }
      console.warn('Native share failed, falling back to direct download', err);
    }
  }

  // Fallback download in browser
  const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
