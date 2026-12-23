Review toàn bộ thay đổi vừa làm theo `TOOL_DEV_RULES.md`, `MASTER.md` và `UX_REFERENCE.md`. Báo cáo ngắn gọn từng mục (Đạt / Cần sửa + file/dòng cụ thể):
1. Coding & Scope: có sửa lan ngoài phạm vi, dead code, `console.log` rác, hardcode URL/token/selector, hay `catch` rỗng không?
2. Tương thích ngược: dữ liệu Test Case / Suite / Element Key cũ có load bình thường không?
3. UI/UX & Minh bạch: đủ 4 trạng thái (Default/Loading/Empty/Error), nhãn/nút dễ hiểu, badge không chỉ phân biệt bằng màu, log lỗi ghi rõ bước + nguyên nhân + hướng xử lý, đã tách tái sử dụng vào `components/common/` chưa?
4. Kiểm thử & Bug Review: kết quả build / lint / type-check, test case cho happy path + input rỗng/sai format + lỗi network/timeout/selector sai, và danh sách smoke test regression tôi cần bấm kiểm tra lại.
5. Nếu có lỗi, liệt kê và chờ tôi xác nhận rồi mới sửa.
