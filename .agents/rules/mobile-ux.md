# NGUYÊN TẮC UX MOBILE-FIRST (CANVA-STYLE)

Bắt buộc tuân thủ cho toàn bộ module PDF Editor:

1. **Thiết kế cho màn hình 375px trước, desktop sau**: Mọi UI, thanh công cụ, icon, và panel phải khớp và hiển thị tối ưu trên màn hình nhỏ hẹp.
2. **Mọi nút/handle chạm được tối thiểu 44x44px**: Vùng hit của các nút bấm và handle điều khiển (resize, rotate) của Fabric/Canvas phải đạt tối thiểu 44px.
3. **Thao tác trực tiếp (Direct Manipulation)**:
   - 1 ngón chạm đối tượng: chọn và kéo di chuyển.
   - 1 ngón kéo vùng trống: cuộn trang (pan).
   - 2 ngón: pinch để zoom quanh trung điểm, xoay đối tượng khi 2 ngón trên đối tượng.
   - Chạm đúp vào text: mở chế độ sửa nội dung (bàn phím ảo).
   - Chạm vùng trống: bỏ chọn.
   - Nhấn giữ (long-press): hiện quick action menu.
4. **Thanh công cụ theo ngữ cảnh (Contextual Toolbar)**: Khi chọn đối tượng nào, thanh công cụ dưới đáy chuyển sang các công cụ của đối tượng đó. Kèm mini-toolbar nổi phía trên đối tượng (Nhân đôi, Khóa, Xóa).
5. **Công cụ chính nằm ở dưới màn hình (Tầm ngón cái)**: Không đặt thanh công cụ rải rác hoặc quá cao ở trên đỉnh.
6. **Mọi bảng tùy chỉnh là Bottom Sheet kéo lên**: Không dùng modal popup giữa màn hình. Bottom sheet có 3 nấc (peek, half, full), vuốt xuống để đóng.
7. **Phản hồi tức thì**: Không trễ quá 100ms, kéo thả 60fps, dùng Pointer Events và requestAnimationFrame.
8. **Luôn có Undo/Redo và tự động lưu nháp**: Tự động lưu vào IndexedDB debounce 2s.
9. **Tôn trọng safe-area và bàn phím ảo**: Sử dụng `env(safe-area-inset-*)`, `100dvh`, tự động cuộn text lên trên bàn phím ảo bằng `window.visualViewport`.
