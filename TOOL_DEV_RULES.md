# RULES PHÁT TRIỂN TOOL AUTO API & AUTO UI (Tool-Newman-SDS)

## 1. Kiến trúc 4 lớp bắt buộc
- **Lớp 1  Core Engine (Logic chạy test):** Tách riêng `ApiRunner` (Newman / gửi HTTP, assert JSON/status, trích xuất biến động) và `UiRunner` (quản lý browser/context, action click/fill, wait thông minh, chụp ảnh/trace khi fail). Không trộn code gọi API/UI vào file giao diện.
- **Lớp 2  Data & Reusable Store:** Quản lý tập trung **Element Repository** (key -> selector/fallback locator), **Environment/Variables** (Base URL, token, biến truyền giữa API và UI), và **Test Suite/Case** (JSON/YAML có schema cố định để dễ export/import và kiểm soát phiên bản).
- **Lớp 3  UI/UX của Tool:** Gom component dùng chung vào `components/common/` (Button, Modal, Table, Input, Badge, EmptyState); code tính năng đặt ở `components/features/`. Mọi màn hình/tính năng mới bắt buộc có đủ 4 trạng thái: Default, Loading, Empty State, Error State.
- **Lớp 4  Observability & Safety:** Log chi tiết từng step (request/response thực tế, screenshot/trace khi UI fail), validate schema trước khi chạy, và có giới hạn timeout/retry rõ ràng để tool không bị treo vô hạn.

## 2. Quy trình 5 bước bắt buộc mỗi khi thêm chức năng mới
Không qua bước trước thì KHÔNG sang bước sau:
1. **Phân tích & Chốt Spec (Plan Mode):** Đọc code liên quan, liệt kê file sẽ sửa/tạo mới, chỉ ra chức năng cũ có nguy cơ bị ảnh hưởng (impact analysis), hỏi lại nếu mơ hồ. **Chưa viết code.**
2. **Thiết kế Data & UI trước:** Chốt cấu trúc JSON/DB, tên hàm, props component và luồng thao tác UI/UX (ít click nhất, tái sử dụng component/element key cũ).
3. **Implement tối thiểu (Minimal Change):** Code đúng phạm vi đã chốt. Tuyệt đối không tự ý refactor file không liên quan hoặc đổi tên biến/API đang chạy ổn.
4. **Tự Review & Self-Test:** Tự rà lại diff theo bộ Rule bên dưới, viết/chạy unit test cho logic mới (parser, runner, variable substitution) và kiểm tra build/type-check không lỗi.
5. **Nghiệm thu Regression & UX:** Chạy lại 1 luồng API + 1 luồng UI cũ (smoke test) và test edge case của chức năng mới (input rỗng, timeout, selector sai, token hết hạn).

## 3. Quy tắc làm việc bắt buộc
- KHÔNG code ngay khi nhận yêu cầu mới. Luôn trả về: (a) Phân tích yêu cầu, (b) Danh sách file tạo/sửa, (c) Rủi ro ảnh hưởng tính năng cũ. Chờ xác nhận mới code.
- Thay đổi tối thiểu (Minimal Diff): Chỉ sửa đúng phần liên quan. KHÔNG tự ý xóa code cũ, đổi cấu trúc thư mục, cài thư viện mới hoặc refactor file ngoài phạm vi khi chưa hỏi.
- Nếu thiếu thông tin hoặc có từ 2 hướng thiết kế trở lên, hỏi ngắn gọn kèm đề xuất mặc định thay vì tự đoán.

## 4. Quy tắc Kiến trúc & Coding
- Tách biệt rõ: UI Component (hiển thị) / Business Logic (service, runner) / Data Access (store, file, DB).
- Tái sử dụng triệt để: Trước khi tạo component, helper, hoặc element selector mới, BẮT BUỘC tìm xem trong project đã có chưa.
- Không hardcode URL, token, timeout, selector trong logic. Mọi giá trị động phải đi qua Config/Environment hoặc Element Key.
- Xử lý lỗi tường minh: Không dùng `catch (e) {}` rỗng. Mọi lỗi API/UI phải trả về thông báo rõ nguyên nhân (step nào, key/endpoint nào, expected vs actual) và hướng xử lý.
- Tương thích ngược (Backward Compatible): Khi thêm field mới vào cấu trúc Test Case/Suite/Element, luôn gán giá trị mặc định để data cũ không bị vỡ.

## 5. Quy tắc UI/UX cho Tool
- Nhất quán component: Tái sử dụng Button, Input, Modal, Badge, Table từ `components/common/`.
- Đủ 4 trạng thái bắt buộc cho mọi màn hình/tính năng mới: Default, Loading, Empty State (có hướng dẫn bước tiếp theo), Error State (báo rõ nguyên nhân và cách sửa).
- Phản hồi thao tác tức thì: Có thông báo thành công/thất bại (toast/banner), xác nhận trước khi xóa (confirm dialog), và hiển thị rõ trạng thái chạy (`Running` / `Passed` / `Failed` / `Skipped`).
- Ngôn ngữ minh bạch (UX writing): Đặt tên nút theo hành động cụ thể, tránh thuật ngữ kỹ thuật khó hiểu.
- Tối ưu thao tác QA: Hạn chế click thừa, hỗ trợ copy nhanh request/selector/log lỗi, có tìm kiếm/lọc nhanh khi danh sách dài.

## 6. Definition of Done (AI bắt buộc tự kiểm tra trước khi báo xong)
- [ ] Không còn biến thừa, `console.log` rác, hoặc dead code.
- [ ] Đã kiểm tra build / lint / type-check (không lỗi đỏ).
- [ ] Đã có test hoặc hướng dẫn verify cụ thể cho: (1) Happy path, (2) Dữ liệu rỗng/sai format, (3) Lỗi network/timeout hoặc không tìm thấy element.
- [ ] Xác nhận không làm hỏng luồng tạo/chạy test API & UI hiện có.

## 7. Checklist nghiệm thu nhanh (dành cho QA)
- **Scope:** AI có sửa lan sang file không liên quan hoặc tự cài thư viện lạ không?
- **Tương thích ngược:** Mở 1 bộ test case/API cũ xem có load đủ field, không lỗi không?
- **Lỗi giao diện (không treo im lặng):** Thử nhập sai selector hoặc ngắt mạng  tool có báo lỗi rõ đúng bước hay xoay vòng mãi?
- **Tái sử dụng:** Element key hoặc biến môi trường vừa tạo ở tính năng mới có gọi lại được ở màn hình/test case khác không?
