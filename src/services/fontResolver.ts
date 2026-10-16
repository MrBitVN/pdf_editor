/**
 * Font Resolver: Maps original PDF fonts to equivalent Unicode-compliant fonts
 * with full Vietnamese diacritics support and font fallback hierarchy.
 */

export interface ResolvedFont {
  fontFamily: string;
  isFallback: boolean;
  warning?: string;
  isBold: boolean;
  isItalic: boolean;
}

// Common font mapping table
const FONT_MAP: Record<string, string> = {
  // Sans-serif
  arial: 'Roboto, "Liberation Sans", sans-serif',
  helvetica: 'Roboto, "Liberation Sans", sans-serif',
  calibri: 'Carlito, "Open Sans", sans-serif',
  verdana: '"Open Sans", "DejaVu Sans", sans-serif',
  tahoma: '"Open Sans", "Segoe UI", sans-serif',
  trebuchet: '"Open Sans", sans-serif',
  'segoe ui': '"Segoe UI", Roboto, sans-serif',

  // Serif
  times: '"Noto Serif", "Liberation Serif", serif',
  'times new roman': '"Noto Serif", "Liberation Serif", serif',
  georgia: '"Noto Serif", Georgia, serif',
  garamond: '"Noto Serif", Garamond, serif',
  cambria: '"Noto Serif", serif',

  // Monospace
  courier: '"JetBrains Mono", "Courier Prime", monospace',
  'courier new': '"JetBrains Mono", "Courier Prime", monospace',
  consolas: '"JetBrains Mono", Consolas, monospace',
  monaco: '"JetBrains Mono", monospace',
};

// Check if a font name indicates a PDF subset (e.g. "ABCDEF+ArialMT")
export function isSubsetPDF(fontName: string): boolean {
  return /^[A-Z]{6}\+/.test(fontName);
}

// Clean font name from subset prefixes and PDF internal tags
export function cleanFontName(fontName: string): string {
  return fontName.replace(/^[A-Z]{6}\+/, '').replace(/[-,_](Bold|Italic|Regular|MT|PSMT|BoldItalic)$/i, '').trim();
}

/**
 * Normalizes text to Unicode NFC form (Canonical Decomposition, followed by Canonical Composition)
 * to ensure Vietnamese diacritics (dấu tiếng Việt) are unified into standard precomposed glyphs.
 */
export function normalizeVietnameseText(text: string): string {
  if (!text) return '';
  return text.normalize('NFC');
}

/**
 * Resolves the best font for the new text following the 4-step hierarchy:
 * 1. Original font if available and has full glyph set
 * 2. Mapping table for popular fonts
 * 3. Categorical match (Serif, Sans, Mono) + Bold/Italic flags
 * 4. Fallback badge notice
 */
export function resolveFont(originalFont: string, newText: string): ResolvedFont {
  const normalized = normalizeVietnameseText(newText);
  const isSubset = isSubsetPDF(originalFont);
  const cleaned = cleanFontName(originalFont).toLowerCase();

  const isBold = /bold|black|heavy/i.test(originalFont);
  const isItalic = /italic|oblique/i.test(originalFont);

  // Check if text contains non-ASCII characters (like Vietnamese or accents)
  const hasExtendedChars = /[^\x00-\x7F]/.test(normalized);

  // 1. If original font is a subset and text has extended characters, original font cannot be used safely
  if (isSubset && hasExtendedChars) {
    // Find closest mapping
    for (const [key, target] of Object.entries(FONT_MAP)) {
      if (cleaned.includes(key)) {
        return {
          fontFamily: target,
          isFallback: true,
          warning: `Font gốc là subset (${originalFont}). Đã dùng font thay thế: ${target.split(',')[0].replace(/"/g, '')}`,
          isBold,
          isItalic,
        };
      }
    }

    // Categorical fallback
    if (/serif|times|roman/i.test(cleaned)) {
      return {
        fontFamily: '"Noto Serif", "Liberation Serif", serif',
        isFallback: true,
        warning: 'Font gốc thiếu glyph dấu tiếng Việt. Đã dùng font Serif thay thế (Noto Serif).',
        isBold,
        isItalic,
      };
    } else if (/mono|courier|code/i.test(cleaned)) {
      return {
        fontFamily: '"JetBrains Mono", monospace',
        isFallback: true,
        warning: 'Đã dùng font Monospace thay thế.',
        isBold,
        isItalic,
      };
    }

    // Default sans-serif fallback
    return {
      fontFamily: 'Roboto, "Be Vietnam Pro", sans-serif',
      isFallback: true,
      warning: 'Đã dùng font thay thế hỗ trợ tiếng Việt (Roboto / Be Vietnam Pro).',
      isBold,
      isItalic,
    };
  }

  // 2. Direct name mapping
  for (const [key, target] of Object.entries(FONT_MAP)) {
    if (cleaned.includes(key)) {
      return {
        fontFamily: target,
        isFallback: false,
        isBold,
        isItalic,
      };
    }
  }

  // 3. Fallback by style
  if (/serif|times/i.test(cleaned)) {
    return {
      fontFamily: '"Noto Serif", serif',
      isFallback: true,
      warning: 'Đã dùng font Noto Serif thay thế.',
      isBold,
      isItalic,
    };
  } else if (/mono|courier/i.test(cleaned)) {
    return {
      fontFamily: '"JetBrains Mono", monospace',
      isFallback: true,
      warning: 'Đã dùng font JetBrains Mono thay thế.',
      isBold,
      isItalic,
    };
  }

  return {
    fontFamily: originalFont || 'Roboto, sans-serif',
    isFallback: false,
    isBold,
    isItalic,
  };
}
