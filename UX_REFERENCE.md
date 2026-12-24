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

## 3. Từ điển nhãn thống nhất (Glossary)
Mọi nhãn nút, tiêu đề, tooltip, toast và báo cáo dùng đúng tên dưới đây. Tên cũ chỉ được nhắc trong ngoặc khi cần chuyển tiếp. Đổi nhãn trong code làm theo từng đợt đã duyệt.

| Khái niệm | Nhãn thống nhất | Thay cho (không dùng nữa) | Giải thích ngắn |
|---|---|---|---|
| Folder chạy trước mọi lượt (đăng nhập, tạo dữ liệu chung) | **Folder chuẩn bị** | "SETUP", "Folder chạy mặc định", công tắc "Mặc định" | Danh sách folder có thứ tự, chạy trước khi chạy các folder được chọn |
| Nút chạy các folder chuẩn bị | **Chạy folder chuẩn bị** | "Chạy mặc định" | — |
| Công tắc trên cây folder | **Folder chuẩn bị** (bật / tắt) | "Mặc định" | — |
| Nút chạy các folder / kịch bản đã chọn | **Chạy** (kèm số lượng khi có: "Chạy 3 folder", "Chạy 2 kịch bản") | "Run" | — |
| Nút dừng lượt đang chạy | **Dừng** | — | — |
| Bỏ trạng thái mờ của folder đã chạy | **Xoá đánh dấu đã chạy** | "Bỏ làm mờ" | Chỉ xoá đánh dấu hiển thị, không xoá kết quả |
| Các lượt chạy trong lần mở tool hiện tại (mất khi tắt tool) | **Kết quả phiên này** | "Lịch sử chạy", "Các lần chạy UI trong phiên này" | Chưa ghi ra file; muốn giữ phải bấm **Lưu báo cáo** |
| File đã ghi vào thư mục `ketqua` (`.html`, `.md`) | **Báo cáo đã lưu** | "Báo cáo" (đứng một mình) | Còn lại sau khi tắt tool, dùng gửi Jira / gửi Claude |
| Ghi một lượt chạy ra thư mục `ketqua` | **Lưu báo cáo** | "Lưu kết quả", "Lưu" (đứng một mình) | — |
| Trạng thái `pass` | **PASS** | "Passed" | Mọi kiểm tra đạt |
| Trạng thái `fail` | **FAIL** | "Failed" | Có kiểm tra sai hoặc không gửi được request / không thao tác được |
| Trạng thái `skip` | **BỎ QUA** | "Skipped" | Case tự bỏ qua theo điều kiện trong collection / kịch bản |
| Trạng thái `running` | **ĐANG CHẠY** | "Running" | — |
| Trạng thái `probe` | **THĂM DÒ** | — | Case chỉ **ghi nhận** hành vi backend (kiểm tra có tên chứa `[THĂM DÒ]`), không kết luận đúng / sai. Không tính là FAIL; xem phần "Ghi nhận" trong báo cáo để BA / dev chốt kỳ vọng |
| Trạng thái `no-test` | **KHÔNG TEST** | — | Request không có kiểm tra nào |
| Cảnh báo không chặn chạy | **CHÚ Ý** | "WARNING" | Màu vàng chỉ dùng cho nhãn này |
| Nhóm lỗi tool đoán cho case FAIL | **Nguyên nhân có thể** | "Nguyên nhân" (đứng một mình) | Đoán theo quy tắc nên không viết như kết luận. Gồm: Kết nối / server, Đăng nhập / quyền, Thiếu dữ liệu từ case trước, BE lỗi hệ thống, Kiểm DB không đạt, BE nhận dữ liệu phải chặn, BE trả khác mong muốn |
| Tên phần tử trên web dùng chung cho kịch bản | **Element Key** (viết tắt "Key" trong Kho Key) | — | Key → một hoặc nhiều **cách tìm** (locator) dự phòng |

Tên tiếng Anh ở mục 1 (`All` / `Passed` / `Failed` / `Skipped`) là cách gọi theo tài liệu Playwright; trên giao diện dùng **Tất cả** / **PASS** / **FAIL** / **BỎ QUA**.

Quy tắc đặt nhãn: động từ + đối tượng ("Lưu báo cáo", "Thêm key", "Chạy 3 folder"); không dùng "OK", "Submit", "Đồng ý" đứng một mình trong hộp xác nhận xoá — ghi rõ "Xoá key", "Xoá kịch bản".

## 4. Lưu ý khi mở rộng
- Tài liệu gốc để đối chiếu sâu hơn khi cần: `../_ux-refs/playwright-trace-viewer.md` (chỉ mở khi thật sự cần tra cứu, không đọc toàn bộ mỗi phiên).
