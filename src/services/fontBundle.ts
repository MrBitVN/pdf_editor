import { PDFDocument, PDFFont, StandardFonts } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import fs from 'node:fs';
import path from 'node:path';

// Cache loaded font bytes in memory
const fontBytesCache = new Map<string, Uint8Array>();

async function getFontBytes(fontFileName: string): Promise<Uint8Array | null> {
  if (fontBytesCache.has(fontFileName)) {
    return fontBytesCache.get(fontFileName)!;
  }

  try {
    // 1. Try Node.js filesystem (used in tests / build)
    const localPath = path.resolve(process.cwd(), 'src/assets/fonts', fontFileName);
    if (fs.existsSync(localPath)) {
      const bytes = fs.readFileSync(localPath);
      fontBytesCache.set(fontFileName, new Uint8Array(bytes));
      return fontBytesCache.get(fontFileName)!;
    }
  } catch {
    // Not in Node environment
  }

  try {
    // 2. Try browser fetch
    const response = await fetch(`/fonts/${fontFileName}`);
    if (response.ok) {
      const buf = await response.arrayBuffer();
      const bytes = new Uint8Array(buf);
      fontBytesCache.set(fontFileName, bytes);
      return bytes;
    }
  } catch {
    // Fetch failed
  }

  return null;
}

export async function embedAppropriateFont(
  pdfDoc: PDFDocument,
  fontFamily: string,
  isBold: boolean,
  isItalic: boolean,
  text: string
): Promise<PDFFont> {
  const hasExtendedChars = /[^\x00-\x7F]/.test(text);

  // If text has Vietnamese or extended unicode characters, we MUST embed a Unicode TTF font via fontkit
  if (hasExtendedChars) {
    pdfDoc.registerFontkit(fontkit);

    let fontFileName = 'Roboto-Regular.ttf';
    if (/serif|times/i.test(fontFamily)) {
      fontFileName = isBold ? 'NotoSerif-Bold.ttf' : 'NotoSerif-Regular.ttf';
    } else {
      if (isBold) {
        fontFileName = 'Roboto-Bold.ttf';
      } else if (isItalic) {
        fontFileName = 'Roboto-Italic.ttf';
      } else {
        fontFileName = 'Roboto-Regular.ttf';
      }
    }

    const bytes = await getFontBytes(fontFileName);
    if (bytes) {
      try {
        // Embed subset font containing only used glyphs (Prompt 3.3 requirement)
        return await pdfDoc.embedFont(bytes, { subset: true });
      } catch (err) {
        console.warn(`Failed to embed subset font ${fontFileName}:`, err);
      }
    }
  }

  // Fallback to standard PDF fonts for ASCII text
  if (/serif|times/i.test(fontFamily)) {
    return pdfDoc.embedFont(isBold ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman);
  } else if (/mono|courier/i.test(fontFamily)) {
    return pdfDoc.embedFont(isBold ? StandardFonts.CourierBold : StandardFonts.Courier);
  }

  return pdfDoc.embedFont(isBold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
}
