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
const iterOf = e => (e && e.cursor && typeof e.cursor.iteration === 'number') ? e.cursor.iteration : 0;
const caseKey = c => c.folder + '|' + c.code + (c.iter ? '|' + c.iter : '');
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
  const cases = new Map();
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
  }
  const list = [...cases.values()];
  const tm = summary.run.timings || {};
  return finishRep(Object.assign(meta, { durationMs: tm.completed && tm.started ? tm.completed - tm.started : undefined,
    stats: { requests: summary.run.stats.requests.total, assertions: summary.run.stats.assertions.total, assertionsFailed: summary.run.stats.assertions.failed } }), list);
}
// tính tổng, request chậm nhất – dùng chung cho 1 lượt và cho báo cáo gộp nhiều folder
const SLOW_MS = Number(process.env.SLOW_MS || 3000);   // request chậm hơn ngưỡng này được đánh dấu trong báo cáo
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

// ---------------- so sánh với lần lưu trước ----------------
// Báo cáo HTML nhúng sẵn trạng thái từng case (thẻ <script id="rep-data">), nên không cần file .json để so sánh.
const DATA_RE = /<script type="application\/json" id="rep-data">([\s\S]*?)<\/script>/;
function readRepData(file) {
  try { const m = fs.readFileSync(file, 'utf8').match(DATA_RE); return m ? JSON.parse(m[1]) : null; } catch (e) { return null; }
}
const latestData = () => readRepData(path.join(OUT, 'latest.html'));
// Gắn xu hướng cho từng case: new-fail (lần trước PASS/khác, giờ FAIL), still-fail, fixed (lần trước FAIL, giờ hết), new (lần trước không có)
function compareRep(rep, prev) {
  rep.cases.forEach(c => { delete c.trend; delete c.prevStatus; });
  delete rep.run.compare;
  if (!prev || !prev.run || prev.run.collection !== rep.run.collection) return rep;
  const old = new Map((prev.cases || []).map(c => [c.key, c.status]));
  let newFail = 0, stillFail = 0, fixed = 0;
  rep.cases.forEach(c => {
    const p = old.get(caseKey(c)); if (p === undefined) return;
    c.prevStatus = p;
    if (c.status === 'fail') { if (p === 'fail') { c.trend = 'still-fail'; stillFail++; } else { c.trend = 'new-fail'; newFail++; } }
    else if (p === 'fail' && (c.status === 'pass' || c.status === 'probe')) { c.trend = 'fixed'; fixed++; }
  });
  const matched = rep.cases.filter(c => c.prevStatus).length;
  if (matched) rep.run.compare = { label: prev.run.label, at: prev.run.end, newFail, stillFail, fixed, matched };
  return rep;
}
const slimData = rep => ({ run: { label: rep.run.label, collection: rep.run.collection, environment: rep.run.environment, start: rep.run.start, end: rep.run.end, totals: rep.run.totals },
  cases: rep.cases.map(c => ({ key: caseKey(c), code: c.code, folder: c.folder, iter: c.iter || 0, status: c.status })) });

// ---------------- báo cáo Markdown ----------------
const ST_LABEL = { pass: 'PASS', fail: 'FAIL', skip: 'BỎ QUA', probe: 'THĂM DÒ', 'no-test': 'KHÔNG TEST' };
const TREND_LABEL = { 'new-fail': 'MỚI FAIL', 'still-fail': 'VẪN FAIL', fixed: 'ĐÃ HẾT LỖI' };
const fmtMs = ms => ms === undefined || ms === null ? '' : ms >= 60000 ? Math.floor(ms / 60000) + ' phút ' + Math.round((ms % 60000) / 1000) + ' giây' : ms >= 1000 ? (ms / 1000).toFixed(1) + ' giây' : ms + ' ms';
const caseTitle = c => c.code + (c.iter ? ' (vòng ' + c.iter + ')' : '');
const optText = o => { if (!o) return ''; const a = [];
  if (o.iterations > 1) a.push('lặp ' + o.iterations + ' lần'); if (o.dataFile) a.push('file dữ liệu ' + o.dataFile + (o.dataRows ? ' (' + o.dataRows + ' dòng)' : ''));
  if (o.delay) a.push('nghỉ ' + o.delay + ' ms giữa request'); if (o.bail) a.push('dừng ở lỗi đầu tiên'); if (o.timeout) a.push('timeout ' + Math.round(o.timeout / 1000) + ' giây');
  if (o.keepVars) a.push('giữ biến giữa các folder'); if (o.overrides) a.push('đã sửa kiểm tra ở ' + o.overrides + ' request'); return a.join(', '); };
function toMarkdown(rep) {
  const t = rep.run.totals, cell = x => String(x === undefined || x === null ? '' : x).replace(/\|/g, '/').replace(/\r?\n/g, ' ');
  const fence = (s, n) => { s = pretty(s || ''); if (s.length > n) s = s.slice(0, n) + '\n... (cắt bớt, xem báo cáo HTML)'; return '```json\n' + s.replace(/```/g, "'''") + '\n```\n'; };
  let md = `# Kết quả chạy: ${rep.run.label}\n\n`;
  md += `- Thời gian: ${rep.run.start} → ${rep.run.end}${rep.run.durationMs ? ' (' + fmtMs(rep.run.durationMs) + ')' : ''}\n- Collection: ${rep.run.collection}\n- Environment: ${rep.run.environment}\n- Folder: ${(rep.run.folders || []).join(' ; ') || 'toàn bộ'}\n`;
  if (optText(rep.run.options)) md += `- Tuỳ chọn chạy: ${optText(rep.run.options)}\n`;
  if (rep.run.aborted) md += `- **Lượt chạy bị dừng giữa chừng** – kết quả chưa đủ.\n`;
  md += `\n## Tổng quan\n\n| Tổng case | PASS | FAIL | BỎ QUA | THĂM DÒ | KHÔNG TEST | Request | Assertion lỗi | TB / request | Request chậm (≥ ${fmtMs(rep.run.slowMs)}) |\n|---|---|---|---|---|---|---|---|---|---|\n`;
  md += `| ${t.cases} | ${t.pass} | ${t.fail} | ${t.skip} | ${t.probe} | ${t.noTest || 0} | ${t.requests} | ${t.assertionsFailed}/${t.assertions} | ${fmtMs(t.avgMs)} | ${t.slow || 0} |\n\n`;
  const cmp = rep.run.compare;
  if (cmp) {
    md += `## So với lần lưu trước (${cmp.label}, ${cmp.at})\n\n- Mới FAIL: **${cmp.newFail}**${cmp.newFail ? ' – ' + rep.cases.filter(c => c.trend === 'new-fail').map(caseTitle).join(', ') : ''}\n`;
    md += `- Vẫn FAIL: ${cmp.stillFail}\n- Đã hết lỗi: ${cmp.fixed}${cmp.fixed ? ' – ' + rep.cases.filter(c => c.trend === 'fixed').map(caseTitle).join(', ') : ''}\n\n`;
  }
  const groups = {}; rep.cases.forEach(c => { (groups[c.folder || '(gốc)'] = groups[c.folder || '(gốc)'] || []).push(c); });
  if (Object.keys(groups).length > 1) {
    md += `## Theo folder\n\n| Folder | Case | PASS | FAIL | BỎ QUA | THĂM DÒ | Thời gian |\n|---|---|---|---|---|---|---|\n`;
    for (const [f, l] of Object.entries(groups)) { const n = s => l.filter(c => c.status === s).length; md += `| ${cell(f)} | ${l.length} | ${n('pass')} | ${n('fail')} | ${n('skip')} | ${n('probe')} | ${fmtMs(l.reduce((a, c) => a + (c.ms || 0), 0))} |\n`; }
    md += '\n';
  }
  const fails = rep.cases.filter(c => c.status === 'fail');
  md += `## Case FAIL (${fails.length})\n\n`;
  if (!fails.length) md += 'Không có case FAIL.\n\n';
  fails.forEach(c => {
    md += `### ${caseTitle(c)} – ${cell(c.name.replace(c.code, '').trim())}${c.trend ? ' `' + TREND_LABEL[c.trend] + '`' : ''}\n\n`;
    md += `- Folder: ${c.folder || '(gốc)'}\n- Kết quả mong muốn: ${cell(c.expected) || '(không ghi kỳ vọng)'}\n- Kết quả hiện tại: ${cell(c.actual)}\n`;
    if (c.failed.length) md += `- Lý do FAIL:\n${c.failed.map(x => '  - ' + cell(x).slice(0, 600)).join('\n')}\n`;
    const bad = c.steps.find(s => s.requestError || s.assertions.some(a => !a.passed && !a.skipped)) || c.steps[0];
    if (bad) {
      md += `- Request lỗi: \`${bad.method || ''} ${bad.url || ''}\` → HTTP ${bad.httpStatus === undefined ? '-' : bad.httpStatus} · ${fmtMs(bad.timeMs)}\n\n`;
      const mainS = c.steps.find(s => !isCheckStep(s.name)) || c.steps[0];
      const curlMd = (s, lab) => s && s.curl ? `${lab} (thay <TOKEN> bằng token thật rồi gửi lại):\n\n\`\`\`bash\n${s.curl.replace(/```/g, "'''")}\n\`\`\`\n\n` : '';
      if (mainS && mainS !== bad) md += curlMd(mainS, `cURL request chính \`${mainS.method || ''} ${cell(mainS.name)}\``);
      md += curlMd(bad, mainS && mainS !== bad ? `cURL request lỗi \`${bad.method || ''} ${cell(bad.name)}\`` : 'cURL');
      if (bad.requestBody) md += `Request body:\n\n${fence(bad.requestBody, 1500)}\n`;
      if (bad.responseBody) md += `Response body:\n\n${fence(bad.responseBody, 2500)}\n`;
    }
  });
  const probes = rep.cases.filter(c => c.status === 'probe');
  if (probes.length) {
    md += `## Case THĂM DÒ (${probes.length})\n\n| Case | Folder | Ghi nhận |\n|---|---|---|\n`;
    probes.forEach(c => { const a = c.steps.flatMap(s => s.assertions).find(x => /\[THĂM DÒ\]/.test(x.name)); md += `| ${cell(caseTitle(c))} | ${cell(c.folder)} | ${cell(a ? a.name : c.actual)} |\n`; });
    md += '\n';
  }
  if (rep.run.slowest && rep.run.slowest.length) {
    md += `## Request chậm nhất\n\n| Thời gian | Case | Request | HTTP |\n|---|---|---|---|\n`;
    rep.run.slowest.forEach(s => { md += `| ${fmtMs(s.ms)}${s.ms >= rep.run.slowMs ? ' ⚠' : ''} | ${cell(caseTitle(s))} | ${cell((s.method || '') + ' ' + s.name)} | ${s.http === undefined ? '' : s.http} |\n`; });
    md += '\n';
  }
  md += `## Tất cả case (${rep.cases.length})\n\n| # | Trạng thái | Case | Folder | HTTP | Thời gian | Kết quả hiện tại |\n|---|---|---|---|---|---|---|\n`;
  rep.cases.forEach((c, i) => { const m = c.steps.find(s => !isCheckStep(s.name)) || c.steps[0] || {};
    md += `| ${i + 1} | ${ST_LABEL[c.status] || c.status}${c.trend ? ' (' + TREND_LABEL[c.trend] + ')' : ''} | ${cell(caseTitle(c))} | ${cell(c.folder)} | ${m.httpStatus === undefined ? '' : m.httpStatus} | ${fmtMs(c.ms)} | ${cell(c.actual).slice(0, 200)} |\n`; });
  return md;
}


// ---------------- báo cáo HTML ----------------
const esc = s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pretty = s => { if (!s) return ''; try { return JSON.stringify(JSON.parse(s), null, 2); } catch (e) { return s; } };
function toHtml(rep, title, cases) {
  const part = !!cases;
  cases = cases || rep.cases;
  const cnt = st => cases.filter(c => c.status === st).length, tcnt = tr => cases.filter(c => c.trend === tr).length;
  const ST = { pass: ['PASS', '#1a7f37'], fail: ['FAIL', '#cf222e'], skip: ['BỎ QUA', '#6e7781'], probe: ['THĂM DÒ', '#9a6700'], 'no-test': ['KHÔNG TEST', '#6e7781'] };
  const TR = { 'new-fail': ['MỚI FAIL', '#cf222e'], 'still-fail': ['VẪN FAIL', '#9a6700'], fixed: ['ĐÃ HẾT LỖI', '#1a7f37'] };
  const groups = {};
  cases.forEach(c => { (groups[c.folder || '(gốc)'] = groups[c.folder || '(gốc)'] || []).push(c); });
  const slowMs = rep.run.slowMs || SLOW_MS;
  let body = '';
  for (const [folder, list] of Object.entries(groups)) {
    const f = list.filter(c => c.status === 'fail').length;
    body += `<section class="folder"><h2>${esc(folder)} <span class="muted">(${list.length} case${f ? `, <b class="cfail">${f} FAIL</b>` : ''} · ${esc(fmtMs(list.reduce((a, c) => a + (c.ms || 0), 0)))})</span></h2>`;
    list.forEach(c => {
      const [lab, col] = ST[c.status] || [c.status, '#555'];
      const tr = c.trend && TR[c.trend];
      body += `<details class="case st-${c.status}" data-st="${c.status}" data-tr="${c.trend || ''}" ${c.status === 'fail' ? 'open' : ''}><summary><span class="badge" style="background:${col}">${lab}</span>${tr ? ` <span class="badge" style="background:#fff;color:${tr[1]};border:1px solid ${tr[1]}">${tr[0]}</span>` : ''} <b>${esc(caseTitle(c))}</b> ${esc(c.name.replace(c.code, '').trim())} <span class="muted">· ${esc(fmtMs(c.ms))}</span></summary>`;
      body += `<table class="ea"><tr><th>Kết quả mong muốn</th><th>Kết quả hiện tại</th></tr><tr><td>${esc(c.expected || '(không ghi kỳ vọng)')}</td><td class="${c.status === 'fail' ? 'bad' : ''}">${esc(c.actual || '')}</td></tr></table>`;
      if (c.failed && c.failed.length) body += `<div class="errs"><b>Lý do FAIL:</b>${c.failed.map(x => `<div>✖ ${esc(x)}</div>`).join('')}</div>`;
      c.steps.forEach(s => {
        body += `<div class="step"><div class="sh"><code>${esc(s.method || '')}</code> ${esc(s.name)} <span class="muted">→ HTTP ${esc(s.httpStatus)} · <span class="${s.timeMs >= slowMs ? 'slow' : ''}">${esc(fmtMs(s.timeMs))}</span>${s.tries > 1 ? ` · chạy ${s.tries} lần` : ''}</span></div>`;
        if (s.requestError) body += `<div class="errs">✖ Lỗi gửi request: ${esc(s.requestError)}</div>`;
        body += `<ul class="as">${s.assertions.map(a => `<li class="${a.skipped ? 'sk' : a.passed ? 'ok' : 'ko'}">${a.skipped ? '○' : a.passed ? '✔' : '✖'} ${esc(a.name)}${a.error ? `<div class="em">${esc(a.error)}</div>` : ''}</li>`).join('')}</ul>`;
        if (s.description) body += `<details><summary>Mô tả / kỳ vọng</summary><pre>${esc(s.description)}</pre></details>`;
        if (s.requestBody) body += `<details><summary>Request body</summary><pre>${esc(pretty(s.requestBody))}</pre></details>`;
        if (s.responseBody) body += `<details><summary>Response body</summary><pre>${esc(pretty(s.responseBody))}</pre></details>`;
        if (s.curl) body += `<details class="cu"><summary>cURL</summary><button type="button" class="cp">Copy cURL</button> <span class="muted">thay &lt;TOKEN&gt; bằng token thật</span><pre>${esc(s.curl)}</pre></details>`;
        body += `<div class="muted url">${esc(s.url || '')}</div></div>`;
      });
      body += `</details>`;
    });
    body += `</section>`;
  }
  const cmp = rep.run.compare;
  const slow = (rep.run.slowest || []).filter(s => !part || cases.some(c => c.code === s.code && c.folder === s.folder));
  const slowHtml = slow.length ? `<details class="box"><summary><b>Request chậm nhất</b> <span class="muted">(TB ${esc(fmtMs(rep.run.totals.avgMs))} / request · ${rep.run.totals.slow || 0} request ≥ ${esc(fmtMs(slowMs))})</span></summary><table class="ea"><tr><th style="width:110px">Thời gian</th><th>Case</th><th>Request</th><th style="width:60px">HTTP</th></tr>${slow.map(s => `<tr><td class="${s.ms >= slowMs ? 'slow' : ''}">${esc(fmtMs(s.ms))}</td><td>${esc(caseTitle(s))}</td><td>${esc((s.method || '') + ' ' + s.name)}</td><td>${esc(s.http)}</td></tr>`).join('')}</table></details>` : '';
  const opt = optText(rep.run.options);
  // nhúng trạng thái từng case (không có body) để lần lưu sau so sánh được, thay cho file .json
  const data = part ? '' : `<script type="application/json" id="rep-data">${JSON.stringify(slimData(rep)).replace(/</g, '\\u003c')}</script>`;
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font:14px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;margin:24px;color:#1f2328;background:#f6f8fa}
h1{font-size:20px;margin:0 0 4px}h2{font-size:16px;margin:24px 0 8px}.muted{color:#656d76;font-weight:normal}
.meta{margin-bottom:12px}.cards{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}
.card{background:#fff;border:1px solid #d0d7de;border-radius:8px;padding:10px 16px;cursor:pointer;min-width:90px}.card b{font-size:22px;display:block}
.card.on{outline:2px solid #0969da}.tools{margin:8px 0 16px;display:flex;gap:8px;flex-wrap:wrap}input{padding:6px 10px;border:1px solid #d0d7de;border-radius:6px;width:320px}
button{padding:6px 10px;border:1px solid #d0d7de;border-radius:6px;background:#fff;cursor:pointer}
details.case,details.box{background:#fff;border:1px solid #d0d7de;border-radius:8px;margin:6px 0;padding:6px 12px}
details.case>summary,details.box>summary{cursor:pointer;padding:2px 0}.badge{color:#fff;border-radius:4px;padding:1px 6px;font-size:12px;font-weight:600}
.st-fail{border-left:4px solid #cf222e}.errs{background:#ffebe9;border-radius:6px;padding:6px 10px;margin:6px 0;color:#82071e;white-space:pre-wrap}
.step{border-top:1px dashed #d0d7de;margin-top:8px;padding-top:6px}.sh code{background:#eaeef2;border-radius:4px;padding:0 4px}
ul.as{margin:4px 0;padding-left:18px;list-style:none}li.ok{color:#1a7f37}li.ko{color:#cf222e}li.sk{color:#6e7781}.em{color:#82071e;margin-left:16px;white-space:pre-wrap}
pre{background:#f6f8fa;border:1px solid #d0d7de;border-radius:6px;padding:8px;overflow:auto;max-height:360px;font-size:12px}
.url{font-size:12px;word-break:break-all}.slow{color:#bc4c00;font-weight:600}.cmp{background:#fff;border:1px solid #d0d7de;border-radius:8px;padding:8px 12px;margin:8px 0}
table.ea{width:100%;border-collapse:collapse;margin:8px 0;table-layout:fixed}table.ea th{background:#f6f8fa;text-align:left;font-size:12px;color:#656d76;padding:5px 8px;border:1px solid #d0d7de}
table.ea td{padding:6px 8px;border:1px solid #d0d7de;vertical-align:top;white-space:pre-wrap;word-break:break-word}table.ea td.bad{background:#fff5f5;color:#82071e}.cfail{color:#cf222e}.hide{display:none}
</style></head><body>
<h1>${esc(title)}</h1>
<div class="meta muted">Chạy lúc ${esc(rep.run.start)} → ${esc(rep.run.end)}${rep.run.durationMs ? ' (' + esc(fmtMs(rep.run.durationMs)) + ')' : ''} · Collection: ${esc(rep.run.collection)} · Environment: ${esc(rep.run.environment)}${opt ? ' · ' + esc(opt) : ''}${rep.run.aborted ? ' · <b class="cfail">bị dừng giữa chừng</b>' : ''}</div>
${cmp ? `<div class="cmp">So với lần lưu trước (<b>${esc(cmp.label)}</b>, ${esc(cmp.at)}): <b class="cfail">${cmp.newFail} mới FAIL</b> · ${cmp.stillFail} vẫn FAIL · <b style="color:#1a7f37">${cmp.fixed} đã hết lỗi</b></div>` : ''}
<div class="cards">
<div class="card on" data-f="all"><b>${cases.length}</b>Tổng case</div>
<div class="card" data-f="pass"><b style="color:#1a7f37">${cnt('pass')}</b>PASS</div>
<div class="card" data-f="fail"><b style="color:#cf222e">${cnt('fail')}</b>FAIL</div>
${cmp ? `<div class="card" data-f="tr:new-fail"><b style="color:#cf222e">${tcnt('new-fail')}</b>Mới FAIL</div><div class="card" data-f="tr:fixed"><b style="color:#1a7f37">${tcnt('fixed')}</b>Đã hết lỗi</div>` : ''}
<div class="card" data-f="skip"><b style="color:#6e7781">${cnt('skip')}</b>BỎ QUA</div>
<div class="card" data-f="probe"><b style="color:#9a6700">${cnt('probe')}</b>THĂM DÒ</div>
</div>
${slowHtml}
<div class="tools"><input id="q" placeholder="Tìm theo mã case, tên, nội dung lỗi..."><button type="button" id="ex">Mở hết</button><button type="button" id="co">Thu gọn hết</button></div>
${body}
${data}
<script>
let F='all';const q=document.getElementById('q');
function apply(){const t=q.value.toLowerCase();document.querySelectorAll('details.case').forEach(d=>{const okF=F==='all'||(F.startsWith('tr:')?d.dataset.tr===F.slice(3):d.dataset.st===F);const okQ=!t||d.textContent.toLowerCase().includes(t);d.classList.toggle('hide',!(okF&&okQ));});
document.querySelectorAll('section.folder').forEach(s=>s.classList.toggle('hide',!s.querySelector('details.case:not(.hide)')));}
document.querySelectorAll('.card').forEach(c=>c.onclick=()=>{document.querySelectorAll('.card').forEach(x=>x.classList.remove('on'));c.classList.add('on');F=c.dataset.f;apply();});
q.oninput=apply;
document.getElementById('ex').onclick=()=>document.querySelectorAll('details.case:not(.hide)').forEach(d=>d.open=true);
document.getElementById('co').onclick=()=>document.querySelectorAll('details.case').forEach(d=>d.open=false);
document.addEventListener('click',e=>{const b=e.target.closest('.cp');if(!b)return;e.preventDefault();const t=b.parentElement.querySelector('pre').textContent;
const ok=()=>{b.textContent='Đã copy';setTimeout(()=>b.textContent='Copy cURL',1500);};
const fb=()=>{const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();try{document.execCommand('copy');ok();}catch(x){}a.remove();};
if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(t).then(ok,fb);else fb();});
</script></body></html>`;
}

// ---------------- sửa kiểm tra (assertion) trên giao diện, không đụng file collection ----------------
// Lưu ở runner/sua-kiem-tra.json: { "<file collection>": { "<folder / ... / tên request>": { off: [tên kiểm tra], add: [{ kind, path, op, value }] } } }
// Người dùng chỉ chọn và điền trên form; tool tự sinh script khi chạy. Collection gốc giữ nguyên, import lại không mất phần đã sửa.
const OV_FILE = path.join(HERE, 'sua-kiem-tra.json');
const OFF_TAG = ' (đã tắt trên tool)';
function loadOverridesAll() { try { return fs.existsSync(OV_FILE) ? readJson(OV_FILE) : {}; } catch (e) { return {}; } }
const loadOverrides = colFile => loadOverridesAll()[colFile] || {};
function saveOverrides(colFile, map) {
  const all = loadOverridesAll();
  const clean = {}; Object.entries(map || {}).forEach(([k, v]) => { if (v && ((v.off || []).length || (v.add || []).length)) clean[k] = { off: v.off || [], add: v.add || [] }; });
  if (Object.keys(clean).length) all[colFile] = clean; else delete all[colFile];
  fs.writeFileSync(OV_FILE, JSON.stringify(all, null, 2));
  return clean;
}
const itemKey = (folder, name) => (folder ? folder + ' / ' : '') + name;
// Các loại kiểm tra trên form (nhãn hiển thị cho người không viết code)
const CHECK_KINDS = {
  status: { label: 'Mã HTTP', ops: ['=', '≠', 'thuộc'] },
  field: { label: 'Trường trong response', ops: ['=', '≠', 'chứa', 'không chứa', '>', '≥', '<', '≤', 'có', 'không có', 'rỗng', 'không rỗng'] },
  body: { label: 'Nội dung response', ops: ['chứa', 'không chứa'] },
  time: { label: 'Thời gian phản hồi (ms)', ops: ['<', '≤'] },
  header: { label: 'Header response', ops: ['có', '=', 'chứa'] },
};
const NO_VALUE = ['có', 'không có', 'rỗng', 'không rỗng'];
function checkError(c) {
  const k = CHECK_KINDS[c && c.kind]; if (!k) return 'Chưa chọn loại kiểm tra';
  if (!k.ops.includes(c.op)) return 'Phép so sánh không hợp lệ';
  if ((c.kind === 'field' || c.kind === 'header') && !String(c.path || '').trim()) return c.kind === 'field' ? 'Chưa điền tên trường (vd data.id)' : 'Chưa điền tên header';
  if (!NO_VALUE.includes(c.op) && String(c.value === undefined ? '' : c.value).trim() === '' && c.kind !== 'field') return 'Chưa điền giá trị';
  if (c.kind === 'time' && !(Number(c.value) > 0)) return 'Thời gian phải là số ms lớn hơn 0';
  if (c.kind === 'status' && !String(c.value).split(/[,\s]+/).filter(Boolean).every(x => /^\d{3}$/.test(x))) return 'Mã HTTP phải là số 3 chữ số (nhiều mã cách nhau dấu phẩy)';
  return '';
}
const checkLabel = c => '[Sửa] ' + (c.kind === 'field' ? c.path : c.kind === 'header' ? 'header ' + c.path : CHECK_KINDS[c.kind].label) + ' ' + c.op + (NO_VALUE.includes(c.op) ? '' : ' ' + c.value);
// sinh 1 dòng pm.test từ kiểm tra trên form (giá trị đưa vào bằng JSON.stringify nên không chèn được code)
function checkScript(c) {
  const J = JSON.stringify, name = J(checkLabel(c));
  const helpers = 'function __v(s){s=String(s).trim();if(s===\'\')return \'\';try{return JSON.parse(s);}catch(e){return s;}}' +
    'function __get(o,p){return String(p).replace(/\\[(\\d+)\\]/g,\'.$1\').split(\'.\').filter(Boolean).reduce(function(a,k){return a==null?undefined:a[k];},o);}' +
    'function __eq(a,b){return JSON.stringify(a)===JSON.stringify(b)||String(a)===String(b);}' +
    'function __s(a){return typeof a===\'string\'?a:JSON.stringify(a);}function __ok(ok,m){if(!ok)throw new Error(m);}';
  let body;
  if (c.kind === 'status') body = `var codes=${J(String(c.value).split(/[,\s]+/).filter(Boolean).map(Number))};var ok=codes.indexOf(pm.response.code)>=0;__ok(${J(c.op)}==='≠'?!ok:ok,'HTTP '+pm.response.code);`;
  else if (c.kind === 'time') body = `var t=pm.response.responseTime,lim=${Number(c.value)};__ok(${J(c.op)}==='<'?t<lim:t<=lim,'thời gian '+t+' ms');`;
  else if (c.kind === 'body') body = `var has=pm.response.text().indexOf(${J(String(c.value))})>=0;__ok(${J(c.op)}==='chứa'?has:!has,'nội dung response '+(has?'có':'không có')+' '+${J(String(c.value))});`;
  else if (c.kind === 'header') body = `var h=pm.response.headers.get(${J(c.path)});var op=${J(c.op)},v=${J(String(c.value || ''))};var ok=op==='có'?h!==undefined&&h!==null:op==='='?String(h)===v:String(h||'').indexOf(v)>=0;__ok(ok,'header = '+h);`;
  else body = `var j;try{j=pm.response.json();}catch(e){throw new Error('Response không phải JSON');}var a=__get(j,${J(c.path)}),e=__v(${J(String(c.value === undefined ? '' : c.value))}),op=${J(c.op)},ok;
switch(op){case '=':ok=__eq(a,e);break;case '≠':ok=!__eq(a,e);break;case 'chứa':ok=__s(a).indexOf(String(e))>=0;break;case 'không chứa':ok=a===undefined||__s(a).indexOf(String(e))<0;break;
case '>':ok=Number(a)>Number(e);break;case '≥':ok=Number(a)>=Number(e);break;case '<':ok=Number(a)<Number(e);break;case '≤':ok=Number(a)<=Number(e);break;
case 'có':ok=a!==undefined;break;case 'không có':ok=a===undefined;break;case 'rỗng':ok=a===undefined||a===null||a===''||(Array.isArray(a)&&!a.length)||(typeof a==='object'&&!Object.keys(a).length);break;default:ok=!(a===undefined||a===null||a===''||(Array.isArray(a)&&!a.length)||(typeof a==='object'&&!Object.keys(a).length));}
__ok(ok,${J(c.path)}+' đang là '+(a===undefined?'(không có)':__s(a)));`;
  return `pm.test(${name},function(){${helpers}${body}});`;
}
// Áp phần sửa vào bản sao collection trước khi chạy
function applyOverrides(col, ov) {
  if (!ov || !Object.keys(ov).length) return col;
  col = JSON.parse(JSON.stringify(col));
  (function walk(items, folders) {
    for (const it of items || []) {
      if (it.item) { walk(it.item, folders.concat(it.name)); continue; }
      const o = ov[itemKey(folders.join(' / '), it.name)]; if (!o) continue;
      const pre = (o.off || []).length ? `(function(){var __off=${JSON.stringify(o.off)};var __t=pm.test;pm.test=function(n,f){if(__off.indexOf(n)>=0)return __t.skip(n+${JSON.stringify(OFF_TAG)},f);return __t.apply(this,arguments);};for(var k in __t){pm.test[k]=__t[k];}})();` : '';
      const add = (o.add || []).filter(c => !checkError(c)).map(checkScript);
      it.event = it.event || [];
      let ev = it.event.find(e => e.listen === 'test');
      if (!ev) { ev = { listen: 'test', script: { type: 'text/javascript', exec: [] } }; it.event.push(ev); }
      ev.script = Object.assign({}, ev.script); ev.script.exec = [].concat(pre ? [pre] : [], [].concat(ev.script.exec || []), add);
    }
  })(col.item, []);
  return col;
}
const overrideCount = ov => Object.keys(ov || {}).length;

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
// Đọc file dữ liệu (CSV / JSON) để báo số dòng và tên cột; lỗi thì ném ra trước khi chạy
function readDataFile(file) {
  const txt = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').trim();
  if (/^[\[{]/.test(txt)) { const j = JSON.parse(txt); if (!Array.isArray(j)) throw new Error('File dữ liệu JSON phải là mảng [ {...}, {...} ]'); return { rows: j.length, columns: [...new Set(j.flatMap(r => Object.keys(r || {})))] }; }
  const lines = txt.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) throw new Error('File dữ liệu trống');
  return { rows: lines.length - 1, columns: lines[0].split(',').map(s => s.trim().replace(/^"|"$/g, '')) };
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
// Trước khi ghi đè latest.html: so sánh với lần lưu trước (cùng collection) để đánh dấu MỚI FAIL / ĐÃ HẾT LỖI.
function writeRep(rep, label, folders) {
  fs.mkdirSync(OUT, { recursive: true });
  if (!rep.run.compare) compareRep(rep, latestData());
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
  let curName = '';
  const set = (k, stage) => { if (!sets.has(k)) sets.set(k, { idx, stage, name: curName }); };
  const scanScript = (code, name, stage) => {
    curName = name;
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
    // biến collection tự set ở request sau (vd Authen dùng trong header của chính request đăng nhập, set ở script test): không bắt buộc nhập
    const setLater = sc.sets.has(k) && !sc.base.has(k);
    const has = !!cur.trim(), required = !setLater && (!!(u && u.required) || sc.login.has(k) || sc.base.has(k));
    const why = setLater ? 'collection tự set ở request ' + (sc.sets.get(k).name || 'sau') : sc.login.has(k) ? 'đăng nhập' : sc.base.has(k) ? 'địa chỉ server' : !(k in vals) ? 'không có trong environment' : !fileVal.trim() ? 'trống trong environment' : 'collection dùng';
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
module.exports = { toCurl, loadOverrides, saveOverrides, applyOverrides, checkError, checkLabel, CHECK_KINDS, NO_VALUE, OFF_TAG, itemKey, overrideCount, compareRep, latestData, readRepData, folderCases, fmtMs, optText, readDataFile, newmanOptions, defaultFolders, envSecrets, detectFields, scanCollection, envSecretWarnings, isSecretKey, applyInputs, expectedOf, actualOf, isCheckStep, HERE, AUTO, OUT, SECRET_FILE, SECRET_KEYS, readJson, loadCfg, listFolders, caseCode, buildReport, toMarkdown, toHtml, runNewman, writeReports, writeRep, mergeReps, countCases, applySecrets, missingSecrets, mask, maskForm, esc };
