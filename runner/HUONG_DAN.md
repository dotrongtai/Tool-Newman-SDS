# Tool chạy test tự động (giao diện web) – EasyPOS Bán hàng core

## Cài một lần
1. Cài **Node.js bản LTS**: https://nodejs.org (nếu chưa có). Kiểm tra: mở CMD gõ `node -v`.
2. Thư mục `runner` nằm trong thư mục gốc của repo, cùng cấp với file collection và environment.
3. Lần đầu bấm `chay_test.bat`, tool tự cài `newman` (cần mạng, khoảng 1 phút).

## Chạy – các bước cho người mới
**0. Chuẩn bị** – Node.js 18 trở lên; clone repo; trong Postman bấm "…" → **Export** → v2.1 để xuất **collection** và **environment** của bạn (2 file `.json`).

**1. Mở tool** – Windows: bấm đúp `runner\chay_test.bat` · macOS/Linux: `./chay_test.sh`. Lần đầu tool tự cài thư viện (khoảng 1 phút), rồi mở **http://localhost:8765** (cổng bận thì 8766, 8767…). Giữ cửa sổ dòng lệnh mở trong lúc dùng (đóng = tắt tool).

**2. Import file** (menu trái → **Collections**) – kéo thả cả 2 file `.json` vào ô "Kéo thả file vào đây" hoặc bấm **Import collection**. Kiểm tra collection / environment đang chọn trên thanh trên cùng.

**3. Điền biến** (menu → **Environments & Biến**) – tool tự liệt kê biến cần điền (tài khoản, mật khẩu, mã công ty…); biến bắt buộc có nhãn **cần nhập**. Bật **chỉ biến cần nhập** cho gọn; ô mật khẩu luôn ẩn, bấm hình con mắt để xem. Muốn nhớ mật khẩu cho lần sau thì tick **Ghi nhớ** (`runner/.secrets.json`, không bao giờ ghi vào file environment). Bấm **Lưu**.

**4. (Tuỳ chọn) Folder chạy mặc định** (menu → **Collections**) – cho các folder phải chạy trước mọi lượt (đăng nhập, tạo dữ liệu dùng chung). Bật công tắc **Mặc định** ở các folder đó, xếp thứ tự bằng mũi tên, bấm **Lưu** (lưu riêng cho từng collection). Có danh sách thì bấm **Chạy mặc định** trên thanh trên cùng và đợi xong. Không chọn folder nào thì bỏ qua bước này – Run chạy thẳng với environment + biến đã nhập.

**5. Chạy test** (menu → **Chạy test**) – tick folder muốn chạy (nút nhanh: **Tất cả / Chưa chạy / Có FAIL / Bỏ chọn**), chọn chạy lần lượt hoặc song song, bấm **Run** trên thanh trên cùng. Muốn dừng giữa chừng thì bấm **Dừng**.

**6. Xem kết quả** – ô đếm PASS / FAIL / BỎ QUA / THĂM DÒ và thanh tiến độ (bấm ô để lọc). Tab **Kết quả**: case FAIL nằm đầu; bấm vào case để mở panel bên phải: **Tổng quan** (mong muốn / thực tế), **Request / Response**, **Assertion**. Tab **Log trực tiếp**: từng request đang chạy.

**7. Lưu và xem lại** – bấm **Lưu kết quả** để ghi báo cáo HTML/JSON vào thư mục `ketqua`. **Lịch sử chạy** liệt kê các lượt đã chạy; **Báo cáo** mở lại file đã lưu; **Tổng quan** hiện số liệu lần chạy gần nhất và các bước còn thiếu.

**Mẹo**
- Đổi collection, environment hoặc danh sách folder mặc định thì bấm **Chạy mặc định** lại.
- Nút nào đang mờ: rê chuột vào, chú thích cho biết còn thiếu gì.
- Chạy bằng dòng lệnh: `cd runner` rồi `node run_folder.js --folder "BH_01"`.
- Giao diện co giãn theo cửa sổ và zoom; có dark mode theo máy; màn hẹp thì menu thu vào nút ☰.

## Báo cáo
Mỗi case có bảng **Kết quả mong muốn** (lấy từ dòng "Kỳ vọng:" trong mô tả request, nếu không có thì lấy từ các kiểm tra) và **Kết quả hiện tại** (HTTP, mã lỗi, thông báo BE trả, id đơn, và lỗi ở bước kiểm GET/DB nếu có), kèm lý do FAIL. Bảng trực tiếp trên giao diện cũng có 2 cột này.

## Kết quả (thư mục `Automation\ketqua`)
| File | Dùng để |
|---|---|
| `<thời gian>_SETUP.html` | Báo cáo lượt chạy các folder mặc định |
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
