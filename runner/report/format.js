/* Nhãn và cách hiển thị dùng chung cho báo cáo md / html. */
'use strict';

const SLOW_MS = Number(process.env.SLOW_MS || 3000);   // request chậm hơn ngưỡng này được đánh dấu trong báo cáo
const ST_LABEL = { pass: 'PASS', fail: 'FAIL', skip: 'BỎ QUA', probe: 'THĂM DÒ', 'no-test': 'KHÔNG TEST' };
const TREND_LABEL = { 'new-fail': 'MỚI FAIL', 'still-fail': 'VẪN FAIL', fixed: 'ĐÃ HẾT LỖI' };
const CHUA_CO_MOC = 'Chưa có lần lưu nào của các case này trên environment này để so';
const fmtMs = ms => ms === undefined || ms === null ? '' : ms >= 60000 ? Math.floor(ms / 60000) + ' phút ' + Math.round((ms % 60000) / 1000) + ' giây' : ms >= 1000 ? (ms / 1000).toFixed(1) + ' giây' : ms + ' ms';
const caseTitle = c => c.code + (c.iter ? ' (vòng ' + c.iter + ')' : '');
const optText = o => { if (!o) return ''; const a = [];
  if (o.iterations > 1) a.push('lặp ' + o.iterations + ' lần'); if (o.dataFile) a.push('file dữ liệu ' + o.dataFile + (o.dataRows ? ' (' + o.dataRows + ' dòng)' : ''));
  if (o.delay) a.push('nghỉ ' + o.delay + ' ms giữa request'); if (o.bail) a.push('dừng ở lỗi đầu tiên'); if (o.timeout) a.push('timeout ' + Math.round(o.timeout / 1000) + ' giây');
  if (o.keepVars) a.push('giữ biến giữa các folder'); if (o.overrides) a.push('đã sửa kiểm tra ở ' + o.overrides + ' request'); return a.join(', '); };
const esc = s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pretty = s => { if (!s) return ''; try { return JSON.stringify(JSON.parse(s), null, 2); } catch (e) { return s; } };

module.exports = { SLOW_MS, ST_LABEL, TREND_LABEL, CHUA_CO_MOC, fmtMs, caseTitle, optText, esc, pretty };
