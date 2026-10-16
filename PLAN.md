# PDF Reader - Easy Editor (Mobile-Only iOS & Android)

A dedicated, mobile-first PDF Reader & Annotation application engineered exclusively for **Android and iOS** mobile devices (powered by **Vue 3 + Vite + TypeScript + Pinia + pdf.js + Fabric.js + pdf-lib + Capacitor**).

---

## 📱 NGUYÊN TẮC UX MOBILE-FIRST (Bắt buộc cho mọi tính năng)

1. **Thiết kế cho màn hình 375px trước, desktop sau**: Mọi thành phần đều phải hiển thị và thao tác hoàn hảo trên các màn hình nhỏ hẹp.
2. **Mọi nút/handle chạm được tối thiểu 44x44px**: Vùng hit của các nút, anchor handle resize, xoay đối tượng phải rộng tối thiểu 44px để ngón tay dễ thao tác.
3. **Thao tác trực tiếp (Direct Manipulation)**:
   - Chạm đối tượng để chọn
   - Kéo để di chuyển
   - 2 ngón để zoom / xoay
   - Chạm đúp vào text để sửa
   - Chạm vùng trống để bỏ chọn
4. **Thanh công cụ theo ngữ cảnh (Contextual Toolbar)**: Chọn gì thì hiện công cụ của thứ đó ở thanh công cụ dưới cùng, kèm floating mini-menu trên đối tượng (Nhân đôi, Khóa, Xóa).
5. **Công cụ chính nằm ở dưới màn hình (Tầm ngón cái - Thumb Zone)**: Không để thanh công cụ phức tạp ở trên đỉnh màn hình.
6. **Mọi bảng tùy chỉnh là Bottom Sheet kéo lên**: Không dùng modal popup giữa màn hình che mất trang. Hỗ trợ vuốt xuống hoặc chạm ra ngoài để đóng.
7. **Phản hồi tức thì**: Không thao tác nào trễ quá 100ms, kéo thả duy trì 60fps.
8. **Luôn có Undo/Redo và tự động lưu nháp**: Bảo toàn lịch sử thao tác của người dùng.
9. **Tôn trọng safe-area và bàn phím ảo**: Sử dụng `env(safe-area-inset-*)`, `dvh` thay vì `vh`, tự cuộn đối tượng lên trên khi mở bàn phím ảo (visualViewport API).

---

## 📐 BỐ CỤC MÀN HÌNH EDITOR (Kiểu Canva)

```
┌──────────────────────────┐
│ ←  Tên file   ↶ ↷  Xuất  │  Header gọn: Back, Tên file, Undo/Redo, Xuất
├──────────────────────────┤
│                          │
│     Vùng xem trang PDF   │  Chiếm tối đa diện tích (zoom/cuộn tự do, smart guides)
│    (zoom/cuộn tự do)     │
│                          │
├──────────────────────────┤
│ [trang1][trang2][trang3] │  Dải thumbnail trang (thu gọn được)
├──────────────────────────┤
│ Văn bản Vẽ Hình Ảnh Ký … │  Thanh công cụ chính (cuộn ngang) / Thanh ngữ cảnh khi chọn object
└──────────────────────────┘
```

---

## 🗺️ LỘ TRÌNH THỰC HIỆN TỐI ƯU CANVA-STYLE

- [x] **Phase 1: Bố cục Editor & Reusable BottomSheet**
  - [x] Header tối giản: Nút Back, Tên file, Undo, Redo, nút Xuất/Chia sẻ
  - [x] Bottom Toolbar cuộn ngang: Văn bản, Vẽ tay, Hình khối, Ảnh, Chữ ký, Khảm/Che mờ (Mosaic), Quản lý trang
  - [x] Dải thumbnail trang thu gọn/mở rộng mượt mà
  - [x] Component `BottomSheet.vue` với các snap points (peek, half, full), vuốt trượt cảm ứng mượt mà
  - [x] Tích hợp CSS `env(safe-area-inset-*)` và `100dvh`

- [x] **Phase 1.5: Kiến trúc PDF Engine v2 (Prompt 1)**
  - [x] Tạo interface chuẩn `IPdfEngineAdapter` & types ([pdfEngine.ts](file:///c:/work/pdf_editor/src/types/pdfEngine.ts))
  - [x] Thuật toán gom cụm hình học `clusterSpansIntoBlocks` gom span thành dòng & đoạn văn bản
  - [x] Module `HybridPdfAdapter` kết hợp `pdf.js` trích xuất tọa độ + `pdf-lib` xóa/ghi text content stream
  - [x] Adapter slots chuẩn hóa cho `MuPdfAdapter` & `PdfiumAdapter`
  - [x] Web Worker `pdfEngine.worker.ts` chạy ngầm không giật lag UI
  - [x] Lớp quản trị facade `pdfEngine.ts` với Promise API và direct fallback

- [ ] **Phase 2: Gesture Manager & Thao tác cảm ứng mượt**
  - [ ] Xử lý xung đột cử chỉ với Pointer Events (`touch-action: none` phù hợp):
    - 1 ngón chạm đối tượng: chọn & kéo di chuyển
    - 1 ngón kéo vùng trống: cuộn trang (pan)
    - 2 ngón: pinch-zoom xoay quanh trung điểm 2 ngón, xoay đối tượng nếu 2 ngón trên đối tượng
    - Chạm đúp vào text: mở chế độ chỉnh sửa
    - Chạm vùng trống: bỏ chọn
    - Nhấn giữ (long press): menu hành động nhanh
  - [ ] Tăng hit-box handle điều khiển (resize, rotate) lên tối thiểu 44px

- [x] **Phase 3: Chốt Chỉnh Sửa Text Vào PDF (Thao tác cốt lõi)**
  - [x] **3.1 Hệ tọa độ chuẩn hóa** ([src/services/coords.ts](file:///c:/work/pdf_editor/src/services/coords.ts)): Round-trip UI <-> PDF sai số 0.000000pt (< 0.5pt yêu cầu), hỗ trợ trang xoay 0/90/180/270°, CropBox lệch gốc, UserUnit, zoom scale.
  - [x] **3.2 Xóa text cũ thật sự** ([src/services/contentStreamCleaner.ts](file:///c:/work/pdf_editor/src/services/contentStreamCleaner.ts)): Decompress và gỡ bỏ triệt để các toán tử text literal và hex `<...>` khỏi content stream, bảo toàn 100% vector và ảnh nền, text cũ không thể copy hay trích xuất.
  - [x] **3.3 Chọn font & Tiếng Việt Unicode NFC** ([src/services/fontResolver.ts](file:///c:/work/pdf_editor/src/services/fontResolver.ts) & [src/services/fontBundle.ts](file:///c:/work/pdf_editor/src/services/fontBundle.ts)): Tra cứu bảng fallback font, chuẩn hóa NFC, tích hợp `@pdf-lib/fontkit` nhúng subset font Unicode tiếng Việt (Roboto, Noto Serif), giải quyết triệt để lỗi WinAnsi encoding.
  - [x] **3.4 Ghi text mới & Reflow** ([src/services/textReflower.ts](file:///c:/work/pdf_editor/src/services/textReflower.ts)): Tự động ngắt dòng theo chiều rộng khung, 3 chiến lược xử lý tràn (expand_down, shrink_font, truncate), đo đạc theo font metrics.
  - [x] **3.5 Quản lý giao diện, Undo/Redo & Tự lưu nháp** ([src/services/historyManager.ts](file:///c:/work/pdf_editor/src/services/historyManager.ts) & [src/services/draftStorage.ts](file:///c:/work/pdf_editor/src/services/draftStorage.ts)): Stack delta đảo ngược nhẹ và IndexedDB auto-save debounce 2s.
  - [x] **3.6 Bộ kiểm thử tự động 8 files PDF mẫu** ([test-phase3-suite.ts](file:///c:/work/pdf_editor/test-phase3-suite.ts)): Đạt 100% PASS cho cả 8 tài liệu (Tiếng Anh, Tiếng Việt có dấu, xoay 90°, khổ khác, Word, Google Docs, Font subset, Nhiều cột).

- [ ] **Phase 4: Thanh công cụ ngữ cảnh & Floating Mini-Toolbar**
  - [ ] Floating mini-toolbar ngay trên đối tượng (Nhân đôi, Khóa/Mở khóa, Xóa, ...) tự lật xuống nếu chạm mép trên
  - [ ] Bottom Toolbar tự động biến đổi theo loại đối tượng đang chọn (Text, Shape, Image, Signature)
  - [ ] Live preview khi kéo slider kích thước/opacity/màu sắc

- [ ] **Phase 5: Smart Guides & Snap (Hít lề & tâm)**
  - [ ] Đường gióng tím/hồng tự động hiển thị khi đối tượng căn thẳng tâm/mép trang hoặc đối tượng khác
  - [ ] Ngưỡng snap 6px kèm rung nhẹ Haptics (`@capacitor/haptics`)

- [ ] **Phase 6: Chữ ký & Điền form 1 chạm**
  - [ ] Chữ ký đã lưu chèn trực tiếp vào giữa trang chỉ bằng 1 chạm
  - [ ] Phím tắt điền nhanh "Ngày hôm nay", "Họ và tên"
  - [ ] Form navigation (chạm tự zoom vào ô, nút Chuyển ô tiếp theo)

- [ ] **Phase 7: Tối ưu hiệu năng & Trải nghiệm**
  - [ ] Render cửa sổ trang (chỉ render trang hiện tại + 1 trang lân cận)
  - [ ] CSS transform cho zoom/pan trước, debounce render pdf.js sau khi dừng
  - [ ] Giới hạn devicePixelRatio <= 2, tối ưu Fabric requestRenderAll
  - [ ] Tự động lưu nháp vào IndexedDB debounce 2s
  - [ ] Toast thông báo "Đã xóa • Hoàn tác" thay vì alert modal che màn hình

---

## 🎯 Implementation Status Hiện tại
- [x] Đã cấu hình dự án Vue 3 + Vite + TypeScript + Pinia + Capacitor
- [x] Đã tích hợp các nguyên tắc Mobile UX Canva vào `PLAN.md` và `.agents/rules/mobile-ux.md`
- [x] **Phase 1: Bố cục Editor Canva & Reusable BottomSheet** (Header gọn, dải thumbnail trang `PageThumbnailStrip`, thanh công cụ đáy `Toolbar`, `BottomSheet` 3 snap points).
- [x] **Phase 1.5: Kiến trúc Engine PDF v2** (Web Worker, `HybridPdfAdapter`, `clusterSpansIntoBlocks`, sẵn sàng slot `MuPdfAdapter` & `PdfiumAdapter`).
- [x] **Phase 3: Chốt Chỉnh Sửa Text Vào PDF (Thao tác cốt lõi)**:
  - [x] Hệ tọa độ chuẩn hóa `coords.ts` (sai số 0.000000pt < 0.5pt).
  - [x] Xóa sạch text cũ khỏi content stream (hex & literal stream cleaner) mà không làm mất hình ảnh/vector nền.
  - [x] Thư viện font Unicode tiếng Việt offline (Roboto, Noto Serif) qua `@pdf-lib/fontkit` subset.
  - [x] Reflow tự động `textReflower.ts` theo chiều rộng khung và xử lý tràn.
  - [x] Quản lý Undo/Redo delta nhẹ `historyManager.ts` & tự lưu nháp IndexedDB `draftStorage.ts`.
  - [x] Bộ kiểm thử 8 file PDF mẫu `test-phase3-suite.ts` đạt 100% PASS.
- [x] **Build tổng hợp hoàn thiện Android & iOS**:
  - [x] Biên dịch thành công APK Android: [PDF-Editor-v2-debug.apk](file:///c:/work/pdf_editor/PDF-Editor-v2-debug.apk) (Dung lượng 8.2MB).
  - [x] Thiết lập hoàn thiện dự án Xcode iOS: [ios/App/App.xcodeproj](file:///c:/work/pdf_editor/ios/App/App.xcodeproj) với Swift Package Manager.
