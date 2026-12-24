/* Kết quả mong muốn / hiện tại của một request. */
'use strict';
const { mask } = require('../safety/mask');

// ---------------- kết quả mong muốn / hiện tại ----------------
function expectedOf(desc, asserts, code) {
  desc = desc ? String(desc.content !== undefined ? desc.content : desc) : '';
  const m = desc.match(/Kỳ vọng\s*:\s*([^\n]+)/i);
  if (m) return m[1].trim();
  const tag = '[' + code + ']';
  const parts = (asserts || []).map(a => String(a.name || a.assertion || ''))
    .filter(n => !/Không lỗi hệ thống|Response có id|BỎ QUA|THĂM DÒ|thăm dò/i.test(n))
    .map(n => { n = n.replace(tag, '').trim(); const i = n.lastIndexOf(': '); return i > 0 && i > n.length - 80 ? n.slice(i + 2) : n; });
  return [...new Set(parts)].slice(0, 3).join('; ');
}
function actualOf(httpCode, body, reqErr) {
  if (reqErr) return 'Không gửi được request: ' + reqErr;
  if (httpCode === undefined || httpCode === null) return '';
  let j = null; try { j = JSON.parse(body); } catch (e) {}
  let s = 'HTTP ' + httpCode;
  if (j && typeof j === 'object') {
    const msgs = Array.isArray(j.message) ? j.message : [];
    const codes = msgs.map(x => x && x.code).filter(Boolean);
    if (codes.length) s += ' · mã ' + codes.join(', ');
    const reason = j.reason || (msgs[0] && msgs[0].message) || (typeof j.message === 'string' ? j.message : '');
    if (reason) s += ' · ' + reason;
    const d = j.data;
    if (d && !Array.isArray(d) && d.id !== undefined && d.id !== null) s += ' · đơn id ' + d.id + (d.code ? ' (' + d.code + ')' : '');
  } else if (body) s += ' · ' + String(body).slice(0, 200);
  return mask(s);
}

module.exports = { expectedOf, actualOf };
