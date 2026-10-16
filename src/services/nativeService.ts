import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';

export const isNativePlatform = (): boolean => {
  return Capacitor.isNativePlatform();
};

export const getPlatform = (): string => {
  return Capacitor.getPlatform(); // 'ios' | 'android' | 'web'
};

/**
 * Share or save PDF file using native share sheet on Android / iOS
 */
export const sharePdfFile = async (
  pdfBytes: Uint8Array,
  fileName: string = 'document.pdf',
  title: string = 'PDF Document'
): Promise<void> => {
  if (isNativePlatform()) {
    try {
      // 1. Convert Uint8Array to base64
      let binary = '';
      const len = pdfBytes.byteLength;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(pdfBytes[i]);
      }
      const base64Data = btoa(binary);

      // 2. Write temporarily to app cache
      const savedFile = await Filesystem.writeFile({
        path: fileName,
        data: base64Data,
        directory: Directory.Cache,
      });

      // 3. Open native share sheet on iOS / Android
      await Share.share({
        title,
        text: `Share ${fileName}`,
        url: savedFile.uri,
        dialogTitle: 'Save or Share PDF',
      });
      return;
    } catch (err) {
      console.warn('Native share failed, falling back to direct download', err);
    }
  }

  // Fallback download in webview or browser
  const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
