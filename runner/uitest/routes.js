/*
 * Test UI Web – API cho giao diện (/api/ui/*) và trang demo (/demo/). server.js gọi handle() cho các đường dẫn này.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const S = require('./store');
const E = require('./engine');
const R = require('./report');
const P = require('./picker');
const TA = require('./tu_api');

const DEMO = path.join(__dirname, 'demo', 'index.html');
const MAU = path.join(__dirname, 'mau', 'bo-mau-demo.uitest.json');
const OPT_DEF = { browser: 'auto', headless: true, timeout: 10, navTimeout: 30, slowMo: 0, retries: 0, screenshotEach: false, keepSession: false, luuLoi: true, viewport: '1366x768' };

let job = null, control = null, installing = false;
const runs = new Map();   // id -> { run, label, saved } ; giữ 20 lượt gần nhất trong bộ nhớ, bấm Lưu mới ghi ra ketqua

const bad = msg => Object.assign(new Error(msg), { code: 400 });
function cleanOpts(o) {
  const r = Object.assign({}, OPT_DEF), num = (v, lo, hi, d) => { const n = Number(v); return v !== '' && Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
  o = o || {};
  if (E.BROWSER_NAMES[o.browser]) r.browser = o.browser;
  if (/^\d{3,4}x\d{3,4}$/.test(o.viewport || '')) r.viewport = o.viewport;
  ['headless', 'screenshotEach', 'keepSession', 'luuLoi'].forEach(k => { if (typeof o[k] === 'boolean') r[k] = o[k]; });
  r.timeout = num(o.timeout, 1, 300, r.timeout); r.navTimeout = num(o.navTimeout, 5, 300, r.navTimeout); r.slowMo = num(o.slowMo, 0, 5000, 0); r.retries = Math.floor(num(o.retries, 0, 3, 0));
  return r;
}
const pubRun = x => ({ id: x.run.id, label: x.label, at: x.run.startedAt, ms: x.run.endedAt - x.run.startedAt, totals: x.run.totals, status: x.run.status, saved: x.saved, loi: x.loi });
const pubJob = () => job && { id: job.id, status: job.status, ids: job.ids, label: job.label, startedAt: job.startedAt, endedAt: job.endedAt, error: job.error, cases: job.cases };

function state() {
  const d = S.load();
  return {
    keys: d.keys, cases: d.cases, raSoat: S.raSoat(d), usage: S.usage(d.cases, d.keys), errors: Object.fromEntries(d.cases.map(c => [c.id, S.caseErrors(c, d.keys, d.cases)])),
    vars: Object.fromEntries(Object.entries(d.vars).filter(([k]) => !S.isSecretName(k))), secretNames: Object.keys(d.secrets),   // không bao giờ trả giá trị mật khẩu về trình duyệt
    caiDat: cleanOpts(d.caiDat), actions: S.ACTIONS, by: S.BY, roles: S.ROLES, browsers: E.BROWSER_NAMES,
    job: pubJob(), runs: [...runs.values()].reverse().map(pubRun), coLoi: fs.existsSync(R.TONG), picker: P.status(), dir: S.DIR,
  };
}

async function start(ids, opts, label, demoUrl, emit) {
  if (job && job.status === 'running') throw bad('Đang có lượt chạy UI, đợi xong hoặc bấm Dừng.');
  const data = S.load(); if (!data.vars.demoUrl) data.vars.demoUrl = demoUrl;
  ids = [...new Set(ids)].filter(id => data.cases.some(c => c.id === id)); if (!ids.length) throw bad('Chưa chọn kịch bản nào để chạy.');
  const name = id => (data.cases.find(c => c.id === id) || {}).ten;
  const j = job = { id: Date.now(), status: 'running', ids, label: label || (ids.length === 1 ? ids[0] : ids.length + ' kịch bản'), startedAt: Date.now(), cases: ids.map(id => ({ id, ten: name(id), status: 'wait', steps: [] })) };
  const ctl = control = { stop: false };
  emit({ t: 'ui-job', job: pubJob() });
  E.run({ ids, data, opts, control: ctl, on: ev => {
    const c = j.cases.find(x => x.id === (ev.t === 'ui-case' ? ev.c.id : ev.id));
    if (ev.t === 'ui-case' && c) { const running = ev.c.status === 'running'; Object.assign(c, ev.c, { steps: running ? [] : c.steps }); }
    if (ev.t === 'ui-step' && c) { if (ev.s.no === '1' && ev.s.status === 'running') c.steps = []; const i = c.steps.findIndex(x => x.no === ev.s.no); if (i < 0) c.steps.push(ev.s); else c.steps[i] = ev.s; }   // chạy lại (retry): bỏ bước của lần trước
    emit(ev.t === 'ui-case' ? { t: 'ui-case', c: Object.assign({}, c, { steps: undefined }) } : ev);
  } }).then(run => {
    let loi = null;   // case FAIL tự ghi ra file, không đợi bấm Lưu; ghi lỗi (ổ đầy, file đang mở) thì vẫn giữ kết quả
    if (opts.luuLoi) try { const f = R.saveErrors(run, j.label); if (f) loi = { n: f.n, html: '/reports/loi-ui/' + encodeURIComponent(f.ten) + '/loi.html' }; } catch (e) { emit({ t: 'ui-loi', error: e.message }); }
    run.id = j.id; runs.set(String(j.id), { run, label: j.label, saved: null, loi });
    while (runs.size > 20) runs.delete(runs.keys().next().value);
    j.status = run.status;
  }).catch(e => { j.status = 'error'; j.error = e.message; j.cases.forEach(c => { if (c.status === 'wait' || c.status === 'running') c.status = 'skip'; }); })
    .finally(() => { j.endedAt = Date.now(); emit({ t: 'ui-done', job: pubJob() }); });
  return { ok: true, id: j.id };
}

const doc = (id, ctx) => { try { return TA.docNguon(id, ctx.apiRuns); } catch (e) { throw bad('Không đọc được kết quả API: ' + e.message); } };
// trungSan: key cũ đang trỏ vào cùng phần tử trên trang web đang mở
// trùng tên: luôn chặn. Trùng phần tử: báo { trung: true }, người dùng xác nhận thì gửi lại kèm boQuaTrung
function luuKey({ key, old, boQuaTrung }, trungSan = []) {
  const d = S.load(), k = S.cleanKey(Object.assign({}, key, { capNhat: null })), i = d.keys.findIndex(x => x.key === (old || k.key));
  if (old && i < 0) throw bad('Key "' + old + '" không còn trong kho – tải lại trang.');
  const sameName = old !== k.key && d.keys.find(x => x.key !== old && x.key.toLowerCase() === k.key.toLowerCase());
  if (sameName) throw bad(`Trùng tên: đã có key "${sameName.key}" (màn hình ${sameName.nhom}${sameName.moTa ? ', ' + sameName.moTa : ''}). Đặt tên khác hoặc sửa key đó.`);
  // sửa key mà không đổi cách tìm thì không hỏi lại
  const where = x => JSON.stringify([x.tim, x.trong || '']), same = !boQuaTrung && !(old && where(d.keys[i]) === where(k)) ? [...new Set(S.sameElement(k, d.keys, old).concat(trungSan))] : [], ten = same.length || boQuaTrung || i >= 0 ? [] : S.sameName(k, d.keys).filter(x => x.nhom.toLowerCase() === k.nhom.toLowerCase());
  let n = 0; if (old && old !== k.key) n = S.renameKey(d, old, k.key);
  if (i >= 0) d.keys[i] = k; else d.keys.push(k);
  const err = S.keyError(k, d.keys); if (err) throw bad(err);
  if (same.length) throw Object.assign(bad(S.sameElementMsg(same)), { trung: true });
  if (ten.length) throw Object.assign(bad(S.sameNameMsg(ten)), { trung: true });
  S.saveKeys(d.keys); if (n) S.saveCases(d.cases);
  return { renamed: n };
}
const vars = (d, ctx) => Object.assign({ demoUrl: ctx.demoUrl }, d.vars);
const POST = {
  // trên trang đang mở mà trỏ chung 1 phần tử với key cũ thì cũng tính là trùng, dù cách tìm khác nhau
  async key(b, ctx) {
    const d = S.load(), k = S.cleanKey(b.key || {}), i = d.keys.findIndex(x => x.key === b.old), doi = i < 0 || JSON.stringify([d.keys[i].tim, d.keys[i].trong || '']) !== JSON.stringify([k.tim, k.trong || '']);
    return luuKey(b, b.boQuaTrung || !doi || !k.tim.length ? [] : await P.trungKhiLuu(k, d.keys.filter(x => x.key !== b.old && x.key !== k.key), vars(d, ctx)));
  },
  'key/ra-soat'({ ids }) { const d = S.load(), n = S.donKho(d, Array.isArray(ids) ? ids : []); if (!n) throw bad('Chưa chọn mục nào.'); S.saveKeys(d.keys); S.saveCases(d.cases); S.saveVars(d.vars, d.caiDat); return { n }; },
  'key/delete'({ key }) {
    const d = S.load(), u = S.usage(d.cases, d.keys)[key];
    if (u) throw bad('Key đang được dùng ở ' + [...new Set(u.map(x => x.id || 'key ' + x.key))].slice(0, 5).join(', ') + '. Gỡ khỏi các nơi đó trước khi xoá.');
    S.saveKeys(d.keys.filter(k => k.key !== key));
  },
  async 'key/test'({ key }, ctx) {
    const d = S.load(), k = S.cleanKey(key || {}); if (!k.key) k.key = '(key mới)';
    if (!k.tim.length) throw bad('Chưa có cách tìm nào để thử.');
    if (k.trong && !d.keys.some(x => x.key === k.trong)) throw bad('Key cha "' + k.trong + '" không có trong kho.');
    return P.test(k, d.keys, Object.assign({ demoUrl: ctx.demoUrl }, d.vars, d.secrets));
  },
  case({ kb, old }) {
    const d = S.load(), c = S.cleanCase(Object.assign({}, kb, { capNhat: null })), i = d.cases.findIndex(x => x.id === (old || c.id));
    if (!c.id || !S.KEY_RE.test(c.id)) throw bad('Mã kịch bản chỉ gồm chữ, số, dấu chấm, gạch dưới, gạch ngang. Vd: TC_UI_001');
    if (!c.ten) throw bad('Chưa có tên kịch bản.');
    if (old && i < 0) throw bad('Kịch bản "' + old + '" không còn – tải lại trang.');
    if (old !== c.id && d.cases.some(x => x.id === c.id)) throw bad('Đã có kịch bản mã "' + c.id + '".');
    if (old && old !== c.id) d.cases.forEach(x => x.buoc.forEach(s => { if (s.hd === 'goi_kich_ban' && s.gt.trim() === old) s.gt = c.id; }));
    if (i >= 0) d.cases[i] = c; else d.cases.push(c);
    S.saveCases(d.cases);   // cho lưu bản nháp còn lỗi bước; lúc chạy mới chặn
    return { warnings: S.caseErrors(c, d.keys, d.cases) };
  },
  'case/delete'({ id }) {
    const d = S.load(), by = d.cases.filter(c => c.id !== id && c.buoc.some(s => s.hd === 'goi_kich_ban' && s.gt.trim() === id));
    if (by.length) throw bad('Kịch bản đang được gọi ở ' + by.map(c => c.id).slice(0, 5).join(', ') + '. Gỡ khỏi các nơi đó trước khi xoá.');
    S.saveCases(d.cases.filter(c => c.id !== id));
  },
  // sinh kịch bản từ kết quả test API: xem trước rồi mới tạo
  'sinh/xem'({ id, khe }, ctx) {
    const nguon = TA.danhSachNguon(ctx.apiRuns), cur = id || TA.chonNguon(ctx.apiRuns); if (!cur) return { nguon };
    const d = S.load(); d.khe = khe || d.khe; return Object.assign({ nguon, id: cur }, TA.xem(d, doc(cur, ctx)));
  },
  'sinh/tao'({ id, khe, chon }, ctx) {
    const d = S.load(); d.khe = Object.fromEntries(Object.entries(khe || {}).filter(([k, v]) => v && TA.KHE.some(x => x.id === k)).map(([k, v]) => [k, String(v)]));
    const src = doc(String(id || ''), ctx); let r; try { r = TA.tao(d, src, Array.isArray(chon) ? chon.map(String) : []); } catch (e) { throw bad(e.message); }
    S.saveKeys(d.keys); S.saveCases(d.cases); S.saveVars(d.vars, d.caiDat); S.saveKhe(d.khe); return { result: r };
  },
  vars({ values, secrets, caiDat }) {
    const d = S.load(), names = Object.keys(Object.assign({}, values, secrets)), wrong = names.find(n => !/^[\w.\-]+$/.test(n));
    if (wrong) throw bad('Tên biến "' + wrong + '" không hợp lệ: chỉ gồm chữ không dấu, số, gạch dưới.');
    if (values) {
      const leak = Object.keys(values).find(S.isSecretName); if (leak) throw bad('Biến "' + leak + '" giống mật khẩu / token – hãy tick "Ẩn" để lưu ở ô ẩn.');
      d.vars = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)]));
    }
    if (secrets) { const s = {}; Object.entries(secrets).forEach(([k, v]) => { const val = v === null ? d.secrets[k] : String(v); if (val) s[k] = val; }); S.saveSecrets(s); }   // null = giữ giá trị đã lưu
    S.saveVars(d.vars, caiDat ? cleanOpts(caiDat) : d.caiDat);
  },
  import({ content, replace }) {
    let p; try { p = JSON.parse(String(content || '').replace(/^\uFEFF/, '')); } catch (e) { throw bad('File không phải JSON hợp lệ.'); }
    if (!p || (!Array.isArray(p.keys) && !Array.isArray(p.cases))) throw bad('Không phải bộ test UI (thiếu keys / cases). Dùng file .uitest.json xuất từ tool.');
    const d = S.load(), res = S.merge(d, p, !!replace); if (res.errors.length) throw bad('Bộ test có key lỗi: ' + res.errors.slice(0, 3).join(' | '));
    S.saveKeys(d.keys); S.saveCases(d.cases); S.saveVars(d.vars, d.caiDat);
    return { result: res };
  },
  mau() { return POST.import({ content: fs.readFileSync(MAU, 'utf8'), replace: true }); },
  run: ({ ids, opts, label }, ctx) => start(Array.isArray(ids) ? ids.map(String) : [], cleanOpts(Object.assign({}, S.load().caiDat, opts)), label, ctx.demoUrl, ctx.emit),
  stop() { if (control && job && job.status === 'running') { const j = job, c = control; c.stop = true; if (c.close) setTimeout(() => { if (j.status === 'running') c.close(); }, 3000); } },
  save({ id }, ctx) {
    const x = runs.get(String(id)); if (!x) throw bad('Kết quả không còn trong bộ nhớ (tool đã khởi động lại).');
    if (!x.saved) { const f = R.save(x.run, x.label); x.saved = { html: '/reports/' + encodeURIComponent(path.basename(f.html)), md: '/reports/' + encodeURIComponent(path.basename(f.md)) }; }
    ctx.emit({ t: 'ui-saved' }); return { saved: x.saved };
  },
  'picker/open': ({ url }, ctx) => P.open({ url: String(url || '').trim().replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, k) => Object.assign({ demoUrl: ctx.demoUrl }, S.load().vars)[k] || m), browser: S.load().caiDat.browser, headless: !!process.env.UIT_HEADLESS_PICKER, onPick: async (d, page) => {
    const s = S.load(), g = await P.goiY(page, d, s.keys, vars(s, ctx)); ctx.emit({ t: 'ui-pick', d }); return g;
  }, onScan: (page, d) => { const s = S.load(); return P.scan(page, d, s.keys, vars(s, ctx)); }, onSave: k => {
    if (k.gop) { const d = S.load(), key = S.gopKey(d, k.gop); S.saveKeys(d.keys); S.saveCases(d.cases); S.saveVars(d.vars, d.caiDat); ctx.emit({ t: 'ui-key-saved', key }); return { key }; }
    if (Array.isArray(k.nhieu)) {   // lưu nhiều key một lần từ "Quét màn hình"; key lỗi thì trả lý do, các key khác vẫn lưu
      const loi = []; k.nhieu.forEach((x, n) => { try { luuKey({ key: { key: x.key, nhom: x.nhom, moTa: x.moTa, tim: x.tim }, boQuaTrung: x.boQuaTrung }); } catch (e) { loi.push({ n, error: e.message, trung: e.trung }); } });
      if (loi.length < k.nhieu.length) ctx.emit({ t: 'ui-key-saved', n: k.nhieu.length - loi.length }); return { loi };
    }
    const key = S.cleanKey(k).key; luuKey({ key: { key: k.key, nhom: k.nhom, moTa: k.moTa, tim: k.tim }, boQuaTrung: k.boQuaTrung }); ctx.emit({ t: 'ui-key-saved', key }); return { key };
  }, onClose: () => ctx.emit({ t: 'ui-picker', open: false }) }),
  'picker/close': () => P.close(),
  'install-browser'(b, ctx) {
    if (installing) throw bad('Đang tải Chromium, đợi xong.');
    installing = true;
    const p = spawn(process.execPath, [path.join(path.dirname(require.resolve('playwright-core/package.json')), 'cli.js'), 'install', 'chromium'], { windowsHide: true }); let out = '';
    [p.stdout, p.stderr].forEach(s => s.on('data', x => { out = (out + x).slice(-2000); }));
    const end = (ok, msg) => { if (!installing) return; installing = false; ctx.emit({ t: 'ui-install', ok, msg }); };
    p.on('error', e => end(false, e.message)); p.on('close', c => end(c === 0, c === 0 ? 'Đã tải xong Chromium.' : 'Tải Chromium lỗi: ' + out.trim().split('\n').slice(-2).join(' ')));
  },
};

// chỉ nhận yêu cầu từ chính giao diện của tool (chặn trang web lạ gọi vào cổng nội bộ)
function sameOrigin(req) {
  const host = String(req.headers.host || ''); if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) return false;
  return !req.headers.origin || req.headers.origin === 'http://' + host;
}

async function handle(req, res, u, { send, emit, readBody, apiRuns = () => [] }) {
  if (u.pathname === '/demo' || u.pathname === '/demo/') return send(res, 200, fs.readFileSync(DEMO), 'text/html; charset=utf-8');
  if (!sameOrigin(req)) return send(res, 403, { error: 'Chỉ dùng được từ giao diện của tool.' });
  const name = u.pathname.replace('/api/ui/', ''), g = k => u.searchParams.get(k) || '';
  try {
    if (req.method === 'POST') {
      if (!Object.prototype.hasOwnProperty.call(POST, name)) return send(res, 404, { error: 'not found' });
      const out = await POST[name](await readBody(req), { emit, apiRuns: apiRuns(), demoUrl: 'http://' + req.headers.host + '/demo/' });
      return send(res, 200, Object.assign({ ok: true }, out));
    }
    if (name === 'state') return send(res, 200, state());
    if (name === 'export') {
      const ids = u.searchParams.getAll('id'), body = JSON.stringify(S.exportPack(S.load(), ids), null, 2);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="bo-test-ui.uitest.json"', 'Cache-Control': 'no-store' }); return res.end(body);
    }
    const x = runs.get(g('run'));
    if (['result', 'anh', 'preview'].includes(name) && !x) return send(res, 404, { error: 'Kết quả không còn trong bộ nhớ (tool đã khởi động lại).' });
    if (name === 'result') return send(res, 200, Object.assign(pubRun(x), { cases: x.run.cases.map(c => Object.assign({}, c, { steps: c.steps.map(s => Object.assign({}, s, { anh: undefined, coAnh: !!s.anh })) })) }));
    if (name === 'preview') return send(res, 200, R.toHtml(x.run, 'Test UI: ' + x.label + (x.saved ? '' : ' (chưa lưu)')), 'text/html; charset=utf-8');
    if (name === 'anh') {
      const c = x.run.cases.find(y => y.id === g('id')), s = c && c.steps.find(y => y.no === g('no') && y.anh); if (!s) return send(res, 404, { error: 'Không có ảnh' });
      const [, type, b64] = s.anh.match(/^data:([^;]+);base64,(.*)$/); return send(res, 200, Buffer.from(b64, 'base64'), type);
    }
    return send(res, 404, { error: 'not found' });
  } catch (e) { return send(res, e.code === 400 ? 400 : 500, { error: e.message, trung: e.trung }); }
}
module.exports = { handle, DEMO, sameOrigin, running: () => installing || !!(job && job.status === 'running'), unsaved: () => [...runs.values()].filter(x => !x.saved).length, close: () => P.close() };
