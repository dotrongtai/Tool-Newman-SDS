# Tool chạy test tự động (giao diện web) – EasyPOS Bán hàng core

## Cài một lần
1. Cài **Node.js bản LTS**: https://nodejs.org (nếu chưa có). Kiểm tra: mở CMD gõ `node -v`.
2. Thư mục `runner` nằm trong thư mục gốc của repo, cùng cấp với file collection và environment.
3. Lần đầu bấm `chay_test.bat`, tool tự cài `newman` (cần mạng, khoảng 1 phút).

## Chạy
1. **Windows:** bấm đúp `runner\chay_test.bat` · **macOS/Linux:** `./chay_test.sh` → trình duyệt mở **http://localhost:8765**. Giữ cửa sổ dòng lệnh mở trong lúc chạy (đóng = tắt tool).
2. Làm theo 4 bước trên thanh đầu trang:
   - **Bước 1 – Collection & environment:** chọn file có sẵn, **📂 Import** hoặc kéo thả file xuất từ Postman (Export → v2.1).
   - **Bước 2 – Điền biến:** tool tự tìm các biến collection dùng mà không tự sinh ra (tài khoản, mật khẩu, mã công ty, công ty 2, id đơn…). Mỗi dòng có tên biến, giá trị hiện tại (mật khẩu/token bị che), request đầu tiên dùng nó, nhãn **cần nhập** / **tuỳ chọn** / **✔ có**. Bấm **Lưu & chạy mặc định**.
   - **Bước 3 – Folder chạy mặc định:** trang **Collections** → bật công tắc **Mặc định** ở folder cần chạy trước (đăng nhập, tạo dữ liệu), đổi thứ tự bằng mũi tên, **Lưu**. Bấm **Chạy mặc định** trên thanh trên cùng (chạy lại khi cần). Không chọn folder nào thì bỏ qua bước này, Run chạy thẳng.
   - Mật khẩu / token chỉ lưu khi tick "Ghi nhớ" (`runner/.secrets.json`), không bao giờ ghi vào file environment.
3. **Bước 4 – Chọn folder** → **▶ Chạy**. Nút nhanh: **Tất cả**, **Chưa chạy**, **Có FAIL** (chạy lại folder vừa lỗi), **Bỏ chọn**. Folder đã chạy bị làm mờ kèm nhãn "✔ đã chạy" / "FAIL n", vẫn chọn chạy lại được.
4. Khung kết quả (bên phải):
   - Ô **FAIL** đứng đầu, nền đỏ khi có lỗi; bấm ô bất kỳ để lọc.
   - **Folder có FAIL**: các nút đỏ, bấm để chỉ xem lỗi của folder đó.
   - Danh sách case: FAIL luôn nằm trên, viền đỏ bên trái, có cột **Kết quả mong muốn** / **Kết quả hiện tại** và dòng lý do FAIL. Bấm vào dòng để mở khung so sánh đầy đủ; **Mở chi tiết FAIL** mở tất cả cùng lúc.
   - Chạy xong có FAIL, tool tự lọc FAIL.
   - **Báo cáo chi tiết** (request/response từng bước) và **💾 Lưu kết quả** (chỉ khi bấm mới ghi vào thư mục `ketqua`).
5. Giao diện co giãn theo cửa sổ và zoom trình duyệt; màn hẹp (< 1000px) xếp một cột, danh sách case chuyển sang dạng thẻ.

## Báo cáo
Mỗi case có bảng **Kết quả mong muốn** (lấy từ dòng "Kỳ vọng:" trong mô tả request, nếu không có thì lấy từ các kiểm tra) và **Kết quả hiện tại** (HTTP, mã lỗi, thông báo BE trả, id đơn, và lỗi ở bước kiểm GET/DB nếu có), kèm lý do FAIL. Bảng trực tiếp trên giao diện cũng có 2 cột này.

## Kết quả (thư mục `Automation\ketqua`)
| File | Dùng để |
|---|---|
| `<thời gian>_SETUP.html` | Báo cáo bước chuẩn bị dữ liệu |
| `<thời gian>_<folder>.html` | Báo cáo chi tiết lượt chạy (lọc, tìm kiếm, request/response) |
| `<thời gian>_<folder>__<mã folder>.html` | Báo cáo riêng từng folder (khi chạy nhiều folder) |
| `<thời gian>_<folder>.json` | Chi tiết đầy đủ cho **Claude đọc** |
| `latest.html / latest.json / latest.md` | Bản của lượt chạy mới nhất |

Mật khẩu, dbToken, token đăng nhập (Authorization, chuỗi `eyJ...`) đều được che trước khi ghi file.

## Nhờ Claude đọc kết quả
Bấm **💾 Lưu kết quả**, rồi nhắn: **"đọc kết quả mới nhất"** (Claude đọc `ketqua\latest.json`). Claude lọc case FAIL, phân loại lỗi BE / lỗi dữ liệu test, đề xuất và tạo bug Jira khi bạn đồng ý.

## Trạng thái case
- **1 case = request tạo đơn + các bước `_GET` / `_DB` đi kèm.**
- **FAIL:** có assertion lỗi ở request chính hoặc bước kiểm đi kèm.
- **BỎ QUA:** case tự bỏ qua (thiếu dữ liệu, sai cấu hình loại hoá đơn…).
- **THĂM DÒ:** chỉ ghi nhận BE nhận hay từ chối, cần đối chiếu nghiệp vụ.

## Tốc độ
- Bước lấy chi tiết đơn chờ 1,5 giây lần đầu, thử lại mỗi 2 giây (BE lưu đơn chậm sau response tạo đơn); bước DB không chờ lần đầu.
- Chạy song song 2–4 folder nhanh hơn tương ứng. BH_07 (kiểm tồn kho cuối) nên chạy riêng với 1 folder một lúc.

## Chạy bằng dòng lệnh (không giao diện)
```
node run_folder.js --folder "BH_19"
node run_folder.js --folder "BH_19,BH_23"
node run_folder.js --all
node run_folder.js --folder "BH_19" --mac-dinh "SETUP_01,SP_SETUP"   # ghi đè folder chạy mặc định một lần; --no-setup để bỏ hẳn
```

## Đổi file collection / environment
Chọn ở bước 1 (tool tự ghi `runner\config.json`). Đổi tài khoản / công ty / id dữ liệu: sửa ngay ở bước 2 (lưu riêng trong `runner\.inputs.json`, không sửa file environment chung).
