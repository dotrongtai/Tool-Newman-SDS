/* Kiểm tra (assertion) người dùng đã sửa trên giao diện, lưu riêng, không đụng file collection. */
'use strict';
const fs = require('fs');
const { OV_FILE, readJson } = require('./paths');

// Lưu ở runner/sua-kiem-tra.json: { "<file collection>": { "<folder / ... / tên request>": { off: [tên kiểm tra], add: [{ kind, path, op, value }] } } }
// Người dùng chỉ chọn và điền trên form; tool tự sinh script khi chạy. Collection gốc giữ nguyên, import lại không mất phần đã sửa.
// File hỏng thì báo lỗi, không coi như trống: coi như trống thì lần lưu sau ghi đè mất hết phần đã sửa.
const loadOverridesAll = () => (fs.existsSync(OV_FILE) ? readJson(OV_FILE) || {} : {});
const loadOverrides = colFile => loadOverridesAll()[colFile] || {};
function saveOverrides(colFile, map) {
  const all = loadOverridesAll();
  const clean = {}; Object.entries(map || {}).forEach(([k, v]) => { if (v && ((v.off || []).length || (v.add || []).length)) clean[k] = { off: v.off || [], add: v.add || [] }; });
  if (Object.keys(clean).length) all[colFile] = clean; else delete all[colFile];
  fs.writeFileSync(OV_FILE, JSON.stringify(all, null, 2));
  return clean;
}
const overrideCount = ov => Object.keys(ov || {}).length;

module.exports = { loadOverrides, saveOverrides, overrideCount };
