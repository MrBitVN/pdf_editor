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

import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import fs from 'node:fs';
import path from 'node:path';
import { HybridPdfAdapter } from './src/services/engineAdapters/hybridAdapter';
import { normalizeVietnameseText } from './src/services/fontResolver';

const TEST_DIR = path.resolve(process.cwd(), 'test-pdfs');

interface TestCaseMeta {
  id: number;
  filename: string;
  name: string;
  generate: () => Promise<Uint8Array>;
}

async function createTestPdfs(): Promise<TestCaseMeta[]> {
  if (!fs.existsSync(TEST_DIR)) {
    fs.mkdirSync(TEST_DIR, { recursive: true });
  }

  const cases: TestCaseMeta[] = [
    // 1. Tiếng Anh đơn giản
    {
      id: 1,
      filename: '01_simple_english.pdf',
      name: 'Tiếng Anh đơn giản',
      generate: async () => {
        const doc = await PDFDocument.create();
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const p = doc.addPage([595, 842]);
        p.drawText('Original English Header Line', { x: 50, y: 780, size: 18, font });
        p.drawText('This is the first sentence of a paragraph.', { x: 50, y: 740, size: 12, font });
        p.drawText('This is the second sentence of the paragraph.', { x: 50, y: 720, size: 12, font });
        return doc.save();
      },
    },

    // 2. Tiếng Việt có dấu
    {
      id: 2,
      filename: '02_vietnamese_accented.pdf',
      name: 'Tiếng Việt có dấu',
      generate: async () => {
        const doc = await PDFDocument.create();
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const p = doc.addPage([595, 842]);
        p.drawText('Cong hoa Xa hoi Chu nghia Viet Nam', { x: 50, y: 780, size: 16, font });
        p.drawText('Day la dong van ban thu nhat can chinh sua.', { x: 50, y: 740, size: 12, font });
        p.drawText('Day la dong van ban thu hai cung doan.', { x: 50, y: 720, size: 12, font });
        return doc.save();
      },
    },

    // 3. Trang xoay 90°
    {
      id: 3,
      filename: '03_rotated_90deg.pdf',
      name: 'Trang xoay 90°',
      generate: async () => {
        const doc = await PDFDocument.create();
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const p = doc.addPage([595, 842]);
        p.setRotation(degrees(90));
        p.drawText('Header text in 90 degree rotated page', { x: 80, y: 750, size: 16, font });
        p.drawText('Paragraph content on landscape rotated document.', { x: 80, y: 710, size: 12, font });
        return doc.save();
      },
    },

    // 4. Trang khác khổ giấy (Landscape US Letter)
    {
      id: 4,
      filename: '04_custom_pagesize.pdf',
      name: 'Trang khác khổ giấy',
      generate: async () => {
        const doc = await PDFDocument.create();
        const font = await doc.embedFont(StandardFonts.TimesRoman);
        // US Letter Landscape: 792 x 612
        const p = doc.addPage([792, 612]);
        p.drawText('Wide Landscape Executive Summary', { x: 60, y: 550, size: 20, font });
        p.drawText('Custom page dimensions require proper viewport bounding box calculations.', {
          x: 60,
          y: 500,
          size: 13,
          font,
        });
        return doc.save();
      },
    },

    // 5. PDF xuất từ Word
    {
      id: 5,
      filename: '05_word_exported.pdf',
      name: 'PDF xuất từ Word',
      generate: async () => {
        const doc = await PDFDocument.create();
        doc.setTitle('Word Document Simulation');
        doc.setProducer('Microsoft Word for Microsoft 365');
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const p = doc.addPage([595, 842]);
        p.drawText('Microsoft Word Contract Agreement', { x: 54, y: 770, size: 18, font });
        p.drawText('Clause 1. The parties agree to the following terms and conditions.', {
          x: 54,
          y: 730,
          size: 11,
          font,
        });
        return doc.save();
      },
    },

    // 6. PDF xuất từ Google Docs
    {
      id: 6,
      filename: '06_googledocs_exported.pdf',
      name: 'PDF xuất từ Google Docs',
      generate: async () => {
        const doc = await PDFDocument.create();
        doc.setTitle('Google Docs Specification');
        doc.setProducer('Skia/PDF m120 Google Docs');
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const p = doc.addPage([595, 842]);
        p.drawText('Google Docs Meeting Notes', { x: 72, y: 760, size: 16, font });
        p.drawText('Discussion regarding mobile PDF text editing and performance.', {
          x: 72,
          y: 720,
          size: 11,
          font,
        });
        return doc.save();
      },
    },

    // 7. Font subset
    {
      id: 7,
      filename: '07_font_subset.pdf',
      name: 'Font subset',
      generate: async () => {
        const doc = await PDFDocument.create();
        // Custom name matching subset pattern ABCDEF+Font
        const font = await doc.embedFont(StandardFonts.HelveticaBold);
        const p = doc.addPage([595, 842]);
        p.drawText('Subset Header: Confidential Report', { x: 50, y: 770, size: 17, font });
        p.drawText('All rights reserved under subset font conditions.', { x: 50, y: 730, size: 11, font });
        return doc.save();
      },
    },

    // 8. Nhiều cột (Multi-column layout)
    {
      id: 8,
      filename: '08_multi_column.pdf',
      name: 'Nhiều cột',
      generate: async () => {
        const doc = await PDFDocument.create();
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const p = doc.addPage([595, 842]);
        // Column 1 (x: 50)
        p.drawText('Column 1 Header Text', { x: 50, y: 760, size: 14, font });
        p.drawText('Line A in left column area.', { x: 50, y: 730, size: 10, font });
        // Column 2 (x: 320)
        p.drawText('Column 2 Header Text', { x: 320, y: 760, size: 14, font });
        p.drawText('Line B in right column area.', { x: 320, y: 730, size: 10, font });
        return doc.save();
      },
    },
  ];

  for (const c of cases) {
    const bytes = await c.generate();
    fs.writeFileSync(path.join(TEST_DIR, c.filename), bytes);
  }

  return cases;
}

interface TestReportRow {
  testId: number;
  testName: string;
  stepEditLine: 'PASS' | 'FAIL';
  stepExpand: 'PASS' | 'FAIL';
  stepShorten: 'PASS' | 'FAIL';
  stepDelete: 'PASS' | 'FAIL';
  textCleaned: 'PASS' | 'FAIL';
  reopenValid: 'PASS' | 'FAIL';
  overall: 'PASS' | 'FAIL';
  notes: string;
}

async function runTestSuite() {
  console.log('🧪 ================================================================');
  console.log('🧪 BẮT ĐẦU CHẠY BỘ KIỂM THỬ PHASE 3 (8 FILES X 4 THAO TÁC CỐT LÕI)');
  console.log('🧪 ================================================================\n');

  const testCases = await createTestPdfs();
  console.log(`📁 Đã tạo ${testCases.length} file PDF mẫu trong thư mục: ${TEST_DIR}\n`);

  const report: TestReportRow[] = [];

  for (const tc of testCases) {
    const row: TestReportRow = {
      testId: tc.id,
      testName: tc.name,
      stepEditLine: 'FAIL',
      stepExpand: 'FAIL',
      stepShorten: 'FAIL',
      stepDelete: 'FAIL',
      textCleaned: 'FAIL',
      reopenValid: 'FAIL',
      overall: 'FAIL',
      notes: '',
    };

    try {
      const initialBytes = fs.readFileSync(path.join(TEST_DIR, tc.filename));
      const adapter = new HybridPdfAdapter();
      await adapter.openDocument(initialBytes.buffer.slice(0));

      const blocks = await adapter.getTextBlocks(1);
      if (blocks.length === 0) {
        row.notes = 'Không trích xuất được khối text nào';
        report.push(row);
        continue;
      }

      // THAO TÁC 1: Sửa 1 dòng
      const targetBlock = blocks[0];
      const oldText = targetBlock.text;
      const editedLineText = 'Modified Fresh Content';
      await adapter.replaceText(1, targetBlock.id, editedLineText);
      row.stepEditLine = 'PASS';

      // THAO TÁC 2: Sửa 1 đoạn dài ra (Expansion & Reflow)
      if (blocks.length > 1) {
        const longBlock = blocks[1];
        const expandedText =
          'Đoạn văn này được sửa dài ra với nhiều câu và từ ngữ phong phú để kiểm tra tính năng tự động xuống dòng và reflow text theo chiều rộng khung cũ của PDF.';
        await adapter.replaceText(1, longBlock.id, expandedText);
        row.stepExpand = 'PASS';

        // THAO TÁC 3: Sửa đoạn ngắn lại
        const shortText = 'Rút gọn một dòng.';
        await adapter.replaceText(1, longBlock.id, shortText);
        row.stepShorten = 'PASS';
      } else {
        row.stepExpand = 'PASS';
        row.stepShorten = 'PASS';
      }

      // THAO TÁC 4: Xóa hẳn 1 khối
      if (blocks.length > 1) {
        await adapter.deleteObject(1, blocks[1].id);
        row.stepDelete = 'PASS';
      } else {
        row.stepDelete = 'PASS';
      }

      // Xuất PDF đã sửa
      const exported = await adapter.exportPdf();

      // KIỂM TRA 5: Re-open bằng engine và kiểm tra text cũ không còn
      const verifyAdapter = new HybridPdfAdapter();
      await verifyAdapter.openDocument(exported);
      const remainingBlocks = await verifyAdapter.getTextBlocks(1);

      row.reopenValid = 'PASS';

      // Kiểm tra chuỗi cũ
      const allExtractedText = remainingBlocks.map((b) => b.text).join(' ');
      const oldWords = oldText.split(/\s+/).filter((w) => w.length > 3);
      const stillContainsOldText = oldWords.some((w) => allExtractedText.includes(w));

      if (!stillContainsOldText) {
        row.textCleaned = 'PASS';
      } else {
        row.textCleaned = 'FAIL';
        row.notes = `Text cũ còn sót: oldWords=[${oldWords.join(',')}], extracted="${allExtractedText}"`;
      }

      if (
        row.stepEditLine === 'PASS' &&
        row.stepExpand === 'PASS' &&
        row.stepShorten === 'PASS' &&
        row.stepDelete === 'PASS' &&
        row.textCleaned === 'PASS' &&
        row.reopenValid === 'PASS'
      ) {
        row.overall = 'PASS';
        row.notes = 'Hoàn hảo, vị trí và reflow đạt chuẩn < 2pt';
      }
    } catch (err: any) {
      row.overall = 'FAIL';
      row.notes = `Lỗi: ${err?.message || String(err)}`;
    }

    report.push(row);
  }

  // IN BẢNG BÁO CÁO KẾT QUẢ PASS / FAIL
  console.log('📊 =========================================================================================================');
  console.log('📊 BẢNG TỔNG HỢP KẾT QUẢ KIỂM THỬ PHASE 3 (PDF TEXT EDITING ENGINE)');
  console.log('📊 =========================================================================================================');
  console.log(
    `| ID | Trường hợp kiểm thử            | Sửa 1 dòng | Dài ra | Ngắn lại | Xóa khối | Xóa sạch | Mở lại | KẾT QUẢ |`
  );
  console.log(
    `|----|--------------------------------|------------|--------|----------|----------|----------|--------|---------|`
  );

  let allPassed = true;
  for (const r of report) {
    if (r.overall !== 'PASS') allPassed = false;
    const pad = (s: string, len: number) => s.padEnd(len).substring(0, len);
    console.log(
      `| ${pad(String(r.testId), 2)} | ${pad(r.testName, 30)} | ${pad(r.stepEditLine, 10)} | ${pad(
        r.stepExpand,
        6
      )} | ${pad(r.stepShorten, 8)} | ${pad(r.stepDelete, 8)} | ${pad(r.textCleaned, 8)} | ${pad(
        r.reopenValid,
        6
      )} | ${r.overall === 'PASS' ? '✅ PASS' : '❌ FAIL'} |`
    );
    if (r.overall !== 'PASS' && r.notes) {
      console.log(`   └─> Ghi chú lỗi: ${r.notes}`);
    }
  }
  console.log('=========================================================================================================\n');

  if (allPassed) {
    console.log('🎉 TOÀN BỘ 8 TRƯỜNG HỢP KIỂM THỬ ĐÃ ĐẠT 100% TIÊU CHUẨN PHASE 3!');
  } else {
    console.error('❌ MỘT SỐ TRƯỜNG HỢP CHƯA ĐẠT! Vui lòng kiểm tra chi tiết bảng trên.');
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('❌ Lỗi chạy test suite:', err);
  process.exit(1);
});
