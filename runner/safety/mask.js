/* Che mật khẩu / token trong mọi chữ đưa ra giao diện và báo cáo. */
'use strict';

// che giá trị dạng form: password=...&token=...
const maskForm = s => String(s || '').replace(/("[^"]*(?:pass|pwd|token|secret|api[_-]?key)[^"]*"\s*:\s*")[^"]*(")/gi, '$1***$2').replace(/((?:pass(?:word|wd)?|pwd|token|secret|api[_-]?key)[\w-]*\s*[=:]\s*)[^&\s",}]+/gi, '$1***');
function mask(s) {
  if (s === undefined || s === null) return s;
  s = String(s);
  s = s.replace(/eyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}/g, '***TOKEN***');
  s = s.replace(/("password"\s*:\s*")[^"]*(")/gi, '$1***$2');
  s = s.replace(/("dbToken"\s*:\s*")[^"]*(")/gi, '$1***$2');
  s = s.replace(/(Bearer\s+)[A-Za-z0-9._\-]+/g, '$1***');
  return s;
}

module.exports = { maskForm, mask };
