/*
 * Phiên làm việc phần API: collection / environment đang chọn, biến đã nhập, điều phối lượt chạy, kết quả trong bộ nhớ.
 * Không biết gì về HTTP: lớp server/ gọi các hàm ở đây, tiến độ báo ra qua onEvent().
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { HERE, AUTO, CFG_FILE, SECRET_FILE, INPUT_FILE, DATA_DIR, readJson } = require('../data/paths');
const { listFolders, countCases, defaultFolders, readDataFile } = require('../data/collection');
const { loadCfg } = require('../data/config');
const { detectFields, envSecretWarnings, applyInputs } = require('../data/variables');
const { loadOverrides, saveOverrides, overrideCount } = require('../data/overrides');
const { OFF_TAG, CHECK_KINDS, NO_VALUE, checkError } = require('./api-checks');
const { runNewman } = require('./api-runner');
const { kiemTra, dong } = require('./preflight');
const { caseKey, timMoc, compareRep } = require('../report/compare');
const { toHtml } = require('../report/api-html');
const { buildReport, mergeReps, writeRep, folderCases } = require('../report/api-report');

let fileErrors = [];   // file dữ liệu bị hỏng lúc đọc: { loai, file, msg, cach, chan } – chan: phải sửa xong mới chạy test được
let cfg, col, envBase, secrets = {}, inputsAll = {}, setupEnv = null;
let lastEnv = null, lastRun = null;            // biến sau lượt chạy folder vừa xong, cho "Tiếp tục từ lượt trước": chỉ nằm trong bộ nhớ
const doneFolders = new Map();                 // folder đã chạy trong phiên này -> { totals, at }
const inputsOf = () => inputsAll[cfg.environment] || {};
const fullEnv = () => applyInputs(envBase, inputsOf(), secrets);
const fields = () => detectFields(col, envBase, inputsOf(), secrets);
const missing = () => fields().filter(f => f.block).map(f => f.key);          // thiếu thì chặn SETUP (đăng nhập, server, mật khẩu/token)
const emptyRequired = fl => fl.filter(f => f.required && !f.has && !f.block).map(f => f.key);   // thiếu thì chỉ case dùng biến đó lỗi
let setupInfo = { status: 'idle' };           // idle | running | done | failed
let job = null;                                // lần chạy hiện tại (cả SETUP và folder)
const history = [];                            // các lần chạy đã xong
const results = new Map();                     // kết quả trong bộ nhớ, chỉ ghi ra ketqua khi bấm Lưu (id -> {rep, label, folders, saved})

let emit = () => {};
const onEvent = fn => { emit = fn; };
const bad = (msg, code = 400) => Object.assign(new Error(msg), { code });
const running = () => !!(job && job.status === 'running');
const chanKhiChay = () => { if (running()) throw bad('Đang chạy, đợi xong hoặc bấm Dừng.', 409); };
const canCollection = () => { if (!cfg.collection) throw bad('Chưa có collection.'); };
const quenLuotTruoc = () => { lastEnv = null; lastRun = null; };
const resetSetup = () => { setupEnv = null; setupInfo = { status: 'idle' }; quenLuotTruoc(); };   // đổi file / biến / danh sách mặc định thì phải chạy lại phần chuẩn bị

function keepResult(id, rep, label, folders) {
  compareRep(rep, timMoc(rep));   // so với lần lưu gần nhất cùng collection, cùng environment để đánh dấu MỚI FAIL / ĐÃ HẾT LỖI
  results.set(String(id), { rep, label, folders, saved: null });
  while (results.size > 30) results.delete(results.keys().next().value);
}
const previewUrl = (id, folder) => '/preview/' + id + (folder ? '?folder=' + encodeURIComponent(folder) : '');
const listData = () => fs.existsSync(DATA_DIR) ? fs.readdirSync(DATA_DIR).filter(f => /\.(csv|json)$/i.test(f)).map(f => { try { return Object.assign({ name: f }, readDataFile(path.join(DATA_DIR, f))); } catch (e) { return { name: f, error: e.message }; } }) : [];
// những thứ chỉ nằm trong bộ nhớ, mở lại tool là mất: hỏi người dùng trước khi cập nhật
function unsaved(ketQuaUI) {
  let kept = {}; try { kept = readJson(SECRET_FILE); } catch (e) {}
  const n = [...results.values()].filter(r => !r.saved && r.label !== 'SETUP').length + ketQuaUI, pw = Object.keys(secrets).filter(k => secrets[k] && kept[k] !== secrets[k]).length;
  return [n && n + ' kết quả chạy chưa lưu', pw && 'mật khẩu / token chưa tick "Ghi nhớ" (phải nhập lại)'].filter(Boolean);
}

const ghiLoi = (loai, file, e, cach, chan) => fileErrors.push({ loai, file, msg: e.message, cach, chan: !!chan });
const CACH_CHON = 'Import lại file hoặc chọn file khác, hoặc sửa file rồi bấm Thử lại.';
function docFile(loai, ten, trong, dung) {   // collection / environment hỏng: tool vẫn mở với dữ liệu trống và báo lỗi
  if (!ten) return trong;
  try { const j = readJson(path.join(AUTO, ten)); if (!j || !dung(j)) throw new Error(`File ${ten} không phải ${loai} của Postman.`); return j; }
  catch (e) { ghiLoi(loai, ten, e, CACH_CHON, true); return trong; }
}
// file cài đặt đang hỏng thì cất bản hỏng vào runner/backup trước khi ghi bản mới
function catBanHong(f) {
  if (!fs.existsSync(f)) return false;
  try { readJson(f); return false; }
  catch (e) { const bk = path.join(HERE, 'backup'); fs.mkdirSync(bk, { recursive: true }); fs.copyFileSync(f, path.join(bk, path.basename(f) + '.' + Date.now() + '.hong')); return true; }
}
const hetLoi = loai => { fileErrors = fileErrors.filter(x => x.loai !== loai); };
// đọc lại mỗi lần hỏi: người dùng có thể vừa sửa file bằng tay
function loiKiemTra() {
  try { loadOverrides(cfg.collection); return []; }
  catch (e) {
    return [{ loai: 'sua-kiem-tra', file: 'runner/sua-kiem-tra.json', msg: e.message, chan: true,
      cach: 'File này giữ các kiểm tra bạn đã sửa. Tool không ghi đè và chưa cho chạy test. Sửa file, hoặc xoá file nếu không cần nữa, rồi bấm Thử lại.' }];
  }
}
const moiLoi = () => fileErrors.concat(loiKiemTra());
function chanFileHong(boQua) { const x = moiLoi().find(l => l.chan && l.loai !== boQua); if (x) throw bad(x.msg + ' ' + x.cach); }

function loadAll() {
  fileErrors = [];
  try { cfg = loadCfg(); }
  catch (e) {
    ghiLoi('config', 'runner/config.json', e, 'Tool tạm tự chọn collection, environment và coi như chưa có folder chuẩn bị. Sửa file rồi bấm Thử lại, hoặc chọn lại trên giao diện.');
    cfg = loadCfg({ boQuaFile: true });
  }
  col = docFile('collection', cfg.collection, { info: { name: '' }, item: [] }, j => Array.isArray(j.item));
  envBase = docFile('environment', cfg.environment, { name: '', values: [] }, j => typeof j === 'object' && !Array.isArray(j));
  try { if (fs.existsSync(SECRET_FILE)) secrets = Object.assign({}, readJson(SECRET_FILE), secrets); }
  catch (e) { ghiLoi('mat-khau', 'runner/.secrets.json', e, 'Nhập lại mật khẩu / token ở trang Environments rồi bấm Lưu.'); }
  try { if (fs.existsSync(INPUT_FILE)) inputsAll = readJson(INPUT_FILE) || {}; }
  catch (e) { ghiLoi('bien', 'runner/.inputs.json', e, 'Sửa file rồi bấm Thử lại, hoặc nhập lại biến ở trang Environments rồi bấm Lưu.'); }
  doneFolders.clear();
}
// ghi config.json: giữ nguyên các khoá khác (defaultFolders...) đang có trong file
function writeCfg() {
  const f = CFG_FILE, hong = catBanHong(f);
  const old = !hong && fs.existsSync(f) ? readJson(f) : {};
  const out = Object.assign({}, old, { collection: cfg.collection, environment: cfg.environment });
  if (cfg.defaultFolders && Object.keys(cfg.defaultFolders).length) out.defaultFolders = cfg.defaultFolders; else delete out.defaultFolders;
  fs.writeFileSync(f, JSON.stringify(out, null, 2)); hetLoi('config');
}
const defs = () => defaultFolders(col, cfg);   // { folders: [...theo thứ tự chạy], custom: người dùng đã tự chọn? }
const isDefault = (f, list) => list.includes(f.name) || (!!f.parent && list.includes(f.parent));
function listFiles() {
  const fl = fs.readdirSync(AUTO);
  return { collections: fl.filter(f => /\.postman_collection\.json$/i.test(f)), environments: fl.filter(f => /\.postman_environment\.json$/i.test(f)) };
}
const safeName = (n, kind) => {
  n = path.basename(String(n || '')).replace(/[^\w.\- ()]+/g, '_');
  const ext = kind === 'collection' ? '.postman_collection.json' : '.postman_environment.json';
  if (!n.toLowerCase().endsWith(ext)) n = n.replace(/\.json$/i, '') + ext;
  return n;
};
loadAll();

const reportUrl = f => f ? '/reports/' + encodeURIComponent(path.basename(f)) : null;

function state() {
  const folders = listFolders(col), counts = countCases(col), fl = fields(), d = defs();
  return {
    collection: cfg.collection, environment: cfg.environment,
    envInfo: Object.fromEntries((fullEnv().values || []).filter(v => ['userID', 'companyId', 'url_epos'].includes(v.key)).map(v => [v.key, v.value])),
    fields: fl, missingSecrets: fl.filter(f => f.block).map(f => f.key), emptyRequired: emptyRequired(fl), files: listFiles(),
    envWarnings: envSecretWarnings(envBase),   // tên biến bí mật đang có giá trị ngay trong file environment (không trả giá trị)
    collectionName: (col.info && col.info.name) || '', envName: envBase.name || '',
    doneFolders: Object.fromEntries(doneFolders),
    folders: folders.map(f => Object.assign({}, f, { cases: counts[f.name] || 0, setup: isDefault(f, d.folders) })),
    dataFiles: listData(),
    defaultFolders: d.folders,
    setup: setupInfo, job: job && publicJob(job), history, lastRun, fileErrors: moiLoi(),
  };
}
const publicJob = j => ({ id: j.id, kind: j.kind, label: j.label, folders: j.folders, total: j.total, done: j.cases.filter(c => c.final).length, status: j.status, startedAt: j.startedAt, endedAt: j.endedAt, totals: j.totals, cases: j.cases.map(slim), html: j.html, perFolder: j.perFolder, concurrency: j.concurrency, options: j.options, saved: (results.get(String(j.id)) || {}).saved || null });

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
      const key = it.folder + '|' + it.code + (it.iter ? '|' + it.iter : '');
      if (!cur || cur.key !== key) {
        finalize();
        j.caseMap = j.caseMap || new Map();
        const old = j.caseMap.get(key);
        if (old) { cur = old; cur.status = 'running'; cur.final = false; cur.t0 = Date.now() - (cur.ms || 0); }   // bước kiểm _GET/_DB dồn cuối folder: nhập lại vào case đã tạo đơn
        else { cur = { key, code: it.iter ? it.code + ' #' + it.iter : it.code, name: it.name, folder: it.folder, status: 'running', asserts: [], steps: 0, t0: Date.now(), final: false }; j.cases.push(cur); j.caseMap.set(key, cur); }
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
const slim = c => ({ key: c.key, code: c.code, name: c.name, folder: c.folder, status: c.status, err: c.err || '', ms: c.ms, steps: c.steps, expected: c.expected || '', actual: c.actual || '', method: c.method || '', http: c.http, cause: c.cause || null });
// folder chạy xong thì đưa nguyên nhân FAIL (đoán trong báo cáo) lên các case đang hiện trên giao diện
function ganNguyenNhan(j, rep) {
  rep.cases.filter(c => c.cause).forEach(c => {
    const x = j.caseMap && j.caseMap.get(caseKey(c)); if (!x || x.status !== 'fail') return;
    x.cause = c.cause; emit({ t: 'case', jobId: j.id, c: slim(x), done: j.cases.filter(y => y.final).length, totals: j.totals });
  });
}
function tally(j) {
  const f = j.cases.filter(c => c.final), n = s => f.filter(c => c.status === s).length;
  j.totals = { pass: n('pass'), fail: n('fail'), skip: n('skip'), probe: n('probe'), noTest: n('no-test'), done: f.length };
}

// ---- chạy SETUP ----
async function runSetup() {
  if (job && job.status === 'running') throw new Error('Đang có lượt chạy, đợi xong hoặc bấm Dừng.');
  chanFileHong();
  const miss = missing(); if (miss.length) throw new Error('Chưa nhập ' + miss.join(', '));
  if (!cfg.collection) throw new Error('Chưa có collection. Bấm Import ở trang Collections để chọn file.');
  const setup = defs().folders;   // folder chạy mặc định, theo thứ tự người dùng chọn
  quenLuotTruoc();   // chuẩn bị lại thì lượt sau bắt đầu từ biến vừa chuẩn bị
  if (!setup.length) {   // không có folder chạy mặc định: dùng thẳng environment + biến đã nhập
    setupEnv = fullEnv(); setupInfo = { status: 'done', totals: { pass: 0, fail: 0, skip: 0, probe: 0 }, at: new Date().toLocaleTimeString('vi-VN') };
    emit({ t: 'setup', setup: setupInfo }); return;
  }
  const counts = countCases(col);
  const j = job = { id: Date.now(), kind: 'setup', label: 'SETUP', folders: setup, total: setup.reduce((a, f) => a + (counts[f] || 0), 0), cases: [], status: 'running', startedAt: Date.now(), totals: {}, concurrency: 1 };
  setupInfo = { status: 'running' }; emit({ t: 'job', job: publicJob(j) }); emit({ t: 'setup', setup: setupInfo });
  const tr = makeTracker(j, 1);
  const r = runNewman(col, fullEnv(), setup, it => tr.item(it), { overrides: loadOverrides(cfg.collection) }); j.abort = r.abort;
  const st = new Date();
  try {
    const sum = await r.promise; tr.end();
    setupEnv = sum.environment.toJSON();
    const rep = buildReport(sum, { label: 'SETUP', folders: setup, collection: cfg.collection, environment: cfg.environment, start: st.toLocaleString('vi-VN'), end: new Date().toLocaleString('vi-VN'), aborted: !!sum.aborted });
    ganNguyenNhan(j, rep);
    const o = { rep }; keepResult(j.id, rep, 'SETUP', setup);
    j.status = sum.aborted ? 'stopped' : 'done'; j.endedAt = Date.now(); j.html = previewUrl(j.id);
    setupInfo = { status: o.rep.run.totals.fail ? 'failed' : (sum.aborted ? 'idle' : 'done'), totals: o.rep.run.totals, html: j.html, at: new Date().toLocaleTimeString('vi-VN') };
    if (sum.aborted) setupEnv = null;
    else setup.forEach(f => doneFolders.set(f, { totals: mergeReps([rep], {}).run.totals, at: new Date().toLocaleTimeString('vi-VN') }));
    history.unshift({ id: j.id, label: 'SETUP', at: new Date().toLocaleString('vi-VN'), totals: o.rep.run.totals, html: j.html, ms: j.endedAt - j.startedAt, saved: null });
  } catch (e) { tr.end(); j.status = 'error'; j.error = e.message; setupInfo = { status: 'failed', error: e.message }; }
  emit({ t: 'done', job: publicJob(j) }); emit({ t: 'setup', setup: setupInfo });
}

// ---- chạy folder (song song tối đa N folder) ----
// opts: { iterations, dataFile, delay, bail, timeout, keepVars } – xem newmanOptions
function cleanOpts(o) {
  o = o || {}; const r = {};
  if (Number(o.iterations) > 1) r.iterations = Math.min(1000, Math.floor(Number(o.iterations)));
  if (o.dataFile) { const n = path.basename(String(o.dataFile)), f = path.join(DATA_DIR, n); if (!fs.existsSync(f)) throw new Error('Không thấy file dữ liệu ' + n); const info = readDataFile(f); r.dataFile = n; r.dataPath = f; r.dataRows = info.rows; }
  if (Number(o.delay) > 0) r.delay = Math.min(600000, Math.floor(Number(o.delay)));
  if (Number(o.timeout) > 0) r.timeout = Math.min(600000, Math.floor(Number(o.timeout)));
  if (o.bail) r.bail = true;
  if (o.keepVars) r.keepVars = true;
  if (o.tiepTuc) r.tiepTuc = true;
  r.ovMap = loadOverrides(cfg.collection); if (overrideCount(r.ovMap)) r.overrides = overrideCount(r.ovMap);   // kiểm tra đã sửa trên giao diện
  return r;
}
const nmOpts = o => ({ iterations: o.iterations, dataFile: o.dataPath, delay: o.delay, bail: o.bail, timeout: o.timeout, overrides: o.ovMap });
const pubOpts = o => { const r = Object.assign({}, o); delete r.dataPath; delete r.ovMap; return r; };
// chọn folder cha thì bỏ folder con trùng, bỏ tên không có trong collection
function locFolder(folders) {
  const all = listFolders(col), ds = folders.filter(f => all.some(x => x.name === f));
  return ds.filter(f => { const x = all.find(y => y.name === f); return !(x.parent && ds.includes(x.parent)); });
}
const envBatDau = opts => (opts.tiepTuc && lastEnv) || setupEnv;

// ---- kiểm tra trước khi chạy (không gửi request nào của collection) ----
// setup: kiểm tra cho nút "Chạy folder chuẩn bị"; không thì kiểm tra cho các folder đã chọn
async function preflight({ folders = [], setup = false, options }) {
  chanKhiChay();
  const hong = moiLoi().find(x => x.chan); if (hong) return [dong('file', 'chan', 'File dữ liệu', hong.msg, hong.cach)];
  canCollection();
  const d = defs().folders, ds = setup ? d : locFolder(folders), o = cleanOpts(options), ra = [];
  if (!ds.length) throw bad(setup ? 'Chưa chọn folder chuẩn bị.' : 'Chưa chọn folder.');
  const thieu = setup || !setupEnv ? missing() : [];
  if (thieu.length) ra.push(dong('bien-bat-buoc', 'chan', 'Biến bắt buộc', 'Chưa nhập ' + thieu.join(', ') + '.', 'Điền ở trang Environments rồi bấm Lưu.'));
  const chuaChuanBi = !setup && d.length > 0 && !setupEnv;
  if (chuaChuanBi) ra.push(dong('chuan-bi', 'chan', 'Folder chuẩn bị', 'Chưa chạy xong.', 'Bấm "Chạy folder chuẩn bị" ở thanh trên cùng trước.'));
  else if (!setup && setupInfo.status === 'failed') {
    const loi = setupInfo.totals ? `Có ${setupInfo.totals.fail} case FAIL.` : 'Lần chạy gần nhất bị lỗi.';
    ra.push(dong('chuan-bi', 'chan', 'Folder chuẩn bị', loi + ' Các folder sau có thể lỗi theo.', 'Mở báo cáo folder chuẩn bị để xem bước hỏng, sửa rồi chạy lại.', true));
  } else if (!setup && d.length) ra.push(dong('chuan-bi', 'dat', 'Folder chuẩn bị', 'Đã chạy xong lúc ' + setupInfo.at + '.'));
  const tuNhap = Object.keys(inputsOf()).concat(Object.keys(secrets).filter(k => secrets[k]));
  const chung = await kiemTra({
    col, folders: ds, giuBien: setup || !!o.keepVars, env: (setup ? null : envBatDau(o)) || fullEnv(), envGoc: envBase, tuNhap,
    cot: o.dataPath ? readDataFile(o.dataPath).columns : [], chuanBi: setup ? [] : listFolders(col).filter(f => isDefault(f, d)).map(f => f.name),
  });
  return ra.concat(chung.filter(x => !(thieu.length && x.ma === 'bien')));   // đã báo thiếu biến bắt buộc thì không ghi thêm dòng biến chung
}

async function runFolders(folders, concurrency, opts) {
  if (job && job.status === 'running') throw new Error('Đang có lượt chạy, đợi xong hoặc bấm Dừng.');
  chanFileHong();
  if (!setupEnv && !defs().folders.length) {   // không có folder chạy mặc định: chạy thẳng với environment + biến đã nhập
    const miss = missing(); if (miss.length) throw new Error('Chưa nhập ' + miss.join(', '));
    setupEnv = fullEnv();
  }
  if (!setupEnv) throw new Error('Chưa chạy xong các folder chuẩn bị (bấm "Chạy folder chuẩn bị").');
  const counts = countCases(col);
  folders = locFolder(folders);
  if (!folders.length) throw new Error('Chưa chọn folder.');
  opts = cleanOpts(opts);
  concurrency = opts.keepVars ? 1 : Math.max(1, Math.min(4, Number(concurrency) || 1));   // giữ biến giữa folder = phải chạy lần lượt
  const label = folders.length > 3 ? folders.length + '_folder' : folders.map(n => n.split(' ')[0]).join('+');
  const j = job = { id: Date.now(), kind: 'run', label, folders, total: folders.reduce((a, f) => a + (counts[f] || 0), 0), cases: [], status: 'running', startedAt: Date.now(), totals: {}, concurrency, aborts: [], options: pubOpts(opts) };
  j.abort = () => { j.stopReq = true; j.aborts.forEach(a => a()); };
  emit({ t: 'job', job: publicJob(j) });
  const st = new Date(), reps = [], queue = folders.slice();
  const dauEnv = envBatDau(opts); let envXong = null;
  let chainEnv = JSON.parse(JSON.stringify(dauEnv));   // giữ biến giữa folder: folder sau dùng environment sau khi folder trước chạy xong
  const worker = async (w) => {
    while (queue.length && !j.stopReq) {
      const f = queue.shift(); const tr = makeTracker(j, w);
      const r = runNewman(col, opts.keepVars ? chainEnv : JSON.parse(JSON.stringify(dauEnv)), [f], it => tr.item(it), nmOpts(opts)); j.aborts.push(r.abort);
      try {
        const sum = await r.promise; tr.end(); const rp = buildReport(sum, {}); reps.push({ f, rep: rp }); ganNguyenNhan(j, rp);
        if (!sum.aborted) envXong = sum.environment.toJSON();
        if (opts.keepVars && !sum.aborted) chainEnv = envXong;
        if (!sum.aborted) { const info = { totals: rp.run.totals, at: new Date().toLocaleTimeString('vi-VN') }; doneFolders.set(f, info); emit({ t: 'folderDone', name: f, info }); }
        if (opts.bail && rp.run.totals.fail) { j.stopReq = true; emit({ t: 'log', msg: 'Dừng ở lỗi đầu tiên: folder ' + f + ' có case FAIL, không chạy các folder sau.' }); }
      }
      catch (e) { tr.end(); emit({ t: 'log', msg: 'Lỗi chạy ' + f + ': ' + e.message }); }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, (_, i) => worker(i + 1)));
  reps.sort((a, b) => folders.indexOf(a.f) - folders.indexOf(b.f));
  const merged = mergeReps(reps.map(x => x.rep), { label, folders, collection: cfg.collection, environment: cfg.environment, start: st.toLocaleString('vi-VN'), end: new Date().toLocaleString('vi-VN'), aborted: !!j.stopReq, options: pubOpts(opts), durationMs: Date.now() - j.startedAt });
  keepResult(j.id, merged, label, folders);
  if (envXong) { lastEnv = envXong; lastRun = { label, at: new Date().toLocaleTimeString('vi-VN') }; }
  j.status = j.stopReq ? 'stopped' : 'done'; j.endedAt = Date.now(); j.html = previewUrl(j.id);
  j.perFolder = folders.length > 1 ? folders.filter(fn => folderCases(merged, fn).length).map(fn => ({ name: fn.split(' ')[0], url: previewUrl(j.id, fn) })) : [];
  history.unshift({ id: j.id, label, at: new Date().toLocaleString('vi-VN'), totals: merged.run.totals, html: j.html,
    compare: merged.run.compare, chuaCoMoc: !!merged.run.chuaCoMoc, ms: j.endedAt - j.startedAt, stopped: !!j.stopReq, saved: null });
  emit({ t: 'done', job: publicJob(j) });
}


/* ---------------- thao tác từ giao diện ---------------- */
function caseDetail(jobId, key) {   // chi tiết request / response / assertion của một case trong lượt chạy hiện tại
  const c = job && String(job.id) === jobId && job.caseMap && job.caseMap.get(key || '');
  if (!c) throw bad('Không còn chi tiết của case này (chỉ giữ lượt chạy gần nhất).', 404);
  return Object.assign(slim(c), { reqs: c.reqs || [] });
}
const topFolders = () => listFolders(col).filter(f => f.depth === 0).map(f => f.name);
const getDefaults = () => Object.assign(defs(), { all: topFolders() });
function setDefaults({ folders, reset }) {
  chanKhiChay(); canCollection(); chanFileHong('sua-kiem-tra');
  const next = Object.assign({}, cfg.defaultFolders);
  if (folders === null || reset) delete next[cfg.collection];   // bỏ hết: không chạy folder mặc định nào
  else {
    if (!Array.isArray(folders)) throw bad('folders phải là danh sách tên folder');
    const top = topFolders(), sai = folders.filter(n => !top.includes(n)); if (sai.length) throw bad('Không có folder: ' + sai.join(', '));
    next[cfg.collection] = folders.filter((n, i) => folders.indexOf(n) === i);
  }
  cfg.defaultFolders = next; writeCfg(); resetSetup(); emit({ t: 'setup', setup: setupInfo });
}
function saveResult(id) {
  const r = results.get(String(id)); if (!r) throw bad('Kết quả không còn trong bộ nhớ', 404);
  if (!r.saved) { const o = writeRep(r.rep, r.label, r.folders); r.saved = { html: reportUrl(o.html), md: path.basename(o.md), file: o.html, perFolder: o.perFolder.map(f => path.basename(f)) }; }
  const h = history.find(x => String(x.id) === String(id)); if (h) h.saved = r.saved;
  if (h && h.label !== 'SETUP') Object.assign(h, { compare: r.rep.run.compare, chuaCoMoc: !!r.rep.run.chuaCoMoc });   // lúc lưu có thể đã có mốc mới để so
  emit({ t: 'saved', id, saved: r.saved, history });
  return r.saved;
}
function preview(id, folder) {
  const r = results.get(id); if (!r) return null;
  return toHtml(r.rep, (folder ? 'Folder ' + folder : 'Kết quả chạy: ' + r.label) + (r.saved ? '' : ' (CHƯA LƯU)'), folder ? folderCases(r.rep, folder) : undefined);
}
function saveInputs({ values: vals = {}, remember }) {
  chanKhiChay(); chanFileHong('sua-kiem-tra');
  const mine = Object.assign({}, inputsOf());
  for (const f of fields()) {
    if (!(f.key in vals)) continue;
    const v = String(vals[f.key] === undefined || vals[f.key] === null ? '' : vals[f.key]).trim();
    if (f.secret) { if (v) secrets[f.key] = v; }
    else { const fv = ((envBase.values || []).find(x => x.key === f.key) || {}).value; if (v === String(fv === undefined || fv === null ? '' : fv)) delete mine[f.key]; else mine[f.key] = v; }   // chỉ lưu giá trị khác file environment
  }
  inputsAll[cfg.environment] = mine; catBanHong(INPUT_FILE); fs.writeFileSync(INPUT_FILE, JSON.stringify(inputsAll, null, 2));
  if (remember) fs.writeFileSync(SECRET_FILE, JSON.stringify(secrets, null, 2));
  else if (fs.existsSync(SECRET_FILE)) fs.unlinkSync(SECRET_FILE);
  hetLoi('bien'); hetLoi('mat-khau'); resetSetup(); doneFolders.clear();
}
function forgetSecrets() { secrets = {}; if (fs.existsSync(SECRET_FILE)) fs.unlinkSync(SECRET_FILE); hetLoi('mat-khau'); resetSetup(); doneFolders.clear(); }
function importFile({ kind, name: ten, content }) {
  chanKhiChay();
  if (!['collection', 'environment'].includes(kind)) throw bad('Sai loại file');
  let j; try { j = JSON.parse(content); } catch (e) { throw bad('File không phải JSON hợp lệ: ' + e.message); }
  if (kind === 'collection' && !(j.info && Array.isArray(j.item))) throw bad('Không phải file Postman collection (thiếu info / item). Xuất từ Postman: Export → Collection v2.1.');
  if (kind === 'environment' && !Array.isArray(j.values)) throw bad('Không phải file Postman environment (thiếu values).');
  const name = safeName(ten || (kind === 'collection' ? (j.info.name || 'collection') : (j.name || 'environment')), kind);
  const dst = path.join(AUTO, name);
  if (fs.existsSync(dst)) { const bk = path.join(HERE, 'backup'); fs.mkdirSync(bk, { recursive: true }); fs.copyFileSync(dst, path.join(bk, name.replace(/\.json$/, '') + '.' + Date.now() + '.bak.json')); }
  fs.writeFileSync(dst, content);
  cfg[kind] = name; writeCfg(); loadAll(); resetSetup();
  return name;
}
const getOverrides = () => ({ map: loadOverrides(cfg.collection), kinds: CHECK_KINDS, noValue: NO_VALUE, offTag: OFF_TAG });
function setOverride(b) {   // sửa kiểm tra của từng request (form, không viết code)
  chanKhiChay(); canCollection();
  if (b.clearAll) return saveOverrides(cfg.collection, {});
  const map = loadOverrides(cfg.collection), key = String(b.key || ''); if (!key) throw bad('Thiếu request');
  const off = (Array.isArray(b.off) ? b.off : []).map(String).filter(Boolean);
  const add = (Array.isArray(b.add) ? b.add : []).map(c => ({ kind: String(c.kind || ''), path: String(c.path || '').trim(), op: String(c.op || ''), value: String(c.value === undefined || c.value === null ? '' : c.value).trim() }));
  const sai = add.map(checkError).find(Boolean); if (sai) throw bad(sai);
  map[key] = { off: [...new Set(off)], add };
  return saveOverrides(cfg.collection, map);
}
function addData({ name: ten, content }) {   // nạp file dữ liệu CSV / JSON (Postman: Select File trong Collection Runner)
  const name = path.basename(String(ten || '')).replace(/[^\w.\- ()]+/g, '_');
  if (!/\.(csv|json)$/i.test(name)) throw bad('Chỉ nhận file .csv hoặc .json');
  fs.mkdirSync(DATA_DIR, { recursive: true }); const f = path.join(DATA_DIR, name);
  fs.writeFileSync(f, String(content || ''));
  try { return Object.assign({ name }, readDataFile(f), { dataFiles: listData() }); }
  catch (e) { fs.unlinkSync(f); throw bad('File dữ liệu lỗi: ' + e.message); }
}
function deleteData(ten) {
  const f = path.join(DATA_DIR, path.basename(String(ten || '')));
  if (fs.existsSync(f) && /\.(csv|json)$/i.test(f)) fs.unlinkSync(f);
  return listData();
}
function select({ collection, environment }) {
  chanKhiChay(); const fl = listFiles();
  if (collection && fl.collections.includes(collection)) cfg.collection = collection;
  if (environment && fl.environments.includes(environment)) cfg.environment = environment;
  writeCfg(); loadAll(); resetSetup();
}
function reload() { chanKhiChay(); loadAll(); resetSetup(); }
const stop = () => { if (job && job.abort) job.abort(); };
const clearDone = () => doneFolders.clear();
const apiRuns = () => [...results].map(([id, r]) => ({ id, rep: r.rep, label: r.label, saved: r.saved }));   // cho "Sinh từ test API"

module.exports = { onEvent, running, unsaved, state, preflight, runSetup, runFolders, stop, caseDetail, getDefaults, setDefaults, saveResult, preview, saveInputs, forgetSecrets, importFile, getOverrides, setOverride, addData, deleteData, select, reload, clearDone, apiRuns, reportUrl };
