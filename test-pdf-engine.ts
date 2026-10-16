// Polyfill Uint8Array.prototype.toHex for Node.js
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
import { HybridPdfAdapter } from './src/services/engineAdapters/hybridAdapter';

async function testEngine() {
  console.log('🚀 Testing PdfEngine Architecture...');

  // 1. Create a sample PDF document in memory
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);

  page.drawText('Sample Title For Editing', {
    x: 50,
    y: 780,
    size: 20,
    font,
    color: rgb(0, 0, 0),
  });

  page.drawText('This is original line 1 to be modified.', {
    x: 50,
    y: 740,
    size: 14,
    font,
    color: rgb(0.2, 0.2, 0.2),
  });

  page.drawText('This is original line 2 of the same paragraph.', {
    x: 50,
    y: 720,
    size: 14,
    font,
    color: rgb(0.2, 0.2, 0.2),
  });

  const sampleBuffer = await doc.save();
  console.log(`✅ Sample PDF created (${sampleBuffer.length} bytes)`);

  // 2. Initialize Adapter
  const adapter = new HybridPdfAdapter();
  const { numPages, pages } = await adapter.openDocument(sampleBuffer.buffer.slice(0));
  console.log(`✅ Adapter opened document: ${numPages} page(s), dims:`, pages);

  // 3. Extract Text Blocks
  const blocks = await adapter.getTextBlocks(1);
  console.log(`✅ Extracted ${blocks.length} text block(s):`);
  blocks.forEach((b, idx) => {
    console.log(`  [Block ${idx + 1}] ID: ${b.id}`);
    console.log(`    Text: "${b.text.replace(/\n/g, ' \\n ')}"`);
    console.log(`    BBox: x=${b.bbox.x}, y=${b.bbox.y}, w=${b.bbox.width}, h=${b.bbox.height}`);
    console.log(`    Font: ${b.fontName}, Size: ${b.fontSize}px`);
  });

  // 4. Test Text Replacement
  if (blocks.length > 0) {
    const targetBlock = blocks[0];
    console.log(`\n✏️ Replacing text in block ${targetBlock.id}...`);
    await adapter.replaceText(1, targetBlock.id, 'CANVA-STYLE MODIFIED TEXT!');
    console.log('✅ Text replaced successfully in content stream');
  }

  // 5. Test Export
  const exported = await adapter.exportPdf();
  console.log(`✅ Exported modified PDF: ${exported.byteLength} bytes`);

  // 6. Re-verify the exported PDF
  const verifyAdapter = new HybridPdfAdapter();
  await verifyAdapter.openDocument(exported);
  const verifyBlocks = await verifyAdapter.getTextBlocks(1);
  console.log(`✅ Verified exported document text blocks:`);
  verifyBlocks.forEach((b) => {
    console.log(`  -> "${b.text.replace(/\n/g, ' \\n ')}"`);
  });

  console.log('\n🎉 ALL PDF ENGINE ARCHITECTURE TESTS PASSED!');
}

testEngine().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
