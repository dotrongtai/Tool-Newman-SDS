/* Gom kết quả Newman theo case và ghi báo cáo (chỉ .md và .html). */
'use strict';
const fs = require('fs');
const path = require('path');
const { nguyenNhan } = require('../core/api-cause');
const { actualOf, expectedOf } = require('../core/api-result');
const { toCurl } = require('../core/curl');
const { caseCode, isCheckStep } = require('../data/collection');
const { OUT } = require('../data/paths');
const { toHtml } = require('./api-html');
const { toMarkdown } = require('./api-md');
const { caseKey, timMoc, compareRep } = require('./compare');
const { SLOW_MS } = require('./format');
const { maskForm, mask } = require('../safety/mask');

const MAX_BODY = 6000;
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
const slug = s => s.replace(/[^A-Za-z0-9_\-]+/g, '_').replace(/_+/g, '_').slice(0, 40).replace(/^_|_$/g, '');
const cut = s => (s && s.length > MAX_BODY) ? s.slice(0, MAX_BODY) + `... (cắt bớt, tổng ${s.length} ký tự)` : s;
const iterOf = e => (e && e.cursor && typeof e.cursor.iteration === 'number') ? e.cursor.iteration : 0;
function buildReport(summary, meta) {
  const ex = (summary.run.executions || []).slice();
  // request bị bỏ qua bằng pm.execution.skipRequest() không có execution: thêm lại để báo cáo vẫn có case (trạng thái BỎ QUA)
  for (const x of (summary.skippedItems || [])) if (!ex.some(e => e.item.id === x.item.id)) ex.push({ item: x.item, assertions: x.assertions, cursor: { iteration: x.iteration || 0 } });
  const multi = ex.some(e => iterOf(e) > 0 || (e.cursor && e.cursor.cycles > 1));   // chạy nhiều vòng lặp (Lặp N lần / file dữ liệu)
  // mỗi item có thể chạy nhiều lần (thử lại GET/DB) -> lấy lần cuối (trong cùng một vòng lặp)
  const xKey = e => e.item.id + '#' + iterOf(e);
  const lastByItem = new Map();
  ex.forEach(e => lastByItem.set(xKey(e), e));
  const order = [];
  ex.forEach(e => { const k = xKey(e); if (!order.includes(k)) order.push(k); });
  const cases = new Map(), goc = new Map();   // goc: dữ liệu chưa cắt ngắn của từng bước, chỉ dùng để đoán nguyên nhân FAIL
  for (const k of order) {
    const e = lastByItem.get(k);
    const item = e.item, iter = multi ? iterOf(e) + 1 : 0;
    let folder = []; try { let p = item.parent(); while (p && p.parent && p.parent()) { folder.unshift(p.name); p = p.parent(); } } catch (err) {}
    const code = caseCode(item.name);
    const c0 = { code, folder: folder.join(' / '), iter };
    const key = caseKey(c0);
    if (!cases.has(key)) cases.set(key, Object.assign(c0, { name: item.name, status: 'pass', steps: [] }));
    const c = cases.get(key);
    const tries = ex.filter(x => xKey(x) === k).length;
    const asserts = (e.assertions || []).map(a => ({ name: a.assertion, passed: !a.error && !a.skipped, skipped: !!a.skipped, error: a.error ? mask(a.error.message) : undefined }));
    let reqBody; try { reqBody = e.request && e.request.body && e.request.body.raw; } catch (err) {}
    let resBody; try { resBody = e.response && e.response.stream ? e.response.stream.toString('utf8') : undefined; } catch (err) {}
    c.steps.push({
      name: item.name,
      method: e.request ? e.request.method : undefined,
      url: e.request ? mask(e.request.url.toString()) : undefined,
      httpStatus: e.response ? e.response.code : undefined,
      timeMs: e.response ? e.response.responseTime : undefined,
      tries,
      requestError: e.requestError ? mask(e.requestError.message) : undefined,
      description: item.request && item.request.description ? cut(mask(String(item.request.description.content || item.request.description))) : undefined,
      assertions: asserts,
      requestBody: cut(maskForm(mask(reqBody))),
      curl: toCurl(e.request),
      responseBody: cut(maskForm(mask(resBody))),
    });
    const buoc = c.steps[c.steps.length - 1];
    goc.set(buoc, { ten: item.name, urlGoc: item.request && item.request.url ? item.request.url.toString() : '', request: e.request,
      http: buoc.httpStatus, body: resBody, loiGui: buoc.requestError, moTa: buoc.description, kiemTra: asserts });
  }
  for (const c of cases.values()) {
    const all = c.steps.flatMap(s => s.assertions);
    const failed = all.filter(a => !a.passed && !a.skipped);
    const errReq = c.steps.some(s => s.requestError);
    if (failed.length || errReq) c.status = 'fail';
    else if (all.some(a => /BỎ QUA/.test(a.name))) c.status = 'skip';
    else if (all.some(a => /\[THĂM DÒ\]/.test(a.name))) c.status = 'probe';
    else if (!all.length) c.status = 'no-test';
    c.failed = failed.map(a => a.name + (a.error ? ' | ' + a.error : '')).concat(c.steps.filter(s => s.requestError).map(s => 'Không gửi được request ' + s.name + ': ' + s.requestError));
    const main = c.steps.find(st => !isCheckStep(st.name)) || c.steps[0];
    c.expected = main ? expectedOf(main.description, main.assertions, c.code) : '';
    if (c.status === 'probe') c.expected = c.expected ? c.expected + ' (THĂM DÒ: chỉ ghi nhận)' : 'THĂM DÒ: chỉ ghi nhận hành vi BE';
    const skipA = all.find(a => /BỎ QUA/.test(a.name));
    c.actual = main && main.httpStatus !== undefined ? actualOf(main.httpStatus, main.responseBody, main.requestError) : (skipA ? 'Không chạy – ' + skipA.name.replace('[' + c.code + ']', '').trim() : (main && main.requestError ? 'Không gửi được request: ' + main.requestError : ''));
    const chkFail = c.steps.filter(st => st !== main).flatMap(st => st.assertions.filter(a => !a.passed && !a.skipped));
    if (chkFail.length) c.actual += (c.actual ? ' | ' : '') + 'Kiểm tra sau khi tạo: ' + (chkFail[0].error || chkFail[0].name);
    c.ms = c.steps.reduce((a, s) => a + (s.timeMs || 0), 0);
    if (c.status === 'fail') c.cause = nguyenNhan(c.steps.map(s => goc.get(s)));
  }
  const list = [...cases.values()];
  const tm = summary.run.timings || {};
  return finishRep(Object.assign(meta, { durationMs: tm.completed && tm.started ? tm.completed - tm.started : undefined,
    stats: { requests: summary.run.stats.requests.total, assertions: summary.run.stats.assertions.total, assertionsFailed: summary.run.stats.assertions.failed } }), list);
}
// tính tổng, request chậm nhất – dùng chung cho 1 lượt và cho báo cáo gộp nhiều folder
function finishRep(run, list) {
  const count = s => list.filter(c => c.status === s).length;
  const st = run.stats || {};
  const steps = list.flatMap(c => c.steps.map(s => ({ code: c.code, iter: c.iter, folder: c.folder, name: s.name, method: s.method, url: s.url, http: s.httpStatus, ms: s.timeMs || 0 })));
  const timed = steps.filter(s => s.ms > 0);
  run.totals = { cases: list.length, pass: count('pass'), fail: count('fail'), skip: count('skip'), probe: count('probe'), noTest: count('no-test'),
    requests: st.requests !== undefined ? st.requests : steps.length, assertions: st.assertions || 0, assertionsFailed: st.assertionsFailed || 0,
    avgMs: timed.length ? Math.round(timed.reduce((a, s) => a + s.ms, 0) / timed.length) : 0, slow: timed.filter(s => s.ms >= SLOW_MS).length };
  run.slowMs = SLOW_MS;
  run.slowest = timed.sort((a, b) => b.ms - a.ms).slice(0, 10);
  return { run, cases: list };
}
// Gộp nhiều báo cáo (chạy từng folder) thành 1
function mergeReps(reps, meta) {
  const sum = k => reps.reduce((a, r) => a + ((r.run.stats || {})[k] || 0), 0);
  const dur = reps.reduce((a, r) => a + (r.run.durationMs || 0), 0);
  return finishRep(Object.assign(meta, { durationMs: meta.durationMs || dur || undefined, stats: { requests: sum('requests'), assertions: sum('assertions'), assertionsFailed: sum('assertionsFailed') } }), reps.flatMap(r => r.cases));
}

// Trước khi ghi đè latest.html: so sánh với lần lưu trước (cùng collection, cùng environment) để đánh dấu MỚI FAIL / ĐÃ HẾT LỖI.
function writeRep(rep, label, folders) {
  fs.mkdirSync(OUT, { recursive: true });
  if (!rep.run.compare) compareRep(rep, timMoc(rep));
  const base = path.join(OUT, `${stamp()}_${slug(label) || 'run'}`);
  fs.writeFileSync(base + '.md', toMarkdown(rep));
  fs.writeFileSync(base + '.html', toHtml(rep, 'Kết quả chạy: ' + label));
  ['md', 'html'].forEach(ext => fs.copyFileSync(base + '.' + ext, path.join(OUT, 'latest.' + ext)));
  const perFolder = [];
  if (folders.length > 1) folders.forEach(fn => {
    const list = folderCases(rep, fn);
    if (!list.length) return;
    const f = base + '__' + slug(fn.split(' ')[0]) + '.html';
    fs.writeFileSync(f, toHtml(rep, 'Folder ' + fn, list)); perFolder.push(f);
  });
  return { rep, html: base + '.html', md: base + '.md', perFolder };
}
const folderCases = (rep, fn) => rep.cases.filter(c => c.folder === fn || c.folder.startsWith(fn + ' / ') || c.folder.endsWith(' / ' + fn) || c.folder.includes(' / ' + fn + ' / '));
function writeReports(cfg, summary, label, folders, start) {
  const rep = buildReport(summary, { label, folders, collection: cfg.collection, environment: cfg.environment, start: start.toLocaleString('vi-VN'), end: new Date().toLocaleString('vi-VN'), aborted: !!summary.aborted });
  return writeRep(rep, label, folders);
}

module.exports = { buildReport, mergeReps, writeRep, folderCases, writeReports };
