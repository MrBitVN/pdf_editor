import { PDFDocument, PDFRawStream } from 'pdf-lib';

async function inflateBytes(bytes: Uint8Array): Promise<Uint8Array> {
  try {
    const zlib = await import('node:zlib');
    if (zlib && typeof zlib.inflateSync === 'function') {
      return new Uint8Array(zlib.inflateSync(bytes));
    }
  } catch {
    // Browser fallback
  }
  const pakoModule: any = await import('pako');
  const inflateFn = pakoModule.inflate || pakoModule.default?.inflate;
  return inflateFn(bytes);
}

async function deflateBytes(bytes: Uint8Array): Promise<Uint8Array> {
  try {
    const zlib = await import('node:zlib');
    if (zlib && typeof zlib.deflateSync === 'function') {
      return new Uint8Array(zlib.deflateSync(bytes));
    }
  } catch {
    // Browser fallback
  }
  const pakoModule: any = await import('pako');
  const deflateFn = pakoModule.deflate || pakoModule.default?.deflate;
  return deflateFn(bytes);
}

function stringToHex(str: string): string {
  let hex = '';
  for (let i = 0; i < str.length; i++) {
    hex += str.charCodeAt(i).toString(16).padStart(2, '0');
  }
  return hex.toUpperCase();
}

/**
 * Truly removes targeted text strings/operators from PDF page content streams.
 * Removes literal strings, hex strings, and TJ array tokens directly from the stream.
 * Does NOT draw a white box. Underlying vector paths, strokes, and background images are untouched.
 */
export class ContentStreamCleaner {
  public static async removeTextFromPage(
    pdfDoc: PDFDocument,
    pageIndex: number, // 0-based
    targetTexts: string[]
  ): Promise<boolean> {
    if (!targetTexts || targetTexts.length === 0) return false;

    const page = pdfDoc.getPage(pageIndex);
    const contents = page.node.Contents();
    if (!contents) return false;

    const streamRefs = this.resolveContentStreams(pdfDoc, contents);
    let anyModified = false;

    for (const streamObj of streamRefs) {
      if (!streamObj || typeof streamObj.getContents !== 'function') continue;

      const rawBytes = streamObj.getContents();
      let decompressedText = '';
      let isDeflated = false;

      try {
        const decompressedBytes = await inflateBytes(rawBytes);
        decompressedText = new TextDecoder('latin1').decode(decompressedBytes);
        isDeflated = true;
      } catch {
        decompressedText = new TextDecoder('latin1').decode(rawBytes);
        isDeflated = false;
      }

      let modifiedStreamText = decompressedText;

      for (const rawTarget of targetTexts) {
        if (!rawTarget || rawTarget.trim() === '') continue;

        const cleanTarget = rawTarget.trim();
        const hexTarget = stringToHex(cleanTarget);

        // 1. Literal string matching: (Target) Tj or ' or "
        const escaped = cleanTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const tjRegex = new RegExp(`\\(${escaped}\\)\\s*(Tj|'|")`, 'g');
        if (tjRegex.test(modifiedStreamText)) {
          modifiedStreamText = modifiedStreamText.replace(tjRegex, '() Tj');
          anyModified = true;
        }

        // 2. Hexadecimal string matching: <4F7269...> Tj or ' or "
        const hexTjRegex = new RegExp(`<${hexTarget}>\\s*(Tj|'|")`, 'gi');
        if (hexTjRegex.test(modifiedStreamText)) {
          modifiedStreamText = modifiedStreamText.replace(hexTjRegex, '<> Tj');
          anyModified = true;
        }

        // 3. Match individual words / parts inside hex or literal strings
        const words = cleanTarget.split(/\s+/);
        for (const w of words) {
          if (w.length >= 2) {
            const wEscaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const wordRegex = new RegExp(`\\(${wEscaped}\\)`, 'g');
            if (wordRegex.test(modifiedStreamText)) {
              modifiedStreamText = modifiedStreamText.replace(wordRegex, '()');
              anyModified = true;
            }

            const wHex = stringToHex(w);
            const wHexRegex = new RegExp(`<${wHex}>`, 'gi');
            if (wHexRegex.test(modifiedStreamText)) {
              modifiedStreamText = modifiedStreamText.replace(wHexRegex, '<>');
              anyModified = true;
            }
          }
        }

        // 4. Substring literal replacement if present
        if (modifiedStreamText.includes(cleanTarget)) {
          modifiedStreamText = modifiedStreamText.replaceAll(cleanTarget, ' '.repeat(cleanTarget.length));
          anyModified = true;
        }
      }

      if (anyModified) {
        const newBytes = new TextEncoder().encode(modifiedStreamText);
        if (isDeflated) {
          const reCompressed = await deflateBytes(newBytes);
          this.setStreamContents(pdfDoc, streamObj, reCompressed);
        } else {
          this.setStreamContents(pdfDoc, streamObj, newBytes);
        }
      }
    }

    return anyModified;
  }

  private static resolveContentStreams(pdfDoc: PDFDocument, contents: any): any[] {
    if (!contents) return [];
    const resolved = pdfDoc.context.lookup(contents);
    if (!resolved) return [];

    if (resolved instanceof PDFRawStream || typeof (resolved as any).getContents === 'function') {
      return [resolved];
    }

    const arr = (resolved as any).array || (Array.isArray(resolved) ? resolved : [resolved]);
    const streams: any[] = [];
    for (const item of arr) {
      const s = pdfDoc.context.lookup(item);
      if (s) streams.push(s);
    }
    return streams;
  }

  private static setStreamContents(pdfDoc: PDFDocument, streamObj: any, bytes: Uint8Array) {
    if (streamObj && streamObj.contents !== undefined) {
      streamObj.contents = bytes;
      if (streamObj.dict && typeof streamObj.dict.set === 'function') {
        streamObj.dict.set(pdfDoc.context.obj('Length'), pdfDoc.context.obj(bytes.length));
      }
    }
  }
}
