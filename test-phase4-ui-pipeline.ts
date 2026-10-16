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

import { PdfEngine } from './src/services/pdfEngine';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import * as fs from 'fs';
import * as path from 'path';

async function runPipelineTests() {
  console.log('=== TEST SUITE: CANVA EDITING & PIPELINE INTEGRATION ===\n');

  // 1. Create a test PDF with original text
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Mobile PDF Service Agreement', { x: 50, y: 770, size: 20, font, color: rgb(0.1, 0.2, 0.8) });
  page.drawText('Article 1: Party A agrees to provide PDF editing services.', { x: 50, y: 730, size: 12, font });
  page.drawText('Contract Value: 10,000,000 VND.', { x: 50, y: 700, size: 12, font });

  const originalBytes = await doc.save();
  const engine = PdfEngine.getInstance();
  await engine.openDocument(originalBytes.buffer as ArrayBuffer);

  // Test 1: Extract TextBlocks
  console.log('Test 1: getTextBlocks() extraction');
  const blocks = await engine.getTextBlocks(1);
  console.log(`Extracted ${blocks.length} text blocks.`);
  if (blocks.length === 0) throw new Error('Failed to extract text blocks');
  console.log('✓ getTextBlocks() PASS\n');

  // Test 2: Replace & Move Text (Canva style: user dragged & changed text)
  console.log('Test 2: Canva edit + move original text block');
  const contractValueBlock = blocks.find((b) => b.text.includes('10,000,000') || b.text.includes('Contract'));
  if (!contractValueBlock) throw new Error('Contract value block not found');

  const newBBox = {
    x: contractValueBlock.bbox.x + 30,
    y: contractValueBlock.bbox.y + 10,
    width: contractValueBlock.bbox.width + 50,
    height: contractValueBlock.bbox.height,
  };

  await engine.replaceText(1, contractValueBlock.id, 'Giá trị hợp đồng điều chỉnh: 15,000,000 VND (Đã duyệt)', {
    fontSize: 14,
    color: '#ef4444',
    bbox: newBBox,
    isBold: true,
  });
  console.log('✓ replaceText with custom bbox & color PASS\n');

  // Test 3: Add New Textbox (Canva "Văn bản" button)
  console.log('Test 3: Add new text block via addText()');
  await engine.addText(1, 'Ghi chú bổ sung: Đã ký điện tử qua Canva UI', {
    x: 50,
    y: 200,
    width: 350,
    height: 30,
  }, {
    fontSize: 13,
    color: '#10b981',
    isBold: true,
  });
  console.log('✓ addText() PASS\n');

  // Test 4: Embed Annotation Overlay (Drawings, signatures, shapes)
  console.log('Test 4: Embed visual annotation layer (PNG overlay)');
  // Create a minimal 1x1 transparent PNG data URL or simple test PNG
  // 1x1 PNG base64
  const transparentPngBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await engine.embedAnnotationLayer(1, transparentPngBase64);
  console.log('✓ embedAnnotationLayer() PASS\n');

  // Test 5: Full Document Export
  console.log('Test 5: exportPdf() full modified PDF');
  const exportedBuffer = await engine.exportPdf();
  if (!exportedBuffer || exportedBuffer.byteLength < 500) {
    throw new Error('Exported PDF buffer is invalid or empty');
  }

  // Verify exported PDF structure with pdf-lib
  const verifyDoc = await PDFDocument.load(exportedBuffer);
  console.log(`Exported PDF has ${verifyDoc.getPageCount()} pages, size: ${exportedBuffer.byteLength} bytes.`);

  // Write output artifact for review
  const outPath = path.join(process.cwd(), 'test-canva-output.pdf');
  fs.writeFileSync(outPath, Buffer.from(exportedBuffer));
  console.log(`Saved output to ${outPath}`);
  console.log('✓ exportPdf() PASS\n');

  console.log('=== ALL PIPELINE & CANVA TESTS PASSED (5/5) ===');
}

runPipelineTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
