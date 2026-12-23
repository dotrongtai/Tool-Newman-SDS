/*
 * Backend giả + collection mẫu cho test phần API (api.test.js). Không gọi ra mạng ngoài, không dùng dữ liệu thật.
 * Collection cố ý có đủ loại kết quả: PASS, FAIL, BỎ QUA, THĂM DÒ, không có test, không gửi được request, biến truyền giữa các folder.
 */
'use strict';
const http = require('http');

const TAI_KHOAN = 'tester', MAT_KHAU = 'MatKhauGia-123', TOKEN = 'token-gia-abcdef';

function backend() {
  const seen = []; let seq = 100, chapChon = 0;
  const server = http.createServer((req, res) => {
    let body = ''; req.on('data', d => { body += d; }); req.on('end', () => {
      const u = new URL(req.url, 'http://x'), auth = req.headers.authorization === 'Bearer ' + TOKEN;
      seen.push({ method: req.method, path: u.pathname, query: u.search, body, auth: req.headers.authorization });
      const send = (code, o) => setTimeout(() => { res.writeHead(code, { 'Content-Type': 'application/json', 'X-Ban': 'gia' }); res.end(JSON.stringify(o)); }, 5);   // 5 ms để thời gian phản hồi luôn lớn hơn 0
      if (u.pathname === '/login') { const b = JSON.parse(body); return b.password === MAT_KHAU && b.username === TAI_KHOAN ? send(200, { token: TOKEN }) : send(401, { reason: 'Sai mật khẩu' }); }
      if (u.pathname === '/chet') return req.socket.destroy();
      if (u.pathname === '/cham') return setTimeout(() => send(200, { ok: true }), Number(u.searchParams.get('ms')) || 1500);
      const ma = u.pathname.match(/^\/ma\/(\d{3})/); if (ma) return send(Number(ma[1]), { message: [{ code: u.searchParams.get('loi') || 'X' }] });   // trả đúng mã HTTP được hỏi
      if (u.pathname === '/chap-chon') return send(200, { lan: ++chapChon });
      if (!auth) return send(401, { reason: 'Chưa đăng nhập' });
      if (req.method === 'POST' && u.pathname === '/don') { const b = JSON.parse(body); return b.soLuong > 0 ? send(200, { data: { id: ++seq, code: 'DH' + seq, soLuong: b.soLuong } }) : send(400, { message: [{ code: 'SO_LUONG_SAI', message: 'Số lượng phải lớn hơn 0' }] }); }
      const m = u.pathname.match(/^\/don\/(\d+)$/); if (m) return Number(m[1]) > 100 ? send(200, { data: { id: Number(m[1]), trangThai: 'MOI', ds: [1, 2] } }) : send(404, { reason: 'Không có đơn' });
      send(404, { reason: 'Không có API ' + u.pathname });
    });
  });
  return { server, seen };
}

const script = (listen, code) => ({ listen, script: { type: 'text/javascript', exec: [].concat(code) } });
const rq = (name, method, url, { body, test, pre, desc, auth = true } = {}) => ({
  name, event: [].concat(pre ? script('prerequest', pre) : [], test ? script('test', test) : []),
  request: { method, header: [].concat(auth ? { key: 'Authorization', value: 'Bearer {{Authen}}' } : [], { key: 'Content-Type', value: 'application/json' }),
    url: '{{url_epos}}' + url, description: desc, body: body ? { mode: 'raw', raw: typeof body === 'string' ? body : JSON.stringify(body) } : undefined },
});
const ok = (code, ten, st = 200) => `pm.test('[${code}] ${ten}: HTTP ${st}', () => pm.response.to.have.status(${st}));`;

function collection() {
  return { info: { name: 'Bộ mẫu test tool', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' }, item: [
    { name: 'SETUP Chuẩn bị', item: [
      rq('DN đăng nhập', 'POST', '/login', { auth: false, body: { username: '{{userID}}', password: '{{password}}' }, test: [ok('DN', 'đăng nhập được'), "pm.environment.set('Authen', pm.response.json().token);"] }),
    ] },
    { name: 'TAO Tạo đơn', item: [
      rq('T01 tạo đơn', 'POST', '/don?khoa=bi-mat', { body: { soLuong: 2 }, desc: 'Kỳ vọng: tạo được đơn', test: [ok('T01', 'tạo được đơn'), "pm.environment.set('donId', String(pm.response.json().data.id));"] }),
      rq('T01_GET xem lại đơn', 'GET', '/don/{{donId}}', { test: ok('T01', 'xem được đơn') }),
      rq('T02 số lượng 0', 'POST', '/don', { body: { soLuong: 0 }, test: ok('T02', 'cho tạo số lượng 0') }),
      rq('T03 bỏ qua', 'GET', '/don/1', { pre: ["pm.test('[T03] BỎ QUA: thiếu dữ liệu', () => {});", 'pm.execution.skipRequest();'] }),
      rq('T04 thăm dò', 'GET', '/don/1', { test: "pm.test('[THĂM DÒ] đơn không có: HTTP ' + pm.response.code, () => {});" }),
      rq('T05 không có test', 'GET', '/don/1'),
      rq('T06 mất kết nối', 'GET', '/chet', { test: "pm.test('[T06] có phản hồi', () => {});" }),
    ] },
    { name: 'SUA Sửa đơn', item: [
      { name: 'CON Nhóm con', item: [rq('S01 dùng đơn folder trước', 'GET', '/don/{{donId}}', { test: ok('S01', 'thấy đơn của folder trước') })] },
    ] },
    { name: 'VONG Nhiều vòng', item: [
      rq('V01 theo dữ liệu', 'POST', '/don', { body: '{"soLuong": {{sl}}}', pre: "if (pm.iterationData.get('sl') === undefined) pm.variables.set('sl', '1');", test: ok('V01', 'tạo theo dòng dữ liệu') }),
    ] },
    { name: 'CHAM Chậm', item: [
      rq('C01 chậm', 'GET', '/cham?ms=1500', { test: ok('C01', 'có phản hồi') }),
      rq('C02 chậm', 'GET', '/cham?ms=1500', { test: ok('C02', 'có phản hồi') }),
    ] },
    { name: 'DOI Lúc được lúc không', item: [
      rq('D01 lần đầu lỗi', 'GET', '/chap-chon', { test: "pm.test('[D01] từ lần 2: đạt', () => pm.expect(pm.response.json().lan).to.be.above(1));" }),
    ] },
  ] };
}
const environment = url => ({ name: 'Môi trường giả', values: [
  { key: 'url_epos', value: url, enabled: true }, { key: 'userID', value: '', enabled: true }, { key: 'password', value: '', type: 'secret', enabled: true },
  { key: 'Authen', value: '', enabled: true }, { key: 'donId', value: '', enabled: true },
] });

module.exports = { backend, collection, environment, TAI_KHOAN, MAT_KHAU, TOKEN };
