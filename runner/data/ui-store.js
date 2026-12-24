/*
 * Test UI Web – lưu trữ kho Key, kịch bản (test case) và biến.
 * Dữ liệu nằm ở thư mục ui-test/ cạnh runner/ (không commit, giống collection / environment):
 *   ui-test/keys.json      kho Key: mỗi key là 1 phần tử giao diện (nút, ô nhập...) + cách tìm
 *   ui-test/cases.json     kịch bản: các bước "Hành động + Key + Giá trị"
 *   ui-test/bien.json      biến dùng trong kịch bản ({{baseUrl}}, {{taiKhoan}}...) + cài đặt chạy
 *   ui-test/.bien-mat.json mật khẩu / token (ô ẩn) – chỉ lưu trên máy này
 * Chia sẻ cho người khác: key đã xác nhận thì đưa vào kho chung (data/key-chung.js, commit lên git);
 * kịch bản thì Xuất bộ test (.uitest.json) rồi người kia Nhập bộ test.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { AUTO } = require('./paths');
const KC = require('./key-chung');

const DIR = path.join(AUTO, 'ui-test');
const F = { keys: path.join(DIR, 'keys.json'), cases: path.join(DIR, 'cases.json'), vars: path.join(DIR, 'bien.json'), secrets: path.join(DIR, '.bien-mat.json'), khe: path.join(DIR, 'sinh-tu-api.json') };

/* ---------------- danh mục: cách tìm phần tử & hành động ---------------- */
// Cách tìm phần tử (ưu tiên từ trên xuống – càng giống cách người dùng nhìn thấy càng bền khi web đổi giao diện)
const BY = [
  { id: 'role', label: 'Vai trò + tên (nút, ô, link...)', hint: 'Vai trò: button, link, textbox, checkbox, combobox, tab, menuitem... Tên: chữ hiện trên nút / nhãn của ô', needName: true },
  { id: 'label', label: 'Nhãn của ô nhập', hint: 'Chữ của nhãn đứng cạnh ô, vd "Tên đăng nhập"' },
  { id: 'placeholder', label: 'Chữ gợi ý trong ô (placeholder)', hint: 'Chữ mờ trong ô khi chưa nhập, vd "Tìm món (F1)"' },
  { id: 'text', label: 'Chữ hiển thị', hint: 'Chữ nhìn thấy trên màn hình, vd "Thanh toán"' },
  { id: 'testid', label: 'Mã test (data-testid)', hint: 'Giá trị thuộc tính data-testid do dev gắn' },
  { id: 'title', label: 'Chú thích khi rê chuột (title)', hint: 'Giá trị thuộc tính title' },
  { id: 'alt', label: 'Chữ thay thế của ảnh (alt)', hint: 'Giá trị thuộc tính alt của ảnh' },
  { id: 'css', label: 'CSS selector', hint: 'Dành cho người biết CSS, vd #btnLogin hoặc .cart .total' },
  { id: 'xpath', label: 'XPath', hint: 'Dành cho người biết XPath, vd //button[@id="ok"]' },
];
const BY_IDS = BY.map(b => b.id);
const ROLES = ['button', 'link', 'textbox', 'searchbox', 'checkbox', 'radio', 'combobox', 'listbox', 'option', 'tab', 'tabpanel', 'menuitem', 'menu', 'dialog', 'heading', 'img', 'row', 'cell', 'columnheader', 'switch', 'spinbutton', 'slider', 'navigation', 'alert', 'status', 'list', 'listitem', 'table', 'grid', 'gridcell', 'treeitem', 'progressbar', 'region', 'form', 'banner', 'main', 'paragraph', 'generic'];

// key: 'yes' cần key · 'no' không dùng key · 'opt' tuỳ chọn. val: 'yes' | 'no' | 'opt'
const ACTIONS = [
  { id: 'mo_trang', label: 'Mở trang', group: 'Điều hướng', key: 'no', val: 'yes', ph: 'URL, vd {{baseUrl}}/login hoặc /login', tip: 'Mở địa chỉ web. Bắt đầu bằng / thì tự ghép sau biến baseUrl.' },
  { id: 'tai_lai', label: 'Tải lại trang', group: 'Điều hướng', key: 'no', val: 'no' },
  { id: 'quay_lai', label: 'Quay lại trang trước', group: 'Điều hướng', key: 'no', val: 'no' },
  { id: 'chuyen_tab', label: 'Chuyển sang tab', group: 'Điều hướng', key: 'no', val: 'opt', ph: 'để trống = tab mới mở gần nhất; số 1, 2... = tab thứ mấy', tip: 'Dùng khi bấm nút làm mở tab mới (xem phiếu in, báo cáo...)' },
  { id: 'dong_tab', label: 'Đóng tab hiện tại', group: 'Điều hướng', key: 'no', val: 'no' },
  { id: 'bam', label: 'Bấm', group: 'Thao tác', key: 'yes', val: 'opt', ph: 'tên cần chọn, vd Cà phê sữa' },
  { id: 'bam_neu_co', label: 'Bấm nếu có', group: 'Thao tác', key: 'yes', val: 'opt', ph: 'số giây chờ (để trống = 3)', tip: 'Dùng cho bảng thông báo / xác nhận lúc có lúc không: hiện thì bấm, không hiện hoặc đang khoá thì bỏ qua, không tính là lỗi' },
  { id: 'bam_dup', label: 'Bấm đúp', group: 'Thao tác', key: 'yes', val: 'no' },
  { id: 'bam_phai', label: 'Bấm chuột phải', group: 'Thao tác', key: 'yes', val: 'no' },
  { id: 're_chuot', label: 'Rê chuột lên', group: 'Thao tác', key: 'yes', val: 'no' },
  { id: 'nhap', label: 'Nhập chữ (xoá chữ cũ)', group: 'Thao tác', key: 'yes', val: 'yes', ph: 'chữ cần nhập, vd {{taiKhoan}}' },
  { id: 'go_phim', label: 'Gõ từng phím', group: 'Thao tác', key: 'yes', val: 'yes', ph: 'chữ cần gõ', tip: 'Gõ chậm như người thật – dùng cho ô tìm kiếm gợi ý theo từng chữ' },
  { id: 'xoa_o', label: 'Xoá trắng ô', group: 'Thao tác', key: 'yes', val: 'no' },
  { id: 'chon', label: 'Chọn trong danh sách (select)', group: 'Thao tác', key: 'yes', val: 'yes', ph: 'chữ hiển thị hoặc value của lựa chọn' },
  { id: 'tick', label: 'Tick chọn', group: 'Thao tác', key: 'yes', val: 'no' },
  { id: 'bo_tick', label: 'Bỏ tick', group: 'Thao tác', key: 'yes', val: 'no' },
  { id: 'nhan_phim', label: 'Nhấn phím', group: 'Thao tác', key: 'opt', val: 'yes', ph: 'Enter, Escape, Tab, F1, F9, Control+A...', tip: 'Có key: nhấn phím trong phần tử đó. Không key: nhấn trên trang.' },
  { id: 'tai_file', label: 'Tải file lên', group: 'Thao tác', key: 'yes', val: 'yes', ph: 'đường dẫn file trên máy, vd C:\\data\\anh.png', tip: 'Key là ô chọn file (input type=file)' },
  { id: 'cuon_toi', label: 'Cuộn tới', group: 'Thao tác', key: 'yes', val: 'no' },
  { id: 'hop_thoai', label: 'Hộp thoại của trình duyệt', group: 'Thao tác', key: 'no', val: 'yes', ph: 'dong_y hoặc huy (mặc định: đồng ý)', tip: 'Cách xử lý các hộp thoại alert / confirm xuất hiện sau bước này' },
  { id: 'cho_thay', label: 'Chờ hiện ra', group: 'Chờ', key: 'yes', val: 'opt', ph: 'số giây chờ tối đa (để trống = mặc định)' },
  { id: 'cho_an', label: 'Chờ biến mất', group: 'Chờ', key: 'yes', val: 'opt', ph: 'số giây chờ tối đa (để trống = mặc định)' },
  { id: 'cho_het_chu', label: 'Chờ chữ biến mất', group: 'Chờ', key: 'no', val: 'yes', ph: 'chữ cần đợi tắt (vd thông báo của đơn trước)' },
  { id: 'cho', label: 'Chờ (giây)', group: 'Chờ', key: 'no', val: 'yes', ph: 'số giây, vd 2', tip: 'Chỉ dùng khi bắt buộc – nên dùng "Chờ hiện ra" để test nhanh và ổn định hơn' },
  { id: 'kt_thay', label: 'Kiểm tra: hiện ra', group: 'Kiểm tra', key: 'yes', val: 'no' },
  { id: 'kt_khong_thay', label: 'Kiểm tra: không hiện', group: 'Kiểm tra', key: 'yes', val: 'no' },
  { id: 'kt_chu_chua', label: 'Kiểm tra: chữ có chứa', group: 'Kiểm tra', key: 'yes', val: 'yes', ph: 'chữ mong muốn' },
  { id: 'kt_chu_bang', label: 'Kiểm tra: chữ đúng bằng', group: 'Kiểm tra', key: 'yes', val: 'yes', ph: 'chữ mong muốn (bỏ qua khoảng trắng 2 đầu)' },
  { id: 'kt_so_tien', label: 'Kiểm tra: số tiền bằng', group: 'Kiểm tra', key: 'yes', val: 'yes', ph: 'số tiền, vd 30000 (30.000 đ, 30,000 đều được)', tip: 'Chỉ so con số, bỏ qua dấu chấm / phẩy ngăn cách và chữ đ' },
  { id: 'kt_gia_tri', label: 'Kiểm tra: giá trị trong ô', group: 'Kiểm tra', key: 'yes', val: 'yes', ph: 'giá trị mong muốn' },
  { id: 'kt_so_luong', label: 'Kiểm tra: số phần tử', group: 'Kiểm tra', key: 'yes', val: 'yes', ph: 'số, vd 3 (có thể >0, >=2, <5)' },
  { id: 'kt_bat', label: 'Kiểm tra: đang được tick / bật', group: 'Kiểm tra', key: 'yes', val: 'no' },
  { id: 'kt_tat', label: 'Kiểm tra: chưa tick / tắt', group: 'Kiểm tra', key: 'yes', val: 'no' },
  { id: 'kt_bam_duoc', label: 'Kiểm tra: bấm được (không bị khoá)', group: 'Kiểm tra', key: 'yes', val: 'no' },
  { id: 'kt_bi_khoa', label: 'Kiểm tra: bị khoá (mờ)', group: 'Kiểm tra', key: 'yes', val: 'no' },
  { id: 'kt_thuoc_tinh', label: 'Kiểm tra: thuộc tính', group: 'Kiểm tra', key: 'yes', val: 'yes', ph: 'tên=giá trị, vd class=active hoặc href=/ban-hang' },
  { id: 'kt_url', label: 'Kiểm tra: địa chỉ (URL) có chứa', group: 'Kiểm tra', key: 'no', val: 'yes', ph: 'phần URL mong muốn, vd /ban-hang' },
  { id: 'kt_tieu_de', label: 'Kiểm tra: tiêu đề trang có chứa', group: 'Kiểm tra', key: 'no', val: 'yes', ph: 'chữ trên tab trình duyệt' },
  { id: 'kt_trang_co_chu', label: 'Kiểm tra: trang có chữ', group: 'Kiểm tra', key: 'no', val: 'yes', ph: 'chữ cần thấy ở bất kỳ đâu trên trang (vd thông báo)' },
  { id: 'kt_trang_khong_chu', label: 'Kiểm tra: trang không có chữ', group: 'Kiểm tra', key: 'no', val: 'yes', ph: 'chữ không được xuất hiện (vd thông báo thành công)', tip: 'Theo dõi trong 2 giây, chữ hiện ra lúc nào là FAIL lúc đó' },
  { id: 'dem_request', label: 'Bắt đầu đếm request', group: 'Mạng', key: 'no', val: 'yes',
    ph: 'tên = phần URL, vd tienTrinh = GET async-process/get-with-paging',
    tip: 'Từ bước này tool đếm lời gọi API (xhr / fetch) có URL chứa chữ đó, trên mọi tab. Có thể ghi method trước phần URL. Gặp lại cùng tên thì đếm lại từ 0' },
  { id: 'kt_so_request', label: 'Kiểm tra: số request', group: 'Mạng', key: 'no', val: 'yes',
    ph: 'tên = số, vd tienTrinh = 1 (có thể <=1, >0; thêm ; 12 để chờ yên 12 giây)',
    tip: 'Chờ tới khi 2 giây liền không có request mới rồi mới so. Số đếm được lưu vào biến {{dem_tên}}' },
  { id: 'kt_so_lan_hien', label: 'Kiểm tra: số lần hiện ra (trong N giây)', group: 'Mạng', key: 'yes', val: 'yes',
    ph: 'số ; số giây theo dõi, vd 1 ; 5',
    tip: 'Theo dõi key (vd thông báo / toast) trong N giây (mặc định 5), đếm số lần phần tử mới hiện ra, kể cả hiện lần lượt' },
  { id: 'ngat_mang', label: 'Ngắt mạng trình duyệt', group: 'Mạng', key: 'no', val: 'no', tip: 'Chỉ tắt mạng của trình duyệt đang chạy kịch bản, không đụng mạng thật của máy. Hết kịch bản tool tự bật lại' },
  { id: 'bat_mang', label: 'Bật mạng trình duyệt', group: 'Mạng', key: 'no', val: 'no' },
  { id: 'luu_bien', label: 'Lưu chữ của phần tử vào biến', group: 'Dữ liệu', key: 'yes', val: 'yes', ph: 'tên biến, vd maDon → dùng lại {{maDon}}' },
  { id: 'dat_bien', label: 'Đặt biến', group: 'Dữ liệu', key: 'no', val: 'yes', ph: 'ten=giá trị, vd tenMon=Cà phê sữa' },
  { id: 'chup_anh', label: 'Chụp màn hình', group: 'Dữ liệu', key: 'opt', val: 'opt', ph: 'ghi chú ảnh (tuỳ chọn)', tip: 'Có key: chụp riêng phần tử đó' },
  { id: 'goi_kich_ban', label: 'Gọi kịch bản con', group: 'Dùng lại', key: 'opt', val: 'yes', ph: 'mã kịch bản, vd KB_DANG_NHAP', tip: 'Chạy toàn bộ bước của một kịch bản khác (đăng nhập, mở màn bán hàng...). Chọn thêm Key: nếu key đó đang hiện sẵn (vd đã đăng nhập rồi) thì bỏ qua kịch bản con' },
];
const ACTION = Object.fromEntries(ACTIONS.map(a => [a.id, a]));

/* ---------------- đọc / ghi ---------------- */
const readJson = (f, def) => { try { return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')) : def; } catch (e) { throw new Error('File ' + path.basename(f) + ' bị lỗi JSON: ' + e.message); } };
function writeJson(f, data) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data, null, 2)); fs.renameSync(tmp, f);   // ghi file tạm rồi đổi tên: không hỏng file khi tắt ngang
}
const isSecretName = n => /pass(word)?|mat_?khau|matkhau|pwd|token|secret|api[_-]?key/i.test(String(n || ''));

const str = v => (v === undefined || v === null ? '' : String(v));
const KEY_RE = /^[\p{L}\p{N}_.\-]+$/u;
function cleanLocator(l) {
  const by = BY_IDS.includes(l && l.by) ? l.by : 'css';
  const o = { by, value: str(l && l.value).trim() };
  if (by === 'role') o.name = str(l.name).trim();
  if (l && l.exact) o.exact = true;
  const nth = parseInt(l && l.nth, 10); if (nth && Number.isFinite(nth)) o.nth = nth;
  return o;
}
function cleanKey(k) {
  return {
    key: str(k.key).trim(), nhom: str(k.nhom).trim() || 'Chung', moTa: str(k.moTa).trim(),
    tim: (Array.isArray(k.tim) ? k.tim : []).map(cleanLocator).filter(l => l.value),
    trong: str(k.trong).trim() || undefined,
    capNhat: k.capNhat || new Date().toISOString(),
    xacNhan: k.xacNhan || undefined, trungVoi: k.trungVoi || undefined,
    suaTu: k.suaTu || undefined, daChung: k.daChung ? true : undefined,   // ý nghĩa 4 dấu này: data/key-chung.js
  };
}
function keyError(k, all) {
  if (!k.key) return 'Chưa đặt tên key.';
  if (!KEY_RE.test(k.key)) return 'Tên key chỉ gồm chữ, số, dấu chấm, gạch dưới, gạch ngang (không dấu cách). Vd: dang_nhap.nut_dang_nhap';
  if (!k.tim.length) return 'Key "' + k.key + '" chưa có cách tìm nào.';
  const bad = k.tim.find(l => l.by === 'role' && !ROLES.includes(l.value));
  if (bad) return 'Vai trò "' + bad.value + '" không hợp lệ. Chọn một trong: ' + ROLES.slice(0, 12).join(', ') + '...';
  if (k.trong) {
    if (k.trong === k.key) return 'Key không thể nằm "trong" chính nó.';
    const seen = new Set([k.key]); let p = all.find(x => x.key === k.trong);
    if (!p) return 'Key cha "' + k.trong + '" không có trong kho.';
    while (p && p.trong) { if (seen.has(p.trong)) return 'Key cha bị vòng lặp: ' + [...seen].join(' → '); seen.add(p.key); p = all.find(x => x.key === p.trong); }
  }
  return '';
}
function cleanStep(s) {
  const hd = ACTION[s && s.hd] ? s.hd : '';
  return { hd, key: str(s.key).trim(), gt: str(s.gt), ghiChu: str(s.ghiChu).trim(), tat: !!s.tat };
}
function cleanCase(c) {
  return {
    id: str(c.id).trim(), ten: str(c.ten).trim(), nhom: str(c.nhom).trim() || 'Chung', moTa: str(c.moTa).trim(),
    mongMuon: str(c.mongMuon).trim(), con: !!c.con, tags: (Array.isArray(c.tags) ? c.tags : str(c.tags).split(',')).map(t => str(t).trim()).filter(Boolean),
    buoc: (Array.isArray(c.buoc) ? c.buoc : []).map(cleanStep), capNhat: c.capNhat || new Date().toISOString(),
    nguon: c.nguon && c.nguon.loai === 'api' ? { loai: 'api', ma: (c.nguon.ma || []).map(str), bam: str(c.nguon.bam) } : undefined,   // sinh từ test API (core/ui-from-api.js)
  };
}
// kiểm tra kịch bản: trả danh sách lỗi theo bước (dùng khi lưu và trước khi chạy)
function caseErrors(c, keys, cases) {
  const errs = [];
  if (!c.id) errs.push('Chưa có mã kịch bản.');
  else if (!KEY_RE.test(c.id)) errs.push('Mã kịch bản chỉ gồm chữ, số, dấu chấm, gạch dưới, gạch ngang. Vd: TC_UI_001');
  if (!c.ten) errs.push('Chưa có tên kịch bản.');
  if (!c.buoc.length) errs.push('Kịch bản chưa có bước nào.');
  const keySet = new Set(keys.map(k => k.key)), ids = new Set(cases.map(x => x.id));
  c.buoc.forEach((s, i) => {
    const n = 'Bước ' + (i + 1) + ': ', a = ACTION[s.hd];
    if (s.tat) return;
    if (!a) return errs.push(n + 'chưa chọn hành động.');
    if (a.key === 'yes' && !s.key) errs.push(n + a.label + ' cần chọn Key.');
    if (s.key && !keySet.has(s.key)) errs.push(n + 'key "' + s.key + '" không có trong Kho Key.');
    if (a.val === 'yes' && !s.gt.trim()) errs.push(n + a.label + ' cần Giá trị.');
    if (s.hd === 'goi_kich_ban' && s.gt.trim()) {
      if (s.gt.trim() === c.id) errs.push(n + 'kịch bản không thể gọi chính nó.');
      else if (!ids.has(s.gt.trim())) errs.push(n + 'không có kịch bản "' + s.gt.trim() + '".');
    }
  });
  return errs;
}

function load() {
  const k = readJson(F.keys, { keys: [] }), c = readJson(F.cases, { cases: [] }), v = readJson(F.vars, { values: {}, caiDat: {} });
  const chung = KC.doc().map(cleanKey), { keys, haiBan } = KC.ghep(chung, (k.keys || []).map(cleanKey));   // key thiếu dấu xác nhận (dữ liệu cũ): key riêng, chưa xác nhận
  return {
    keys, haiBan, chung, cases: (c.cases || []).map(cleanCase), vars: v.values || {}, caiDat: v.caiDat || {},
    secrets: readJson(F.secrets, {}), khe: readJson(F.khe, {}),
  };
}
// nhận danh sách đã ghép, chỉ ghi phần của kho riêng. chonChung: key trùng tên mà người dùng chọn bản ở kho chung
function saveKeys(keys, chonChung) {
  const rieng = KC.tachRieng(keys, KC.doc().map(cleanKey), (readJson(F.keys, { keys: [] }).keys || []).map(cleanKey), chonChung);
  writeJson(F.keys, { version: 1, keys: rieng.sort((a, b) => (a.nhom + a.key).localeCompare(b.nhom + b.key, 'vi')) });
}
// key vừa được một bước PASS tìm thấy (daChay: key lúc bắt đầu chạy) thì tính là đã xác nhận
function xacNhanQuaBuoc(ten, daChay) {
  const d = load(), luc = new Date().toISOString();
  const moi = d.keys.filter(k => ten.has(k.key) && k.kho !== 'chung' && !k.xacNhan && daChay.some(x => x.key === k.key && KC.cungCho(x, k)));
  moi.forEach(k => { k.xacNhan = luc; }); if (moi.length) saveKeys(d.keys);
}
const saveCases = cases => writeJson(F.cases, { version: 1, cases });
const saveVars = (values, caiDat) => writeJson(F.vars, { version: 1, values, caiDat });
const saveKhe = khe => writeJson(F.khe, khe);   // phần tử màn bán hàng nào dùng key nào (core/ui-from-api.js)
const saveSecrets = s => { if (Object.keys(s).length) writeJson(F.secrets, s); else if (fs.existsSync(F.secrets)) fs.unlinkSync(F.secrets); };

// key đang được dùng ở những kịch bản / bước nào (để biết sửa key ảnh hưởng tới đâu)
function usage(cases, keys) {
  const u = {};
  cases.forEach(c => c.buoc.forEach((s, i) => { if (s.key) (u[s.key] = u[s.key] || []).push({ id: c.id, buoc: i + 1 }); }));
  (keys || []).forEach(k => { if (k.trong) (u[k.trong] = u[k.trong] || []).push({ key: k.key }); });
  return u;
}
// đổi tên key: cập nhật luôn mọi bước và key con dùng nó
function renameKey(data, from, to) {
  let n = 0;
  data.cases.forEach(c => c.buoc.forEach(s => { if (s.key === from) { s.key = to; n++; } }));
  data.keys.forEach(k => { if (k.trong === from) { k.trong = to; n++; } });
  return n;
}

// key khác đang trỏ tới cùng phần tử: chung ít nhất 1 cách tìm và cùng key cha (skip: chính key đang sửa)
const locId = l => JSON.stringify([l.by, l.value, l.name || '', l.nth || 1]);
function sameElement(k, keys, skip) {
  const ids = new Set(k.tim.map(locId));
  return keys.filter(x => x.key !== skip && (x.trong || '') === (k.trong || '') && x.tim.some(l => ids.has(locId(l))));
}
// key tên giống (tên key hoặc mô tả) ở mọi màn hình: chỉ để cảnh báo, chưa chắc là cùng phần tử
function sameName(g, keys) {
  const t = slug(g.moTa); return !t || t.length < 3 ? [] : keys.filter(x => slug(x.moTa) === t || slug(x.key.split('.').pop()) === t);
}
// phần tử lặp lại theo dữ liệu: 1 key dùng chung, tên cần chọn điền ở ô Giá trị của bước Bấm
const THEO_TEN = { sp: ['san_pham_theo_ten', 'tenSP', 'Chọn sản phẩm theo tên'], chon: ['lua_chon_theo_ten', 'tenChon', 'Chọn mục trong danh sách theo tên'], nhom: ['nhom_theo_ten', 'tenNhom', 'Chọn nhóm theo tên'], muc: ['muc_theo_ten', 'tenMuc', 'Chọn mục theo tên'], dong: ['dong_theo_ten', 'tenDong', 'Chọn dòng trong bảng theo tên'] };
/*
 * Gộp các key chọn mục cố định (mỗi mục 1 key) thành 1 key chọn theo tên.
 * g: { keys: [tên key cũ], ten: { key cũ: tên mục }, loai, css }. Kịch bản đang dùng key cũ được chuyển sang key mới kèm đúng tên mục.
 */
function gopKey(d, g) {
  const cu = d.keys.filter(k => g.keys.includes(k.key)).sort((a, b) => (a.capNhat < b.capNhat ? -1 : 1)); if (!cu.length || !THEO_TEN[g.loai]) throw new Error('Các key này không còn trong kho, tải lại trang.');
  const ten = k => str(g.ten[k]), goc = cu.find(k => !slug(ten(k.key)).startsWith(slug(k.key.split('.').pop()).replace(/^(nut|link|chon)_/, '').slice(0, 12))), bo = new Set(cu.map(k => k.key));   // giữ tên key cũ nếu tên đó không phải tên của một mục
  let key = goc ? goc.key : cu[0].key.split('.').slice(0, -1).concat(THEO_TEN[g.loai][0]).join('.'), n = 2; const base = key; while (d.keys.some(k => k.key === key && !bo.has(k.key))) key = base + '_' + n++;
  const bien = !goc || g.loai === 'sp' ? THEO_TEN[g.loai][1] : 'ten_' + slug(key.split('.').pop()).replace(/^(chon|ten)_|_theo_ten$/g, ''), moi = cleanKey({ key, nhom: cu[0].nhom, trong: cu[0].trong, moTa: goc && goc.moTa ? goc.moTa : THEO_TEN[g.loai][2], tim: timTheoTen(g.loai, g.css, bien) });
  d.keys = d.keys.filter(k => !bo.has(k.key)).concat(moi); d.keys.forEach(k => { if (bo.has(k.trong)) k.trong = key; });
  d.cases.forEach(c => { c.buoc = c.buoc.flatMap(s => {
    if (!bo.has(s.key)) return [s]; const v = ten(s.key); s = Object.assign({}, s, { key });
    return s.hd === 'bam' ? [Object.assign(s, { gt: v })] : [cleanStep({ hd: 'dat_bien', gt: `${bien}=${v}`, tat: s.tat }), s];
  }); });
  if (!(bien in d.vars)) d.vars[bien] = ten((goc || cu[0]).key);   // mục mặc định khi bước Bấm để trống tên
  return key;
}
// rà soát kho: key chọn mục cố định nên gộp, key trỏ cùng chỗ, key không có tên mà không ai dùng
function raSoat(d) {
  const u = usage(d.cases, d.keys), out = [], nhom = {}, da = new Set();
  d.keys.forEach(k => { const l = k.tim[0]; if (l && !KC.laChung(k) && l.by === 'role' && l.value === 'option' && l.name && !bienCua(k)) (nhom[k.nhom + '|' + (k.trong || '')] = nhom[k.nhom + '|' + (k.trong || '')] || []).push(k); });
  Object.values(nhom).forEach(ks => { ks.forEach(k => da.add(k.key)); out.push({ id: 'gop:' + ks[0].key, viec: 'gop', keys: ks.map(k => k.key), loai: 'chon', css: '[role=option]', ten: Object.fromEntries(ks.map(k => [k.key, k.tim[0].name])), lyDo: ks.length > 1 ? 'Cùng là lựa chọn trong danh sách, gộp thành 1 key chọn theo tên' : 'Chỉ chọn được 1 mục, đổi thành key chọn theo tên' }); });
  d.keys.forEach(k => {
    if (da.has(k.key)) return;
    if (!u[k.key] && !KC.laChung(k) && /^(svg|path|div|span|input|img|i|li|ul|a|p|button|label)$/i.test(k.moTa)) { da.add(k.key); return out.push({ id: 'xoa:' + k.key, viec: 'xoa', keys: [k.key], lyDo: 'Phần tử không có tên, chưa kịch bản nào dùng' }); }
    const same = sameElement(k, d.keys, k.key).filter(x => !da.has(x.key)); if (!same.length) return;
    const xep = [k, ...same].sort((a, b) => KC.laChung(b) - KC.laChung(a) || (a.capNhat < b.capNhat ? -1 : 1)); xep.forEach(x => da.add(x.key));
    const all = xep.filter((x, i) => !i || !KC.laChung(x)); if (all.length < 2) return;   // key chung không bao giờ bị bỏ khi dọn
    out.push({ id: 'trung:' + all[0].key, viec: 'trung', keys: all.map(x => x.key), lyDo: `Cùng một phần tử, giữ "${all[0].key}" và chuyển kịch bản sang key này` });
  });
  return out;
}
// làm các mục người dùng chọn trong bảng rà soát
function donKho(d, ids) {
  const viec = raSoat(d).filter(x => ids.includes(x.id));
  viec.forEach(x => {
    if (x.viec === 'gop') return gopKey(d, x); const bo = x.viec === 'xoa' ? x.keys : x.keys.slice(1);
    if (x.viec === 'trung') bo.forEach(k => renameKey(d, k, x.keys[0])); d.keys = d.keys.filter(k => !bo.includes(k.key));
  });
  return viec.length;
}
const sameNameMsg = list => 'Kho đã có key tên giống: ' + list.slice(0, 3).map(x => `"${x.key}" (màn hình ${x.nhom})`).join(', ') + '. Nếu là cùng một chỗ thì dùng lại key đó, không cần lưu thêm.';
function timTheoTen(loai, css, bien) {
  const v = `{{${bien || THEO_TEN[loai][1]}}}`;
  return (css ? [{ by: 'css', value: `${css}:has(:text-is("${v}"))` }, { by: 'css', value: `${css}:has-text("${v}")` }] : []).concat([{ by: 'text', value: v, exact: true }, { by: 'text', value: v }]);
}
const bienCua = k => { for (const l of (k && k.tim) || []) { const m = (l.value + ' ' + (l.name || '')).match(/\{\{\s*([\w.\-]+)\s*\}\}/); if (m) return m[1]; } return ''; };   // biến trong cách tìm của key
const sameElementMsg = list => 'Phần tử này đã có key '
  + list.slice(0, 3).map(x => `"${x.key}" (màn hình ${x.nhom}${KC.laChung(x) ? ', kho chung' : ''})`).join(', ') + '. Nên dùng lại key đó, chỉ lưu thêm khi thật sự cần key riêng.';

// đặt tên key gợi ý từ phần tử vừa bấm trên web: màn_hình.loại_tên, không trùng key đang có
const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
const PREFIX = { button: 'nut_', link: 'link_', textbox: 'o_', searchbox: 'o_', combobox: 'chon_', checkbox: 'tick_', radio: 'chon_' };
function suggestKey(d, keys) {
  if (!d.tim.length) throw new Error('chưa tìm được cách nhận ra phần tử này, thử bấm phần tử khác gần đó.');
  const strip = ({ n, moTa, ...l }) => l, uniq = d.tim.filter(t => t.n === 1);
  const tim = (uniq.length ? uniq.slice(0, 2) : [Object.assign({}, d.tim[0], { nth: 1 })]).map(strip);
  const ten = str(d.ten).replace(/\s*-?\d{1,3}(?:[.,]\d{3})+\s*(?:đ|₫|vnđ|vnd)?(?=\s|$)/gi, '').trim() || str(d.ten);   // giá tiền hay đổi, không đưa vào tên key
  const nhom = str(d.title || 'Chung').split(/ [-–|] /)[0].slice(0, 40).trim() || 'Chung';
  const base = (slug(nhom) || 'chung') + '.' + (PREFIX[d.role] || (d.type === 'password' ? 'o_' : '')) + (slug(ten) || slug(d.tag) || 'phan_tu');
  let key = base, n = 2; while (keys.some(x => x.key === key)) key = base + '_' + n++;
  const same = sameElement({ tim: uniq.length ? uniq : tim }, keys), ten2 = same.length ? [] : sameName({ moTa: ten }, keys);
  return { key, nhom, chacChan: same.length > 0, daCo: same.length ? sameElementMsg(same) : ten2.length ? sameNameMsg(ten2) : '', moTa: ten.slice(0, 80), tim, cach: (uniq[0] || d.tim[0]).moTa, trung: uniq.length ? 1 : d.tim[0].n };
}

// gộp bộ test nhập từ file: trùng tên thì ghi đè (replace=true) hoặc giữ bản đang có
function merge(data, pack, replace) {
  const res = { keysAdd: 0, keysUpd: 0, casesAdd: 0, casesUpd: 0, varsAdd: 0, errors: [] };
  (pack.keys || []).map(k => cleanKey(KC.boNhan(k))).forEach(k => {   // dấu xác nhận của máy khác không tính
    const i = data.keys.findIndex(x => x.key === k.key);
    if (i < 0) { data.keys.push(k); res.keysAdd++; } else if (replace) { data.keys[i] = KC.giuNhan(data.keys[i], k); res.keysUpd++; }
  });
  (pack.cases || []).map(cleanCase).forEach(c => {
    const i = data.cases.findIndex(x => x.id === c.id);
    if (i < 0) { data.cases.push(c); res.casesAdd++; } else if (replace) { data.cases[i] = c; res.casesUpd++; }
  });
  Object.entries(pack.bien || pack.vars || {}).forEach(([k, v]) => { if (isSecretName(k)) return; if (!(k in data.vars)) { data.vars[k] = str(v); res.varsAdd++; } });
  data.keys.forEach(k => { const e = keyError(k, data.keys); if (e) res.errors.push(e); });
  return res;
}
// xuất bộ test để chia sẻ: không bao giờ kèm mật khẩu
function exportPack(data, ids) {
  const cases = ids && ids.length ? data.cases.filter(c => ids.includes(c.id)) : data.cases;
  // kèm kịch bản con được gọi + mọi key được dùng (kể cả key cha)
  const want = new Set(cases.map(c => c.id)), queue = cases.slice();
  while (queue.length) { const c = queue.pop(); c.buoc.forEach(s => { if (s.hd === 'goi_kich_ban' && !want.has(s.gt.trim())) { const sub = data.cases.find(x => x.id === s.gt.trim()); if (sub) { want.add(sub.id); queue.push(sub); } } }); }
  const outCases = data.cases.filter(c => want.has(c.id));
  const keyNames = new Set(); outCases.forEach(c => c.buoc.forEach(s => { if (s.key) keyNames.add(s.key); }));
  let added = true; while (added) { added = false; data.keys.forEach(k => { if (keyNames.has(k.key) && k.trong && !keyNames.has(k.trong)) { keyNames.add(k.trong); added = true; } }); }
  const bien = Object.fromEntries(Object.entries(data.vars).filter(([k]) => !isSecretName(k)));
  return { loai: 'easypos-uitest', version: 1, xuatLuc: new Date().toISOString(), bien, 
    keys: (ids && ids.length ? data.keys.filter(k => keyNames.has(k.key)) : data.keys).map(KC.boNhan), cases: outCases };
}

module.exports = { DIR, F, BY, BY_IDS, ROLES, ACTIONS, ACTION, load, saveKeys, xacNhanQuaBuoc, saveCases, saveVars, saveSecrets, saveKhe, cleanKey, cleanCase, cleanStep, cleanLocator, keyError, caseErrors, usage, renameKey, sameElement, sameElementMsg, sameName, sameNameMsg, gopKey, raSoat, donKho, THEO_TEN, timTheoTen, bienCua, suggestKey, merge, exportPack, isSecretName, KEY_RE };
