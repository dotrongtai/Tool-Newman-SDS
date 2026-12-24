/* cURL của từng request. */
'use strict';
const { maskForm, mask } = require('../safety/mask');

// ---------------- cURL của từng request (gửi dev debug): che token / mật khẩu ----------------
// Header Authorization thành "Bearer <TOKEN>", header bí mật khác thành <ẨN>, mật khẩu trong body thành ***.
// Bỏ header Postman tự thêm (Postman-Token, Host, Content-Length...). Dạng bash: dán thẳng vào Postman (Import > Raw text) hoặc Git Bash.
const CURL_SKIP_H = /^(postman-token|host|content-length|connection|accept-encoding|user-agent|cache-control)$/i;
const CURL_SECRET_H = /token|secret|pass|cookie|api[-_]?key/i;
const CURL_MAX = 30000;
function toCurl(r) {
  if (!r) return '';
  try {
    const q = v => "'" + String(v).replace(/'/g, "'\\''") + "'";
    const hide = (k, v) => /pass|pwd|token|secret/i.test(k) ? '***' : v;
    const parts = ['curl --location --request ' + (r.method || 'GET') + ' ' + q(maskForm(mask(r.url.toString())))];
    const hs = []; if (r.headers && typeof r.headers.each === 'function') r.headers.each(h => { if (h && !h.disabled && h.key) hs.push([h.key, h.value]); });
    for (const [k, v] of hs) {
      if (CURL_SKIP_H.test(k)) continue;
      let val = String(v == null ? '' : v);
      if (/^authorization$/i.test(k)) val = /^bearer\s/i.test(val) ? 'Bearer <TOKEN>' : '<TOKEN>';
      else if (CURL_SECRET_H.test(k)) val = '<ẨN>';
      parts.push('--header ' + q(k + ': ' + val));
    }
    const b = r.body;
    if (b && b.mode === 'raw' && b.raw) parts.push('--data-raw ' + q(maskForm(mask(String(b.raw)))));
    else if (b && b.mode === 'urlencoded' && b.urlencoded && b.urlencoded.each) b.urlencoded.each(x => { if (!x.disabled) parts.push('--data-urlencode ' + q(x.key + '=' + hide(x.key, x.value))); });
    else if (b && b.mode === 'formdata' && b.formdata && b.formdata.each) b.formdata.each(x => { if (!x.disabled) parts.push('--form ' + q(x.key + '=' + (x.type === 'file' ? '@' + (x.src || 'file') : hide(x.key, x.value)))); });
    let out = parts.join(' \\\n  ');
    if (out.length > CURL_MAX) out = out.slice(0, CURL_MAX) + `\n# ... (cắt bớt, tổng ${out.length} ký tự)`;
    return out;
  } catch (e) { return ''; }
}

module.exports = { toCurl };
