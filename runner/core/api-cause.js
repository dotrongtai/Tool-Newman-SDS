/*
 * Đoán nguyên nhân của case FAIL theo quy tắc, để QA biết nên kiểm tra ở đâu trước.
 * Chỉ chứa luật phân nhóm: không đọc / ghi file, không đổi cách tính PASS / FAIL.
 */
'use strict';
const { isCheckStep } = require('../data/collection');

const LUU_Y = 'Tool đoán theo quy tắc, hãy xem request / response để chắc chắn.';
const NHOM = {
  'ket-noi': { ten: 'Kết nối / server', cach: 'Kiểm tra mạng, VPN và server, rồi chạy lại folder.' },
  'dang-nhap': { ten: 'Đăng nhập / quyền', cach: 'Chạy lại folder chuẩn bị để đăng nhập lại, rồi kiểm tra quyền của tài khoản.' },
  'thieu-du-lieu': { ten: 'Thiếu dữ liệu từ case trước', cach: 'Xem case tạo ra biến này có chạy và PASS không.' },
  'be-loi': { ten: 'BE lỗi hệ thống', cach: 'Copy cURL và response gửi dev.' },
  'kiem-db': { ten: 'Kiểm DB không đạt', cach: 'So giá trị mong muốn với dữ liệu trong DB, rồi xem lại câu query.' },
  'be-khong-chan': { ten: 'BE nhận dữ liệu phải chặn', cach: 'Đối chiếu yêu cầu nghiệp vụ, đúng là phải chặn thì báo BE.' },
  khac: { ten: 'BE trả khác mong muốn', cach: 'So kết quả mong muốn với kết quả hiện tại, rồi xem case chạy trước có FAIL không.' },
};

/* ---------------- mã HTTP mong muốn ---------------- */
const DS_MA = '[1-5](?:\\d\\d|xx)(?!\\d)(?:\\s*(?:[/,|]|hoặc|hay|or)\\s*[1-5](?:\\d\\d|xx)(?!\\d))*';
// "HTTP < 500", "khác 500", "không trả 500": không phải là mong muốn mã đó
const PHU_DINH = new RegExp('(?:không|khác|dưới|trên|not|below|above|≠|!=|<>|≤|≥|[<>]=?)\\s*(?:(?:phải|được|bị|trả|về|là|to|be|HTTP|mã|lỗi)\\s*)*' + DS_MA, 'gi');
const KHANG_DINH = new RegExp('(?:HTTP|status(?: code)?|(?:BE|API|server)(?: phải)? trả(?: về)?)(?:\\s|[=:(]|là|phải|trả|về|thuộc|bằng|code|is|to|be|mã|lỗi)*(' + DS_MA + ')', 'gi');
// câu lỗi của assertion có cả mã thực tế, nên chỉ lấy đúng phần nói về mã mong muốn
const TU_LOI = [/to have status code (\d{3})/i, /Kỳ vọng HTTP ((?:\d{3}|\dxx)(?:\s*(?:[/,|]|hoặc)\s*\d{3})*)/i];
const SO_SANH = /expected (\d{3}) to (?:(?:deeply )?equal (\d{3})$|be one of \[([^\]]*)\])/;

function maMongMuon(b) {
  const ma = new Set(), them = s => (String(s).match(/[1-5](?:\d\d|xx)/gi) || []).forEach(x => ma.add(x.toLowerCase()));
  const kyVong = String(b.moTa || '').match(/Kỳ vọng\s*:\s*([^\n]+)/i), dung = b.kiemTra.filter(a => !a.skipped);
  dung.map(a => String(a.name || '')).concat(kyVong ? kyVong[1] : []).forEach(t => {
    for (const m of t.replace(PHU_DINH, ' ').matchAll(KHANG_DINH)) them(m[1]);
  });
  dung.filter(a => a.error).forEach(a => {
    TU_LOI.forEach(re => { const m = a.error.match(re); if (m) them(m[1]); });
    const s = a.error.match(SO_SANH); if (s && Number(s[1]) === b.http) them(s[2] || s[3]);   // chỉ khi đang so chính mã HTTP
  });
  return ma;
}
// case cố ý kiểm tra BE trả EXCEPTION_ERROR thì không coi là lỗi hệ thống
const mongLoiHeThong = b => b.kiemTra.some(a => !a.skipped && /EXCEPTION_ERROR/.test(a.name) && !/(?:không|khác|not|≠|!=)[^.;]*EXCEPTION_ERROR/i.test(a.name));

/* ---------------- biến chưa có giá trị ---------------- */
const BIEN = /\{\{\s*([^{}\n]{1,80}?)\s*\}\}/g;
const tenBien = s => [...String(s || '').replace(/%7B/gi, '{').replace(/%7D/gi, '}').matchAll(BIEN)].map(m => m[1]);
const giaiMa = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
const conDung = ds => (ds && ds.all ? ds.all() : []).filter(x => !x.disabled).map(x => x.key + '=' + x.value).join('&');
function chuDaGui(rq) {   // mọi chỗ có thể còn {{biến}} trong request đã gửi
  const b = rq.body || {};
  return [rq.url, conDung(rq.headers), b.mode === 'raw' ? b.raw : b.mode === 'graphql' ? JSON.stringify(b.graphql) : conDung(b[b.mode])].map(x => String(x || '')).join('\n');
}
// Biến có khai báo nhưng trống: /don/{{donId}} gửi đi thành /don/ nên không còn dấu {{ }}. So URL gốc với URL đã gửi.
function bienRong(goc, gui) {
  const [pg, qg = ''] = String(goc || '').split('?'), [pu, qu = ''] = String(gui || '').split('?'), ra = [];
  const xet = (g, u) => { const t = tenBien(g); if (t.length && giaiMa(u) === g.replace(BIEN, '')) ra.push(...t); return t.length; };
  const a = pg.split('/').map(giaiMa), b = pu.split('/');
  for (let i = a.length - 1, j = b.length - 1; i > 0 && j > 0; i--, j--) if (!xet(a[i], b[j]) && a[i] !== giaiMa(b[j])) break;   // dò từ cuối vì địa chỉ server có thể có sẵn đường dẫn
  const thamSo = new Map(qu.split('&').map(x => [x.split('=')[0], x.slice(x.indexOf('=') + 1)]));
  qg.split('&').forEach(x => { const i = x.indexOf('='), k = x.slice(0, i); if (i > 0 && thamSo.has(k)) xet(x.slice(i + 1), thamSo.get(k)); });
  return ra;
}
const bienThieu = b => b.request ? [...new Set(tenBien(chuDaGui(b.request)).concat(bienRong(b.urlGoc, b.request.url)))] : [];

/* ---------------- phân nhóm ---------------- */
// b: một bước của case { ten, urlGoc, request, http, body, loiGui, moTa, kiemTra: [{ name, passed, skipped, error }] }
function chonNhom(b, db, thieu) {
  const mong = maMongMuon(b), dungMa = mong.has(String(b.http));   // BE trả đúng mã mong muốn thì FAIL là do kiểm tra khác
  if (b.loiGui || ([502, 503, 504].includes(b.http) && !dungMa)) return 'ket-noi';
  if ([401, 403].includes(b.http) && !mong.has('401') && !mong.has('403')) return 'dang-nhap';
  if (thieu.length) return 'thieu-du-lieu';
  const loiHeThong = (b.http >= 500 && !dungMa) || (/EXCEPTION_ERROR/.test(b.body || '') && !mongLoiHeThong(b));
  if (!db && loiHeThong) return 'be-loi';
  if (db) return 'kiem-db';
  if (b.http >= 200 && b.http < 300 && !dungMa && [...mong].some(m => m[0] === '4')) return 'be-khong-chan';
  return 'khac';
}
const buocLoi = b => !!b.loiGui || b.kiemTra.some(a => !a.passed && !a.skipped);
// Xét bước lỗi đầu tiên của case. Trả về { ma, ten, cach }, không có bước lỗi thì trả về null.
function nguyenNhan(cacBuoc) {
  const b = cacBuoc.find(buocLoi); if (!b) return null;
  const db = /\{\{\s*dbApiUrl\s*\}\}/i.test(b.urlGoc || '') || (isCheckStep(b.ten) && /_DB$/.test(b.ten.split(' ')[0]));
  const thieu = bienThieu(b), ma = chonNhom(b, db, thieu); let cach = NHOM[ma].cach;
  if (db && ma === 'dang-nhap') cach = 'Kiểm tra token của Query Studio còn hạn không.';
  if (db && ma === 'kiem-db' && b.http >= 400) cach = `Query Studio trả HTTP ${b.http}: xem lại câu query và tham số.`;
  if (thieu.length) cach = `Biến chưa có giá trị: ${thieu.slice(0, 5).join(', ')}. ${cach}`;
  return { ma, ten: NHOM[ma].ten, cach };
}

module.exports = { LUU_Y, NHOM, nguyenNhan };
