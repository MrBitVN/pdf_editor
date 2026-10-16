// Polyfill Uint8Array.prototype.toHex for Node.js test environment
if (!(Uint8Array.prototype as any).toHex) {
  (Uint8Array.prototype as any).toHex = function () {
    let hex = '';
    for (let i = 0; i < this.length; i++) {
      hex += this[i].toString(16).padStart(2, '0');
    }
    return hex;
  };
}

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import fs from 'node:fs';
import path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist';
import { HybridPdfAdapter } from './src/services/engineAdapters/hybridAdapter';

const TEST_DIR = path.resolve(process.cwd(), 'test-pdfs-verification');

async function createTestFiles() {
  if (!fs.existsSync(TEST_DIR)) {
    fs.mkdirSync(TEST_DIR, { recursive: true });
  }

  // File 1: Multi-page document (10 pages)
  console.log('Generating File 1: Multi-page document (10 pages)...');
  const doc1 = await PDFDocument.create();
  const font1 = await doc1.embedFont(StandardFonts.Helvetica);
  const fontBold1 = await doc1.embedFont(StandardFonts.HelveticaBold);

  for (let i = 1; i <= 10; i++) {
    const page = doc1.addPage([595, 842]);
    page.drawText(`Document Section ${i}: Technical Specification`, {
      x: 50,
      y: 780,
      size: 18,
      font: fontBold1,
      color: rgb(0.1, 0.3, 0.7),
    });
    page.drawText(`Page ${i} of 10 - Generated for multi-page stress test.`, {
      x: 50,
      y: 740,
      size: 12,
      font: font1,
    });
    for (let line = 1; line <= 15; line++) {
      page.drawText(`Item ${line}: Data record with standard ASCII content for evaluation.`, {
        x: 50,
        y: 700 - line * 20,
        size: 10,
        font: font1,
      });
    }
  }
  const bytes1 = await doc1.save();
  const path1 = path.join(TEST_DIR, '01_multi_page.pdf');
  fs.writeFileSync(path1, Buffer.from(bytes1));
  console.log(`Saved File 1: ${path1} (${bytes1.length} bytes, 10 pages)`);

  // File 2: Document with Image
  console.log('Generating File 2: Document with embedded image...');
  const doc2 = await PDFDocument.create();
  const font2 = await doc2.embedFont(StandardFonts.Helvetica);
  const page2 = doc2.addPage([595, 842]);
  page2.drawText('Document with Embedded Visual Content', {
    x: 50,
    y: 780,
    size: 20,
    font: font2,
  });

  // Create a 100x100 solid color PNG in memory
  // Minimal valid 1x1 PNG or embed drawing
  const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjuAAAAAElFTkSuQmCC';
  const imgBytes = Buffer.from(pngBase64, 'base64');
  const embeddedPng = await doc2.embedPng(imgBytes);
  page2.drawImage(embeddedPng, {
    x: 50,
    y: 500,
    width: 200,
    height: 200,
  });
  page2.drawText('Figure 1: Embedded Test Graphics Asset', {
    x: 50,
    y: 470,
    size: 11,
    font: font2,
  });

  const bytes2 = await doc2.save();
  const path2 = path.join(TEST_DIR, '02_with_image.pdf');
  fs.writeFileSync(path2, Buffer.from(bytes2));
  console.log(`Saved File 2: ${path2} (${bytes2.length} bytes)`);

  // File 3: Large file (~1.5 MB with lots of text & metadata)
  console.log('Generating File 3: Large file with dense content...');
  const doc3 = await PDFDocument.create();
  const font3 = await doc3.embedFont(StandardFonts.Helvetica);

  for (let p = 1; p <= 25; p++) {
    const page = doc3.addPage([595, 842]);
    page.drawText(`Large Document Volume - Chapter ${p}`, {
      x: 50,
      y: 790,
      size: 16,
      font: font3,
    });
    for (let r = 0; r < 35; r++) {
      page.drawText(
        `Row ${r}: Heavy workload stress test index record 0x${(p * 100 + r).toString(16)}. Lorem ipsum dolor sit amet.`,
        {
          x: 50,
          y: 760 - r * 18,
          size: 9,
          font: font3,
        }
      );
    }
  }

  const bytes3 = await doc3.save();
  const path3 = path.join(TEST_DIR, '03_large_file.pdf');
  fs.writeFileSync(path3, Buffer.from(bytes3));
  console.log(`Saved File 3: ${path3} (${bytes3.length} bytes, 25 pages)`);

  return [path1, path2, path3];
}

async function verifyPdfFile(filePath: string, label: string) {
  console.log(`\n--------------------------------------------------`);
  console.log(`VERIFYING: [${label}] - ${path.basename(filePath)}`);
  const rawBytes = fs.readFileSync(filePath);
  const buffer = rawBytes.buffer.slice(rawBytes.byteOffset, rawBytes.byteOffset + rawBytes.byteLength);

  // 1. Verify pdfjs loading task with isolated buffer copy
  const bufferCopy = new Uint8Array(buffer.slice(0));
  const loadingTask = pdfjsLib.getDocument({ data: bufferCopy });
  const pdfDoc = await loadingTask.promise;
  console.log(`✓ pdf.js loadDocument SUCCESS: ${pdfDoc.numPages} pages detected.`);

  // 2. Verify viewport & rendering calculation on Page 1
  const page1 = await pdfDoc.getPage(1);
  const dpr = 2.0;
  const scale = 1.2;
  const viewport = page1.getViewport({ scale: scale * dpr });
  const cssWidth = Math.floor(viewport.width / dpr);
  const cssHeight = Math.floor(viewport.height / dpr);
  console.log(`✓ Viewport calculation SUCCESS: canvas dimensions ${Math.floor(viewport.width)}x${Math.floor(viewport.height)} (CSS: ${cssWidth}x${cssHeight})`);

  // 3. Verify text extraction via pdf.js
  const textContent = await page1.getTextContent();
  const textItems = textContent.items.filter((it: any) => it.str && it.str.trim().length > 0);
  console.log(`✓ Text extraction SUCCESS: found ${textItems.length} text items on page 1.`);

  // 4. Verify hybrid engine adapter compatibility
  const adapter = new HybridPdfAdapter();
  const openResult = await adapter.openDocument(buffer.slice(0));
  console.log(`✓ Hybrid engine adapter SUCCESS: ${openResult.numPages} pages initialized.`);
  const blocks = await adapter.getTextBlocks(1);
  console.log(`✓ Hybrid getTextBlocks SUCCESS: clustered into ${blocks.length} interactive Canva blocks.`);

  console.log(`RESULT: PASSED for ${path.basename(filePath)}`);
}

async function runAllVerifications() {
  console.log('=== STARTING VERIFICATION FOR 3 DISTINCT PDF FILES ===');
  const files = await createTestFiles();

  await verifyPdfFile(files[0], '1. MULTI-PAGE DOCUMENT');
  await verifyPdfFile(files[1], '2. DOCUMENT WITH IMAGE');
  await verifyPdfFile(files[2], '3. LARGE FILE DENSE CONTENT');

  console.log('\n==================================================');
  console.log('✓ ALL 3 DISTINCT PDF FILES VERIFIED SUCCESSFULLY! (3/3)');
  console.log('==================================================\n');
}

runAllVerifications().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
