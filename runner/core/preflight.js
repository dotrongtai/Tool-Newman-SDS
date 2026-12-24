/*
 * Kiểm tra trước khi chạy: biến còn thiếu, biến do folder khác tạo, server có trả lời không.
 * Chỉ đọc collection / environment và gọi thử địa chỉ gốc của server (không gửi token, không chạy request nào của collection).
 * Mỗi dòng kết quả: { ma, muc: 'dat' | 'chu-y' | 'chan', ten, chiTiet, cach, hoi } – hoi: người dùng được chọn "Vẫn chạy".
 */
'use strict';
const http = require('http');
const https = require('https');
const { tachFolder, bienFolderKhac } = require('../data/variables');

const CHO_SERVER_MS = 5000;   // chờ mỗi server tối đa; đổi bằng tham số cho
const LOI_MANG = [
  [/^(ENOTFOUND|EAI_AGAIN)$/, 'Không tìm thấy địa chỉ này.', 'Kiểm tra lại địa chỉ, hoặc vào mạng công ty / bật VPN.'],
  [/^ECONNREFUSED$/, 'Máy chủ từ chối kết nối.', 'Server đang tắt hoặc sai cổng.'],
  [/^(HET_GIO|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH)$/, 'Hết thời gian chờ, server chưa trả lời.', 'Kiểm tra VPN / mạng công ty, hoặc server đang quá tải.'],
];
const dong = (ma, muc, ten, chiTiet, cach = '', hoi = false) => ({ ma, muc, ten, chiTiet, cach, hoi });

// gọi thử một địa chỉ: có phản hồi bất kỳ (kể cả 401, 404) là server đang chạy
function goiThu(goc, cho = CHO_SERVER_MS) {
  return new Promise(resolve => {
    const t0 = Date.now(), lib = goc.startsWith('https:') ? https : http;
    const xong = kq => { clearTimeout(hen); req.destroy(); resolve(Object.assign({ ms: Date.now() - t0 }, kq)); };
    const req = lib.get(goc + '/', { rejectUnauthorized: false, agent: false }, res => xong({ http: res.statusCode }));   // chứng chỉ tự ký: giống lúc chạy test
    const hen = setTimeout(() => xong({ loi: 'HET_GIO' }), cho);
    req.on('error', e => xong({ loi: e.code || e.message }));
  });
}

const thayBien = (s, gt) => { for (let i = 0; i < 5 && s.includes('{{'); i++) s = s.replace(/\{\{([\w.-]+)\}\}/g, (m, k) => gt.get(k) || m); return s; };
// địa chỉ server của các request: { goc: 'http://may-chu:cong', ten: [tên biến] }; hong: giá trị không phải địa chỉ
function diaChiServer(col, gt) {
  const ra = new Map(), hong = new Map();
  (function duyet(items) {
    for (const it of items || []) {
      if (it.item) { duyet(it.item); continue; }
      const u = it.request && (it.request.url || it.request), raw = typeof u === 'string' ? u : (u && u.raw) || '';
      const dau = (raw.trim().match(/^(?:https?:\/\/)?[^/?#]+/i) || [''])[0], bien = (dau.match(/\{\{([\w.-]+)\}\}/) || [])[1];
      const that = thayBien(dau, gt); if (!that || that.includes('{{')) continue;   // biến trống: đã báo ở dòng biến
      let goc; try { goc = new URL(/^https?:\/\//i.test(that) ? that : 'http://' + that).origin; } catch (e) { hong.set(bien || that, true); continue; }
      const ten = ra.get(goc) || new Set(); if (bien) ten.add(bien); ra.set(goc, ten);
    }
  })(col.item);
  return { server: [...ra].map(([goc, ten]) => ({ goc, ten: [...ten] })), hong: [...hong.keys()] };
}

async function kiemServer(col, gt, cho) {
  const { server, hong } = diaChiServer(col, gt);
  const ra = hong.map(k => dong('server', 'chan', 'Server ' + k, 'Giá trị không phải là địa chỉ hợp lệ.', 'Sửa biến ' + k + ' ở trang Environments.', true));
  ra.push(...await Promise.all(server.map(async s => {
    const ten = 'Server ' + (s.ten.join(', ') || s.goc), kq = await goiThu(s.goc, cho);
    if (!kq.loi) return dong('server', 'dat', ten, `${s.goc} có trả lời (HTTP ${kq.http}, ${kq.ms} ms).`);
    const l = LOI_MANG.find(x => x[0].test(kq.loi));
    if (l) return dong('server', 'chan', ten, s.goc + ': ' + l[1], l[2], true);
    return dong('server', 'chu-y', ten, `${s.goc}: kết nối bị ngắt (${kq.loi}).`, 'Server có thể vẫn chạy test được. Nếu nhiều case lỗi kết nối thì kiểm tra lại server.');
  })));
  if (!ra.length) ra.push(dong('server', 'chu-y', 'Server', 'Không thấy địa chỉ server nào trong các folder này nên chưa kiểm tra được.',
    'Kiểm tra URL của request trong collection và biến địa chỉ ở trang Environments.'));
  return ra;
}

const lietKe = ds => ds.slice(0, 5).join(', ') + (ds.length > 5 ? ` và ${ds.length - 5} biến khác` : '');
/*
 * folders: folder sẽ chạy, theo thứ tự. giuBien: folder sau thấy biến của folder trước. env: environment lúc bắt đầu chạy.
 * envGoc: environment trong file (để biết giá trị nào có sẵn từ trước). tuNhap: tên biến người dùng tự nhập.
 * cot: cột của file dữ liệu. chuanBi: folder chạy bằng nút riêng nên không tick được, phải hướng dẫn khác.
 */
async function kiemTra({ col, folders, giuBien, env, envGoc, tuNhap = [], cot = [], chuanBi = [], cho }) {
  const chu = v => (v.enabled === false || v.value === undefined || v.value === null ? '' : String(v.value).trim());
  const giaTri = e => new Map((e.values || []).filter(chu).map(v => [v.key, chu(v)]));
  const gt = giaTri(env), goc = giaTri(envGoc), ra = [], khac = new Map(), trong = new Set();
  for (const nhom of giuBien ? [folders] : folders.map(f => [f])) {
    for (const b of bienFolderKhac(col, nhom, new Set((env.values || []).map(v => v.key)))) {
      if (cot.includes(b.key)) continue;
      const cu = gt.has(b.key) && b.secret && gt.get(b.key) === goc.get(b.key) && !tuNhap.includes(b.key);   // token có sẵn trong file: dễ đã hết hạn
      if (gt.has(b.key) && !(cu && b.tu.length)) continue;
      if (!b.tu.length) trong.add(b.key);
      else {
        const k = b.tu[0] + (cu ? '|cu' : ''), x = khac.get(k) || { folder: b.tu[0], cu, bien: new Set() }; x.bien.add(b.key); khac.set(k, x);
      }
    }
  }
  if (trong.size) ra.push(dong('bien', 'chu-y', 'Biến còn trống', lietKe([...trong]) + '. Case dùng các biến này có thể FAIL.', 'Điền ở trang Environments nếu cần.'));
  for (const x of khac.values()) {
    ra.push(dong('bien-folder', 'chu-y', 'Biến do folder khác tạo', `${lietKe([...x.bien])} do folder "${x.folder}" tạo, nhưng folder đó ${chuanBi.includes(x.folder) ? 'chưa tạo được' : 'không nằm trong lượt này'}.`
      + (x.cu ? ' Đang dùng giá trị có sẵn trong file environment, có thể đã hết hạn.' : ' Hiện chưa có giá trị.'),
    chuanBi.includes(x.folder) ? 'Chạy lại folder chuẩn bị đến khi không còn FAIL.' : `Tick thêm folder "${x.folder}" và bật "Giữ biến giữa các folder", hoặc chạy folder đó trước rồi bật "Tiếp tục từ lượt trước".`));
  }
  if (!ra.length) ra.push(dong('bien', 'dat', 'Biến', 'Đủ biến cho các folder đã chọn.'));
  return ra.concat(await kiemServer(tachFolder(col, folders), gt, cho));
}

module.exports = { kiemTra, goiThu, dong };
