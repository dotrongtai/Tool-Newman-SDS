# Tool chạy test tự động (giao diện web) – EasyPOS Bán hàng core

## Cài một lần
1. Cài **Node.js bản LTS**: https://nodejs.org (nếu chưa có). Kiểm tra: mở CMD gõ `node -v`.
2. Thư mục `runner` nằm trong thư mục gốc của repo, cùng cấp với file collection và environment.
3. Lần đầu bấm `chay_test.bat`, tool tự cài `newman` (cần mạng, khoảng 1 phút).

## Chạy – các bước cho người mới
**0. Chuẩn bị** – Node.js 18 trở lên; clone repo; trong Postman bấm "…" → **Export** → v2.1 để xuất **collection** và **environment** của bạn (2 file `.json`).

**1. Mở tool** – Windows: bấm đúp `runner\chay_test.bat` · macOS/Linux: `./chay_test.sh`. Lần đầu tool tự cài thư viện (khoảng 1 phút), rồi mở **http://localhost:8765** (cổng bận thì 8766, 8767…). Giữ cửa sổ dòng lệnh mở trong lúc dùng (đóng = tắt tool).

**Cập nhật tool** – khi có bản mới (chép file mới vào hoặc `git pull`), bấm nút **Cập nhật tool** ở cuối menu trái, không cần mở lại `chay_test.bat`. Nút đổi sang màu tím và có chấm báo khi có bản mới. Bản mới bị lỗi thì tool giữ bản đang chạy và báo lý do.

**2. Import file** (menu trái → **Collections**) – kéo thả cả 2 file `.json` vào ô "Kéo thả file vào đây" hoặc bấm **Import collection**. Kiểm tra collection / environment đang chọn trên thanh trên cùng.

**3. Điền biến** (menu → **Environments & Biến**) – tool tự liệt kê biến cần điền (tài khoản, mật khẩu, mã công ty…); biến bắt buộc có nhãn **cần nhập**. Bật **chỉ biến cần nhập** cho gọn; ô mật khẩu luôn ẩn, bấm hình con mắt để xem. Muốn nhớ mật khẩu cho lần sau thì tick **Ghi nhớ** (`runner/.secrets.json`, không bao giờ ghi vào file environment). Bấm **Lưu**.

**4. (Tuỳ chọn) Folder chuẩn bị** (menu → **Collections**) – cho các folder phải chạy trước mọi lượt (đăng nhập, tạo dữ liệu dùng chung). Bật công tắc **Folder chuẩn bị** ở các folder đó, xếp thứ tự bằng mũi tên, bấm **Lưu** (lưu riêng cho từng collection). Có danh sách thì bấm **Chạy folder chuẩn bị** trên thanh trên cùng và đợi xong. Không chọn folder nào thì bỏ qua bước này – bấm Chạy là chạy thẳng với environment + biến đã nhập.

**5. Chạy test** (menu → **Chạy test**) – tick folder muốn chạy (nút nhanh: **Tất cả / Chưa chạy / Có FAIL / Bỏ chọn**), chọn chạy lần lượt hoặc song song, bấm **Chạy** trên thanh trên cùng. Muốn dừng giữa chừng thì bấm **Dừng**.
- **Kiểm tra trước khi chạy:** bấm **Chạy** thì tool tự kiểm tra biến, server và folder chuẩn bị trước, hoặc bấm **Kiểm tra** để xem mà chưa chạy. Mỗi dòng ghi **Đạt**, **Chú ý** hoặc **Chặn** kèm cách sửa. Riêng server không trả lời hoặc folder chuẩn bị FAIL thì bạn được chọn **Vẫn chạy**.

**6. Xem kết quả** – ô đếm PASS / FAIL / BỎ QUA / THĂM DÒ và thanh tiến độ (bấm ô để lọc). Tab **Kết quả**: case FAIL nằm đầu; bấm vào case để mở panel bên phải: **Tổng quan** (mong muốn / thực tế), **Request / Response**, **Assertion**. Tab **Log trực tiếp**: từng request đang chạy.
- **Nguyên nhân có thể:** folder chạy xong thì mỗi case FAIL có nhãn (kết nối, đăng nhập, thiếu dữ liệu, BE lỗi, kiểm DB…). Bấm nút nguyên nhân dưới thanh tiến độ để lọc, bấm vào case để xem cách kiểm tra. Tool đoán theo quy tắc nên có thể sai, hãy xem request / response trước khi báo lỗi.

**7. Lưu và xem lại** – bấm **Lưu báo cáo** để ghi báo cáo **HTML + Markdown** vào thư mục `ketqua` (báo cáo tự so với lần lưu gần nhất **cùng collection, cùng environment** và có case trùng: **MỚI FAIL / VẪN FAIL / ĐÃ HẾT LỖI**; không có thì ghi "Chưa có lần lưu nào của các case này trên environment này để so"). **Kết quả phiên này** liệt kê các lượt đã chạy từ lúc mở tool; **Báo cáo đã lưu** mở lại file đã lưu; **Tổng quan** hiện số liệu lần chạy gần nhất và các bước còn thiếu.

**Mẹo**
- Đổi collection, environment hoặc danh sách folder chuẩn bị thì bấm **Chạy folder chuẩn bị** lại.
- Nút nào đang mờ: rê chuột vào, chú thích cho biết còn thiếu gì.
- Đang tìm hoặc đang lọc thì cạnh ô tìm có nút **Xoá lọc**: bấm một lần là xoá chữ tìm và bỏ mọi bộ lọc của danh sách đó.
- **Tuỳ chọn chạy** (trang Chạy test, dưới danh sách folder) – giống Collection Runner của Postman và thêm:
  - **Giữ biến giữa các folder** (mặc định bật): folder sau dùng token / id do folder trước set, không cần gói vào 1 folder cha. Bật thì chạy lần lượt.
  - **Tiếp tục từ lượt trước** (mặc định tắt): lượt mới dùng luôn token / id của lượt vừa xong, không quay về biến ban đầu. Chỉ giữ trong bộ nhớ: tắt tool hoặc chạy lại folder chuẩn bị là mất.
  - **Số vòng lặp**, **File dữ liệu** CSV / JSON (mỗi dòng 1 vòng, cột = biến `{{ten_cot}}`; file lưu ở `runner/du-lieu`, không commit).
  - **Nghỉ giữa request** (ms), **Chờ mỗi request tối đa** (giây), **Dừng ở lỗi đầu tiên**.
- **Sửa kiểm tra (assertion) không cần biết code**: trang Chạy test → bấm vào case → tab **Sửa kiểm tra**. Bỏ tick để tắt một kiểm tra sai; thêm kiểm tra mới bằng cách chọn loại (Mã HTTP, Trường trong response, Nội dung response, Thời gian phản hồi, Header), chọn phép so sánh (=, ≠, chứa, >, <, có, rỗng…) và điền giá trị. Ô "Trường" gợi ý sẵn các trường của response lần chạy trước kèm giá trị. Phần sửa lưu ở `runner/sua-kiem-tra.json` trên máy (không commit), file collection giữ nguyên nên import lại từ Postman không mất. Chạy lại folder để áp dụng; báo cáo ghi kiểm tra đã tắt là "(đã tắt trên tool)", kiểm tra thêm có tiền tố `[Sửa]`. Chạy dòng lệnh cũng dùng phần sửa này.
- Chạy bằng dòng lệnh: `cd runner` rồi `node run_folder.js --folder "BH_01"` (thêm `--lap 3`, `--du-lieu data.csv`, `--nghi 500`, `--cho 60`, `--dung-khi-loi`).
- Giao diện co giãn theo cửa sổ và zoom; có dark mode theo máy; màn hẹp thì menu thu vào nút ☰.

## Test UI Web theo Key
Menu trái → **Kho Key** (bắt nút / ô trên web), **Kịch bản UI** (ghép bước), **Biến UI**, **Chạy UI**. Hướng dẫn từng bước: mục "Test UI Web theo Key" trong [README](../README.md). Báo cáo UI có tên `<thời gian>_UI_<tên>.html/.md`, bản mới nhất `latest-ui.html`. Case UI lỗi tự lưu ở `ketqua\loi-ui`, mở `tong-hop-loi.html` để xem tất cả.

### Kho key chung: xác nhận key rồi chia sẻ qua git
Tool có 2 kho, hiện chung một danh sách ở trang **Kho Key** (cột Trạng thái, bộ lọc Kho chung / Kho riêng):
- **Kho riêng** `ui-test/keys.json`: chỉ có trên máy bạn. Key vừa bắt nằm ở đây.
- **Kho chung** `key-chung/keys.json`: được commit lên git. Chỉ có key, không có mật khẩu, biến hay kịch bản.

Đưa key vào kho chung:
1. **Mở web để bắt phần tử**, vào đúng màn hình.
2. Bấm **Xác nhận key** → **Kiểm tra key trên màn này**. Mỗi màn kiểm tra một lần.
   - **Đạt**: cách tìm 1 ra đúng 1 phần tử.
   - **Trùng**: cùng phần tử với key khác, có ghi tên key đó. Dùng lại key kia và xoá key này.
   - **Khớp nhiều chỗ** / **Cách 1 hỏng**: bấm Sửa ở key để chọn cách tìm cụ thể hơn.
   - **Không thấy ở màn này**: có thể key thuộc màn khác, chưa kết luận là hỏng.
3. Bấm **Đưa ... key vào kho chung**, rồi chạy 3 lệnh git tool hiện ra. Tool không tự commit hay push.
4. Người khác `git pull`, tải lại trang là có key.

- **Thông báo hiện rồi tắt nhanh:** chạy một kịch bản có dùng key đó. Bước PASS và tìm thấy đúng 1 phần tử thì key được xác nhận.
- **Sửa key chung:** máy bạn dùng bản đang sửa (nhãn "Chung, đang sửa"), người khác vẫn dùng bản cũ tới khi bạn xác nhận, đưa lại vào kho chung và push. Đổi cách tìm thì phải xác nhận lại. Key chung không đổi tên được.
- **Key có 2 bản khác nhau:** pull về một key trùng tên với key riêng nhưng cách tìm khác. Tool dùng bản ở kho chung và hỏi bạn ở đầu danh sách, không tự xoá bản của bạn.
- **Báo "còn dấu xung đột git":** hai người cùng sửa một chỗ. Mở file theo dòng tool báo, giữ key của cả hai bên, xoá các dòng `<<<<<<<`, `=======`, `>>>>>>>`, thêm dấu phẩy giữa các dòng key nếu thiếu, rồi bấm Thử lại.
- Không đưa vào được: key của bộ mẫu demo, key có địa chỉ web / IP trong cách tìm (đổi máy chủ là hỏng).

### Đếm request, đếm thông báo, ngắt mạng (nhóm hành động "Mạng")
Dùng khi cần kiểm web gọi API bao nhiêu lần (thay cho đếm tay trong F12 > Network).
- **Bắt đầu đếm request** – Giá trị `tên = phần URL`, có thể ghi method: `tienTrinh = GET async-process/get-with-paging`. Chỉ đếm lời gọi API (xhr / fetch) trên mọi tab của kịch bản, tính từ bước này. Dùng lại cùng tên thì đếm lại từ 0.
- **Kiểm tra: số request** – Giá trị `tên = số` (`=`, `<=`, `>=`, `<`, `>`): `tienTrinh = 1`, `thongBao <= 1`. Tool chờ tới khi 2 giây liền không có request mới rồi mới so; web gom sự kiện lâu hơn thì ghi thêm `; số giây`, vd `tienTrinh = 1 ; 12`. Số đếm được lưu vào biến `{{dem_tienTrinh}}`, ghi chú bước liệt kê 10 request cuối (đã che token).
- **Kiểm tra: số lần hiện ra (trong N giây)** – chọn key của thông báo / toast, Giá trị `số ; giây`, vd `1 ; 5`. Đếm cả thông báo hiện lần lượt, không chỉ lúc đang hiện.
- **Ngắt mạng trình duyệt** / **Bật mạng trình duyệt** – chỉ tắt mạng của trình duyệt đang chạy kịch bản. Hết kịch bản mà chưa bật lại thì tool tự bật. Kết nối WebSocket đang mở có thể không bị cắt ngay; rút dây mạng thật vẫn phải thử tay.

Ví dụ (EPB-27829 TC1): Mở Theo dõi tiến trình → về Trang chủ (lặp 5 lần) → **Bắt đầu đếm request** `tienTrinh = async-process/get-with-paging` → Tải file lên + bấm Nhập → Chờ hiện ra thông báo xong → **Kiểm tra: số request** `tienTrinh = 1`.
Lưu ý: bộ test có các bước này nhập vào tool bản cũ thì các bước đó bị bỏ trống.

## Báo cáo
Mỗi case có bảng **Kết quả mong muốn** (lấy từ dòng "Kỳ vọng:" trong mô tả request, nếu không có thì lấy từ các kiểm tra) và **Kết quả hiện tại** (HTTP, mã lỗi, thông báo BE trả, id đơn, và lỗi ở bước kiểm GET/DB nếu có), kèm lý do FAIL. Bảng trực tiếp trên giao diện cũng có 2 cột này.

## Kết quả (thư mục `Automation\ketqua`)
| File | Dùng để |
|---|---|
| `<thời gian>_SETUP.html` | Báo cáo lượt chạy các folder chuẩn bị |
| `<thời gian>_<folder>.html` | Báo cáo chi tiết lượt chạy (lọc, tìm kiếm, request/response) |
| `<thời gian>_<folder>__<mã folder>.html` | Báo cáo riêng từng folder (khi chạy nhiều folder) |
| `<thời gian>_<folder>.md` | Bản Markdown: tổng quan, theo folder, chi tiết case FAIL (kèm request / response), request chậm, danh sách mọi case – **dán Jira / gửi Claude đọc** |
| `latest.html / latest.md` | Bản của lần lưu mới nhất (lần lưu sau so sánh với `latest.html` để đánh dấu MỚI FAIL / ĐÃ HẾT LỖI) |

Mật khẩu, dbToken, token đăng nhập (Authorization, chuỗi `eyJ...`) đều được che trước khi ghi file.

## Nhờ Claude đọc kết quả
Bấm **Lưu báo cáo**, rồi nhắn: **"đọc kết quả mới nhất"** (Claude đọc `ketqua\latest.md`). Claude lọc case FAIL, phân loại lỗi BE / lỗi dữ liệu test, đề xuất và tạo bug Jira khi bạn đồng ý.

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
node run_folder.js --folder "BH_19" --mac-dinh "SETUP_01,SP_SETUP"   # thay danh sách folder chuẩn bị một lần; --no-setup để bỏ hẳn
```

## Khi tool báo lỗi
- **Khung đỏ "Không tải được dữ liệu":** xem cửa sổ `chay_test.bat` còn mở không, rồi bấm **Thử lại**.
- **"Mất kết nối – mở lại chay_test.bat":** mở lại `chay_test.bat`. Trang đang mở tự tải lại dữ liệu và giữ phần bạn đang nhập. Kết quả chạy chưa lưu trước đó thì không còn.
- **"File ... sai cú pháp JSON":** tool vẫn mở nhưng khoá nút Chạy. Với collection / environment thì import lại hoặc chọn file khác. Với `sua-kiem-tra.json` (kiểm tra bạn đã sửa) thì sửa file, hoặc xoá file nếu không cần nữa, rồi bấm **Thử lại**. Tool không ghi đè file này khi nó đang hỏng.
- `config.json`, `.inputs.json` hỏng: tool cất bản hỏng vào `runner\backup` (đuôi `.hong`) rồi mới ghi bản mới.

## Đổi file collection / environment
Chọn ở bước 1 (tool tự ghi `runner\config.json`). Đổi tài khoản / công ty / id dữ liệu: sửa ngay ở bước 2 (lưu riêng trong `runner\.inputs.json`, không sửa file environment chung).
