# Kết quả chạy: TAO+SUA

- Thời gian: LUC → LUC (TG)
- Collection: mau.postman_collection.json
- Environment: gia.postman_environment.json
- Folder: TAO Tạo đơn ; SUA Sửa đơn
- Tuỳ chọn chạy: giữ biến giữa các folder

## Tổng quan

| Tổng case | PASS | FAIL | BỎ QUA | THĂM DÒ | KHÔNG TEST | Request | Assertion lỗi | TB / request | Request chậm (≥ TG) |
|---|---|---|---|---|---|---|---|---|---|
| 7 | 2 | 2 | 1 | 1 | 1 | 7 | 1/7 | TG | 0 |

## So với lần lưu trước

Chưa có lần lưu nào của các case này trên environment này để so.

## Theo folder

| Folder | Case | PASS | FAIL | BỎ QUA | THĂM DÒ | Thời gian |
|---|---|---|---|---|---|---|
| TAO Tạo đơn | 6 | 1 | 2 | 1 | 1 | TG |
| SUA Sửa đơn / CON Nhóm con | 1 | 1 | 0 | 0 | 0 | TG |

## Case FAIL (2)

Nguyên nhân ghi ở từng case là phỏng đoán. Tool đoán theo quy tắc, hãy xem request / response để chắc chắn.

### T02 – số lượng 0

- Folder: TAO Tạo đơn
- Kết quả mong muốn: HTTP 200
- Kết quả hiện tại: HTTP 400 · mã SO_LUONG_SAI · Số lượng phải lớn hơn 0
- Lý do FAIL:
  - [T02] cho tạo số lượng 0: HTTP 200 / expected response to have status code 200 but got 400
- Nguyên nhân có thể: BE trả khác mong muốn. Cách kiểm tra: So kết quả mong muốn với kết quả hiện tại, rồi xem case chạy trước có FAIL không.
- Request lỗi: `POST http://MAY_CHU/don` → HTTP 400 · TG

cURL (thay <TOKEN> bằng token thật rồi gửi lại):

```bash
curl --location --request POST 'http://MAY_CHU/don' \
  --header 'Authorization: Bearer <TOKEN>' \
  --header 'Content-Type: application/json' \
  --header 'Accept: */*' \
  --data-raw '{"soLuong":0}'
```

Request body:

```json
{
  "soLuong": 0
}
```

Response body:

```json
{
  "message": [
    {
      "code": "SO_LUONG_SAI",
      "message": "Số lượng phải lớn hơn 0"
    }
  ]
}
```

### T06 – mất kết nối

- Folder: TAO Tạo đơn
- Kết quả mong muốn: có phản hồi
- Kết quả hiện tại: Không gửi được request: MAT_KET_NOI
- Lý do FAIL:
  - Không gửi được request T06 mất kết nối: MAT_KET_NOI
- Nguyên nhân có thể: Kết nối / server. Cách kiểm tra: Kiểm tra mạng, VPN và server, rồi chạy lại folder.
- Request lỗi: `GET http://MAY_CHU/chet` → HTTP - · 

cURL (thay <TOKEN> bằng token thật rồi gửi lại):

```bash
curl --location --request GET 'http://MAY_CHU/chet' \
  --header 'Authorization: Bearer <TOKEN>' \
  --header 'Content-Type: application/json' \
  --header 'Accept: */*'
```

## Case THĂM DÒ (1)

| Case | Folder | Ghi nhận |
|---|---|---|
| T04 | TAO Tạo đơn | [THĂM DÒ] đơn không có: HTTP 404 |

## Request chậm nhất

| Thời gian | Case | Request | HTTP |
|---|---|---|---|
| TG | S01 | GET S01 dùng đơn folder trước | 200 |
| TG | T01 | GET T01_GET xem lại đơn | 200 |
| TG | T01 | POST T01 tạo đơn | 200 |
| TG | T02 | POST T02 số lượng 0 | 400 |
| TG | T04 | GET T04 thăm dò | 404 |
| TG | T05 | GET T05 không có test | 404 |

## Tất cả case (7)

| # | Trạng thái | Case | Folder | HTTP | Thời gian | Kết quả hiện tại |
|---|---|---|---|---|---|---|
| 1 | PASS | T01 | TAO Tạo đơn | 200 | TG | HTTP 200 · đơn id ID (DHn) |
| 2 | FAIL | T02 | TAO Tạo đơn | 400 | TG | HTTP 400 · mã SO_LUONG_SAI · Số lượng phải lớn hơn 0 |
| 3 | THĂM DÒ | T04 | TAO Tạo đơn | 404 | TG | HTTP 404 · Không có đơn |
| 4 | KHÔNG TEST | T05 | TAO Tạo đơn | 404 | TG | HTTP 404 · Không có đơn |
| 5 | FAIL | T06 | TAO Tạo đơn |  | TG | Không gửi được request: MAT_KET_NOI |
| 6 | BỎ QUA | T03 | TAO Tạo đơn |  | TG | Không chạy – BỎ QUA: thiếu dữ liệu |
| 7 | PASS | S01 | SUA Sửa đơn / CON Nhóm con | 200 | TG | HTTP 200 · đơn id ID |
