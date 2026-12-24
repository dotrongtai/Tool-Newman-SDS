# EasyPOS API Runner – chạy test Postman có giao diện

> **by DO TRONG TAI dep trai**

Tool dành cho **team test**: chạy collection Postman bằng **Newman** qua giao diện web, không cần mở Postman. Tính năng chính:

- **Import collection / environment của riêng bạn** (bấm Import hoặc kéo thả file xuất từ Postman).
- **Tự phát hiện biến cần điền**: đọc collection theo thứ tự chạy, liệt kê biến được dùng mà không tự sinh ra (tài khoản, mật khẩu, mã công ty, id dữ liệu…). Mật khẩu / token luôn là ô ẩn.
- **Tự chọn folder chuẩn bị** (đăng nhập, chuẩn bị dữ liệu – chạy trước, theo thứ tự bạn đặt), rồi **chọn folder** để chạy (song song tối đa 4 folder), xem **PASS / FAIL trực tiếp**.
- **Báo cáo chỉ 2 dạng: HTML** (xem trên trình duyệt, lọc / tìm) **và Markdown** (dán Jira, gửi Claude đọc), có **kết quả mong muốn / kết quả hiện tại**, lý do FAIL, request / response của case FAIL, lưu ở `ketqua/`.
- **Hơn Postman:** so sánh với lần lưu trước (MỚI FAIL / VẪN FAIL / ĐÃ HẾT LỖI), bảng request chậm nhất, giữ biến giữa các folder khi chạy nhiều folder, tự bỏ qua biến mà collection tự set (vd token đăng nhập).
- **Sửa kiểm tra bằng form** (tắt / thêm assertion, chỉ chọn và điền, không viết code), không sửa file collection.
- **Giống Postman Collection Runner:** lặp N vòng, file dữ liệu CSV / JSON, nghỉ giữa request, timeout, dừng ở lỗi đầu tiên.
- Chạy được bằng **dòng lệnh** (`run_folder.js`), dùng cho CI trong mạng nội bộ.
- **Che mật khẩu / token** trong báo cáo; giao diện chỉ mở trên máy bạn (127.0.0.1), mật khẩu chỉ lưu trên máy bạn, có bước quét chặn commit lộ mật khẩu.

> ⚠️ **Repo nên để Private.** Repo không chứa collection / environment, nhưng tài liệu và mặc định trỏ tới server nội bộ của công ty.

## Test UI Web theo Key (không cần viết code)

Menu trái → nhóm **Test UI Web**. Cần Node.js 18 trở lên và Edge hoặc Chrome có sẵn trên máy.

**Thử ngay trong 1 phút:** Kịch bản UI → **Nạp bộ mẫu để thử** → Chạy UI → **Tất cả** → **Chạy**. Bộ mẫu chạy trên trang demo có sẵn trong tool, không cần VPN.

**Test web của bạn:**
1. **Biến UI**: điền `baseUrl`, tài khoản, mật khẩu (tick **Ẩn**), bấm **Lưu biến**.
2. **Kho Key** → **Mở web để bắt phần tử** → vào đúng màn hình → lấy key theo 1 trong 2 cách:
   - **Cả màn hình (Alt+K):** viền xanh là phần tử đã có key, viền cam là chưa có. Xem lại danh sách, sửa tên nếu cần rồi bấm **Lưu ... key**. Bấm Alt+K lần nữa để tắt. Danh sách nhiều mục giống nhau (sản phẩm, nhóm hàng, bàn, lựa chọn, dòng trong bảng) chỉ tính là 1 key `..._theo_ten`: ở bước **Bấm**, điền tên cần chọn vào ô Giá trị. Kho Key có key trùng hoặc key chỉ chọn được 1 mục thì trang **Kho Key** hiện bảng dọn: gộp, bỏ trùng, xoá; kịch bản đang dùng được chuyển theo.
   - **Từng phần tử (Alt+X):** bấm vào nút, ô hoặc chữ cần lấy → bảng **Lưu key** hiện ở góc phải trang web → bấm **Lưu key**.

   Trùng tên key thì tool chặn, trùng phần tử đã có key (kể cả khi cách tìm khác nhau) thì tool báo key cũ và chỉ lưu thêm khi bấm **Vẫn lưu**. Chỉ bắt được trong cửa sổ trình duyệt do tool mở, không phải trình duyệt bạn đang dùng hằng ngày.
   **Key dùng chung cho cả nhóm:** bấm **Xác nhận key** → **Kiểm tra key trên màn này**. Key tìm đúng 1 phần tử và không trùng key khác thì đưa được vào kho chung `key-chung/keys.json`. Commit và push file đó, người khác pull về là có key. Chi tiết: mục "Kho key chung" trong [HUONG_DAN](runner/HUONG_DAN.md).
3. **Kịch bản UI** → **Sinh từ test API** (xem bên dưới), hoặc **Tạo kịch bản** rồi tự ghép: mỗi bước chọn Hành động, Key, Giá trị → **Lưu & chạy thử**.
4. **Chạy UI** → tick kịch bản → **Chạy** → bấm vào dòng FAIL để xem bước lỗi và ảnh màn hình → **Lưu báo cáo** (HTML + MD trong `ketqua/`).

**Sinh kịch bản từ test API:** chạy collection API xong, bấm **Sinh kịch bản UI** cạnh nút Lưu báo cáo (hoặc **Sinh từ test API** ở trang Kịch bản UI). Tool đọc các case bán hàng đã PASS, ghép thành luồng làm được trên web: bán liên tục, bán kết hợp sản phẩm, thiếu tồn, đủ tồn rồi hết hàng, lưu tạm rồi thanh toán / huỷ / sửa, giảm giá, ghi nợ, khách đưa thừa... Case chỉ khác ở phần kỹ thuật của request (token, uniqueKey, id sai...) được bỏ qua và ghi rõ lý do.
- Bảng **Phần tử cần dùng** cho biết còn thiếu key nào. Tool tự ghép với key có sẵn theo tên và mô tả, ghép sai thì chọn lại.
- Chữ thông báo lấy từ API (`tbBanThanhCong`, `tbVuotTon`, `tbLuuTam`, `tbHuyDon` ở Biến UI). Web hiện chữ khác thì sửa biến, không phải sửa từng kịch bản.
- API tạo sản phẩm mới sau mỗi lần chạy thì sinh lại để lấy tên và tồn mới. Kịch bản bạn đã sửa tay được giữ nguyên.

**Case FAIL tự lưu**, không cần bấm: `ketqua/loi-ui/<thời gian>_<tên>/` có `loi.html`, `loi.md` và ảnh màn hình lúc lỗi, kèm các API bị lỗi trong lúc chạy. `ketqua/loi-ui/tong-hop-loi.html` gộp lỗi của mọi lần chạy (nút **Tổng hợp case lỗi** ở Chạy UI). Tắt ở Cài đặt chạy.

- **Dùng lại:** 1 key dùng cho mọi kịch bản. Web đổi giao diện thì sửa key một chỗ. Key có thể có cách tìm dự phòng và chứa biến, vd nút có tên `{{tenMon}}`.
- **Kịch bản con:** viết Đăng nhập một lần, tick "Kịch bản con", nơi khác dùng hành động **Gọi kịch bản con**. Chọn thêm Key thì bước này được bỏ qua khi key đó đang hiện sẵn.
- **Chia sẻ:** key thì đưa vào kho chung rồi push; kịch bản thì dùng nút **Xuất / Nhập bộ test** (không kèm biến đã tick Ẩn). Mật khẩu gõ thẳng vào ô Giá trị thì vẫn nằm trong file, vì vậy hãy dùng biến.
- **Dòng lệnh / CI:** `node run_ui.js --all`, `--id "TC_UI_001"`, `--nhom "Bán hàng"`, `--tag smoke`; mã thoát 1 khi có FAIL.
- **Chưa hỗ trợ:** phần tử nằm trong iframe, kéo thả, kiểm tra nội dung phiếu in.
- **Test của chính tool:** `npm test` (kiểm tra code + test phần API + test phần UI). Chạy riêng: `npm run kiem-tra`, `npm run test:api`, `npm run test:ui`.

## Yêu cầu
- **Node.js 16 trở lên** (khuyên dùng bản LTS): https://nodejs.org – kiểm tra bằng `node -v`
- Mạng nội bộ / **VPN công ty** để gọi được `10.100.140.9` (BE 8082 và Query Studio 8261)
- Tài khoản test EasyPOS + **dbToken** Query Studio của riêng bạn

## Chạy lần đầu
```bash
git clone <địa-chỉ-repo>
cd <tên-repo>/runner
```
- **Windows:** bấm đúp `runner\chay_test.bat`
- **macOS / Linux:** `chmod +x chay_test.sh && ./chay_test.sh`

> Repo **không chứa** collection / environment. Mỗi người tự xuất file của mình từ Postman (Export → Collection v2.1, Environment) rồi **import trên giao diện** ở bước 1. File import được lưu cạnh thư mục `runner/` và đã nằm trong `.gitignore`, không bị đẩy lên repo.

Lần đầu tool tự cài thư viện (`npm ci`, khoảng 1 phút), rồi mở trình duyệt tại **http://localhost:8765**. Nếu cổng 8765 bận, tool tự dùng 8766, 8767…

### Các bước cho người mới
**0. Chuẩn bị** – Node.js 18 trở lên; clone repo; trong Postman bấm "…" → **Export** → v2.1 để xuất **collection** và **environment** của bạn (2 file `.json`).

**1. Mở tool** – Windows: bấm đúp `runner\chay_test.bat` · macOS/Linux: `./chay_test.sh`. Lần đầu tool tự cài thư viện (khoảng 1 phút), rồi mở **http://localhost:8765** (cổng bận thì 8766, 8767…). Giữ cửa sổ dòng lệnh mở trong lúc dùng (đóng = tắt tool).

**Cập nhật tool** – khi có bản mới (chép file mới vào hoặc `git pull`), bấm nút **Cập nhật tool** ở cuối menu trái, không cần mở lại `chay_test.bat`. Nút đổi sang màu tím và có chấm báo khi có bản mới. Bản mới bị lỗi thì tool giữ bản đang chạy và báo lý do.

**2. Import file** (menu trái → **Collections**) – kéo thả cả 2 file `.json` vào ô "Kéo thả file vào đây" hoặc bấm **Import collection**. Kiểm tra collection / environment đang chọn trên thanh trên cùng.

**3. Điền biến** (menu → **Environments & Biến**) – tool tự liệt kê biến cần điền (tài khoản, mật khẩu, mã công ty…); biến bắt buộc có nhãn **cần nhập**. Bật **chỉ biến cần nhập** cho gọn; ô mật khẩu luôn ẩn, bấm hình con mắt để xem. Muốn nhớ mật khẩu cho lần sau thì tick **Ghi nhớ** (`runner/.secrets.json`, không bao giờ ghi vào file environment). Bấm **Lưu**.

**4. (Tuỳ chọn) Folder chuẩn bị** (menu → **Collections**) – cho các folder phải chạy trước mọi lượt (đăng nhập, tạo dữ liệu dùng chung). Bật công tắc **Folder chuẩn bị** ở các folder đó, xếp thứ tự bằng mũi tên, bấm **Lưu** (lưu riêng cho từng collection). Có danh sách thì bấm **Chạy folder chuẩn bị** trên thanh trên cùng và đợi xong. Không chọn folder nào thì bỏ qua bước này – bấm Chạy là chạy thẳng với environment + biến đã nhập.

**5. Chạy test** (menu → **Chạy test**) – tick folder muốn chạy (nút nhanh: **Tất cả / Chưa chạy / Có FAIL / Bỏ chọn**), chọn chạy lần lượt hoặc song song, bấm **Chạy** trên thanh trên cùng. Muốn dừng giữa chừng thì bấm **Dừng**.

**6. Xem kết quả** – ô đếm PASS / FAIL / BỎ QUA / THĂM DÒ và thanh tiến độ (bấm ô để lọc). Tab **Kết quả**: case FAIL nằm đầu; bấm vào case để mở panel bên phải: **Tổng quan** (mong muốn / thực tế), **Request / Response**, **Assertion**. Tab **Log trực tiếp**: từng request đang chạy.

**7. Lưu và xem lại** – bấm **Lưu báo cáo** để ghi báo cáo **HTML + Markdown** vào thư mục `ketqua` (báo cáo tự so với lần lưu trước: **MỚI FAIL / VẪN FAIL / ĐÃ HẾT LỖI**). **Kết quả phiên này** liệt kê các lượt đã chạy từ lúc mở tool; **Báo cáo đã lưu** mở lại file đã lưu; **Tổng quan** hiện số liệu lần chạy gần nhất và các bước còn thiếu.

**Mẹo**
- Đổi collection, environment hoặc danh sách folder chuẩn bị thì bấm **Chạy folder chuẩn bị** lại.
- Nút nào đang mờ: rê chuột vào, chú thích cho biết còn thiếu gì.
- **Tuỳ chọn chạy** (trang Chạy test, dưới danh sách folder) – giống Collection Runner của Postman và thêm:
  - **Giữ biến giữa các folder** (mặc định bật): folder sau dùng token / id do folder trước set, không cần gói vào 1 folder cha. Bật thì chạy lần lượt.
  - **Số vòng lặp**, **File dữ liệu** CSV / JSON (mỗi dòng 1 vòng, cột = biến `{{ten_cot}}`; file lưu ở `runner/du-lieu`, không commit).
  - **Nghỉ giữa request** (ms), **Chờ mỗi request tối đa** (giây), **Dừng ở lỗi đầu tiên**.
- **Sửa kiểm tra (assertion) không cần biết code**: trang Chạy test → bấm vào case → tab **Sửa kiểm tra**. Bỏ tick để tắt một kiểm tra sai; thêm kiểm tra mới bằng cách chọn loại (Mã HTTP, Trường trong response, Nội dung response, Thời gian phản hồi, Header), chọn phép so sánh (=, ≠, chứa, >, <, có, rỗng…) và điền giá trị. Ô "Trường" gợi ý sẵn các trường của response lần chạy trước kèm giá trị. Phần sửa lưu ở `runner/sua-kiem-tra.json` trên máy (không commit), file collection giữ nguyên nên import lại từ Postman không mất. Chạy lại folder để áp dụng; báo cáo ghi kiểm tra đã tắt là "(đã tắt trên tool)", kiểm tra thêm có tiền tố `[Sửa]`. Chạy dòng lệnh cũng dùng phần sửa này.
- Chạy bằng dòng lệnh: `cd runner` rồi `node run_folder.js --folder "BH_01"` (thêm `--lap 3`, `--du-lieu data.csv`, `--nghi 500`, `--cho 60`, `--dung-khi-loi`).
- Giao diện co giãn theo cửa sổ và zoom; có dark mode theo máy; màn hẹp thì menu thu vào nút ☰.

## Biến cần điền được tìm thế nào
Khi chọn / import một environment, tool quét collection theo đúng thứ tự chạy:
- Biến được dùng (`{{ten}}` trong url, header, body, auth; hoặc `pm.environment.get('ten')`, `env('ten')`… trong script) mà **không** được request đứng trước tự set (`pm.environment.set`, `setj('ten', …)`…) → người dùng phải điền.
- Biến trong request đăng nhập (tài khoản, mật khẩu, mã công ty, kể cả công ty thứ 2) và biến đứng đầu URL (địa chỉ server) luôn hiện để kiểm tra.
- Biến có tên chứa pass / password / token / secret / api key là **ô ẩn**, không bao giờ hiện giá trị.
- **Bắt buộc**: dùng trong url/header/body, hoặc đọc trong script mà không có giá trị dự phòng. **Tuỳ chọn**: script có kiểm tra `if (x)`, `x || mặc định`, `x === 'true'`.
- Thiếu tài khoản / mật khẩu / địa chỉ server → chưa cho chạy. Thiếu biến khác → vẫn chạy được, chỉ case dùng biến đó lỗi.
- Bảng hiện: tên biến, giá trị hiện tại (che nếu nhạy cảm), request đầu tiên dùng nó, trạng thái. Các biến đã có giá trị trong file được gom vào mục "Biến khác".

Xem nhanh bằng dòng lệnh: `cd runner && node run_folder.js --bien`

Hướng dẫn chi tiết: [runner/HUONG_DAN.md](runner/HUONG_DAN.md)

## Mật khẩu & token – không bao giờ commit
- File environment trong repo luôn để **trống** `password`, `dbToken`, `Authen`. Mỗi người tự nhập trên giao diện.
- Giá trị bạn nhập lưu ở `runner/.secrets.json` (mật khẩu, chỉ khi tick "Ghi nhớ") và `runner/.inputs.json` (tài khoản, công ty, id dữ liệu…) – cả hai đã nằm trong `.gitignore`. Mẫu: `runner/.inputs.example.json`.
- Nếu file environment đang chứa mật khẩu / token, bước 2 hiện cảnh báo vàng kèm tên biến: xoá trắng các ô đó trong file trước khi commit.
- Cài hook chặn commit lộ bí mật (một lần sau khi clone):
  ```bash
  cd runner && npm run cai-hook
  ```
  Quét thủ công: `npm run check`.
- Muốn dùng tài khoản riêng mà không sửa file chung: tạo `ten_ban.local.postman_environment.json` (bị git bỏ qua).

## Chạy bằng dòng lệnh (không giao diện)
```bash
cd runner
PM_password=*** PM_dbToken=*** node run_folder.js --folder "BH_19,BH_23"
node run_folder.js --all            # hỏi các biến còn thiếu nếu chưa đặt PM_...
node run_folder.js --bien           # chỉ in danh sách biến cần điền
node run_folder.js --folder BH_19 --no-setup          # bỏ bước chạy folder chuẩn bị
node run_folder.js --folder BH_19 --mac-dinh "SETUP_01,SP_SETUP"   # lần này chạy trước 2 folder này thay cho danh sách đã lưu
```
Mã thoát `1` khi có case FAIL (dùng được cho CI chạy trong mạng nội bộ).

## Cấu trúc
```
├── *.postman_collection.json      collection của bạn (tự import, không commit)
├── *.postman_environment.json     environment của bạn (tự import, không commit)
├── *.sql                          câu SQL tra cứu riêng (không commit)
├── key-chung/keys.json            kho key chung (CÓ commit, người khác pull về là dùng được)
├── ui-test/                       kho key riêng, kịch bản, biến UI của từng người (không commit)
├── ketqua/                        báo cáo (không commit)
└── runner/                        công cụ chạy test
    ├── server.js  ui.html         mở cổng, chia đường dẫn; trang giao diện
    ├── cap_nhat.js                nút "Cập nhật tool": nạp mã mới, cài thư viện thiếu, tự mở lại
    ├── core/                      lớp 1, chạy test: api-runner (Newman), api-session (điều phối lượt chạy API), api-checks, api-result, curl,
    │                              ui-runner (Playwright), ui-session, ui-picker + ui-overlay (bắt phần tử), ui-from-api (sinh kịch bản từ test API)
    ├── data/                      lớp 2, dữ liệu: paths (vị trí file), config, collection, variables, overrides, ui-store (Kho Key, kịch bản),
    │                              key-chung (kho key chung)
    ├── server/  ui/               lớp 3: đường dẫn cho giao diện (api-routes, ui-routes) và giao diện
    ├── safety/  report/           lớp 4: che mật khẩu; báo cáo md / html
    ├── uitest/                    trang demo và bộ kịch bản mẫu
    ├── lib.js                     cửa vào chung của phần API cho dòng lệnh và test
    ├── run_folder.js              chạy dòng lệnh
    ├── run_ui.js                  chạy kịch bản UI bằng dòng lệnh
    ├── test/                      test tự động của tool: api.test.js, uitest.test.js (npm test); mau/ là báo cáo mẫu để so
    ├── .inputs.example.json       mẫu giá trị nhập riêng (bản thật .inputs.json không commit)
    ├── check_secrets.js           quét mật khẩu / token trước khi commit
    ├── kiem_tra_code.js           kiểm tra code theo bộ rule phát triển (npm run kiem-tra)
    └── chay_test.bat / .sh        mở giao diện
```

## Tuỳ chỉnh
- `runner/config.json` (tool tự tạo khi chọn / import file, không commit; mẫu `runner/config.example.json`): `collection`, `environment`, `defaultFolders` (folder chuẩn bị theo từng collection, theo thứ tự: `{ "<file collection>": ["SETUP_01 ...", "SP_SETUP ..."] }` – chọn trên giao diện, chưa chọn = không chạy folder nào trước).
- Biến môi trường: `PORT` (cổng giao diện), `EASYPOS_DATA_DIR` (thư mục chứa collection nếu không để cạnh `runner/`), `PM_<tên biến>` (giá trị nhập sẵn).
