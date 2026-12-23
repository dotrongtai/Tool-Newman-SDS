/*
 * Web bán hàng + API giả, chỉ dùng cho test tự động: cùng một server vừa nhận request của collection vừa có trang web để tool bấm.
 * Có tồn kho, đơn tạm, tiền khách đưa. suaLoi: tên lỗi cố tình bật để thử case FAIL.
 */
'use strict';
const http = require('http');

const PAGE = `<!DOCTYPE html><html lang="vi"><meta charset="utf-8"><title>Bán hàng | Web thử</title><style>body{font:15px sans-serif;margin:0;padding:16px;max-width:900px}[hidden]{display:none!important}.o{display:flex;gap:24px}.o>div{flex:1}.sp,.dong{display:flex;gap:8px;padding:6px;border-bottom:1px solid #ddd}.dong span{flex:1}.sl{width:80px}#tb{position:fixed;right:16px;top:16px;background:#111;color:#fff;padding:10px}</style>
<form id="dn"><input id="tk" aria-label="Tài khoản"><input id="mk" type="password" aria-label="Mật khẩu"><button>Đăng nhập</button></form>
<div id="chu" hidden><a href="#ban" id="menu">Bán hàng</a></div>
<div id="ban" hidden><div class="o"><div><input id="tim" placeholder="Tìm sản phẩm"><div id="kq"></div></div><div><div id="gio"></div><p>Tổng tiền <b id="tong">0</b></p><button id="tt">Thanh toán</button> <button id="luu">Lưu tạm</button> <button id="ds">Đơn tạm</button> <button id="huy">Huỷ đơn</button></div></div>
<div id="bang" hidden><input id="dua" aria-label="Khách đưa"><button id="xn">Xác nhận thanh toán</button></div><div id="tam"></div></div><div id="tb" role="status" hidden></div>
<script>
const $ = i => document.getElementById(i), go = (u, b) => fetch('/api/' + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
let gio = [], tam = [], id = null, het; const tien = () => gio.reduce((a, d) => a + d.gia * d.sl, 0);
function bao(t) { $('tb').textContent = t; $('tb').hidden = false; clearTimeout(het); het = setTimeout(() => { $('tb').hidden = true; }, 1200); }
function ve() { $('gio').innerHTML = gio.map((d, i) => '<div class="dong"><span>' + d.ten + '</span><input class="sl" data-i="' + i + '" value="' + d.sl + '" aria-label="Số lượng"></div>').join(''); $('tong').textContent = tien().toLocaleString('vi-VN') + ' đ'; }
$('dn').onsubmit = async e => { e.preventDefault(); const r = await go('login', { username: $('tk').value, password: $('mk').value }); if (r.status) { $('dn').hidden = true; $('chu').hidden = false; } else bao(r.message[0].message); };
$('menu').onclick = () => { $('ban').hidden = false; };
$('tim').oninput = async () => { const l = await (await fetch('/api/san-pham?q=' + encodeURIComponent($('tim').value))).json(); $('kq').innerHTML = l.map(s => '<div class="sp" data-gia="' + s.gia + '">' + s.ten + '</div>').join(''); };
$('kq').onclick = e => { const s = e.target.closest('.sp'); if (!s) return; gio.unshift({ ten: s.textContent, gia: +s.dataset.gia, sl: 1 }); ve(); };
$('gio').onchange = e => { gio[e.target.dataset.i].sl = Number(e.target.value); $('tong').textContent = tien().toLocaleString('vi-VN') + ' đ'; };
const don = status => ({ id, status, products: gio.map(d => ({ productName: d.ten, quantity: d.sl, unitPrice: d.gia, totalAmount: d.gia * d.sl })), totalAmount: tien(), payment: { amount: Number($('dua').value) || tien() } });
async function gui(status) { const r = await go(id ? 'bill/update' : 'bill/create', don(status)); bao(r.message[0].message); if (!r.status) return; if (!status) tam.unshift({ id: r.data.id, gio }); else tam = tam.filter(t => t.id !== id); gio = []; id = null; $('bang').hidden = true; $('dua').value = ''; ve(); }
$('tt').onclick = () => { $('bang').hidden = false; }; $('xn').onclick = () => gui(1); $('luu').onclick = () => gui(0);
$('ds').onclick = () => { $('tam').innerHTML = tam.map(t => '<button class="t" data-id="' + t.id + '">Đơn ' + t.id + '</button>').join(''); };
$('tam').onclick = e => { const t = tam.find(x => x.id === +e.target.dataset.id); if (!t) return; id = t.id; gio = t.gio; $('tam').innerHTML = ''; ve(); };
$('huy').onclick = async () => { const r = await go('bill/cancel-by-id', { id }); bao(r.message[0].message); if (r.status) { gio = []; id = null; ve(); } };
</script></html>`;

function web() {
  const kho = { 'Trà chanh 0101': { gia: 10000, ton: 500 }, 'Bánh quy 0102': { gia: 5000, ton: 60 }, 'Cà phê 0103': { gia: 25000, ton: 400 } }, don = new Map(), s = { suaLoi: '', kho, don }; let so = 100;
  const nap = q => new Promise(r => { let b = ''; q.on('data', d => { b += d; }); q.on('end', () => { try { r(JSON.parse(b || '{}')); } catch (e) { r({}); } }); });
  s.server = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x'), tra = (http, status, message, data) => { r.writeHead(http, { 'Content-Type': 'application/json; charset=utf-8' }); r.end(JSON.stringify({ status, message: [{ code: status ? 'SUCCESS' : 'ERROR', message }], data })); };
    if (!u.pathname.startsWith('/api/')) { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(PAGE); }
    if (u.pathname === '/api/san-pham') { r.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); return r.end(JSON.stringify(Object.entries(kho).filter(([k]) => k.toLowerCase().includes((u.searchParams.get('q') || '').toLowerCase())).map(([ten, x]) => ({ ten, gia: x.gia })))); }
    const b = await nap(q);
    if (u.pathname === '/api/login') return b.password === 'MatKhau#1' ? tra(200, true, 'Đăng nhập thành công', { token: 'abc' }) : tra(200, false, 'Sai mật khẩu');
    if (u.pathname === '/api/bill/cancel-by-id') return don.delete(b.id) ? tra(200, true, 'Huỷ đơn thành công') : tra(200, false, 'Không thấy đơn');
    if (u.pathname === '/api/bill/done-by-id') return don.has(b.id) ? tra(200, true, 'Cập nhật thành công') : tra(200, false, 'Không thấy đơn');
    const p = b.products || []; if (b.uniqueKey === null) return tra(400, false, 'uniqueKey không được để trống');
    if (!p.length) return tra(400, false, 'Đơn hàng chưa có sản phẩm'); if (p.some(x => !(x.quantity > 0))) return tra(400, false, 'Số lượng phải lớn hơn 0');
    const het = p.find(x => x.quantity > kho[x.productName].ton); if (het && s.suaLoi !== 'khong-chan-ton') return tra(417, false, `Sản phẩm ${het.productName} (tồn: ${kho[het.productName].ton}) vượt quá số lượng tồn kho`);
    if (b.status) p.forEach(x => { kho[x.productName].ton -= x.quantity; }); const id = b.id || ++so; don.set(id, b);
    tra(200, true, b.id ? 'Cập nhật đơn hàng thành công!' : 'Tạo mới đơn hàng thành công!', { id });
  });
  return s;
}

// collection API tương ứng (Postman v2.1): đủ loại case để thử phần chọn lọc
function collection() {
  const ok = "pm.test('được nhận', () => pm.expect(pm.response.json().status).to.eql(true))", no = "pm.test('bị chặn', () => pm.expect(pm.response.json().status).to.eql(false))";
  const rq = (name, url, body, test) => ({ name, request: { method: 'POST', header: [{ key: 'Content-Type', value: 'application/json' }], url: '{{url}}/api/' + url, body: { mode: 'raw', raw: JSON.stringify(body) } }, event: [{ listen: 'test', script: { exec: [].concat(test) } }] });
  const l = (productName, quantity, unitPrice) => ({ productName, quantity, unitPrice, unit: 'Cái', totalAmount: quantity * unitPrice }), T = 'Trà chanh 0101', B = 'Bánh quy 0102', C = 'Cà phê 0103';
  const bill = (products, x) => { const totalAmount = products.reduce((a, p) => a + p.totalAmount, 0); return Object.assign({ status: 1, buyerName: 'Khách lẻ', products, totalAmount, payment: { amount: totalAmount } }, x); };
  const id = ["pm.collectionVariables.set('id', pm.response.json().data.id)"], theoId = (name, url, x) => { const r = rq(name, url, x || { id: 0 }, ok); r.request.body.raw = r.request.body.raw.replace(/"id":0/, '"id":{{id}}'); return r; };
  return { info: { name: 'Bán hàng thử', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' }, item: [{ name: 'BAN_HANG', item: [
    rq('AUTH đăng nhập', 'login', { username: '0900000000', password: 'MatKhau#1' }, ok),
    rq('D01 Đơn thường 1 SP', 'bill/create', bill([l(T, 2, 10000)]), ok), rq('D02 Đơn nhiều SP', 'bill/create', bill([l(T, 1, 10000), l(B, 3, 5000)]), ok), rq('D03 Bán cà phê', 'bill/create', bill([l(C, 1, 25000)]), ok),
    rq('D05 Trả thừa (khách đưa 50.000)', 'bill/create', bill([l(T, 2, 10000)], { payment: { amount: 50000, refund: 30000 } }), ok), rq('K01 Tạo 3 đơn liên tiếp', 'bill/create', bill([l(T, 1, 10000)]), ok),
    rq('D07 Lưu tạm', 'bill/create', bill([l(T, 2, 10000)], { status: 0 }), id.concat(ok)), theoId('U01 Sửa số lượng đơn tạm', 'bill/update', Object.assign({ id: 0 }, bill([l(T, 3, 10000)], { status: 0 }))), theoId('D07_DONE Hoàn thành đơn tạm', 'bill/done-by-id'), theoId('D08_HUY Huỷ đơn', 'bill/cancel-by-id'),
    rq('QD10 Bán 99999 vượt tồn', 'bill/create', bill([l(B, 99999, 5000)]), no), rq('VL_N07 Không có sản phẩm', 'bill/create', bill([]), no), rq('VL_N08 Số lượng 0', 'bill/create', bill([l(T, 0, 10000)]), no),
    rq('VL_N01 uniqueKey null', 'bill/create', bill([l(T, 1, 10000)], { uniqueKey: null }), no), rq('D99 Case này FAIL', 'bill/create', bill([l(T, 77, 10000)]), no),
  ] }] };
}
module.exports = { web, collection };
