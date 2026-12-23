# Design System Master File – Tool-Newman-SDS

> **LOGIC OVERRIDE:** Khi sửa một trang cụ thể, kiểm tra `design-system/tool-newman-sds/pages/<ten-trang>.md` trước.
> Nếu file đó tồn tại, quy tắc trong đó **ghi đè** file Master này. Nếu không, làm đúng theo file này.

---

**Project:** Tool-Newman-SDS (Auto API bằng Newman + Auto UI)
**Category:** Developer Tool / QA Tool (dày thông tin, thao tác nhiều)
**Stack:** HTML / CSS / JavaScript thuần — token đặt trong `runner/ui/styles.css`, component trong `runner/ui/components.js`. Không Tailwind / React.
**Cập nhật:** 2026-12-23 (Đợt 0 – chốt lại sau audit)

---

## 1. Nguyên tắc nền

1. **Hai theme sáng / tối theo hệ thống** (`prefers-color-scheme`), khai `color-scheme: light dark`. Không ép một theme mặc định.
2. **Mọi màu đi qua token ngữ nghĩa** (`--c-*`). Component không viết hex trực tiếp; theme tối chỉ đổi giá trị token.
3. **Màu nhấn (Indigo) chỉ dùng cho hành động.** Xanh lá / đỏ / vàng **chỉ** dành cho trạng thái PASS / FAIL / WARNING — không dùng cho nút hay trang trí.
4. **Trạng thái không bao giờ chỉ bằng màu:** luôn kèm nhãn chữ (`PASS`, `FAIL`...) và/hoặc icon.
5. **Mật độ gọn:** chữ thân 14px, control cao 32–36px, khoảng cách theo nhịp 4px.
6. **Chạy offline:** chỉ dùng font hệ thống, không `@import` Google Fonts hay CDN.

---

## 2. Color tokens

Tên biến giữ đúng hệ đang dùng trong `styles.css`. Tỉ lệ tương phản ghi trong ngoặc là so với nền ghi bên cạnh (mục tiêu chữ thường ≥ 4.5:1, viền / icon mang nghĩa ≥ 3:1).

### 2.1 Bề mặt & chữ

| Token | Sáng | Tối | Dùng cho |
|---|---|---|---|
| `--c-bg` | `#f5f7fb` | `#0b1020` | Nền trang |
| `--c-surface` | `#ffffff` | `#121a2e` | Card, input, modal, drawer |
| `--c-surface-2` | `#f8fafc` | `#0f1628` | Header bảng, khối phụ, nhóm danh sách |
| `--c-surface-hover` | `#f1f5f9` | `#18223a` | Hover dòng / item bấm được |
| `--c-border` | `#e5e9f0` | `#222d47` | Đường chia, viền card |
| `--c-border-strong` | `#cfd6e2` | `#33405e` | Viền nút mặc định, viền card khi hover (trang trí, không phải dấu hiệu duy nhất) |
| `--c-input-border` | `#8390a6` (3.2:1 trên surface) | `#5f7096` (3.5:1 trên surface) | **Mới:** viền ô nhập, ô chọn, checkbox. Viền là dấu hiệu duy nhất cho biết có ô nên phải ≥ 3:1 |
| `--c-text` | `#0f172a` | `#e5e9f2` | Chữ chính |
| `--c-text-muted` | `#526077` (5.9:1 trên `--c-bg`) | `#94a3b8` (6.8:1 trên surface) | Chữ phụ, mô tả, meta |
| `--c-code-bg` / `--c-code-text` | `#0f172a` / `#e2e8f0` | `#070b16` / `#e2e8f0` | Khối code, log, cURL |
| `--c-scrim` | `rgb(15 23 42 / .5)` | `rgb(0 0 0 / .6)` | Nền mờ sau modal / drawer |

### 2.2 Sidebar (luôn tối ở cả hai theme)

| Token | Sáng | Tối |
|---|---|---|
| `--c-side` / `--c-side-2` / `--c-side-hover` | `#0f1629` / `#172038` / `#1c2742` | `#080d1a` / `#0f1628` / `#151f37` |
| `--c-side-text` / `--c-side-muted` / `--c-side-active` | `#cbd5e1` / `#7c89a6` / `#ffffff` | giữ như sáng |

### 2.3 Hành động (Indigo)

| Token | Sáng | Tối | Ghi chú |
|---|---|---|---|
| `--c-primary` | `#4f46e5` | `#4f46e5` | Nền nút chính. Chữ trắng 6.3:1 |
| `--c-primary-hover` | `#4338ca` | `#4338ca` | Hover tối hơn để tương phản tăng (không sáng lên) |
| `--c-primary-active` | `#3730a3` | `#3730a3` | Nhấn |
| `--c-on-primary` | `#ffffff` | `#ffffff` | Chữ / icon trên nút chính |
| `--c-primary-text` | `#4338ca` | `#818cf8` (5.8:1 trên surface) | **Mới:** link, chữ nhấn, tab đang chọn — tách khỏi màu nền nút |
| `--c-primary-soft` | `#eef2ff` | `#1e1b4b` | Nền item đang chọn |
| `--c-focus` | `#6366f1` | `#818cf8` | Focus ring (≥ 3:1 với nền ở cả 2 theme) |
| `--c-danger` / `--c-on-danger` | `#b91c1c` / `#ffffff` | `#dc2626` / `#ffffff` | Nút xoá / dừng |

> ⚠ Không dùng `#6366f1` làm nền nút có chữ trắng: chỉ đạt 4.47:1.

### 2.4 Trạng thái chạy test

Mỗi trạng thái có cặp **chữ / nền**. Chữ phải ≥ 4.5:1 trên cả nền riêng (`-bg`) và `--c-surface`.

| Trạng thái | Nhãn hiển thị | Token | Sáng (chữ / nền) | Tối (chữ / nền) |
|---|---|---|---|---|
| pass | `PASS` | `--c-pass`, `--c-pass-bg` | `#15803d` / `#dcfce7` | `#4ade80` / `#0b2e1a` |
| fail | `FAIL` | `--c-fail`, `--c-fail-bg` | `#b91c1c` / `#fee2e2` | `#f87171` / `#3a1212` |
| warn | `CHÚ Ý` | `--c-warn`, `--c-warn-bg`, `--c-warn-border` | `#92400e` / `#fffbeb` / `#fde68a` | `#fcd34d` / `#2a2005` / `#5c4708` |
| skip | `BỎ QUA` | `--c-skip`, `--c-skip-bg` | `#475569` / `#e2e8f0` | `#a3b1c6` / `#1e293b` |
| running | `ĐANG CHẠY` (+ spinner) | `--c-run`, `--c-run-bg` | `#1d4ed8` / `#dbeafe` | `#93c5fd` / `#172554` |
| probe | `THĂM DÒ` | `--c-probe`, `--c-probe-bg` | `#0e7490` / `#cffafe` | `#67e8f9` / `#083344` |
| no-test / idle | `KHÔNG TEST` / `CHƯA CHẠY` | dùng `--c-skip*` | — | — |
| info | `THÔNG TIN` | dùng `--c-primary-text` / `--c-primary-soft` | — | — |

- **Probe đổi từ vàng sang xanh cyan** để vàng chỉ còn nghĩa WARNING (xem Glossary trong `UX_REFERENCE.md`).
- Running là xanh dương, khác Indigo của nút; luôn đi kèm spinner + chữ để không nhầm với nút.

### 2.5 HTTP method & mã trạng thái

| Token | Sáng | Tối |
|---|---|---|
| `--m-get` | `#15803d` | `#4ade80` |
| `--m-post` | `#c2410c` | `#fb923c` |
| `--m-put` | `#1d4ed8` | `#60a5fa` |
| `--m-patch` | `#7e22ce` | `#c084fc` |
| `--m-delete` | `#b91c1c` | `#f87171` |
| `--http-2xx` | `= --c-pass` | `= --c-pass` |
| `--http-3xx` | `= --c-run` | `= --c-run` |
| `--http-4xx` | `#c2410c` | `#fb923c` |
| `--http-5xx` | `= --c-fail` | `= --c-fail` |
| `--http-none` (không có phản hồi / lỗi mạng) | `= --c-text-muted`, hiển thị chữ `Không phản hồi` | như sáng |

Method và mã HTTP luôn in bằng chữ mono đậm (`GET`, `404`) — màu chỉ là phụ trợ.

---

## 3. Typography (font hệ thống, offline)

```css
--font: "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif;
--font-mono: "Cascadia Mono", Consolas, "SFMono-Regular", ui-monospace, monospace;
```

- Cả hai bộ font có đủ dấu tiếng Việt trên Windows. **Không** dùng `@import` Google Fonts.
- `--font-mono` chỉ cho: endpoint / URL, Element Key, locator, tên biến `{{...}}`, method, mã HTTP, mã case, code / log / cURL. Tiêu đề và chữ thân dùng `--font`.

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--fs-xs` | `.75rem` (12px) | Meta, thời gian, chú thích |
| `--fs-sm` | `.8125rem` (13px) | Nút nhỏ, bảng dày, tab |
| `--fs-md` | `.875rem` (14px) | Chữ thân mặc định, input |
| `--fs-lg` | `1rem` | Tiêu đề card |
| `--fs-xl` | `1.5rem` | Tiêu đề trang |
| `--fs-2xl` | `1.625rem` | Số KPI |

Line-height thân 1.5; tiêu đề 1.25. Không dùng chữ < 12px.

---

## 4. Spacing, bo góc, bóng, chuyển động, lớp

### 4.1 Khoảng cách (giữ hệ `--sp-*`, nhịp 4px)

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--sp-1` | `.25rem` (4px) | Khe icon – chữ, khe chặt |
| `--sp-2` | `.5rem` (8px) | Khe giữa control trong hàng |
| `--sp-3` | `.75rem` (12px) | Padding dòng bảng, item danh sách |
| `--sp-4` | `1rem` (16px) | Padding card |
| `--sp-5` | `1.25rem` (20px) | Khoảng giữa nhóm |
| `--sp-6` | `1.5rem` (24px) | Khoảng giữa section, padding drawer |
| `--sp-8` | `2rem` (32px) | Lề trang lớn |

Không viết `px` rời trong CSS component; dùng token hoặc bội số `rem` của 4px.

### 4.2 Bo góc

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--r-sm` | `.375rem` | Nút nhỏ, badge, code inline |
| `--r-md` | `.5rem` | Nút, input, item |
| `--r-lg` | `.75rem` | Card, modal, drawer |
| `--r-full` | `999px` | Chip, count, switch |

### 4.3 Bóng (theo theme)

| Token | Sáng | Tối |
|---|---|---|
| `--sh-sm` | `0 1px 2px rgb(15 23 42 / .05), 0 1px 3px rgb(15 23 42 / .04)` | `0 1px 2px rgb(0 0 0 / .4)` |
| `--sh-md` | `0 4px 14px rgb(15 23 42 / .08)` | `0 4px 14px rgb(0 0 0 / .45)` |
| `--sh-lg` | `0 16px 40px rgb(15 23 42 / .22)` | `0 16px 40px rgb(0 0 0 / .6)` |

Ở theme tối, tách lớp chủ yếu bằng **viền + màu surface**, bóng chỉ phụ.

### 4.4 Chuyển động

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--t-fast` | `150ms ease` | Hover, focus, đổi màu |
| `--t-base` | `200ms ease` | Mở / đóng sidebar mobile, switch |
| `--t-slow` | `300ms ease` | Thanh tiến độ, drawer |

- Chỉ animate `color`, `background`, `border-color`, `box-shadow`, `opacity`, `transform` của chính phần tử overlay. **Không** dùng `translateY` / `scale` khi hover nút hoặc card (gây giật bố cục).
- Tôn trọng `prefers-reduced-motion: reduce` (tắt transition / animation).

### 4.5 Lớp xếp chồng (z-index)

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--z-sticky` | `1` | Header bảng dính |
| `--z-topbar` | `30` | Thanh trên |
| `--z-scrim` | `35` | Nền mờ khi mở sidebar mobile |
| `--z-sidebar` | `40` | Sidebar mobile |
| `--z-drawer` | `60` | Drawer chi tiết |
| `--z-tooltip` | `70` | Tooltip `data-tip` |
| `--z-toast` | `80` | Toast |
| `--z-modal` | `90` | Hộp xác nhận (luôn trên drawer) |

### 4.6 Kích thước khung & mật độ gọn

| Token / quy ước | Giá trị | Dùng cho |
|---|---|---|
| `--side-w` | `15.5rem` | Bề rộng sidebar |
| `--top-h` | `3.75rem` | Chiều cao topbar |
| `--ctl-h` / `--ctl-px` | `2.25rem` (36px) / `.7rem` | Nút, input, ô chọn mặc định; chữ `--fs-md` |
| `--ctl-h-sm` / `--ctl-px-sm` | `2rem` (32px) / `.55rem` | Nút, input nhỏ (`--sm`) trong toolbar và dòng bảng; chữ `--fs-sm` |
| `--row-h` / `--row-py` | `2.25rem` (36px) / `.375rem` (6px) | Dòng bảng, dòng cây folder, dòng kết quả; chữ `--fs-sm` |
| Nút chỉ có icon | ≥ `--ctl-h-sm` × `--ctl-h-sm` | Bắt buộc `aria-label` + tooltip |

Chỉ có một mức mật độ (gọn). Dòng có chữ dài được cao hơn `--row-h`, không cắt mất nội dung.

---

## 5. Component specs (dùng token, không hex)

### 5.1 Nút `.btn`

```css
.btn {
  min-height: var(--ctl-h); padding: .4rem var(--ctl-px); border-radius: var(--r-md);
  border: 1px solid var(--c-border-strong); background: var(--c-surface); color: var(--c-text);
  font: 600 var(--fs-md)/1.2 var(--font); cursor: pointer;
  transition: background var(--t-fast), border-color var(--t-fast), box-shadow var(--t-fast), color var(--t-fast);
}
.btn:hover            { background: var(--c-surface-hover); }
.btn:focus-visible    { outline: 2px solid var(--c-focus); outline-offset: 2px; }
.btn:disabled         { opacity: .45; cursor: not-allowed; }   /* luôn kèm title nêu lý do khoá */

.btn--primary         { background: var(--c-primary); border-color: var(--c-primary); color: var(--c-on-primary); }
.btn--primary:hover   { background: var(--c-primary-hover); border-color: var(--c-primary-hover); }
.btn--secondary       { background: var(--c-primary-soft); border-color: transparent; color: var(--c-primary-text); }
.btn--danger          { background: var(--c-danger); border-color: var(--c-danger); color: var(--c-on-danger); }
.btn--ghost           { background: transparent; border-color: transparent; }
```

- Mỗi vùng chỉ **một** nút primary.
- Nhãn nút là động từ + đối tượng (xem Glossary). Nút đang gọi API: spinner + `aria-busy`, khoá đến khi xong.

### 5.2 Card `.card`

```css
.card { background: var(--c-surface); border: 1px solid var(--c-border); border-radius: var(--r-lg);
        padding: var(--sp-4); box-shadow: var(--sh-sm); }
/* Chỉ card bấm được mới có hover + pointer */
.card--interactive { cursor: pointer; transition: border-color var(--t-fast), box-shadow var(--t-fast); }
.card--interactive:hover { border-color: var(--c-border-strong); box-shadow: var(--sh-md); }
```

Card tĩnh (`.card`, `.kpi`) **không** có `cursor: pointer`, không đổi bóng khi hover, không nhấc lên.

### 5.3 Input `.input`

```css
.input { min-height: var(--ctl-h); padding: .4rem var(--ctl-px); border: 1px solid var(--c-input-border);
         border-radius: var(--r-md); background: var(--c-surface); color: var(--c-text);
         font-size: var(--fs-md); transition: border-color var(--t-fast), box-shadow var(--t-fast); }
.input:focus  { border-color: var(--c-focus); outline: none;
                box-shadow: 0 0 0 3px color-mix(in srgb, var(--c-focus) 30%, transparent); }
.input--invalid { border-color: var(--c-fail); }
.input::placeholder { color: var(--c-text-muted); }
```

- Luôn có `<label>` (hiện hoặc `.u-sr`). Lỗi hiển thị bằng chữ dưới ô, không chỉ viền đỏ.
- Ô mật khẩu / token: `type=password`, nút hiện / ẩn có `aria-pressed`.

### 5.4 Modal xác nhận `.modal`

```css
.modal      { position: fixed; inset: 0; z-index: var(--z-modal); background: var(--c-scrim);
              display: grid; place-items: center; padding: var(--sp-4); }
.modal__box { background: var(--c-surface); color: var(--c-text); border: 1px solid var(--c-border);
              border-radius: var(--r-lg); padding: var(--sp-6); box-shadow: var(--sh-lg);
              width: min(100%, 30rem); }
```

`role="dialog"`, `aria-modal`, Esc để đóng, trả focus về nút đã mở. Nút nguy hiểm dùng `.btn--danger` và nhãn cụ thể ("Xoá key", không phải "OK").

### 5.5 Drawer chi tiết `.drawer`

Cùng token với modal; `z-index: var(--z-drawer)`; rộng `min(100%, 40rem)` (bản rộng `52rem`). Header gồm tiêu đề + badge trạng thái + nút đóng; thân cuộn riêng.

### 5.6 Badge trạng thái `.badge`

`font: 700 var(--fs-xs) var(--font)`, `padding: .1rem .5rem`, `border-radius: var(--r-full)`, `color: var(--c-<tone>)`, `background: var(--c-<tone>-bg)`. Luôn có chữ (`PASS`, `FAIL`...); `running` có spinner.

### 5.7 Bảng / danh sách

- Header dính (`--z-sticky`), nền `--c-surface-2`. Dòng cao tối thiểu `--row-h`, đệm trên dưới `--row-py`.
- Dòng bấm được: `cursor: pointer`, hover `--c-surface-hover`, focus-visible có outline, Enter / Space mở chi tiết.
- Dòng FAIL: vạch trái `inset 3px 0 0 var(--c-fail)` + badge `FAIL`.
- Danh sách dài phải có ô tìm kiếm + lọc trạng thái (mẫu toolbar của shadcn-admin: ô tìm + bộ lọc + nút "Xoá lọc" khi đang lọc).

### 5.8 Bốn trạng thái bắt buộc của mỗi vùng dữ liệu

| Trạng thái | Quy ước hiển thị |
|---|---|
| Default | Dữ liệu thật |
| Loading | Spinner + chữ nói rõ đang làm gì ("Đang tải danh sách báo cáo...") ở đúng vùng đó; nút liên quan bị khoá |
| Empty | Icon + 1 câu nói vì sao trống + **1 nút hành động tiếp theo** |
| Error | Khung `alert--error` tại chỗ: nguyên nhân + cách sửa + nút **Thử lại**. Toast chỉ là thông báo phụ, **không** thay khung lỗi. Lỗi không được hiển thị như Empty |

### 5.9 Toast & thông báo

Đặt góc dưới phải, `z-index: var(--z-toast)`, tối đa 3 cái. `success` / `error` / mặc định; lỗi dùng `role="alert"`. Mọi thao tác lưu / chạy / xoá đều có toast phản hồi.

### 5.10 Icon

SVG nét 24×24 qua `C.icon()` (`components.js`), `stroke: currentColor`, cùng độ dày nét. **Không** dùng emoji hoặc ký tự (✔ ✖ ✚ …) làm icon. Icon trang trí cạnh chữ có `aria-hidden="true"`.

---

## 6. Page pattern: App shell cho tool QA

```
┌────────────┬──────────────────────────────────────────────┐
│  Sidebar   │ Topbar: ngữ cảnh (Collection · Environment /  │
│  (nhóm:    │         baseUrl) · hành động chính của trang  │
│  Test API, ├──────────────────────────────────────────────┤
│  Test UI,  │ Page head: tiêu đề + mô tả 1 dòng + nút chính │
│  Kết quả)  ├──────────────────────────────────────────────┤
│            │ Nội dung theo 1 trong 3 bố cục bên dưới       │
└────────────┴──────────────────────────────────────────────┘
```

| Bố cục | Dùng cho | Cấu trúc |
|---|---|---|
| **Danh sách** | Lịch sử, Báo cáo, Kho Key | Toolbar (tìm + lọc) → bảng → Empty / Error tại chỗ |
| **Danh sách / chi tiết** | Collections, Kịch bản UI, Environments | Cột trái danh sách (~18rem) + cột phải form / chi tiết; chi tiết phụ mở bằng drawer |
| **Màn chạy** | Chạy test (API), Chạy UI | Trái: chọn folder / kịch bản + tuỳ chọn chạy. Phải: thống kê lọc được → thanh tiến độ + bước đang chạy → bảng kết quả → drawer chi tiết (Request / Check / Response hoặc Before / Action / After) |

- Responsive: ≤ 64em sidebar thành ngăn trượt, lưới 2 cột về 1 cột; kiểm tra 375 / 768 / 1024 / 1440px, không cuộn ngang.
- Không để nội dung bị che sau topbar dính.

---

## 7. Anti-patterns (KHÔNG dùng)

- ❌ Ép một theme (chỉ sáng hoặc chỉ tối); hex viết thẳng trong component.
- ❌ Dùng xanh lá / đỏ / vàng cho nút hoặc trang trí; phân biệt trạng thái chỉ bằng màu.
- ❌ Chữ trắng trên nền `#6366f1` hoặc sáng hơn; chữ thường dưới 4.5:1.
- ❌ Google Fonts / CDN; font mono cho tiêu đề và chữ thân.
- ❌ Emoji / ký tự làm icon.
- ❌ `cursor: pointer` và hover nhấc lên cho phần tử không bấm được; `translateY` / `scale` khi hover.
- ❌ Đổi trạng thái tức thì không transition (dùng 150–300ms), trừ khi người dùng bật giảm chuyển động.
- ❌ Focus bị ẩn (`outline: none` mà không có thay thế).
- ❌ Chỉ báo lỗi bằng toast rồi để vùng dữ liệu trống như Empty.
- ❌ `style="..."` nội tuyến và `px` rời trong CSS component.
- ❌ Bố cục landing / FAQ / hero cho màn tool.

---

## 8. Chênh lệch giữa Master và `styles.css` hiện tại (xử lý ở Đợt 1, chưa sửa code)

| Token / quy tắc | Hiện tại | Master | Lý do |
|---|---|---|---|
| `--c-primary` tối | `#6366f1` | `#4f46e5` | Chữ trắng chỉ 4.47:1 |
| `--c-primary-hover` tối | `#818cf8` (sáng hơn) | `#4338ca` | Hover làm giảm tương phản |
| `--c-primary-text` | chưa có (link dùng `--c-primary`) | mới | Tách màu link khỏi nền nút |
| `--c-text-muted` sáng | `#64748b` | `#526077` | 4.43:1 trên `--c-bg` |
| `--c-pass` sáng | `#16a34a` | `#15803d` | 3.3:1 |
| `--c-fail` sáng | `#dc2626` | `#b91c1c` | 3.96:1 trên `--c-fail-bg` |
| `--c-skip` sáng | `#64748b` | `#475569` | 3.85:1 trên `--c-skip-bg` |
| `--c-run` sáng | `#2563eb` | `#1d4ed8` | 4.24:1 trên `--c-run-bg` |
| `--c-probe` | vàng `#ca8a04` / `#facc15` | cyan `#0e7490` / `#67e8f9` | 2.94:1 và trùng nghĩa WARNING |
| `--m-get` / `--m-post` sáng | `#16a34a` / `#ea580c` | `#15803d` / `#c2410c` | 3.3:1 / 3.56:1 |
| `--http-*`, `--c-danger`, `--c-scrim` | chưa có token | mới | Đang suy từ màu khác |
| `--t-fast` | `.12s` | `150ms` + thêm `--t-base`, `--t-slow` | Theo khung 150–300ms |
| `--z-*` | số viết thẳng | token mục 4.5 | Dễ kiểm soát lớp |
| `.kpi` hover | có transition bóng / transform | bỏ | Card tĩnh |
| `.run-opts`, `.ov` | `px` rời, viết minify | token | Nhất quán |
| Viền `.input` | `--c-border-strong` | `--c-input-border` | Chỉ 1.46:1 (sáng), 1.68:1 (tối) |
| Focus `.input` | viền + vòng sáng theo `--c-primary` | `--c-focus` | Thống nhất với focus ring chung |
| `.input::placeholder` | `opacity: .75` | bỏ `opacity` | Làm chữ gợi ý nhạt dưới 4.5:1 |
| `.btn.update.is-new` (nút Cập nhật tool khi có bản mới) | nền xanh lá | `--c-primary` + chấm báo mới | Xanh lá chỉ dành cho PASS |
| `.btn:active` | `translateY(1px)` | chỉ đổi nền | Không dịch chuyển phần tử |
| `.badge`, nhóm menu | chữ `.6875rem` (11px) | `--fs-xs` (12px) | Không dùng chữ < 12px |
| `.btn--sm` | cao `1.875rem` | `--ctl-h-sm` (`2rem`) | Bằng chiều cao `.input--sm` khi đứng cùng hàng |
| `--ctl-*`, `--row-*`, `--c-input-border` | chưa có token | mới | Mật độ gọn dùng chung |

> Màu trong báo cáo HTML do `runner/lib.js` sinh (ví dụ probe `#9a6700`) nằm ngoài phạm vi UI tool; chỉ đồng bộ khi có đợt riêng được duyệt.

---

## 9. Pre-delivery checklist

- [ ] Kiểm tra cả theme sáng **và** tối (đổi theme hệ điều hành).
- [ ] Chữ thường ≥ 4.5:1, viền / icon mang nghĩa ≥ 3:1 ở cả 2 theme.
- [ ] Chỉ dùng token, không hex / `px` rời / `style` nội tuyến mới.
- [ ] Trạng thái có nhãn chữ, không chỉ màu; xanh / đỏ / vàng không dùng cho nút.
- [ ] Đủ 4 trạng thái Default / Loading / Empty / Error cho mọi vùng dữ liệu mới hoặc vừa sửa.
- [ ] Icon SVG cùng bộ, không emoji / ký tự.
- [ ] `cursor: pointer` chỉ trên phần tử bấm được; focus-visible rõ; điều hướng bàn phím được.
- [ ] Transition 150–300ms, tôn trọng `prefers-reduced-motion`.
- [ ] Nhãn theo Glossary trong `UX_REFERENCE.md`.
- [ ] Responsive 375 / 768 / 1024 / 1440px, không cuộn ngang, không bị topbar che.
