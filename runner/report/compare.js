/* So kết quả với lần lưu trước để đánh dấu MỚI FAIL / VẪN FAIL / ĐÃ HẾT LỖI. */
'use strict';
const fs = require('fs');
const path = require('path');
const { OUT } = require('../data/paths');

const caseKey = c => c.folder + '|' + c.code + (c.iter ? '|' + c.iter : '');
// ---------------- so sánh với lần lưu trước ----------------
// Báo cáo HTML nhúng sẵn trạng thái từng case (thẻ <script id="rep-data">), nên không cần file .json để so sánh.
const DATA_RE = /<script type="application\/json" id="rep-data">([\s\S]*?)<\/script>/;
function readRepData(file) {
  try { const m = fs.readFileSync(file, 'utf8').match(DATA_RE); return m ? JSON.parse(m[1]) : null; } catch (e) { return null; }
}
const latestData = () => readRepData(path.join(OUT, 'latest.html'));
const TOI_DA = 50;   // chỉ tìm trong 50 báo cáo gần nhất
const cungMoc = (rep, prev) => !!(prev && prev.run) && prev.run.collection === rep.run.collection && prev.run.environment === rep.run.environment;
// Mốc để so: báo cáo mới nhất cùng collection, cùng environment và có ít nhất 1 case trùng (lần lưu của folder khác thì không so được)
function timMoc(rep) {
  const co = new Set(rep.cases.map(caseKey)), hop = d => cungMoc(rep, d) && (d.cases || []).some(c => co.has(c.key));
  const moi = latestData(); if (hop(moi)) return moi;
  if (!fs.existsSync(OUT)) return null;
  // tên file bắt đầu bằng thời gian lưu; bỏ báo cáo riêng từng folder (có "__") vì không chứa dữ liệu để so
  const ds = fs.readdirSync(OUT).filter(f => /^\d{8}_\d{6}_.*\.html$/i.test(f) && !f.includes('__')).sort().reverse();
  let xet = 0;
  for (const f of ds) {
    const d = readRepData(path.join(OUT, f)); if (!d) continue;   // báo cáo UI, báo cáo đời cũ
    if (hop(d)) return d;
    if (++xet >= TOI_DA) break;
  }
  return null;
}
// Gắn xu hướng cho từng case: new-fail (lần trước PASS/khác, giờ FAIL), still-fail, fixed (lần trước FAIL, giờ hết), new (lần trước không có)
function compareRep(rep, prev) {
  rep.cases.forEach(c => { delete c.trend; delete c.prevStatus; });
  delete rep.run.compare; rep.run.chuaCoMoc = true;   // chưa có lần lưu nào để so: báo cáo ghi rõ, không hiện số mới FAIL
  if (!cungMoc(rep, prev)) return rep;
  const old = new Map((prev.cases || []).map(c => [c.key, c.status]));
  let newFail = 0, stillFail = 0, fixed = 0;
  rep.cases.forEach(c => {
    const p = old.get(caseKey(c)); if (p === undefined) return;
    c.prevStatus = p;
    if (c.status === 'fail') { if (p === 'fail') { c.trend = 'still-fail'; stillFail++; } else { c.trend = 'new-fail'; newFail++; } }
    else if (p === 'fail' && (c.status === 'pass' || c.status === 'probe')) { c.trend = 'fixed'; fixed++; }
  });
  const matched = rep.cases.filter(c => c.prevStatus).length;
  if (matched) delete rep.run.chuaCoMoc;
  if (matched) rep.run.compare = { label: prev.run.label, at: prev.run.end, newFail, stillFail, fixed, matched };
  return rep;
}
const slimData = rep => ({ run: { label: rep.run.label, collection: rep.run.collection, environment: rep.run.environment, start: rep.run.start, end: rep.run.end, totals: rep.run.totals },
  cases: rep.cases.map(c => ({ key: caseKey(c), code: c.code, folder: c.folder, iter: c.iter || 0, status: c.status })) });

module.exports = { caseKey, readRepData, latestData, timMoc, compareRep, slimData };
