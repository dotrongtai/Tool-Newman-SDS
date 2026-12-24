/*
 * Test UI Web – sinh kịch bản UI từ kết quả test API đã PASS.
 *   1. docNguon: lấy case từ lượt chạy trong bộ nhớ hoặc từ báo cáo .html đã lưu trong ketqua
 *   2. phanTich: đọc request bán hàng (sản phẩm, số lượng, đơn vị, khách, tiền...) của các case PASS
 *   3. sinh: ghép thành luồng người dùng làm được trên web (bán liên tục, đủ tồn, vượt tồn, bán kết hợp, lưu tạm...)
 * Không phụ thuộc collection nào: nhận ra đơn hàng nhờ hình dạng dữ liệu (danh sách dòng có tên + số lượng).
 * Case chỉ khác nhau ở phần kỹ thuật của request (token, id sai, thiếu trường...) không làm được trên UI nên bỏ qua, có ghi lý do.
 * Mỗi "khe" (KHE) là một phần tử màn bán hàng mà luồng cần; khe khớp với key có sẵn trong Kho Key theo tên / mô tả.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { OUT } = require('../data/paths');
const S = require('../data/ui-store');

/* ---------------- 1. nguồn: lượt chạy API ---------------- */
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const pick = (s, re) => { const m = s.match(re); return m ? unesc(m[1]) : ''; };
// đọc ngược báo cáo HTML do report/api-html.js tạo ra (test tự động kiểm tra 2 bên luôn khớp nhau)
function readHtml(file) {
  const html = fs.readFileSync(file, 'utf8'), out = [];
  html.split('<details class="case st-').slice(1).forEach(b => {
    const code = pick(b, /<b>([\s\S]*?)<\/b>/), status = b.slice(0, b.indexOf('"'));
    const steps = b.split('<div class="step">').slice(1).map(x => ({
      method: pick(x, /<code>([^<]*)<\/code>/), name: pick(x, /<\/code> ([\s\S]*?) <span class="muted">→ HTTP/), http: Number(pick(x, /→ HTTP (\d+)/)) || 0,
      req: pick(x, /<summary>Request body<\/summary><pre>([\s\S]*?)<\/pre>/), res: pick(x, /<summary>Response body<\/summary><pre>([\s\S]*?)<\/pre>/),
      curl: pick(x, /<summary>cURL<\/summary>[\s\S]*?<pre>([\s\S]*?)<\/pre>/), url: pick(x, /<div class="muted url">([\s\S]*?)<\/div>/) }));
    if (steps.length) out.push({ code, status, name: steps[0].name, steps });
  });
  return { luc: pick(html, /Chạy lúc ([\s\S]*?) →/), cases: out };
}
const fromRep = rep => ({ luc: rep.run.start, cases: rep.cases.map(c => ({ code: c.code, status: c.status, name: c.name, steps: c.steps.map(s => ({ method: s.method || '', name: s.name, http: s.httpStatus || 0, req: s.requestBody || '', res: s.responseBody || '', curl: s.curl || '', url: s.url || '' })) })) });
function danhSachNguon(runs) {
  const mem = runs.filter(r => !r.saved && r.rep.run.totals.pass && r.label !== 'SETUP').map(r => ({ id: 'mem:' + r.id, ten: r.label + ' (vừa chạy)', at: Number(r.id) || Date.now() }));
  const files = fs.existsSync(OUT) ? fs.readdirSync(OUT).filter(f => /\.html$/i.test(f) && !/^latest|_UI_/i.test(f)).map(f => ({ id: 'file:' + f, ten: f.replace(/\.html$/i, ''), at: fs.statSync(path.join(OUT, f)).mtimeMs })) : [];
  return mem.concat(files).sort((a, b) => b.at - a.at).slice(0, 15);
}
function docNguon(id, runs) {
  if (id.startsWith('mem:')) { const r = runs.find(x => 'mem:' + x.id === id); if (!r) throw new Error('Kết quả không còn trong bộ nhớ, chọn báo cáo đã lưu.'); return fromRep(r.rep); }
  const f = path.join(OUT, path.basename(id.replace(/^file:/, ''))); if (!/\.html$/i.test(f) || !fs.existsSync(f)) throw new Error('Không thấy báo cáo này trong thư mục ketqua.');
  return readHtml(f);
}

/* ---------------- 2. đọc đơn hàng trong request ---------------- */
// body dài bị báo cáo cắt bớt: bỏ phần dở dang ở cuối rồi đóng ngoặc lại
function parseJson(s) {
  if (!s) return null; try { return JSON.parse(s); } catch (e) { /* thử vá bên dưới */ }
  const t = s.replace(/\.\.\. \(cắt bớt[\s\S]*$/, ''), stack = []; let str = false, cut = -1, close = '';
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]; if (str) { if (ch === '\\') i++; else if (ch === '"') str = false; continue; }
    if (ch === '"') str = true; else if (ch === '{' || ch === '[') stack.push(ch === '{' ? '}' : ']'); else if (ch === '}' || ch === ']') { stack.pop(); cut = i + 1; close = stack.slice().reverse().join(''); }
    else if (ch === ',') { cut = i; close = stack.slice().reverse().join(''); }
  }
  try { const o = JSON.parse(t.slice(0, cut) + close); if (o && typeof o === 'object') Object.defineProperty(o, 'biCat', { value: true }); return o; } catch (e) { return null; }
}
const first = (o, names) => { for (const n of names) if (o && o[n] !== undefined && o[n] !== null && o[n] !== '') return o[n]; };
const QTY = ['displayQuantity', 'quantity', 'qty', 'soLuong', 'so_luong', 'sl'], NAME = ['productName', 'product_name', 'itemName', 'tenSanPham', 'tenHang', 'name', 'ten'];
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
function lines(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  for (const v of Object.values(body)) if (Array.isArray(v) && v.length && v.every(x => x && typeof x === 'object') && first(v[0], QTY) !== undefined && first(v[0], NAME)) return v;
  return Object.entries(body).some(([k, v]) => /^(products|items|lines|details|chiTiet|sanPham)$/i.test(k) && Array.isArray(v) && !v.length) ? [] : null;
}
const msgOf = res => { if (!res) return ''; const m = res.message; return String((Array.isArray(m) ? (m[0] || {}).message : m) || res.reason || ''); };
const isExtra = l => num(l.feature) > 2 || /^(chiết khấu|phụ thu|chiet khau|phu thu)/i.test(String(first(l, NAME) || ''));

function readSale(c) {
  const gui = c.steps.map(s => /^(POST|PUT)$/.test(s.method) ? { s, body: parseJson(s.req) } : null).find(x => x && lines(x.body));
  // case tạo đơn rồi mở chi tiết đơn: báo cáo chỉ còn request mở chi tiết, nên đọc đơn từ response
  const xem = !gui && !/by-id|chi tiết|^CT\d/i.test(c.name) && c.steps.filter(s => s.method === 'GET' && s.http === 200).map(s => { const r = parseJson(s.res); return { s, body: r && r.data }; }).find(x => lines(x.body));
  const o = gui || xem; if (!o) return null;
  {
    const { s, body } = o, ls = lines(body), res = gui ? parseJson(s.res) : null, pay = body.payment || {}, ok = s.http >= 200 && s.http < 300 && !(res && res.status === false);
    return {
      code: c.code, name: c.name, ok, msg: msgOf(res), sua: /updat|sua/i.test(s.url), tam: body.status === 0 || body.status === '0' || /lưu tạm|đơn nháp/i.test(c.name) && body.status === undefined, cat: !!body.biCat,
      hang: ls.filter(l => !isExtra(l)).map(l => ({ ten: String(first(l, NAME)), sl: num(first(l, QTY)), gia: num(first(l, ['unitPrice', 'price', 'donGia', 'giaBan'])), donVi: String(first(l, ['unit', 'unitName', 'donVi']) || ''), quyDoi: num(l.convertRate) || 1,
        tien: num(first(l, ['totalAmount', 'amount', 'thanhTien'])), giam: num(first(l, ['discountAmount', 'giamGia'])), tang: num(l.feature) === 2, lo: num(l.hasBatch) > 0 || !!l.batchId, topping: (l.toppings || []).map(t => ({ ten: String(first(t, NAME) || ''), sl: num(first(t, QTY)) || 1 })) })),
      tong: num(first(body, ['totalAmount', 'total', 'tongTien'])), chietKhau: num(first(body, ['discountAmount', 'giamGia'])), phuThu: (body.surcharges || []).length > 0 || num(body.totalSurcharge) > 0 || ls.some(l => /^phụ thu/i.test(String(first(l, NAME) || ''))),
      khach: String(first(body, ['buyerName', 'customerName', 'tenKhach']) || ''), tra: num(first(pay, ['amount', 'soTien'])), thoi: num(pay.refund), no: num(pay.debt), nhieuTT: (body.paymentLines || []).length > 1, voucher: (body.vouchers || []).length > 0 || num(body.voucherAmount) > 0,
    };
  }
}
// mọi object trong response (để tìm tồn kho của sản phẩm)
function walk(o, fn, d = 0) { if (!o || typeof o !== 'object' || d > 6) return; if (!Array.isArray(o)) fn(o); Object.values(o).forEach(v => walk(v, fn, d + 1)); }

const KY_THUAT = /uniqueKey|idempotency|\bfkey\b|token|authorization|header|\bnull\b|không gửi|thiếu (?!tồn)|không tồn tại|\bsai\b|by-id|convertRate|status ?=|amount|payment|billDate|customerId|warehouse|priceList|\bBE\b|\bFE\b|mergeBillIds|\bVAT\b.*khác|âm \(|products ?=|feature ?=|cố định/i;
const HET_TON = /tồn kho|vượt.{0,20}tồn|hết hàng|out of stock|over.?stock/i;
const lamGon = s => s.replace(/^\S+\s+/, '').replace(/\s*\(từ [^)]*\)/g, '').replace(/\s*→.*$/, '').trim();

function phanTich(src) {
  const pass = src.cases.filter(c => c.status === 'pass'), don = [], boQua = [], sp = new Map(), urls = [];
  let login = null, bill = null;
  pass.forEach(c => {
    c.steps.forEach(s => { if (s.http < 300) urls.push(s.url); });
    if (!login) { const s = c.steps.find(x => x.http === 200 && /"[^"]*(pass|mat_?khau)[^"]*"\s*:/i.test(x.req)), b = s && parseJson(s.req); if (b) login = { taiKhoan: String(first(b, ['username', 'userName', 'taiKhoan', 'email', 'phone', 'login']) || '') }; }
    const d = readSale(c); if (!d) return; don.push(d); if (!bill) bill = c.steps.find(s => s.req);
    if ((d.ok || HET_TON.test(d.msg)) && !KY_THUAT.test(c.name)) d.hang.forEach(h => {
      if (!sp.has(h.ten)) sp.set(h.ten, { ten: h.ten, i: sp.size + 1, gia: 0, goc: '', donGiaCoThue: 0, donVi: [], topping: false, lo: false, ton: 0 });
      const p = sp.get(h.ten);
      if (h.sl > 0 && !h.giam && !h.tang && !p.donVi.some(u => u.ten === h.donVi)) p.donVi.push({ ten: h.donVi, quyDoi: h.quyDoi, donGia: h.tien / h.sl });
      p.topping = p.topping || h.topping.length > 0; p.lo = p.lo || h.lo;
    });
  });
  // đơn vị gốc = đơn vị rẻ nhất; đơn vị khác không ghi tỉ lệ quy đổi thì suy ra từ giá
  sp.forEach(p => {
    const goc = p.donVi.filter(u => u.donGia > 0).sort((a, b) => a.donGia - b.donGia)[0]; if (!goc) return;
    Object.assign(p, { goc: goc.ten, gia: goc.donGia, donGiaCoThue: goc.donGia }); p.donVi.forEach(u => { if (u !== goc && u.quyDoi === 1) u.quyDoi = u.donGia / goc.donGia; });
  });
  // tồn kho: ưu tiên số trong thông báo vượt tồn (đúng lúc chạy), sau đó là số trong chi tiết sản phẩm
  src.cases.forEach(c => c.steps.forEach(s => {
    const m = s.res.match(/Sản phẩm (.+?) \(tồn: ?([\d.,]+)\)/); if (m && sp.has(m[1])) sp.get(m[1]).ton = num(m[2].replace(/[.,]/g, ''));
    if (/"(inventoryCount|onHand|tonKho)"/.test(s.res)) walk(parseJson(s.res), o => { const p = sp.get(String(first(o, NAME) || '')), n = num(first(o, ['inventoryCount', 'onHand', 'tonKho'])); if (p && !p.ton && n > 0) p.ton = n; });
  }));
  const dem = {}; don.forEach(d => { if (d.khach) dem[d.khach] = (dem[d.khach] || 0) + 1; }); const khachLe = Object.keys(dem).sort((a, b) => dem[b] - dem[a])[0] || '';
  const doneUrl = re => pass.find(c => c.steps.some(s => s.http === 200 && /^(POST|PUT)$/.test(s.method) && re.test(s.url)));
  const ref = (bill && bill.curl.match(/referer: ?([^'"\s]+)/i) || [])[1]; let baseUrl = '';
  try { const u = new URL(ref || (bill && bill.url)); baseUrl = u.origin + (ref ? '/' + (u.pathname.split('/')[1] || '') : ''); } catch (e) { /* không có đơn hàng nào */ }
  return { tong: src.cases.length, pass: pass.length, luc: src.luc, don, sp: [...sp.values()], boQua, khachLe, login, baseUrl, hoanThanh: doneUrl(/done|hoan-?thanh|complete/i), huy: doneUrl(/cancel|huy/i), tatCa: pass };
}

/* ---------------- khe: phần tử màn hình mà luồng cần ---------------- */
// re: so với "tên key + mô tả" (không dấu, nối bằng _); tuyChon: màn nào không có thì bỏ bước đó; tuDong: tool tự tạo key theo biến
const KHE = [
  { id: 'dn_tai_khoan', key: 'dang_nhap.o_tai_khoan', ten: 'Ô tài khoản', man: 'Đăng nhập', re: /ten_dang_nhap|tai_khoan|username/ },
  { id: 'dn_mat_khau', key: 'dang_nhap.o_mat_khau', ten: 'Ô mật khẩu', man: 'Đăng nhập', re: /mat_khau|password/ },
  { id: 'dn_nut', key: 'dang_nhap.nut_dang_nhap', ten: 'Nút Đăng nhập', man: 'Đăng nhập', re: /(nut|btn|button)_dang_nhap|login_button|^dang_nhap/ },
  { id: 'dn_o_chi_nhanh', key: 'dang_nhap.o_chi_nhanh', ten: 'Ô mở danh sách công ty / chi nhánh', man: 'Đăng nhập', re: /(list|danh_sach|drop|^o).*(chi_nhanh|cong_ty)/, tuyChon: true },
  { id: 'dn_chi_nhanh', key: 'dang_nhap.chi_nhanh', ten: 'Công ty / chi nhánh cần chọn', man: 'Đăng nhập', re: /(chon|option).*(chi_nhanh|cong_ty)/, tuyChon: true },
  { id: 'dong_thong_bao', key: 'dang_nhap.nut_dong_thong_bao', ten: 'Nút đóng thông báo sau đăng nhập', man: 'Đăng nhập', re: /dong_(thong_bao|popup)|close/, tuyChon: true },
  { id: 'menu_ban_hang', key: 'trang_chu.menu_ban_hang', ten: 'Menu / nút vào màn Bán hàng', man: 'Trang chủ', re: /^((trang_chu|menu|link|nut)_)*ban_hang(_ban_hang)?$/, tuyChon: true },
  { id: 'o_tim', key: 'ban_hang.o_tim_san_pham', ten: 'Ô tìm sản phẩm', man: 'Bán hàng', re: /tim_(kiem_)?(mon|san_pham|hang_hoa|sp)(_|$)/ },
  { id: 'khung_kq', key: 'ban_hang.khung_ket_qua_tim', ten: 'Khung chứa danh sách sản phẩm tìm được', man: 'Bán hàng', re: /khung_(ket_qua|san_pham)|ket_qua_tim|danh_sach_san_pham/, tuyChon: true, meo: 'Nên có: tên sản phẩm hiện ở cả giỏ hàng lẫn danh sách tìm, có key này thì tool chỉ bấm trong danh sách' },
  { id: 'san_pham', key: 'ban_hang.san_pham_theo_ten', ten: 'Sản phẩm trong kết quả tìm', man: 'Bán hàng', tuDong: 'tenSP' },
  { id: 'nut_topping', key: 'ban_hang.nut_xac_nhan_topping', ten: 'Nút xác nhận bảng chọn topping', man: 'Bán hàng', re: /xac_nhan_topping|topping.*(xac_nhan|xong|dong_y)/ },
  { id: 'topping', key: 'ban_hang.topping_theo_ten', ten: 'Topping theo tên', man: 'Bán hàng', tuDong: 'tenTopping' },
  { id: 'o_don_vi', key: 'ban_hang.o_don_vi', ten: 'Ô chọn đơn vị tính của dòng vừa thêm', man: 'Bán hàng', re: /don_vi|dvt/ },
  { id: 'don_vi', key: 'ban_hang.don_vi_theo_ten', ten: 'Đơn vị tính theo tên', man: 'Bán hàng', tuDong: 'donVi' },
  { id: 'o_so_luong', key: 'ban_hang.o_so_luong', ten: 'Ô số lượng của dòng vừa thêm', man: 'Bán hàng', re: /so_luong(_|$)|(^|_)o_sl(_|$)/, meo: 'Nếu đơn nhiều dòng: sửa key, đặt "Thứ mấy" = 1 khi dòng mới nằm trên cùng, -1 khi nằm dưới cùng' },
  { id: 'ton_kho', key: 'ban_hang.ton_kho_hien_thi', ten: 'Số tồn hiện trên màn (nếu có)', man: 'Bán hàng', re: /ton_kho|so_ton/, tuyChon: true },
  { id: 'tong_tien', key: 'ban_hang.tong_tien', ten: 'Tổng tiền khách phải trả', man: 'Bán hàng', re: /tong_tien|tong_cong|khach_(phai|can)_tra/, meo: 'Đây là chữ, không phải nút: dùng Alt+X rồi bấm vào số tiền' },
  { id: 'o_giam_dong', key: 'ban_hang.o_giam_gia_dong', ten: 'Ô giảm giá của dòng hàng', man: 'Bán hàng', re: /giam_gia_(dong|mon|sp|san_pham)/ },
  { id: 'o_chiet_khau', key: 'ban_hang.o_chiet_khau_don', ten: 'Ô chiết khấu cả đơn', man: 'Bán hàng', re: /chiet_khau|giam_gia_don/ },
  { id: 'o_tim_khach', key: 'ban_hang.o_tim_khach', ten: 'Ô tìm khách hàng', man: 'Bán hàng', re: /tim_(kiem_)?khach|(^|_)o_khach_hang/ },
  { id: 'khach', key: 'ban_hang.khach_theo_ten', ten: 'Khách trong kết quả tìm', man: 'Bán hàng', tuDong: 'tenKhach' },
  { id: 'o_khach_dua', key: 'ban_hang.o_khach_dua', ten: 'Ô số tiền khách đưa', man: 'Bán hàng', re: /khach_(dua|tra|thanh_toan)|tien_khach/ },
  { id: 'nut_thanh_toan', key: 'ban_hang.nut_thanh_toan', ten: 'Nút Thanh toán', man: 'Bán hàng', re: /^(ban_hang_)?(nut_)?thanh_toan(_|$)|_nut_thanh_toan/ },
  { id: 'nut_xac_nhan', key: 'ban_hang.nut_xac_nhan_thanh_toan', ten: 'Nút xác nhận trong bảng thanh toán', man: 'Bán hàng', re: /(xac_nhan|hoan_thanh|hoan_tat).*(thanh_toan|don)|thanh_toan.*(xac_nhan|hoan_thanh)/, tuyChon: true },
  { id: 'nut_luu_tam', key: 'ban_hang.nut_luu_tam', ten: 'Nút Lưu tạm', man: 'Bán hàng', re: /luu_(tam|don)/ },
  { id: 'ds_don_tam', key: 'ban_hang.nut_danh_sach_don_tam', ten: 'Nút mở danh sách đơn tạm', man: 'Bán hàng', re: /(danh_sach|ds|mo|xem).*don_(tam|cho)|^(ban_hang_)?(nut_)?don_(tam|cho)$/ },
  { id: 'don_tam', key: 'ban_hang.don_tam_moi_nhat', ten: 'Đơn tạm mới nhất trong danh sách', man: 'Bán hàng', re: /don_(tam_)?(moi_nhat|dau)/ },
  { id: 'nut_huy', key: 'ban_hang.nut_huy_don', ten: 'Nút Huỷ đơn', man: 'Bán hàng', re: /huy_don|nut_huy/ },
  { id: 'nut_xn_huy', key: 'ban_hang.nut_xac_nhan_huy', ten: 'Nút đồng ý huỷ', man: 'Bán hàng', re: /xac_nhan_huy|dong_y_huy/, tuyChon: true },
];
const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
// chon: lựa chọn người dùng đã lưu { khe: key | '-' (màn không có) }
function ghepKhe(keys, chon = {}) {
  const used = new Set();
  return KHE.map(k => {
    const has = n => keys.some(x => x.key === n); let key = '';
    if (chon[k.id] === '-' || has(chon[k.id])) key = chon[k.id];
    else if (k.tuDong) key = has(k.key) ? k.key : (keys.find(x => S.bienCua(x) === k.tuDong) || k).key;   // key chọn theo tên lấy được khi quét màn hình
    else if (has(k.key)) key = k.key;
    else if (chon[k.id] === '?') key = '';   // người dùng nói key tự ghép không đúng, chưa có key
    else { const m = keys.find(x => !used.has(x.key) && !x.key.startsWith('demo.') && (k.re.test(slug(x.key)) || k.re.test(slug(x.moTa)) || k.re.test(slug(x.key.split('.').pop())))); key = m ? m.key : k.tuyChon ? '-' : ''; }
    if (key && key !== '-') used.add(key); return Object.assign({}, k, { chon: key });
  });
}

/* ---------------- 3. sinh luồng ---------------- */
const tien = n => Math.round(n);
function sinh(pt, khe) {
  const K = Object.fromEntries(khe.map(k => [k.id, k])), out = [], boQua = [];
  const V = { };   // biến dữ liệu, làm mới mỗi lần sinh vì API tạo sản phẩm mới mỗi lượt chạy
  pt.sp.forEach(p => { V['api_sp' + p.i] = p.ten; if (p.ton) V['api_sp' + p.i + '_ton'] = p.ton; });
  const doiDV = h => { const p = spOf(h.ten); return p && h.donVi && p.goc && h.donVi !== p.goc ? h.donVi : ''; };   // dòng bán theo đơn vị khác đơn vị gốc
  const spOf = ten => pt.sp.find(p => p.ten === ten), bien = p => `{{api_sp${p.i}}}`;
  // 1 bước; khe "không dùng" thì bỏ bước, khe chưa có key thì để tên key mặc định và đánh dấu thiếu
  const b = (hd, k, gt = '', ghiChu = '') => { if (!k) return [{ hd, key: '', gt: String(gt), ghiChu }]; const o = K[k]; return o.chon === '-' ? [] : [{ hd, key: o.chon || o.key, gt: String(gt), ghiChu }]; };
  const mo = () => b('goi_kich_ban', 'o_tim', 'API_MO_BAN_HANG', 'Đăng nhập và mở màn bán hàng');
  const nhapSL = sl => [...b('nhap', 'o_so_luong', sl), ...b('nhan_phim', 'o_so_luong', 'Tab')];
  const them = (p, sl, o = {}) => [
    ...b('dat_bien', '', 'tenSP=' + bien(p)), ...b('nhap', 'o_tim', '{{tenSP}}'), ...b('bam', 'san_pham'),
    ...(o.topping || []).flatMap(t => [...b('dat_bien', '', 'tenTopping=' + t.ten), ...Array(Math.min(5, t.sl)).fill(0).flatMap(() => b('bam', 'topping'))]), ...((o.topping || []).length ? b('bam', 'nut_topping') : []),
    ...(o.donVi ? [...b('dat_bien', '', 'donVi=' + o.donVi), ...b('bam', 'o_don_vi'), ...b('bam', 'don_vi')] : []),
    ...(String(sl) === '1' ? [] : nhapSL(sl)), ...(o.giam ? b('nhap', 'o_giam_dong', tien(o.giam)) : []) ];
  const bamTT = () => [...b('bam', 'nut_thanh_toan'), ...b('bam_neu_co', 'nut_xac_nhan')];
  const xong = (tong, tb = '{{tbBanThanhCong}}') => [...(tong ? b('kt_so_tien', 'tong_tien', tien(tong)) : []), ...bamTT(), ...b('kt_trang_co_chu', '', tb)];
  const hetTB = () => b('cho_het_chu', '', '{{tbBanThanhCong}}', 'Đợi thông báo của đơn trước tắt để không nhận nhầm');
  const chan = (hetTon, nut) => [...(nut || [...b('bam_neu_co', 'nut_thanh_toan'), ...b('bam_neu_co', 'nut_xac_nhan')]), ...(hetTon ? b('kt_trang_co_chu', '', '{{tbVuotTon}}') : []), ...b('kt_trang_khong_chu', '', '{{tbBanThanhCong}}')];
  const add = (id, ten, ma, mongMuon, buoc, loai, luuY = '') => {
    const can = [...new Set(buoc.map(s => khe.find(k => s.key && s.key === (k.chon || k.key))).filter(Boolean).filter(k => !k.chon).map(k => k.id))];
    out.push({ id: 'API_' + id, ten, nguon: [...new Set(ma.filter(Boolean))], loai, mongMuon, luuY, buoc: [...mo(), ...buoc], thieu: can });
  };

  const ban = pt.don.filter(d => d.ok && !d.sua);
  const sachSe = d => d.hang.every(h => !h.topping.length && !h.lo && !h.tang && h.sl > 0) && !d.cat;
  const don1 = pt.sp.filter(p => p.gia > 0 && !p.topping && !p.lo), nguonSP = p => (ban.find(d => d.hang.some(h => h.ten === p.ten)) || {}).code;

  /* luồng ghép từ nhiều case */
  if (don1.length) {
    const ds = (don1.length >= 3 ? don1 : [...don1, ...don1, ...don1]).slice(0, 3), lap = pt.tatCa.filter(c => /liên tiếp|liên tục/i.test(c.name)).map(c => c.code);
    add('BAN_LIEN_TUC', `Bán liên tục 3 đơn${don1.length > 1 ? ', mỗi đơn một sản phẩm' : ''}`, [...ds.map(nguonSP), ...lap], 'Cả 3 đơn đều tạo thành công, tổng tiền đơn sau không bị cộng dồn từ đơn trước', ds.flatMap((p, i) => [...(i ? hetTB() : []), ...them(p, i + 1), ...xong(p.donGiaCoThue * (i + 1))]), 'Ghép luồng');
    if (lap.length) add('BAN_LAP_5_DON', 'Bán 5 đơn liên tiếp cùng một sản phẩm', [...lap, nguonSP(don1[0])], '5 đơn đều tạo thành công', Array(5).fill(0).flatMap((x, i) => [...(i ? hetTB() : []), ...them(don1[0], 1), ...xong(don1[0].donGiaCoThue)]), 'Ghép luồng');
    if (don1.length > 1) {
      const quy = don1.map(p => ({ p, u: p.donVi.find(u => u.quyDoi > 1 && u.donGia > 0) })).find(x => x.u), dong = don1.slice(0, 4).map((p, i) => ({ p, sl: i + 1 }));
      const nut = dong.flatMap(x => them(x.p, x.sl)).concat(quy ? them(quy.p, 1, { donVi: quy.u.ten }) : []);
      add('BAN_KET_HOP', `Bán kết hợp ${dong.length} sản phẩm${quy ? ' và đơn vị quy đổi' : ''} trong một đơn`, dong.map(x => nguonSP(x.p)).concat(quy ? ban.filter(d => d.hang.some(h => h.ten === quy.p.ten && h.donVi === quy.u.ten)).slice(0, 1).map(d => d.code) : []), 'Đơn tạo thành công, tổng tiền bằng tổng các dòng', [...nut, ...xong(dong.reduce((a, x) => a + x.p.donGiaCoThue * x.sl, 0) + (quy ? quy.u.donGia : 0))], 'Ghép luồng');
    }
  }
  const vuot = pt.don.filter(d => !d.ok && HET_TON.test(d.msg)), coTon = don1.filter(p => p.ton > 0).sort((a, c) => a.ton - c.ton)[0];
  if (coTon && vuot.length) {
    const t = `api_sp${coTon.i}_ton`, dongMau = x => K.ton_kho.chon === '-' ? { doc: [], du: `{{${t}}}`, hon: `{{${t}+1}}` } : { doc: b('luu_bien', 'ton_kho', 'tonKho'), du: '{{tonKho+0}}', hon: '{{tonKho+1}}' }, m = dongMau();
    const themTon = sl => [...them(coTon, 1), ...m.doc, ...nhapSL(sl)], ma = [...vuot.map(d => d.code), nguonSP(coTon)], ly = `Tồn đang tính là ${coTon.ton} (lấy từ API). Bán thêm sau đó thì sửa biến ${t} ở Biến UI.`;
    add('THIEU_TON_1', 'Bán thiếu tồn: số lượng nhiều hơn tồn 1', ma, 'Tool web chặn, báo vượt tồn, không tạo đơn', [...themTon(m.hon), ...chan(true)], 'Tồn kho', m.doc.length ? '' : ly);
    add('THIEU_TON_SUA_LAI', 'Vượt tồn rồi sửa lại số lượng cho đủ', ma, 'Lần đầu bị chặn, sửa số lượng về 1 thì bán được', [...themTon(m.hon), ...chan(true), ...nhapSL(1), ...xong(coTon.donGiaCoThue)], 'Tồn kho', m.doc.length ? '' : ly);
    add('DU_TON_ROI_HET', 'Bán đủ tồn, sau đó bán thêm 1 khi đã hết hàng', ma, 'Đơn bán hết tồn thành công, đơn sau bị chặn vì hết hàng', [...themTon(m.du), ...xong(0), ...hetTB(), ...them(coTon, 1), ...chan(true)], 'Tồn kho', 'Chạy xong sản phẩm này hết tồn. Muốn chạy lại thì chạy API lần nữa rồi sinh lại. ' + (m.doc.length ? '' : ly));
  }

  /* luồng đơn tạm */
  const tam = ban.filter(d => d.tam && sachSe(d) && d.hang.length), sua = pt.don.filter(d => d.ok && d.sua), p1 = don1[0];
  if (tam.length && p1) {
    const luu = (p, sl) => [...them(p, sl), ...b('bam', 'nut_luu_tam'), ...b('kt_trang_co_chu', '', '{{tbLuuTam}}')], g = p1.donGiaCoThue;
    // đơn mở lại thì web báo theo kiểu sửa đơn, không phải tạo mới; đợi thông báo Lưu tạm tắt trước để không nhận nhầm
    const moLai = () => [...b('cho_het_chu', '', '{{tbLuuTam}}', 'Đợi thông báo Lưu tạm tắt để không nhận nhầm'), ...b('bam', 'ds_don_tam'), ...b('bam', 'don_tam')];
    const xongTam = tong => xong(tong, '{{tbSuaDon}}');
    if (pt.hoanThanh) add('TAM_HOAN_THANH', 'Lưu tạm, mở lại rồi thanh toán', [tam[0].code, pt.hoanThanh.code],
      'Đơn tạm mở lại đúng tổng tiền và thanh toán được', [...luu(p1, 2), ...moLai(), ...xongTam(g * 2)], 'Đơn tạm');
    if (pt.huy) add('TAM_HUY', 'Lưu tạm, mở lại rồi huỷ đơn', [tam[0].code, pt.huy.code], 'Huỷ được đơn tạm', [...luu(p1, 2), ...moLai(), ...b('bam', 'nut_huy'), ...b('bam_neu_co', 'nut_xn_huy'), ...b('kt_trang_co_chu', '', '{{tbHuyDon}}')], 'Đơn tạm');
    if (sua.length) add('TAM_SUA_SL', 'Lưu tạm, mở lại sửa số lượng rồi thanh toán', [tam[0].code, sua[0].code],
      'Tổng tiền tính theo số lượng mới', [...luu(p1, 2), ...moLai(), ...nhapSL(3), ...xongTam(g * 3)], 'Đơn tạm');
    const them2 = sua.find(d => d.hang.length > 1 && new Set(d.hang.map(h => h.ten)).size > 1), p2 = don1[1];
    if (them2 && p2) add('TAM_THEM_SP', 'Lưu tạm, mở lại thêm sản phẩm rồi thanh toán', [tam[0].code, them2.code], 'Đơn có đủ sản phẩm cũ và mới, tổng tiền đúng', [...luu(p1, 2), ...moLai(), ...them(p2, 1), ...xongTam(g * 2 + p2.donGiaCoThue)], 'Đơn tạm');
  }

  /* từng case API có thao tác tương đương trên UI, mỗi kiểu lấy 1 case */
  const seen = new Map();
  const dau = d => JSON.stringify([d.ok, d.tam, d.hang.map(h => [spOf(h.ten) ? spOf(h.ten).i : h.ten, doiDV(h), h.topping.length, h.giam > 0, h.sl % 1 !== 0]), d.no > 0 && (d.tra ? 'mot-phan' : 'het'), d.thoi > 0, d.khach !== pt.khachLe, d.chietKhau > 0]);
  pt.don.forEach(d => {
    const ten = lamGon(d.name), skip = lyDo => boQua.push({ ma: d.code, ten, lyDo });
    if (d.sua) return sua.length && d.ok ? null : skip('Chỉ sửa được ở request');
    if (!d.ok && !HET_TON.test(d.msg)) {
      if (!d.hang.length && !out.some(x => x.id === 'API_GIO_TRONG')) return add('GIO_TRONG', 'Bấm thanh toán khi chưa có sản phẩm', [d.code], 'Không tạo được đơn', chan(false), 'Từ 1 case API');
      if (d.hang.length === 1 && d.hang[0].sl === 0 && !out.some(x => x.id === 'API_SL_0') && spOf(d.hang[0].ten)) return add('SL_0', 'Nhập số lượng 0 rồi thanh toán', [d.code], 'Không tạo được đơn', [...them(spOf(d.hang[0].ten), 0), ...chan(false)], 'Từ 1 case API', 'Nếu web tự đổi 0 về 1 thì case này sẽ FAIL, xem lại quy định rồi sửa hoặc xoá.');
      return skip('Lỗi do dữ liệu trong request, trên web không nhập được như vậy');
    }
    if (d.nhieuTT || d.phuThu || d.voucher) return skip('Chưa hỗ trợ sinh: ' + [d.nhieuTT && 'nhiều hình thức thanh toán', d.phuThu && 'phụ thu', d.voucher && 'voucher'].filter(Boolean).join(', '));
    if (d.ok && /→\s*(chặn|BE từ chối)/i.test(d.name)) return skip('API cho qua nhưng tên case ghi là phải chặn, cần xem lại kỳ vọng trước');
    if (d.ok && KY_THUAT.test(ten) || d.hang.some(h => h.tang || h.sl <= 0 || h.sl < 0.001 || !spOf(h.ten))) return skip('Khác biệt nằm ở phần kỹ thuật của request');
    if (/gộp|tách/i.test(ten)) return skip('Chưa hỗ trợ sinh: gộp / tách đơn');
    if (/ngày|23:59/i.test(ten)) return skip('Chưa hỗ trợ sinh: đổi ngày bán');
    if (d.ok && d.tam) return skip('Đã có trong nhóm luồng Đơn tạm');
    if (d.no > 0 && d.tong && !d.tra && d.khach === pt.khachLe) return skip('Khách lẻ ghi nợ: cần xem lại kỳ vọng');
    const k = dau(d); if (seen.has(k)) return skip('Trùng luồng với ' + seen.get(k)); seen.set(k, d.code);
    const khachRieng = d.khach && d.khach !== pt.khachLe, traKhac = d.no > 0 || d.thoi > 0;
    const steps = [...(khachRieng ? [...b('dat_bien', '', 'tenKhach=' + d.khach), ...b('nhap', 'o_tim_khach', '{{tenKhach}}'), ...b('bam', 'khach')] : []),
      ...d.hang.flatMap(h => { const p = spOf(h.ten); return them(p, h.sl, { topping: h.topping, donVi: doiDV(h), giam: h.giam }); }), ...(d.chietKhau > 0 ? b('nhap', 'o_chiet_khau', tien(d.chietKhau)) : [])];
    if (!d.ok) return add(slug(d.code).toUpperCase(), ten, [d.code], 'Web chặn, báo vượt tồn, không tạo đơn', [...steps, ...chan(true, d.tam ? b('bam', 'nut_luu_tam') : null)], 'Tồn kho');
    // tiền khách đưa nhập sau khi mở bảng thanh toán
    const tra = Math.max(d.tra, d.thoi > 0 ? d.tong + d.thoi : 0), tt = traKhac ? [...b('bam', 'nut_thanh_toan'), ...b('nhap', 'o_khach_dua', tien(tra)), ...b('bam_neu_co', 'nut_xac_nhan'), ...b('kt_trang_co_chu', '', '{{tbBanThanhCong}}')] : null;
    add(slug(d.code).toUpperCase(), ten, [d.code], `Tạo đơn thành công${d.tong && !d.cat ? ', tổng tiền ' + d.tong.toLocaleString('vi-VN') : ''}`, [...steps, ...(tt ? [...(d.tong && !d.cat ? b('kt_so_tien', 'tong_tien', tien(d.tong)) : []), ...tt] : xong(d.cat ? 0 : d.tong))], 'Từ 1 case API', d.hang.some(h => h.lo) ? 'Có sản phẩm quản lý lô: nếu web bắt chọn lô thì thêm bước chọn lô.' : '');
  });
  const coDon = new Set(pt.don.map(d => d.code)), dung = new Set(out.flatMap(x => x.nguon));
  pt.tatCa.forEach(c => { if (!coDon.has(c.code) && !dung.has(c.code)) boQua.push({ ma: c.code, ten: lamGon(c.name), lyDo: 'Không phải request bán hàng' }); });

  // luồng bán hết tồn để cuối cùng, vì chạy xong sản phẩm đó không bán được nữa
  out.sort((a, c) => (a.id === 'API_DU_TON_ROI_HET') - (c.id === 'API_DU_TON_ROI_HET'));

  /* kịch bản con: đăng nhập, mở màn bán hàng */
  const con = [
    { id: 'API_DANG_NHAP', ten: 'Đăng nhập', con: true, mongMuon: 'Vào được trang chủ', buoc: [...b('mo_trang', '', '{{baseUrl}}'), ...b('nhap', 'dn_tai_khoan', '{{taiKhoan}}'), ...b('nhap', 'dn_mat_khau', '{{matKhau}}'), ...b('bam', 'dn_nut'), ...b('bam_neu_co', 'dn_o_chi_nhanh'), ...b('bam_neu_co', 'dn_chi_nhanh'), ...(K.dn_chi_nhanh.chon === '-' ? [] : b('bam_neu_co', 'dn_nut', '', 'Bấm Đăng nhập lần nữa sau khi chọn chi nhánh')), ...b('bam_neu_co', 'dong_thong_bao')] },
    { id: 'API_MO_BAN_HANG', ten: 'Đăng nhập và mở màn bán hàng', con: true, mongMuon: 'Thấy ô tìm sản phẩm', buoc: [...b('goi_kich_ban', K.menu_ban_hang.chon === '-' ? 'o_tim' : 'menu_ban_hang', 'API_DANG_NHAP'), ...b('bam', 'menu_ban_hang'), ...b('cho_thay', 'o_tim', '30')] },
  ];
  const msg = (f, d) => { const m = pt.don.find(f); return m && m.msg ? m.msg.replace(/[!.]+$/, '').trim() : d; };
  let hetTon = msg(d => vuot.includes(d), 'vượt quá số lượng tồn kho'); const cat = hetTon.lastIndexOf(')'); if (cat > 0) hetTon = hetTon.slice(cat + 1).trim(); pt.sp.forEach(p => { hetTon = hetTon.replace(p.ten, '').trim(); });
  const huyMsg = pt.huy ? msgOf(parseJson((pt.huy.steps.find(s => /cancel|huy/i.test(s.url)) || {}).res)).replace(/[!.]+$/, '') : '';
  // cấu hình: chỉ điền khi người dùng chưa có, vì chữ trên web có thể khác thông báo của API
  const cauHinh = { baseUrl: pt.baseUrl, taiKhoan: pt.login ? pt.login.taiKhoan : '', tbBanThanhCong: msg(d => d.ok && !d.tam && !d.sua, 'thành công'), tbLuuTam: msg(d => d.ok && d.tam && !d.sua, 'thành công'), tbSuaDon: msg(d => d.ok && d.sua, 'thành công'), tbVuotTon: hetTon, tbHuyDon: huyMsg || 'thành công' };
  return { luong: out, con, boQua, bien: V, cauHinh };
}

/* ---------------- ghi vào bộ test ---------------- */
const hash = c => crypto.createHash('sha1').update(JSON.stringify([c.ten, c.mongMuon, c.buoc.map(S.cleanStep)])).digest('hex').slice(0, 12);
const daSua = c => !c.nguon || c.nguon.bam !== hash(c);
// nguồn mặc định: lượt chạy gần nhất có đơn hàng PASS
function chonNguon(runs) {
  const ds = danhSachNguon(runs); return (ds.slice(0, 8).find(n => { try { return phanTich(docNguon(n.id, runs)).don.some(d => d.ok); } catch (e) { return false; } }) || ds[0] || {}).id || '';
}
function xem(data, src) {
  const pt = phanTich(src), khe = ghepKhe(data.keys, data.khe), r = sinh(pt, khe), dung = id => r.luong.filter(l => l.buoc.some(s => s.key === ((khe.find(k => k.id === id).chon) || khe.find(k => k.id === id).key))).length;
  const conDung = new Set(r.con.flatMap(c => c.buoc.map(s => s.key)));
  return {
    kheLuu: data.khe || {}, luc: pt.luc, tong: pt.tong, pass: pt.pass, soDon: pt.don.length, sp: pt.sp.map(p => ({ ten: p.ten, ton: p.ton })), boQua: r.boQua,
    khe: khe.map(k => ({ id: k.id, ten: k.ten, man: k.man, key: k.key, chon: k.chon, tuyChon: !!k.tuyChon, tuDong: !!k.tuDong, meo: k.meo || '', dung: conDung.has(k.chon || k.key) ? r.luong.length : dung(k.id) })),
    luong: r.luong.map(l => { const c = data.cases.find(x => x.id === l.id); return { id: l.id, ten: l.ten, nguon: l.nguon, loai: l.loai, mongMuon: l.mongMuon, luuY: l.luuY, buoc: l.buoc.length, thieu: l.thieu, tinhTrang: !c ? 'moi' : daSua(c) ? 'da-sua' : 'cap-nhat' }; }),
    canDien: [!(data.vars.baseUrl || r.cauHinh.baseUrl) && 'baseUrl', !(data.vars.taiKhoan || r.cauHinh.taiKhoan) && 'taiKhoan', !data.secrets.matKhau && 'matKhau'].filter(Boolean),
  };
}
// chon: danh sách mã luồng cần tạo. Kịch bản người dùng đã tự sửa thì giữ nguyên.
function tao(data, src, chon) {
  const pt = phanTich(src), khe = ghepKhe(data.keys, data.khe), r = sinh(pt, khe), res = { them: 0, capNhat: 0, giu: [] }, want = new Set(chon);
  if (!pt.don.some(d => d.ok)) throw new Error('Lượt chạy này không có đơn hàng nào PASS để dựa vào.');
  const list = [...r.con, ...r.luong.filter(l => want.has(l.id))]; if (list.length === r.con.length) throw new Error('Chưa chọn luồng nào.');
  list.forEach(l => {
    const c = S.cleanCase({ id: l.id, ten: l.ten, nhom: 'Sinh từ test API', con: l.con, mongMuon: l.mongMuon, moTa: [l.nguon && 'Dựa trên case API: ' + l.nguon.join(', '), l.luuY].filter(Boolean).join('. '), tags: ['tu-api'], buoc: l.buoc });
    c.nguon = { loai: 'api', ma: l.nguon || [], bam: hash(c) };
    const i = data.cases.findIndex(x => x.id === c.id); if (i < 0) { data.cases.push(c); if (!l.con) res.them++; } else if (daSua(data.cases[i])) res.giu.push(c.id); else { data.cases[i] = c; if (!l.con) res.capNhat++; }
  });
  const dung = new Set(list.flatMap(l => l.buoc.map(s => s.key)));
  const kq = khe.find(k => k.id === 'khung_kq').chon, trong = kq !== '-' && data.keys.some(x => x.key === kq) ? kq : '', cu = data.keys.find(x => x.key === 'ban_hang.san_pham_theo_ten');
  if (cu && !cu.trong && trong) cu.trong = trong;
  khe.filter(k => k.tuDong && dung.has(k.key) && !data.keys.some(x => x.key === k.key)).forEach(k => data.keys.push(S.cleanKey({ key: k.key, trong: k.id === 'san_pham' ? trong : '', nhom: k.man, moTa: k.ten + ' (tool tự tạo, tìm theo biến ' + k.tuDong + ')', tim: [{ by: 'text', value: `{{${k.tuDong}}}`, exact: true }, { by: 'text', value: `{{${k.tuDong}}}` }, { by: 'title', value: `{{${k.tuDong}}}` }, { by: 'alt', value: `{{${k.tuDong}}}` }] })));
  Object.assign(data.vars, Object.fromEntries(Object.entries(r.bien).map(([k, v]) => [k, String(v)])));
  Object.entries(r.cauHinh).forEach(([k, v]) => { if (v && !data.vars[k]) data.vars[k] = v; });
  res.thieu = [...new Set(r.luong.filter(l => want.has(l.id)).flatMap(l => l.thieu))].length; return res;
}
module.exports = { KHE, danhSachNguon, chonNguon, docNguon, readHtml, fromRep, parseJson, phanTich, ghepKhe, sinh, xem, tao };
