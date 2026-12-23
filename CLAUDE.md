# Tài liệu & Bộ 3 chuẩn UI/UX bắt buộc cho Tool-Newman-SDS

Đọc trước khi phân tích, sửa code hoặc redesign giao diện:
- Quy trình phát triển, rule coding & checklist QA: `@TOOL_DEV_RULES.md`
- Hệ thống thiết kế đã chốt (Master + Overrides):
  - Nguồn chuẩn chung: `@design-system/tool-newman-sds/MASTER.md`
  - Khi sửa một trang cụ thể, kiểm tra `design-system/tool-newman-sds/pages/<ten-trang>.md` trước; nếu tồn tại thì ưu tiên quy tắc trong file trang đó, ngược lại dùng `MASTER.md`.
- Chuẩn luồng minh bạch khi chạy test & debug: `@UX_REFERENCE.md` (sau khi rút trích xong)
- Chuẩn thẩm mỹ, UX writing & kiểm tra anti-pattern: dùng duy nhất skill `ui-ux-pro-max` trong `.claude/skills/` (ưu tiên nhóm Developer Tool / IDE).

## Quy tắc dùng repo tham khảo ngoài
- Khung layout mẫu (sidebar, bảng danh sách, form, dark/light mode): `../_ux-refs/shadcn-admin` (`C:\Users\TRONG TAI\_ux-refs\shadcn-admin`).
- KHÔNG quét toàn bộ thư mục `../_ux-refs/`. Chỉ mở đúng file hoặc màn hình tương ứng task đang làm.
- Không copy routing của Vite/TanStack Router từ `shadcn-admin` nếu `Tool-Newman-SDS` đang dùng framework khác.
- Mọi component tái sử dụng (Button, Input, Modal, Table, Badge, EmptyState) phải gom vào `components/common/`; code tính năng nằm trong `components/features/`.

## Thứ tự ưu tiên khi có xung đột quy tắc
1. `TOOL_DEV_RULES.md`
2. `design-system/tool-newman-sds/pages/<ten-trang>.md` (nếu có) -> `MASTER.md`
3. Skill `ui-ux-pro-max`
4. `UX_REFERENCE.md`
5. `../_ux-refs/shadcn-admin` (chỉ mượn layout/pattern)

## Cổng kiểm soát bắt buộc cho MỌI chức năng mới
- Ngay đầu phản hồi khi nhận yêu cầu tính năng mới hoặc sửa UI, BẮT BUỘC ghi 1 dòng ngắn:
  `Đã nạp: TOOL_DEV_RULES.md | MASTER.md | [pages/<file>.md hoặc không có] | UX_REFERENCE.md | ui-ux-pro-max`
- Nếu thiếu hoặc không đọc được file nào ở trên, dừng lại báo ngay thay vì tự làm tiếp.
- KHÔNG sửa code ở lượt trả lời đầu tiên của một chức năng mới. Phải đi qua: (1) Phân tích + Impact Analysis + danh sách file tạo/sửa + kiểm tra tái sử dụng `components/common/` -> chờ người dùng gõ "Duyệt" -> mới implement.
