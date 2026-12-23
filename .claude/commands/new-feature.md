Thực hiện đúng quy trình trong `CLAUDE.md` và `TOOL_DEV_RULES.md` cho yêu cầu sau:
$ARGUMENTS

YÊU CẦU BẮT BUỘC (chưa được sửa code ở bước này):
1. Xác nhận dòng `Đã nạp:` đầy đủ tài liệu (`TOOL_DEV_RULES.md`, `MASTER.md`, file override trong `pages/` nếu có, `UX_REFERENCE.md`, skill `ui-ux-pro-max`).
2. Kiểm tra trước xem đã có component trong `components/common/`, helper, biến hoặc element key nào tái sử dụng được chưa.
3. Liệt kê rõ: (a) Spec & luồng UI/UX (đủ 4 trạng thái Default/Loading/Empty/Error, ngôn ngữ nút/lỗi minh bạch), (b) Danh sách file tạo/sửa theo Minimal Diff, (c) Rủi ro ảnh hưởng luồng Auto API (Newman) và Auto UI cũ.
4. Dừng lại chờ tôi xác nhận "Duyệt" mới bắt đầu viết code.
