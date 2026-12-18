/* Thư viện chung cho run_folder.js (dòng lệnh) và server.js (giao diện web). */
const fs = require('fs');
const path = require('path');
let newman;
try { newman = require('newman'); } catch (e) {
  console.error('\n[LỖI] Chưa cài newman. Chạy lệnh: npm install   (trong thư mục runner) rồi chạy lại.\n');
  process.exit(1);
}

const HERE = __dirname;
const AUTO = process.env.EASYPOS_DATA_DIR ? path.resolve(process.env.EASYPOS_DATA_DIR) : path.resolve(HERE, '..');   // thư mục chứa collection/environment (mặc định: thư mục cha của runner)
const OUT = path.join(AUTO, 'ketqua');
const CFG_FILE = path.join(HERE, 'config.json');
const SECRET_FILE = path.join(HERE, '.secrets.json');  // mật khẩu / dbToken lưu riêng trên máy, không gửi đi đâu
const SECRET_KEYS = ['password', 'dbToken'];
const MAX_BODY = 6000;

// ---------------- tiện ích ----------------
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
const slug = s => s.replace(/[^A-Za-z0-9_\-]+/g, '_').replace(/_+/g, '_').slice(0, 40).replace(/^_|_$/g, '');
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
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
const cut = s => (s && s.length > MAX_BODY) ? s.slice(0, MAX_BODY) + `... (cắt bớt, tổng ${s.length} ký tự)` : s;

// ---------------- cấu hình ----------------
function loadCfg() {
  let cfg = { collection: '', environment: '' };
  if (fs.existsSync(CFG_FILE)) cfg = Object.assign(cfg, readJson(CFG_FILE));
  const files = fs.readdirSync(AUTO);
  if (!cfg.collection || !fs.existsSync(path.join(AUTO, cfg.collection))) {
    cfg.collection = files.find(f => /easypos_banhang_core.*\.postman_collection\.json$/i.test(f)) || files.find(f => /\.postman_collection\.json$/i.test(f)) || '';
  }
  if (!cfg.environment || !fs.existsSync(path.join(AUTO, cfg.environment))) {
    cfg.environment = files.find(f => /easypos_banhang_dev_8082\.postman_environment\.json$/i.test(f)) || files.find(f => /\.postman_environment\.json$/i.test(f)) || '';
  }
  if (!cfg.collection) console.warn('[CẢNH BÁO] Chưa có file *.postman_collection.json trong ' + AUTO + ' – import trên giao diện hoặc chép file vào đó.');
  if (!cfg.environment) console.warn('[CẢNH BÁO] Chưa có file *.postman_environment.json trong ' + AUTO + ' – import trên giao diện hoặc chép file vào đó.');
  return cfg;
}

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
function buildReport(summary, meta) {
  const ex = (summary.run.executions || []).slice();
  // request bị bỏ qua bằng pm.execution.skipRequest() không có execution: thêm lại để báo cáo vẫn có case (trạng thái BỎ QUA)
  for (const x of (summary.skippedItems || [])) if (!ex.some(e => e.item.id === x.item.id)) ex.push({ item: x.item, assertions: x.assertions });
  // mỗi item có thể chạy nhiều lần (thử lại GET/DB) -> lấy lần cuối
  const lastByItem = new Map();
  ex.forEach(e => lastByItem.set(e.item.id, e));
  const order = [];
  ex.forEach(e => { if (!order.includes(e.item.id)) order.push(e.item.id); });
  const cases = new Map();
  for (const id of order) {
    const e = lastByItem.get(id);
    const item = e.item;
    let folder = []; try { let p = item.parent(); while (p && p.parent && p.parent()) { folder.unshift(p.name); p = p.parent(); } } catch (err) {}
    const code = caseCode(item.name);
    const key = folder.join(' / ') + '|' + code;
    if (!cases.has(key)) cases.set(key, { code, name: item.name, folder: folder.join(' / '), status: 'pass', steps: [] });
    const c = cases.get(key);
    const tries = ex.filter(x => x.item.id === id).length;
    const asserts = (e.assertions || []).map(a => ({ name: a.assertion, passed: !a.error && !a.skipped, skipped: !!a.skipped, error: a.error ? mask(a.error.message) : undefined }));
    let reqBody; try { reqBody = e.request && e.request.body && e.request.body.raw; } catch (err) {}
    let resBody; try { resBody = e.response && e.response.stream ? e.response.stream.toString('utf8') : undefined; } catch (err) {}
    const step = {
      name: item.name,
      method: e.request ? e.request.method : undefined,
      url: e.request ? mask(e.request.url.toString()) : undefined,
      httpStatus: e.response ? e.response.code : undefined,
      timeMs: e.response ? e.response.responseTime : undefined,
      tries,
      requestError: e.requestError ? mask(e.requestError.message) : undefined,
      description: item.request && item.request.description ? cut(mask(String(item.request.description.content || item.request.description))) : undefined,
      assertions: asserts,
      requestBody: cut(mask(reqBody)),
      responseBody: cut(mask(resBody)),
    };
    c.steps.push(step);
  }
  for (const c of cases.values()) {
    const all = c.steps.flatMap(s => s.assertions);
    const failed = all.filter(a => !a.passed && !a.skipped);
    const errReq = c.steps.some(s => s.requestError);
    if (failed.length || errReq) c.status = 'fail';
    else if (all.some(a => /BỎ QUA/.test(a.name))) c.status = 'skip';
    else if (all.some(a => /\[THĂM DÒ\]/.test(a.name))) c.status = 'probe';
    else if (!all.length) c.status = 'no-test';
    c.failed = failed.map(a => a.name + (a.error ? ' | ' + a.error : ''));
    const main = c.steps.find(st => !isCheckStep(st.name)) || c.steps[0];
    c.expected = main ? expectedOf(main.description, main.assertions, c.code) : '';
    if (c.status === 'probe') c.expected = c.expected ? c.expected + ' (THĂM DÒ: chỉ ghi nhận)' : 'THĂM DÒ: chỉ ghi nhận hành vi BE';
    const skipA = all.find(a => /BỎ QUA/.test(a.name));
    c.actual = main && main.httpStatus !== undefined ? actualOf(main.httpStatus, main.responseBody, main.requestError) : (skipA ? 'Không chạy – ' + skipA.name.replace('[' + c.code + ']', '').trim() : '');
    const chkFail = c.steps.filter(st => st !== main).flatMap(st => st.assertions.filter(a => !a.passed && !a.skipped));
    if (chkFail.length) c.actual += (c.actual ? ' | ' : '') + 'Kiểm tra sau khi tạo: ' + (chkFail[0].error || chkFail[0].name);
  }
  const list = [...cases.values()];
  const count = s => list.filter(c => c.status === s).length;
  return {
    run: Object.assign(meta, {
      totals: { cases: list.length, pass: count('pass'), fail: count('fail'), skip: count('skip'), probe: count('probe'), noTest: count('no-test'),
                requests: summary.run.stats.requests.total, assertions: summary.run.stats.assertions.total, assertionsFailed: summary.run.stats.assertions.failed },
    }),
    cases: list,
  };
}
function toMarkdown(rep) {
  const t = rep.run.totals;
  let md = `# Kết quả chạy: ${rep.run.label}\n\n- Thời gian: ${rep.run.start} → ${rep.run.end}\n- Collection: ${rep.run.collection}\n- Environment: ${rep.run.environment}\n- Folder: ${rep.run.folders.join(' ; ') || 'toàn bộ'}\n\n`;
  md += `| Tổng case | PASS | FAIL | BỎ QUA | THĂM DÒ |\n|---|---|---|---|---|\n| ${t.cases} | ${t.pass} | ${t.fail} | ${t.skip} | ${t.probe} |\n\n`;
  const fails = rep.cases.filter(c => c.status === 'fail');
  if (fails.length) {
    const cell = x => String(x || '').replace(/\|/g, '/').replace(/\n/g, ' ');
    md += `## Case FAIL (${fails.length})\n\n| Case | Folder | Kết quả mong muốn | Kết quả hiện tại | Chi tiết lỗi |\n|---|---|---|---|---|\n`;
    fails.forEach(c => { md += `| ${c.code} | ${c.folder} | ${cell(c.expected)} | ${cell(c.actual)} | ${cell(c.failed.join('<br>')).slice(0, 900)} |\n`; });
  } else md += 'Không có case FAIL.\n';
  const probes = rep.cases.filter(c => c.status === 'probe');
  if (probes.length) {
    md += `\n## Case THĂM DÒ (${probes.length})\n\n| Case | Kết quả |\n|---|---|\n`;
    probes.forEach(c => { const a = c.steps.flatMap(s => s.assertions).find(x => /\[THĂM DÒ\]/.test(x.name)); md += `| ${c.code} | ${(a ? a.name : '').replace(/\|/g, '/')} |\n`; });
  }
  return md;
}


// ---------------- báo cáo HTML ----------------
const esc = s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pretty = s => { if (!s) return ''; try { return JSON.stringify(JSON.parse(s), null, 2); } catch (e) { return s; } };
function toHtml(rep, title, cases) {
  cases = cases || rep.cases;
  const cnt = st => cases.filter(c => c.status === st).length;
  const ST = { pass: ['PASS', '#1a7f37'], fail: ['FAIL', '#cf222e'], skip: ['BỎ QUA', '#6e7781'], probe: ['THĂM DÒ', '#9a6700'], 'no-test': ['KHÔNG TEST', '#6e7781'] };
  const groups = {};
  cases.forEach(c => { (groups[c.folder || '(gốc)'] = groups[c.folder || '(gốc)'] || []).push(c); });
  let body = '';
  for (const [folder, list] of Object.entries(groups)) {
    const f = list.filter(c => c.status === 'fail').length;
    body += `<section class="folder"><h2>${esc(folder)} <span class="muted">(${list.length} case${f ? `, <b class="cfail">${f} FAIL</b>` : ''})</span></h2>`;
    list.forEach(c => {
      const [lab, col] = ST[c.status] || [c.status, '#555'];
      body += `<details class="case st-${c.status}" data-st="${c.status}" ${c.status === 'fail' ? 'open' : ''}><summary><span class="badge" style="background:${col}">${lab}</span> <b>${esc(c.code)}</b> ${esc(c.name.replace(c.code, '').trim())}</summary>`;
      body += `<table class="ea"><tr><th>Kết quả mong muốn</th><th>Kết quả hiện tại</th></tr><tr><td>${esc(c.expected || '(không ghi kỳ vọng)')}</td><td class="${c.status === 'fail' ? 'bad' : ''}">${esc(c.actual || '')}</td></tr></table>`;
      if (c.failed && c.failed.length) body += `<div class="errs"><b>Lý do FAIL:</b>${c.failed.map(x => `<div>✖ ${esc(x)}</div>`).join('')}</div>`;
      c.steps.forEach(s => {
        body += `<div class="step"><div class="sh"><code>${esc(s.method || '')}</code> ${esc(s.name)} <span class="muted">→ HTTP ${esc(s.httpStatus)} · ${esc(s.timeMs)} ms${s.tries > 1 ? ` · chạy ${s.tries} lần` : ''}</span></div>`;
        if (s.requestError) body += `<div class="errs">✖ Lỗi gửi request: ${esc(s.requestError)}</div>`;
        body += `<ul class="as">${s.assertions.map(a => `<li class="${a.skipped ? 'sk' : a.passed ? 'ok' : 'ko'}">${a.skipped ? '○' : a.passed ? '✔' : '✖'} ${esc(a.name)}${a.error ? `<div class="em">${esc(a.error)}</div>` : ''}</li>`).join('')}</ul>`;
        if (s.description) body += `<details><summary>Mô tả / kỳ vọng</summary><pre>${esc(s.description)}</pre></details>`;
        if (s.requestBody) body += `<details><summary>Request body</summary><pre>${esc(pretty(s.requestBody))}</pre></details>`;
        if (s.responseBody) body += `<details><summary>Response body</summary><pre>${esc(pretty(s.responseBody))}</pre></details>`;
        body += `<div class="muted url">${esc(s.url || '')}</div></div>`;
      });
      body += `</details>`;
    });
    body += `</section>`;
  }
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font:14px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;margin:24px;color:#1f2328;background:#f6f8fa}
h1{font-size:20px;margin:0 0 4px}h2{font-size:16px;margin:24px 0 8px}.muted{color:#656d76;font-weight:normal}
.meta{margin-bottom:12px}.cards{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}
.card{background:#fff;border:1px solid #d0d7de;border-radius:8px;padding:10px 16px;cursor:pointer;min-width:90px}.card b{font-size:22px;display:block}
.card.on{outline:2px solid #0969da}.tools{margin:8px 0 16px}input{padding:6px 10px;border:1px solid #d0d7de;border-radius:6px;width:320px}
details.case{background:#fff;border:1px solid #d0d7de;border-radius:8px;margin:6px 0;padding:6px 12px}
details.case>summary{cursor:pointer;padding:2px 0}.badge{color:#fff;border-radius:4px;padding:1px 6px;font-size:12px;font-weight:600}
.st-fail{border-left:4px solid #cf222e}.errs{background:#ffebe9;border-radius:6px;padding:6px 10px;margin:6px 0;color:#82071e;white-space:pre-wrap}
.step{border-top:1px dashed #d0d7de;margin-top:8px;padding-top:6px}.sh code{background:#eaeef2;border-radius:4px;padding:0 4px}
ul.as{margin:4px 0;padding-left:18px;list-style:none}li.ok{color:#1a7f37}li.ko{color:#cf222e}li.sk{color:#6e7781}.em{color:#82071e;margin-left:16px;white-space:pre-wrap}
pre{background:#f6f8fa;border:1px solid #d0d7de;border-radius:6px;padding:8px;overflow:auto;max-height:360px;font-size:12px}
.url{font-size:12px;word-break:break-all}
table.ea{width:100%;border-collapse:collapse;margin:8px 0;table-layout:fixed}table.ea th{background:#f6f8fa;text-align:left;font-size:12px;color:#656d76;padding:5px 8px;border:1px solid #d0d7de;width:50%}
table.ea td{padding:6px 8px;border:1px solid #d0d7de;vertical-align:top;white-space:pre-wrap;word-break:break-word}table.ea td.bad{background:#fff5f5;color:#82071e}.cfail{color:#cf222e}.hide{display:none}
</style></head><body>
<h1>${esc(title)}</h1>
<div class="meta muted">Chạy lúc ${esc(rep.run.start)} → ${esc(rep.run.end)} · Collection: ${esc(rep.run.collection)} · Environment: ${esc(rep.run.environment)}</div>
<div class="cards">
<div class="card on" data-f="all"><b>${cases.length}</b>Tổng case</div>
<div class="card" data-f="pass"><b style="color:#1a7f37">${cnt('pass')}</b>PASS</div>
<div class="card" data-f="fail"><b style="color:#cf222e">${cnt('fail')}</b>FAIL</div>
<div class="card" data-f="skip"><b style="color:#6e7781">${cnt('skip')}</b>BỎ QUA</div>
<div class="card" data-f="probe"><b style="color:#9a6700">${cnt('probe')}</b>THĂM DÒ</div>
</div>
<div class="tools"><input id="q" placeholder="Tìm theo mã case, tên, nội dung lỗi..."></div>
${body}
<script>
let F='all';const q=document.getElementById('q');
function apply(){const t=q.value.toLowerCase();document.querySelectorAll('details.case').forEach(d=>{const okF=F==='all'||d.dataset.st===F;const okQ=!t||d.textContent.toLowerCase().includes(t);d.classList.toggle('hide',!(okF&&okQ));});
document.querySelectorAll('section.folder').forEach(s=>s.classList.toggle('hide',!s.querySelector('details.case:not(.hide)')));}
document.querySelectorAll('.card').forEach(c=>c.onclick=()=>{document.querySelectorAll('.card').forEach(x=>x.classList.remove('on'));c.classList.add('on');F=c.dataset.f;apply();});
q.oninput=apply;
</script></body></html>`;
}

// ---------------- chạy newman ----------------
// onItem({n, name, folder, code, mark, asserts:[{name, ok, err}]}) sau mỗi request; trả về { promise, abort }
function runNewman(col, env, folders, onItem) {
  let runRef = null, aborted = false;
  const promise = new Promise((resolve, reject) => {
    const asById = new Map(); let n = 0; const seen = new Set(), allAs = new Map();
    const em = newman.run({ collection: col, environment: env, folder: folders && folders.length ? folders : undefined, reporters: [], timeoutRequest: 120000, insecure: true },
      (err, summary) => {
        if (err) return reject(err);
        const done = new Set((summary.run.executions || []).map(e => e.item.id));
        const skippedItems = [...allAs.values()].filter(x => !done.has(x.item.id));
        resolve(Object.assign(summary, { aborted, skippedItems }));
      });
    em.on('start', (err, a) => { runRef = a && a.run; if (aborted && runRef) runRef.abort(); });
    em.on('assertion', (err, a) => { if (!a || !a.item) return;
      const g = allAs.get(a.item.id) || { item: a.item, assertions: [] }; g.assertions.push({ assertion: a.assertion, skipped: !!a.skipped, error: err || undefined }); allAs.set(a.item.id, g); const l = asById.get(a.item.id) || []; l.push({ name: a.assertion, ok: !err && !a.skipped, skipped: !!a.skipped, err: err ? mask(err.message) : undefined }); asById.set(a.item.id, l); });
    const respById = new Map();
    em.on('request', (err, a) => { if (!a || !a.item) return; let body = ''; try { body = a.response && a.response.stream ? a.response.stream.toString('utf8') : ''; } catch (e) {}
      let method = '', url = '', reqBody = '';
      try { method = a.request.method || ''; url = String(a.request.url.toString()).split('?')[0]; } catch (e) {}   // bỏ query string (có thể chứa khoá)
      try { const b = a.request.body; reqBody = b ? (b.mode === 'raw' ? String(b.raw || '') : b.mode ? '(' + b.mode + ')' : '') : ''; } catch (e) {}
      respById.set(a.item.id, { code: a.response ? a.response.code : undefined, body, err: err ? err.message : undefined, method, url, ms: a.response ? a.response.responseTime : undefined, reqBody }); });
    em.on('item', (err, a) => {
      n++; const id = a.item.id, as = asById.get(id) || []; asById.delete(id);
      const rq = respById.get(id); respById.delete(id);
      const check = isCheckStep(a.item.name), code0 = caseCode(a.item.name);
      const desc = a.item.request && a.item.request.description;
      const expected = check ? '' : expectedOf(desc, as.map(x => ({ name: x.name })), code0);
      const actual = rq ? (check ? '' : actualOf(rq.code, rq.body, rq.err)) : (as.some(x => /BỎ QUA/.test(x.name)) ? 'Không chạy (BỎ QUA)' : '');
      let folder = []; try { let p = a.item.parent(); while (p && p.parent && p.parent()) { folder.unshift(p.name); p = p.parent(); } } catch (e) {}
      const fails = as.filter(x => !x.ok && !x.skipped).length;
      // chi tiết request cho giao diện: không có header, thân request / response đã che mật khẩu / token và cắt ngắn
      const req = rq ? { method: rq.method, url: mask(rq.url), code: rq.code, ms: rq.ms, err: rq.err ? mask(rq.err) : undefined,
        reqBody: maskForm(mask(rq.reqBody)).slice(0, 4000), resBody: maskForm(mask(rq.body)).slice(0, 8000) } : null;
      if (onItem) onItem({ n, name: a.item.name, folder: folder.join(' / '), code: code0, mark: fails ? 'fail' : (as.length ? 'pass' : 'wait'), fails, asserts: as, check, expected, actual, req });
    });
  });
  return { promise, abort: () => { aborted = true; if (runRef) runRef.abort(); } };
}
// Ghi 1 báo cáo (json/md/html + latest.* + HTML riêng từng folder khi có nhiều folder)
function writeRep(rep, label, folders) {
  fs.mkdirSync(OUT, { recursive: true });
  const base = path.join(OUT, `${stamp()}_${slug(label) || 'run'}`);
  fs.writeFileSync(base + '.json', JSON.stringify(rep, null, 2));
  fs.writeFileSync(base + '.md', toMarkdown(rep));
  fs.writeFileSync(base + '.html', toHtml(rep, 'Kết quả chạy: ' + label));
  ['json', 'md', 'html'].forEach(ext => fs.copyFileSync(base + '.' + ext, path.join(OUT, 'latest.' + ext)));
  const perFolder = [];
  if (folders.length > 1) folders.forEach(fn => {
    const list = rep.cases.filter(c => c.folder === fn || c.folder.startsWith(fn + ' / ') || c.folder.endsWith(' / ' + fn) || c.folder.includes(' / ' + fn + ' / '));
    if (!list.length) return;
    const f = base + '__' + slug(fn.split(' ')[0]) + '.html';
    fs.writeFileSync(f, toHtml(rep, 'Folder ' + fn, list)); perFolder.push(f);
  });
  return { rep, html: base + '.html', json: base + '.json', perFolder };
}
function writeReports(cfg, summary, label, folders, start) {
  const rep = buildReport(summary, { label, folders, collection: cfg.collection, environment: cfg.environment, start: start.toLocaleString('vi-VN'), end: new Date().toLocaleString('vi-VN'), aborted: !!summary.aborted });
  return writeRep(rep, label, folders);
}
// Gộp nhiều báo cáo (chạy song song từng folder) thành 1
function mergeReps(reps, meta) {
  const cases = reps.flatMap(r => r.cases);
  const count = s => cases.filter(c => c.status === s).length;
  const sum = k => reps.reduce((a, r) => a + (r.run.totals[k] || 0), 0);
  return { run: Object.assign(meta, { totals: { cases: cases.length, pass: count('pass'), fail: count('fail'), skip: count('skip'), probe: count('probe'), noTest: count('no-test'), requests: sum('requests'), assertions: sum('assertions'), assertionsFailed: sum('assertionsFailed') } }), cases };
}
// Đếm số case (theo mã case, bỏ _GET/_DB) trong từng folder để làm thanh tiến độ
function countCases(col) {
  const res = {};
  const walk = (items, top) => items.forEach(i => { if (i.item) walk(i.item, top || i.name); else { (res[top] = res[top] || new Set()).add(caseCode(i.name)); } });
  (col.item || []).forEach(f => { if (f.item) { walk(f.item, f.name); f.item.forEach(s => { if (s.item) walk(s.item, s.name); }); } });
  const out = {}; for (const k in res) out[k] = res[k].size; return out;
}
function applySecrets(env, secrets) {
  env = JSON.parse(JSON.stringify(env));
  for (const k of SECRET_KEYS) {
    if (!secrets[k]) continue;
    const v = (env.values || []).find(x => x.key === k);
    if (v) { if (!v.value) v.value = secrets[k]; } else (env.values = env.values || []).push({ key: k, value: secrets[k], enabled: true });
  }
  return env;
}
// ---------------- tự tìm các biến người dùng cần điền ----------------
// Quét collection theo đúng thứ tự chạy: biến nào được dùng ({{ten}} trong url/header/body/auth, hoặc đọc trong script)
// mà KHÔNG được request đứng trước tự set (pm.environment.set, setj('ten',...)...) thì người dùng phải điền.
const LABELS = {
  userID: 'Tài khoản đăng nhập', username: 'Tài khoản đăng nhập', password: 'Mật khẩu', companyId: 'Mã công ty (companyId)',
  dbToken: 'Token Query Studio (dbToken)', url_epos: 'Địa chỉ BE (url_epos)', dbApiUrl: 'Địa chỉ Query Studio (dbApiUrl)',
  user2: 'Tài khoản công ty 2', pass2: 'Mật khẩu công ty 2', com2: 'Mã công ty 2',
  typeTpl: 'Loại mẫu in dùng để test', kBillId: 'Id đơn để xem trước bản in', kType: 'Loại mẫu in của đơn kBillId',
  kBillId2: 'Id đơn loại khác (so sánh)', kType2: 'Loại mẫu in của đơn kBillId2', xDeviceId: 'Header X-DEVICE-ID',
};
const SECRET_RE = /pass(word|wd)?\d*$|^pass|password|pwd|token|secret|^authen|api[_-]?key|private[_-]?key|client[_-]?secret/i;
const isSecretKey = (k, v) => (v && v.type === 'secret') || SECRET_RE.test(k);
const STAGE = { pre: 0, req: 1, test: 2 };
const RE = {
  tpl: /\{\{([A-Za-z_][\w.\-]*)\}\}/g,
  pmGet: /pm\.(?:environment|variables|collectionVariables|globals|iterationData)\.get\(\s*['"`]([A-Za-z_][\w.\-]*)['"`]\s*\)/g,
  pmSet: /pm\.(?:environment|variables|collectionVariables|globals)\.set\(\s*['"`]([A-Za-z_][\w.\-]*)['"`]/g,
  fnSet: /(?:^|[^\w.$])set\w*\(\s*['"`]([A-Za-z_][\w.\-]*)['"`]/g,                         // hàm tự viết: setj('x', ...)
  fnGet: /(?:^|[^\w.$])([A-Za-z_$][\w$]*)\(\s*['"`]([A-Za-z_][\w.\-]*)['"`]\s*\)/g,        // hàm tự viết: env('x'), getj('x')
  preSet: /\.set\(\s*(?:['"]([A-Za-z_][\w.\-]*)['"]\s*\+|`([A-Za-z_][\w.\-]*)\$\{)/g,        // set('t1LRate' + i) / set(`t1LRate${i}`)
  arrSet: /\[((?:\s*['"][A-Za-z_][\w.\-]*['"]\s*,?)+)\]\s*\.forEach\(\s*\(?\s*([A-Za-z_$][\w$]*)\s*\)?\s*=>\s*\{?\s*pm\.\w+\.set\(\s*\2\b/g,   // ['a','b'].forEach(k => pm.environment.set(k, ...))
};
const scriptsOf = ev => (ev || []).filter(e => e && e.script).map(e => ({ stage: e.listen === 'test' ? 'test' : 'pre', code: [].concat(e.script.exec || []).join('\n') }));
// biến đọc trong script nhưng có giá trị dự phòng (x || 1, x ?? 1) hoặc chỉ dùng khi có (const a = get('x'); if (a) ...) => không bắt buộc
function optionalUse(code, m) {
  const after = code.slice(m.index + m[0].length);
  if (/^\s*(\|\||\?\?|[!=]==?)/.test(after)) return true;            // x || 1, x ?? 1, x === 'true'
  const start = m.index + m[0].search(/[A-Za-z_$]/);
  const before = code.slice(Math.max(0, start - 60), start);
  if (/if\s*\(\s*!?\s*(String\(|Number\()?$/.test(before)) return true;   // if (get('x')) ...
  const a = before.match(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*$/);
  return !!(a && new RegExp('if\\s*\\(\\s*' + a[1].replace(/\$/g, '\\$') + '\\s*[)&|]').test(after.slice(0, 400)));
}
function scanCollection(col, envKeys) {
  const uses = new Map(), sets = new Map(), login = new Set(), base = new Set(), prefixes = [];
  let idx = 0;
  const use = (k, name, stage, kind, optional) => {
    let u = uses.get(k);
    if (!u) uses.set(k, u = { idx, req: name, stage, count: 0, script: false, guarded: false, inField: false });
    u.count++; if (kind === 'field') u.inField = true; else if (optional) u.guarded = true; else u.script = true;
  };
  const set = (k, stage) => { if (!sets.has(k)) sets.set(k, { idx, stage }); };
  const scanScript = (code, name, stage) => {
    for (const m of code.matchAll(RE.pmSet)) set(m[1], stage);
    for (const m of code.matchAll(RE.fnSet)) set(m[1], stage);
    for (const m of code.matchAll(RE.preSet)) prefixes.push({ p: m[1] || m[2], idx, stage });
    for (const m of code.matchAll(RE.arrSet)) [...m[1].matchAll(/['"]([^'"]+)['"]/g)].forEach(x => set(x[1], stage));
    for (const m of code.matchAll(RE.pmGet)) use(m[1], name, stage, 'script', optionalUse(code, m));
    for (const m of code.matchAll(RE.fnGet)) if (!/^set/i.test(m[1]) && envKeys.has(m[2])) use(m[2], name, stage, 'script', optionalUse(code, m));
    for (const m of code.matchAll(RE.tpl)) use(m[1], name, stage, 'script', false);   // pm.variables.replaceIn('{{x}}')
  };
  const firstName = items => { for (const i of items || []) { if (i.item) { const n = firstName(i.item); if (n) return n; } else return i.name; } return ''; };
  (function walk(items, scope, auths) {
    for (const it of items || []) {
      if (it.item) {
        const fs0 = scriptsOf(it.event), nm = firstName(it.item);
        fs0.filter(s => s.stage === 'pre').forEach(s => scanScript(s.code, nm, 'pre'));
        walk(it.item, scope.concat(fs0), it.auth ? auths.concat(it.auth) : auths);
        fs0.filter(s => s.stage === 'test').forEach(s => scanScript(s.code, nm, 'test'));
        continue;
      }
      const own = scriptsOf(it.event);
      own.filter(s => s.stage === 'pre').forEach(s => scanScript(s.code, it.name, 'pre'));
      const r = Object.assign({}, it.request || {}); delete r.description;
      const field = JSON.stringify([r, r.auth ? null : auths[auths.length - 1] || null]);
      const fv = [...field.matchAll(RE.tpl)].map(m => m[1]);
      fv.forEach(k => use(k, it.name, 'req', 'field', false));
      const u = r.url, raw = typeof u === 'string' ? u : (u && u.raw) || '';
      const mb = raw.match(/^\{\{(\w+)\}\}/); if (mb) base.add(mb[1]);
      if (/login|authenticate|signin|sign-in|đăng nhập/i.test(it.name + ' ' + raw)) fv.forEach(k => login.add(k));
      own.filter(s => s.stage === 'test').forEach(s => scanScript(s.code, it.name, 'test'));
      idx++;
    }
  })(col.item, [], col.auth ? [col.auth] : []);
  // script cấp collection chạy trước mọi request: tính như dùng ở request đầu tiên
  const first = firstName(col.item);
  idx = 0; scriptsOf(col.event).forEach(s => scanScript(s.code, first + ' (script cấp collection)', s.stage));
  // biến được tự set trước lần dùng đầu tiên => không cần người dùng điền
  const before = (s, u) => !u || s.idx < u.idx || (s.idx === u.idx && STAGE[s.stage] <= STAGE[u.stage]);
  const auto = k => { const s = sets.get(k), u = uses.get(k);
    if (s && before(s, u)) return true;
    return prefixes.some(x => k.startsWith(x.p) && /^\d+$|^[A-Za-z]?\d*$/.test(k.slice(x.p.length)) && before(x, u)); };   // t1LRate0, t1LRate1...
  // bắt buộc: dùng trong url/header/body/auth, hoặc đọc trong script mà không lần nào kiểm tra có/không (if (x), x || mặc định, x === 'true')
  uses.forEach(u => { u.required = u.inField || (u.script && !u.guarded); });
  return { uses, sets, login, base, auto };
}
function detectFields(col, env, inputs, secrets) {
  inputs = inputs || {}; secrets = Object.assign({}, envSecrets(), secrets || {});
  const vals = {}; (env.values || []).forEach(v => { vals[v.key] = v; });
  const sc = scanCollection(col, new Set(Object.keys(vals)));
  const keys = [];
  const add = k => { if (k && !keys.includes(k)) keys.push(k); };
  sc.login.forEach(add); sc.base.forEach(add);          // tài khoản / mật khẩu / công ty, địa chỉ server: luôn hỏi
  sc.uses.forEach((u, k) => add(k));                    // mọi biến collection dùng
  const out = [];
  for (const k of keys) {
    if (sc.auto(k)) continue;                           // request trước tự sinh ra (Authen, id vừa tạo...)
    const v = vals[k] || {}, u = sc.uses.get(k), secret = isSecretKey(k, vals[k]);
    const fileVal = v.value === undefined || v.value === null ? '' : String(v.value);
    const own = inputs[k] !== undefined && inputs[k] !== null && String(inputs[k]) !== '';   // ô trống trong .inputs.json = dùng giá trị file
    const cur = secret ? (secrets[k] || fileVal) : (own ? String(inputs[k]) : fileVal);
    const has = !!cur.trim(), required = !!(u && u.required) || sc.login.has(k) || sc.base.has(k);
    const why = sc.login.has(k) ? 'đăng nhập' : sc.base.has(k) ? 'địa chỉ server' : !(k in vals) ? 'không có trong environment' : !fileVal.trim() ? 'trống trong environment' : 'collection dùng';
    const main = secret || sc.login.has(k) || sc.base.has(k) || !has || !fileVal.trim();
    out.push({
      key: k, label: LABELS[k] || k, secret, value: secret ? '' : cur, masked: secret && has ? '••••••' : '',
      has, required, group: main ? 'main' : 'other', why,
      block: required && !has && (secret || sc.login.has(k) || sc.base.has(k)),   // thiếu thì không cho chạy SETUP (đăng nhập / server / bí mật)
      usedIn: u ? u.req : '', useCount: u ? u.count : 0, inEnv: k in vals,
      fromFile: !!fileVal.trim(), saved: secret ? !!secrets[k] : own,
    });
  }
  // nhóm chính lên trước: bắt buộc mà thiếu → đăng nhập/server/bí mật → không bắt buộc; nhóm "khác" giữ thứ tự dùng
  const rank = f => f.group === 'other' ? 3 : (f.required && !f.has) ? 0 : f.required ? 1 : 2;
  return out.map((f, i) => [f, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]);
}
// Biến bí mật đang có giá trị ngay trong file environment (chỉ trả tên, không trả giá trị) – cảnh báo trước khi commit
const envSecretWarnings = env => (env.values || []).filter(v => isSecretKey(v.key, v) && v.value && !/^\{\{[^}]+\}\}$/.test(String(v.value).trim())).map(v => v.key);
// Biến môi trường hệ điều hành PM_<tên biến> (vd PM_password, PM_dbToken) – dùng khi chạy dòng lệnh / CI, không phải lưu file
function envSecrets() { const o = {}; Object.keys(process.env).forEach(k => { if (k.startsWith('PM_') && process.env[k]) o[k.slice(3)] = process.env[k]; }); return o; }
function applyInputs(env, inputs, secrets) {
  secrets = Object.assign({}, envSecrets(), secrets || {});
  env = JSON.parse(JSON.stringify(env)); env.values = env.values || [];
  const put = (k, val, force) => { if (val === undefined || val === null || val === '') return; const v = env.values.find(x => x.key === k); if (v) { if (force || !v.value) v.value = String(val); } else env.values.push({ key: k, value: String(val), enabled: true }); };
  Object.entries(inputs || {}).forEach(([k, v]) => put(k, v, true));
  Object.entries(secrets || {}).forEach(([k, v]) => put(k, v, true));   // mật khẩu người dùng nhập luôn thắng giá trị trong file
  return env;
}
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
const isCheckStep = name => /_(GET|DB)$/.test(String(name || '').split(' ')[0]);
const missingSecrets = (env, secrets) => SECRET_KEYS.filter(k => !((env.values || []).find(x => x.key === k && x.value)) && !secrets[k]);

// Folder "chạy mặc định" (chạy trước mọi lượt, để đăng nhập / chuẩn bị dữ liệu) – người dùng TỰ CHỌN trên giao diện,
// lưu ở config.json: "defaultFolders": { "<file collection>": ["SETUP_01 ...", "SP_SETUP ..."] } (theo thứ tự chạy).
// Chưa chọn = danh sách rỗng: không chạy folder mặc định nào, Run chạy thẳng với environment + biến đã nhập.
function defaultFolders(col, cfg) {
  const top = listFolders(col).filter(f => f.depth === 0).map(f => f.name);
  const own = cfg && cfg.defaultFolders && cfg.defaultFolders[cfg.collection];
  return { folders: Array.isArray(own) ? own.filter((n, i) => top.includes(n) && own.indexOf(n) === i) : [], custom: Array.isArray(own) };
}
module.exports = { defaultFolders, envSecrets, detectFields, scanCollection, envSecretWarnings, isSecretKey, applyInputs, expectedOf, actualOf, isCheckStep, HERE, AUTO, OUT, SECRET_FILE, SECRET_KEYS, readJson, loadCfg, listFolders, caseCode, buildReport, toMarkdown, toHtml, runNewman, writeReports, writeRep, mergeReps, countCases, applySecrets, missingSecrets, mask, esc };
