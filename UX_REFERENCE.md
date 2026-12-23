# UX_REFERENCE.md  Chuẩn trải nghiệm minh bạch cho Tool-Newman-SDS

Áp dụng cho toàn bộ màn hình tạo test, chạy test (Auto API / Newman & Auto UI), quản lý Element Key / Environment và xem báo cáo.

## 1. Bốn pattern cốt lõi chuyển thể từ Playwright Trace Viewer

1. **Dải tiến trình / Film Strip (nhìn là biết đang ở bước nào)**
   - **Auto UI:** Hiển thị dải ảnh thu nhỏ (thumbnail) theo đúng thứ tự các bước chạy kèm thời gian từng bước; click vào bước nào thì mở chi tiết bước đó.
   - **Auto API (Newman):** Hiển thị dải các request theo thứ tự chạy với badge HTTP method (`GET`/`POST`...) + mã trạng thái (`200`, `400`, `500`...) + thời lượng (`ms`).

2. **Khung Before / Action / After (biết chính xác tool đã làm gì)**
   - **Auto UI:** Mỗi step có 3 góc xem: trạng thái trước thao tác (Before), hành động & vị trí element đã tương tác (Action  đánh dấu rõ vùng click/fill), và kết quả ngay sau thao tác (After).
   - **Auto API (Newman):** Tách rõ 3 phần: dữ liệu gửi đi đã resolve biến (Request), assertion đã chạy (Check/Script), và dữ liệu trả về thực tế (Response)  kèm nút **Copy** nhanh ở từng phần.

3. **Call & Log minh bạch (không giấu thông số kỹ thuật khi debug)**
   - Mỗi step bắt buộc hiển thị: **Tên bước dễ hiểu**, **Element Key / Endpoint**, **Locator hoặc URL thực tế đã resolve**, **Thời gian chờ / Timeout**, **Thời lượng thực thi**, và **Biến động đã đọc/ghi** (ví dụ biến truyền từ API sang UI).
   - Hỗ trợ tìm kiếm và lọc nhanh theo trạng thái (`All` / `Passed` / `Failed` / `Skipped`) khi danh sách dài.

4. **Đánh dấu lỗi trực quan trên Timeline (tìm ra bước fail trong 2 giây)**
   - Bước lỗi phải được đánh dấu nổi bật (vạch đỏ / icon + nhãn chữ `Failed`, **không** chỉ phân biệt bằng màu).
   - Khi mở step fail, luôn trình bày đủ 4 ý: **(a) Sai ở bước nào**, **(b) Expected vs Actual**, **(c) Nguyên nhân khả dĩ**, và **(d) Gợi ý cách kiểm tra/sửa**  kèm nút copy nhanh log lỗi hoặc mở lại đúng test case/element key gây lỗi.

## 2. Nguyên tắc dễ hiểu & giảm thao tác thừa (UX Writing)
- Tên nút ghi rõ hành động (ví dụ: `Chạy Suite`, `Lưu thay đổi`, `Thêm Element Key`, `Xuất báo cáo`) thay vì nhãn mơ hồ kiểu `Submit` hay `OK`.
- Mọi màn hình/tab bắt buộc đủ **4 trạng thái**: `Default`, `Loading` (rõ đang chạy bước nào), `Empty State` (hướng dẫn hành động đầu tiên), `Error State` (nêu nguyên nhân + nút thử lại/cách sửa).
- Mọi thao tác xóa đều có hộp thoại xác nhận; mọi thao tác lưu/chạy đều có phản hồi tức thì (toast/banner).
- Tái sử dụng component dùng chung trong `components/common/` và giữ logic tính năng trong `components/features/`.

## 3. Lưu ý khi mở rộng
- Tài liệu gốc để đối chiếu sâu hơn khi cần: `../_ux-refs/playwright-trace-viewer.md` (chỉ mở khi thật sự cần tra cứu, không đọc toàn bộ mỗi phiên).
