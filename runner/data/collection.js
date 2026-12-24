/* Đọc collection: folder, case, folder chạy mặc định, file dữ liệu nhiều vòng. */
'use strict';
const fs = require('fs');

// ---------------- chọn folder ----------------
function listFolders(col) {
  const out = [];
  (col.item || []).forEach(f => {
    if (!f.item) return;
    out.push({ name: f.name, depth: 0 });
    f.item.forEach(s => { if (s.item) out.push({ name: s.name, depth: 1, parent: f.name }); });
  });
  return out;
}
// ---------------- gom kết quả theo case ----------------
function caseCode(name) {
  const code = String(name || '').split(' ')[0];
  return code.replace(/_(GET|DB)$/, '');
}
const itemKey = (folder, name) => (folder ? folder + ' / ' : '') + name;
const isCheckStep = name => /_(GET|DB)$/.test(String(name || '').split(' ')[0]);
// Đếm số case (theo mã case, bỏ _GET/_DB) trong từng folder để làm thanh tiến độ
function countCases(col) {
  const res = {};
  const walk = (items, top) => items.forEach(i => { if (i.item) walk(i.item, top || i.name); else { (res[top] = res[top] || new Set()).add(caseCode(i.name)); } });
  (col.item || []).forEach(f => { if (f.item) { walk(f.item, f.name); f.item.forEach(s => { if (s.item) walk(s.item, s.name); }); } });
  const out = {}; for (const k in res) out[k] = res[k].size; return out;
}

// Folder "chạy mặc định" (chạy trước mọi lượt, để đăng nhập / chuẩn bị dữ liệu) – người dùng TỰ CHỌN trên giao diện,
// lưu ở config.json: "defaultFolders": { "<file collection>": ["SETUP_01 ...", "SP_SETUP ..."] } (theo thứ tự chạy).
// Chưa chọn = danh sách rỗng: không chạy folder mặc định nào, Run chạy thẳng với environment + biến đã nhập.
function defaultFolders(col, cfg) {
  const top = listFolders(col).filter(f => f.depth === 0).map(f => f.name);
  const own = cfg && cfg.defaultFolders && cfg.defaultFolders[cfg.collection];
  return { folders: Array.isArray(own) ? own.filter((n, i) => top.includes(n) && own.indexOf(n) === i) : [], custom: Array.isArray(own) };
}
// Đọc file dữ liệu (CSV / JSON) để báo số dòng và tên cột; lỗi thì ném ra trước khi chạy
function readDataFile(file) {
  const txt = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').trim();
  if (/^[\[{]/.test(txt)) { const j = JSON.parse(txt); if (!Array.isArray(j)) throw new Error('File dữ liệu JSON phải là mảng [ {...}, {...} ]'); return { rows: j.length, columns: [...new Set(j.flatMap(r => Object.keys(r || {})))] }; }
  const lines = txt.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) throw new Error('File dữ liệu trống');
  return { rows: lines.length - 1, columns: lines[0].split(',').map(s => s.trim().replace(/^"|"$/g, '')) };
}

module.exports = { listFolders, caseCode, itemKey, isCheckStep, countCases, defaultFolders, readDataFile };
