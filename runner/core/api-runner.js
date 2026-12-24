/* ApiRunner: nơi duy nhất gọi Newman để gửi request. */
'use strict';
const { applyOverrides } = require('./api-checks');
const { actualOf, expectedOf } = require('./api-result');
const { toCurl } = require('./curl');
const { itemKey, caseCode, isCheckStep } = require('../data/collection');
const { maskForm, mask } = require('../safety/mask');

let newman;
try { newman = require('newman'); } catch (e) {
  console.error('\n[LỖI] Chưa cài newman. Chạy lệnh: npm install   (trong thư mục runner) rồi chạy lại.\n');
  process.exit(1);
}

// ---------------- chạy newman ----------------
// opts (giống Collection Runner của Postman): iterations (lặp N lần), dataFile (đường dẫn file CSV/JSON dữ liệu, mỗi dòng 1 vòng),
// delay (ms nghỉ giữa các request), bail (dừng ở lỗi đầu tiên), timeout (ms chờ mỗi request)
// onItem({n, name, folder, code, iter, mark, asserts:[{name, ok, err}]}) sau mỗi request; trả về { promise, abort }
function newmanOptions(opts) {
  opts = opts || {}; const o = { timeoutRequest: Number(opts.timeout) > 0 ? Number(opts.timeout) : 120000 };
  if (opts.dataFile) o.iterationData = opts.dataFile;
  if (Number(opts.iterations) > 1) o.iterationCount = Math.min(1000, Number(opts.iterations));
  if (Number(opts.delay) > 0) o.delayRequest = Math.min(600000, Number(opts.delay));
  if (opts.bail) o.bail = true;
  return o;
}
function runNewman(col, env, folders, onItem, opts) {
  let runRef = null, aborted = false;
  const promise = new Promise((resolve, reject) => {
    const asById = new Map(); let n = 0; const allAs = new Map();
    if (opts && opts.overrides) col = applyOverrides(col, opts.overrides);
    const em = newman.run(Object.assign({ collection: col, environment: env, folder: folders && folders.length ? folders : undefined, reporters: [], insecure: true }, newmanOptions(opts)),
      (err, summary) => {
        if (err) return reject(err);
        const done = new Set((summary.run.executions || []).map(e => e.item.id));
        const skippedItems = [...allAs.values()].filter(x => !done.has(x.item.id));
        resolve(Object.assign(summary, { aborted, skippedItems }));
      });
    em.on('start', (err, a) => { runRef = a && a.run; if (aborted && runRef) runRef.abort(); });
    em.on('assertion', (err, a) => { if (!a || !a.item) return;
      const g = allAs.get(a.item.id) || { item: a.item, assertions: [], iteration: a.cursor ? a.cursor.iteration : 0 }; g.assertions.push({ assertion: a.assertion, skipped: !!a.skipped, error: err || undefined }); allAs.set(a.item.id, g); const l = asById.get(a.item.id) || []; l.push({ name: a.assertion, ok: !err && !a.skipped, skipped: !!a.skipped, err: err ? mask(err.message) : undefined }); asById.set(a.item.id, l); });
    const respById = new Map();
    em.on('request', (err, a) => { if (!a || !a.item) return; let body = ''; try { body = a.response && a.response.stream ? a.response.stream.toString('utf8') : ''; } catch (e) {}
      let method = '', url = '', reqBody = '';
      try { method = a.request.method || ''; url = String(a.request.url.toString()).split('?')[0]; } catch (e) {}   // bỏ query string (có thể chứa khoá)
      try { const b = a.request.body; reqBody = b ? (b.mode === 'raw' ? String(b.raw || '') : b.mode ? '(' + b.mode + ')' : '') : ''; } catch (e) {}
      respById.set(a.item.id, { code: a.response ? a.response.code : undefined, body, err: err ? err.message : undefined, method, url, ms: a.response ? a.response.responseTime : undefined, reqBody, curl: toCurl(a.request) }); });
    em.on('item', (err, a) => {
      n++; const id = a.item.id, as = asById.get(id) || []; asById.delete(id);
      const rq = respById.get(id); respById.delete(id);
      const check = isCheckStep(a.item.name), code0 = caseCode(a.item.name);
      const cyc = a.cursor && a.cursor.cycles > 1, iter = cyc ? a.cursor.iteration + 1 : 0;
      const desc = a.item.request && a.item.request.description;
      const expected = check ? '' : expectedOf(desc, as.map(x => ({ name: x.name })), code0);
      const actual = rq ? (check ? '' : actualOf(rq.code, rq.body, rq.err)) : (as.some(x => /BỎ QUA/.test(x.name)) ? 'Không chạy (BỎ QUA)' : '');
      let folder = []; try { let p = a.item.parent(); while (p && p.parent && p.parent()) { folder.unshift(p.name); p = p.parent(); } } catch (e) {}
      const fails = as.filter(x => !x.ok && !x.skipped).length + (rq && rq.err ? 1 : 0);
      // chi tiết request cho giao diện: không có header, thân request / response đã che mật khẩu / token và cắt ngắn
      const req = rq ? { path: itemKey(folder.join(' / '), a.item.name), method: rq.method, url: mask(rq.url), code: rq.code, ms: rq.ms, err: rq.err ? mask(rq.err) : undefined,
        reqBody: maskForm(mask(rq.reqBody)).slice(0, 4000), resBody: maskForm(mask(rq.body)).slice(0, 8000), curl: rq.curl } : null;
      if (onItem) onItem({ n, name: a.item.name, folder: folder.join(' / '), code: code0, iter, mark: fails ? 'fail' : (as.length ? 'pass' : 'wait'), fails, asserts: rq && rq.err ? as.concat([{ name: 'Gửi request', ok: false, err: mask(rq.err) }]) : as, check, expected, actual, req });
    });
  });
  return { promise, abort: () => { aborted = true; if (runRef) runRef.abort(); } };
}
// Ghi 1 báo cáo: chỉ 2 dạng .md và .html (+ latest.md / latest.html, + HTML riêng từng folder khi có nhiều folder).

module.exports = { newmanOptions, runNewman };
