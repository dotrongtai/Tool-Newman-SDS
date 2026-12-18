#!/usr/bin/env node
/*
 * Giao diện web chạy test Postman theo folder (Newman). Mở bằng chay_test.bat → trình duyệt http://localhost:8765
 * - Nhập mật khẩu + dbToken (lưu ở runner\.secrets.json nếu chọn ghi nhớ)
 * - Tự chạy SETUP_01 + SP_SETUP, sau đó chọn folder để chạy, xem PASS/FAIL trực tiếp
 * - Báo cáo ghi ở Automation\ketqua (html cho người, json cho Claude)
 * Server chỉ nghe trên 127.0.0.1 (máy bạn), không mở ra mạng ngoài.
 */
if (Number(process.versions.node.split('.')[0]) < 16) { console.error('[LỖI] Cần Node.js 16 trở lên (đang dùng ' + process.version + '). Tải bản LTS tại https://nodejs.org'); process.exit(1); }
const http = require('http');
const fs = require('fs');
const path = require('path');
const L = require('./lib');

const PORT0 = Number(process.env.PORT || 8765);   // đổi cổng: đặt biến môi trường PORT
let cfg, col, envBase, secrets = {}, inputsAll = {}, setupEnv = null;
const INPUT_FILE = path.join(L.HERE, '.inputs.json');   // giá trị nhập tay không bí mật (tài khoản, công ty...) theo từng file environment
const doneFolders = new Map();                 // folder đã chạy trong phiên này -> { totals, at }
const inputsOf = () => inputsAll[cfg.environment] || {};
const fullEnv = () => L.applyInputs(envBase, inputsOf(), secrets);
const fields = () => L.detectFields(col, envBase, inputsOf(), secrets);
const missing = () => fields().filter(f => f.block).map(f => f.key);          // thiếu thì chặn SETUP (đăng nhập, server, mật khẩu/token)
const emptyRequired = fl => fl.filter(f => f.required && !f.has && !f.block).map(f => f.key);   // thiếu thì chỉ case dùng biến đó lỗi
let setupInfo = { status: 'idle' };           // idle | running | done | failed
let job = null;                                // lần chạy hiện tại (cả SETUP và folder)
const history = [];                            // các lần chạy đã xong
const results = new Map();                     // kết quả trong bộ nhớ, chỉ ghi ra ketqua khi bấm Lưu (id -> {rep, label, folders, saved})
function keepResult(id, rep, label, folders) {
  results.set(String(id), { rep, label, folders, saved: null });
  while (results.size > 30) results.delete(results.keys().next().value);
}
const previewUrl = (id, folder) => '/preview/' + id + (folder ? '?folder=' + encodeURIComponent(folder) : '');
const folderCases = (rep, fn) => rep.cases.filter(c => c.folder === fn || c.folder.startsWith(fn + ' / ') || c.folder.endsWith(' / ' + fn) || c.folder.includes(' / ' + fn + ' / '));
const clients = new Set();

function loadAll() {
  cfg = L.loadCfg();
  col = cfg.collection ? L.readJson(path.join(L.AUTO, cfg.collection)) : { info: { name: '' }, item: [] };
  envBase = cfg.environment ? L.readJson(path.join(L.AUTO, cfg.environment)) : { name: '', values: [] };
  if (fs.existsSync(L.SECRET_FILE)) { try { secrets = Object.assign({}, L.readJson(L.SECRET_FILE), secrets); } catch (e) {} }
  if (fs.existsSync(INPUT_FILE)) { try { inputsAll = L.readJson(INPUT_FILE); } catch (e) {} }
  doneFolders.clear();
}
// ghi config.json: giữ nguyên các khoá khác (defaultFolders...) đang có trong file
function writeCfg() {
  const f = path.join(L.HERE, 'config.json'); let old = {};
  try { if (fs.existsSync(f)) old = L.readJson(f); } catch (e) {}
  const out = Object.assign({}, old, { collection: cfg.collection, environment: cfg.environment });
  if (cfg.defaultFolders && Object.keys(cfg.defaultFolders).length) out.defaultFolders = cfg.defaultFolders; else delete out.defaultFolders;
  fs.writeFileSync(f, JSON.stringify(out, null, 2));
}
const defs = () => L.defaultFolders(col, cfg);   // { folders: [...theo thứ tự chạy], custom: người dùng đã tự chọn? }
const isDefault = (f, list) => list.includes(f.name) || (!!f.parent && list.includes(f.parent));
function listFiles() {
  const fl = fs.readdirSync(L.AUTO);
  return { collections: fl.filter(f => /\.postman_collection\.json$/i.test(f)), environments: fl.filter(f => /\.postman_environment\.json$/i.test(f)) };
}
const safeName = (n, kind) => {
  n = path.basename(String(n || '')).replace(/[^\w.\- ()]+/g, '_');
  const ext = kind === 'collection' ? '.postman_collection.json' : '.postman_environment.json';
  if (!n.toLowerCase().endsWith(ext)) n = n.replace(/\.json$/i, '') + ext;
  return n;
};
loadAll();

const send = (res, code, body, type) => { res.writeHead(code, { 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const emit = ev => { const s = 'data: ' + JSON.stringify(ev) + '\n\n'; clients.forEach(c => c.write(s)); };
const readBody = req => new Promise(r => { let b = ''; req.setEncoding('utf8'); req.on('data', d => b += d); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch (e) { r({}); } }); });
const reportUrl = f => f ? '/reports/' + encodeURIComponent(path.basename(f)) : null;

function state() {
  const folders = L.listFolders(col), counts = L.countCases(col), fl = fields(), d = defs();
  return {
    collection: cfg.collection, environment: cfg.environment,
    envInfo: Object.fromEntries((fullEnv().values || []).filter(v => ['userID', 'companyId', 'url_epos'].includes(v.key)).map(v => [v.key, v.value])),
    fields: fl, missingSecrets: fl.filter(f => f.block).map(f => f.key), emptyRequired: emptyRequired(fl), files: listFiles(),
    envWarnings: L.envSecretWarnings(envBase),   // tên biến bí mật đang có giá trị ngay trong file environment (không trả giá trị)
    collectionName: (col.info && col.info.name) || '', envName: envBase.name || '',
    doneFolders: Object.fromEntries(doneFolders),
    folders: folders.map(f => Object.assign({}, f, { cases: counts[f.name] || 0, setup: isDefault(f, d.folders) })),
    defaultFolders: d.folders,
    setup: setupInfo, job: job && publicJob(job), history,
  };
}
const publicJob = j => ({ id: j.id, kind: j.kind, label: j.label, folders: j.folders, total: j.total, done: j.cases.filter(c => c.final).length, status: j.status, startedAt: j.startedAt, endedAt: j.endedAt, totals: j.totals, cases: j.cases.map(slim), html: j.html, perFolder: j.perFolder, concurrency: j.concurrency, saved: (results.get(String(j.id)) || {}).saved || null });

// ---- theo dõi trạng thái case trực tiếp từ từng request ----
function caseStatus(as) {
  if (as.some(a => !a.ok && !a.skipped)) return 'fail';
  if (as.some(a => /BỎ QUA/.test(a.name))) return 'skip';
  if (as.some(a => /\[THĂM DÒ\]/.test(a.name))) return 'probe';
  return as.length ? 'pass' : 'no-test';
}
function makeTracker(j, worker) {
  let cur = null;
  const finalize = () => {
    if (!cur) return;
    cur.status = caseStatus(cur.asserts); cur.final = true; cur.ms = Date.now() - cur.t0;
    const f = cur.asserts.find(a => !a.ok && !a.skipped); cur.err = f ? (f.name + (f.err ? ' | ' + f.err : '')).slice(0, 500) : '';
    const probe = cur.asserts.find(a => /\[THĂM DÒ\]/.test(a.name)); if (probe && cur.status === 'probe') cur.err = probe.name.slice(0, 300);
    const skip = cur.asserts.find(a => /BỎ QUA/.test(a.name)); if (skip && cur.status === 'skip') cur.err = skip.name.slice(0, 300);
    tally(j); emit({ t: 'case', jobId: j.id, c: slim(cur), done: j.cases.filter(c => c.final).length, totals: j.totals });
    cur = null;
  };
  return {
    item(it) {
      const key = it.folder + '|' + it.code;
      if (!cur || cur.key !== key) {
        finalize();
        j.caseMap = j.caseMap || new Map();
        const old = j.caseMap.get(key);
        if (old) { cur = old; cur.status = 'running'; cur.final = false; cur.t0 = Date.now() - (cur.ms || 0); }   // bước kiểm _GET/_DB dồn cuối folder: nhập lại vào case đã tạo đơn
        else { cur = { key, code: it.code, name: it.name, folder: it.folder, status: 'running', asserts: [], steps: 0, t0: Date.now(), final: false }; j.cases.push(cur); j.caseMap.set(key, cur); }
        emit({ t: 'case', jobId: j.id, c: slim(cur), done: j.cases.filter(c => c.final).length, totals: j.totals });
      }
      cur.steps++;
      if (!it.check && it.expected !== undefined && !cur.expected) cur.expected = it.expected;
      if (!it.check && it.actual) cur.actual = it.actual;
      if (it.mark !== 'wait') cur.asserts.push(...it.asserts);   // lần chờ thử lại không có assertion
      if (it.req) {   // chi tiết từng request (xem ở panel bên phải); giữ tối đa 30 request mỗi case
        cur.reqs = cur.reqs || []; if (cur.reqs.length < 30) cur.reqs.push(Object.assign({ name: it.name, check: !!it.check, mark: it.mark, asserts: it.asserts }, it.req));
        if (!it.check) { cur.method = it.req.method; cur.http = it.req.code; }
      }
      emit({ t: 'item', jobId: j.id, key, name: it.name, mark: it.mark, worker });
    },
    end: finalize,
  };
}
const slim = c => ({ key: c.key, code: c.code, name: c.name, folder: c.folder, status: c.status, err: c.err || '', ms: c.ms, steps: c.steps, expected: c.expected || '', actual: c.actual || '', method: c.method || '', http: c.http });
function tally(j) {
  const f = j.cases.filter(c => c.final), n = s => f.filter(c => c.status === s).length;
  j.totals = { pass: n('pass'), fail: n('fail'), skip: n('skip'), probe: n('probe'), noTest: n('no-test'), done: f.length };
}

// ---- chạy SETUP ----
async function runSetup() {
  if (job && job.status === 'running') throw new Error('Đang có lượt chạy, đợi xong hoặc bấm Dừng.');
  const miss = missing(); if (miss.length) throw new Error('Chưa nhập ' + miss.join(', '));
  if (!cfg.collection) throw new Error('Chưa có collection. Bấm 📂 Import để chọn file.');
  const setup = defs().folders;   // folder chạy mặc định, theo thứ tự người dùng chọn
  if (!setup.length) {   // không có folder chạy mặc định: dùng thẳng environment + biến đã nhập
    setupEnv = fullEnv(); setupInfo = { status: 'done', totals: { pass: 0, fail: 0, skip: 0, probe: 0 }, at: new Date().toLocaleTimeString('vi-VN') };
    emit({ t: 'setup', setup: setupInfo }); return;
  }
  const counts = L.countCases(col);
  const j = job = { id: Date.now(), kind: 'setup', label: 'SETUP', folders: setup, total: setup.reduce((a, f) => a + (counts[f] || 0), 0), cases: [], status: 'running', startedAt: Date.now(), totals: {}, concurrency: 1 };
  setupInfo = { status: 'running' }; emit({ t: 'job', job: publicJob(j) }); emit({ t: 'setup', setup: setupInfo });
  const tr = makeTracker(j, 1);
  const r = L.runNewman(col, fullEnv(), setup, it => tr.item(it)); j.abort = r.abort;
  const st = new Date();
  try {
    const sum = await r.promise; tr.end();
    setupEnv = sum.environment.toJSON();
    const rep = L.buildReport(sum, { label: 'SETUP', folders: setup, collection: cfg.collection, environment: cfg.environment, start: st.toLocaleString('vi-VN'), end: new Date().toLocaleString('vi-VN'), aborted: !!sum.aborted });
    const o = { rep }; keepResult(j.id, rep, 'SETUP', setup);
    j.status = sum.aborted ? 'stopped' : 'done'; j.endedAt = Date.now(); j.html = previewUrl(j.id);
    setupInfo = { status: o.rep.run.totals.fail ? 'failed' : (sum.aborted ? 'idle' : 'done'), totals: o.rep.run.totals, html: j.html, at: new Date().toLocaleTimeString('vi-VN') };
    if (sum.aborted) setupEnv = null;
    else setup.forEach(f => doneFolders.set(f, { totals: L.mergeReps([rep], {}).run.totals, at: new Date().toLocaleTimeString('vi-VN') }));
    history.unshift({ id: j.id, label: 'SETUP', at: new Date().toLocaleString('vi-VN'), totals: o.rep.run.totals, html: j.html, ms: j.endedAt - j.startedAt, saved: null });
  } catch (e) { tr.end(); j.status = 'error'; j.error = e.message; setupInfo = { status: 'failed', error: e.message }; }
  emit({ t: 'done', job: publicJob(j) }); emit({ t: 'setup', setup: setupInfo });
}

// ---- chạy folder (song song tối đa N folder) ----
async function runFolders(folders, concurrency) {
  if (job && job.status === 'running') throw new Error('Đang có lượt chạy, đợi xong hoặc bấm Dừng.');
  if (!setupEnv && !defs().folders.length) {   // không có folder chạy mặc định: chạy thẳng với environment + biến đã nhập
    const miss = missing(); if (miss.length) throw new Error('Chưa nhập ' + miss.join(', '));
    setupEnv = fullEnv();
  }
  if (!setupEnv) throw new Error('Chưa chạy xong các folder chạy mặc định (bấm "Chạy mặc định").');
  const counts = L.countCases(col);
  const all = L.listFolders(col);
  folders = folders.filter(f => all.some(x => x.name === f));
  // chọn folder cha thì bỏ folder con trùng
  folders = folders.filter(f => { const x = all.find(y => y.name === f); return !(x.parent && folders.includes(x.parent)); });
  if (!folders.length) throw new Error('Chưa chọn folder.');
  concurrency = Math.max(1, Math.min(4, Number(concurrency) || 1));
  const label = folders.length > 3 ? folders.length + '_folder' : folders.map(n => n.split(' ')[0]).join('+');
  const j = job = { id: Date.now(), kind: 'run', label, folders, total: folders.reduce((a, f) => a + (counts[f] || 0), 0), cases: [], status: 'running', startedAt: Date.now(), totals: {}, concurrency, aborts: [] };
  j.abort = () => { j.stopReq = true; j.aborts.forEach(a => a()); };
  emit({ t: 'job', job: publicJob(j) });
  const st = new Date(), reps = [], queue = folders.slice();
  const worker = async (w) => {
    while (queue.length && !j.stopReq) {
      const f = queue.shift(); const tr = makeTracker(j, w);
      const r = L.runNewman(col, JSON.parse(JSON.stringify(setupEnv)), [f], it => tr.item(it)); j.aborts.push(r.abort);
      try {
        const sum = await r.promise; tr.end(); const rp = L.buildReport(sum, {}); reps.push({ f, rep: rp });
        if (!sum.aborted) { const info = { totals: rp.run.totals, at: new Date().toLocaleTimeString('vi-VN') }; doneFolders.set(f, info); emit({ t: 'folderDone', name: f, info }); }
      }
      catch (e) { tr.end(); emit({ t: 'log', msg: 'Lỗi chạy ' + f + ': ' + e.message }); }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, (_, i) => worker(i + 1)));
  reps.sort((a, b) => folders.indexOf(a.f) - folders.indexOf(b.f));
  const merged = L.mergeReps(reps.map(x => x.rep), { label, folders, collection: cfg.collection, environment: cfg.environment, start: st.toLocaleString('vi-VN'), end: new Date().toLocaleString('vi-VN'), aborted: !!j.stopReq });
  keepResult(j.id, merged, label, folders);
  j.status = j.stopReq ? 'stopped' : 'done'; j.endedAt = Date.now(); j.html = previewUrl(j.id);
  j.perFolder = folders.length > 1 ? folders.filter(fn => folderCases(merged, fn).length).map(fn => ({ name: fn.split(' ')[0], url: previewUrl(j.id, fn) })) : [];
  history.unshift({ id: j.id, label, at: new Date().toLocaleString('vi-VN'), totals: merged.run.totals, html: j.html, ms: j.endedAt - j.startedAt, stopped: !!j.stopReq, saved: null });
  emit({ t: 'done', job: publicJob(j) });
}

// ---- HTTP ----
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) return send(res, 200, fs.readFileSync(path.join(__dirname, 'ui.html')), 'text/html; charset=utf-8');
    if (req.method === 'GET' && u.pathname.startsWith('/ui/')) {   // file tĩnh của giao diện: chỉ tên file .css/.js trong runner/ui, không cho đi ra thư mục khác
      const name = decodeURIComponent(u.pathname.slice(4));
      if (!/^[\w.-]+\.(css|js)$/.test(name) || name.includes('..')) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
      const f = path.join(__dirname, 'ui', name);
      if (!fs.existsSync(f)) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
      return send(res, 200, fs.readFileSync(f), name.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8');
    }
    if (req.method === 'GET' && u.pathname === '/api/state') return send(res, 200, state());
    if (req.method === 'GET' && u.pathname === '/api/case') {   // chi tiết request / response / assertion của một case trong lượt chạy hiện tại
      const c = job && String(job.id) === u.searchParams.get('job') && job.caseMap && job.caseMap.get(u.searchParams.get('key') || '');
      if (!c) return send(res, 404, { error: 'Không còn chi tiết của case này (chỉ giữ lượt chạy gần nhất).' });
      return send(res, 200, Object.assign(slim(c), { reqs: c.reqs || [] }));
    }
    if (u.pathname === '/api/default-folders') {   // folder chạy mặc định của collection đang chọn
      if (req.method === 'GET') { const d = defs(); return send(res, 200, Object.assign(d, { all: L.listFolders(col).filter(f => f.depth === 0).map(f => f.name) })); }
      if (req.method !== 'POST') return send(res, 405, { error: 'Chỉ GET / POST' });
      if (job && job.status === 'running') return send(res, 409, { error: 'Đang chạy, đợi xong hoặc bấm Dừng.' });
      if (!cfg.collection) return send(res, 400, { error: 'Chưa có collection.' });
      const b = await readBody(req), top = L.listFolders(col).filter(f => f.depth === 0).map(f => f.name);
      cfg.defaultFolders = Object.assign({}, cfg.defaultFolders);
      if (b.folders === null || b.reset) delete cfg.defaultFolders[cfg.collection];   // bỏ hết: không chạy folder mặc định nào
      else {
        if (!Array.isArray(b.folders)) return send(res, 400, { error: 'folders phải là danh sách tên folder' });
        const bad = b.folders.filter(n => !top.includes(n)); if (bad.length) return send(res, 400, { error: 'Không có folder: ' + bad.join(', ') });
        cfg.defaultFolders[cfg.collection] = b.folders.filter((n, i) => b.folders.indexOf(n) === i);
      }
      writeCfg(); setupEnv = null; setupInfo = { status: 'idle' };   // đổi danh sách thì phải chạy lại
      emit({ t: 'setup', setup: setupInfo });
      return send(res, 200, state());
    }
    if (req.method === 'GET' && u.pathname === '/api/reports') {   // báo cáo đã lưu trong thư mục ketqua (chỉ tên, ngày, dung lượng)
      const list = fs.existsSync(L.OUT) ? fs.readdirSync(L.OUT).filter(f => /\.(html|json)$/i.test(f)).map(f => { const st = fs.statSync(path.join(L.OUT, f)); return { name: f, url: reportUrl(f), size: st.size, at: st.mtimeMs }; }) : [];
      return send(res, 200, { folder: L.OUT, reports: list.sort((a, b) => b.at - a.at).slice(0, 200) });
    }
    if (req.method === 'GET' && u.pathname === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write('data: ' + JSON.stringify({ t: 'hello' }) + '\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return;
    }
    if (req.method === 'GET' && u.pathname.startsWith('/preview/')) {
      const r = results.get(u.pathname.split('/')[2]);
      if (!r) return send(res, 404, 'Kết quả không còn trong bộ nhớ (tool đã khởi động lại). Chỉ xem lại được kết quả đã Lưu.', 'text/plain; charset=utf-8');
      const fn = u.searchParams.get('folder');
      const html = L.toHtml(r.rep, (fn ? 'Folder ' + fn : 'Kết quả chạy: ' + r.label) + (r.saved ? '' : ' (CHƯA LƯU)'), fn ? folderCases(r.rep, fn) : undefined);
      return send(res, 200, html, 'text/html; charset=utf-8');
    }
    if (req.method === 'POST' && u.pathname === '/api/save') {
      const b = await readBody(req); const r = results.get(String(b.id));
      if (!r) return send(res, 404, { error: 'Kết quả không còn trong bộ nhớ' });
      if (!r.saved) { const o = L.writeRep(r.rep, r.label, r.folders); r.saved = { html: reportUrl(o.html), json: path.basename(o.json), file: o.html, perFolder: o.perFolder.map(f => path.basename(f)) }; }
      const h = history.find(x => String(x.id) === String(b.id)); if (h) h.saved = r.saved;
      emit({ t: 'saved', id: b.id, saved: r.saved, history });
      return send(res, 200, { ok: true, saved: r.saved, folder: L.OUT });
    }
    if (req.method === 'GET' && u.pathname.startsWith('/reports/')) {
      const f = path.join(L.OUT, path.basename(decodeURIComponent(u.pathname.slice(9))));
      if (!fs.existsSync(f)) return send(res, 404, 'Không thấy báo cáo', 'text/plain; charset=utf-8');
      return send(res, 200, fs.readFileSync(f), f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8');
    }
    if (req.method === 'POST' && u.pathname === '/api/inputs') {
      if (job && job.status === 'running') return send(res, 409, { error: 'Đang chạy, đợi xong hoặc bấm Dừng.' });
      const b = await readBody(req), vals = b.values || {}, fl = fields();
      const mine = Object.assign({}, inputsOf());
      for (const f of fl) {
        if (!(f.key in vals)) continue;
        const v = String(vals[f.key] === undefined || vals[f.key] === null ? '' : vals[f.key]).trim();
        if (f.secret) { if (v) secrets[f.key] = v; }
        else { const fv = ((envBase.values || []).find(x => x.key === f.key) || {}).value; if (v === String(fv === undefined || fv === null ? '' : fv)) delete mine[f.key]; else mine[f.key] = v; }   // chỉ lưu giá trị khác file environment
      }
      inputsAll[cfg.environment] = mine; fs.writeFileSync(INPUT_FILE, JSON.stringify(inputsAll, null, 2));
      if (b.remember) fs.writeFileSync(L.SECRET_FILE, JSON.stringify(secrets, null, 2));
      else if (fs.existsSync(L.SECRET_FILE)) fs.unlinkSync(L.SECRET_FILE);
      setupEnv = null; setupInfo = { status: 'idle' }; doneFolders.clear();
      return send(res, 200, Object.assign({ ok: true }, state()));
    }
    if (req.method === 'POST' && u.pathname === '/api/forget') { secrets = {}; if (fs.existsSync(L.SECRET_FILE)) fs.unlinkSync(L.SECRET_FILE); setupEnv = null; setupInfo = { status: 'idle' }; doneFolders.clear(); return send(res, 200, state()); }
    if (req.method === 'POST' && u.pathname === '/api/import') {
      if (job && job.status === 'running') return send(res, 409, { error: 'Đang chạy, đợi xong hoặc bấm Dừng.' });
      const b = await readBody(req), kind = b.kind;
      if (!['collection', 'environment'].includes(kind)) return send(res, 400, { error: 'Sai loại file' });
      let j; try { j = JSON.parse(b.content); } catch (e) { return send(res, 400, { error: 'File không phải JSON hợp lệ: ' + e.message }); }
      if (kind === 'collection' && !(j.info && Array.isArray(j.item))) return send(res, 400, { error: 'Không phải file Postman collection (thiếu info / item). Xuất từ Postman: Export → Collection v2.1.' });
      if (kind === 'environment' && !Array.isArray(j.values)) return send(res, 400, { error: 'Không phải file Postman environment (thiếu values).' });
      const name = safeName(b.name || (kind === 'collection' ? (j.info.name || 'collection') : (j.name || 'environment')), kind);
      const dst = path.join(L.AUTO, name);
      if (fs.existsSync(dst)) { const bk = path.join(L.HERE, 'backup'); fs.mkdirSync(bk, { recursive: true }); fs.copyFileSync(dst, path.join(bk, name.replace(/\.json$/, '') + '.' + Date.now() + '.bak.json')); }
      fs.writeFileSync(dst, b.content);
      cfg[kind] = name; writeCfg(); loadAll(); setupEnv = null; setupInfo = { status: 'idle' };
      return send(res, 200, Object.assign({ ok: true, imported: name }, state()));
    }
    if (req.method === 'POST' && u.pathname === '/api/select') {
      if (job && job.status === 'running') return send(res, 409, { error: 'Đang chạy, đợi xong hoặc bấm Dừng.' });
      const b = await readBody(req), fl = listFiles();
      if (b.collection && fl.collections.includes(b.collection)) cfg.collection = b.collection;
      if (b.environment && fl.environments.includes(b.environment)) cfg.environment = b.environment;
      writeCfg(); loadAll(); setupEnv = null; setupInfo = { status: 'idle' };
      return send(res, 200, state());
    }
    if (req.method === 'POST' && u.pathname === '/api/undone') { doneFolders.clear(); return send(res, 200, state()); }
    if (req.method === 'POST' && u.pathname === '/api/setup') { runSetup().catch(e => emit({ t: 'log', msg: e.message })); return send(res, 200, { ok: true }); }
    if (req.method === 'POST' && u.pathname === '/api/run') { const b = await readBody(req); runFolders(b.folders || [], b.concurrency).catch(e => emit({ t: 'log', msg: e.message })); return send(res, 200, { ok: true }); }
    if (req.method === 'POST' && u.pathname === '/api/stop') { if (job && job.abort) job.abort(); return send(res, 200, { ok: true }); }
    if (req.method === 'POST' && u.pathname === '/api/reload') {
      if (job && job.status === 'running') return send(res, 409, { error: 'Đang chạy' });
      loadAll(); setupEnv = null; setupInfo = { status: 'idle' }; return send(res, 200, state());
    }
    send(res, 404, { error: 'not found' });
  } catch (e) { send(res, 500, { error: e.message }); }
});
function listen(port, left) {
  server.once('error', e => { if (e.code === 'EADDRINUSE' && left > 0) listen(port + 1, left - 1); else { console.error(e.message); process.exit(1); } });
  server.listen(port, '127.0.0.1', () => {
    const url = 'http://localhost:' + port;
    console.log('Giao diện chạy test: ' + url + '\n(Giữ cửa sổ này mở trong lúc chạy. Đóng cửa sổ = tắt tool.)');
    if (!process.argv.includes('--no-open')) {
      const cmd = process.platform === 'win32' ? 'start "" "' + url + '"' : process.platform === 'darwin' ? 'open "' + url + '"' : 'xdg-open "' + url + '" >/dev/null 2>&1';
      require('child_process').exec(cmd, () => {});   // không mở được thì người dùng tự mở link
    }
  });
}
listen(PORT0, 10);
