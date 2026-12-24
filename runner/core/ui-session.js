/*
 * Phiên chạy Test UI: cài đặt chạy, lượt đang chạy, kết quả giữ trong bộ nhớ. Không biết gì về HTTP: tiến độ báo ra qua emit().
 */
'use strict';
const path = require('path');
const S = require('../data/ui-store');
const E = require('./ui-runner');
const R = require('../report/ui-report');

const OPT_DEF = { browser: 'auto', headless: true, timeout: 10, navTimeout: 30, slowMo: 0, retries: 0, screenshotEach: false, keepSession: false, luuLoi: true, viewport: '1366x768' };

let job = null, control = null;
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
    const dat = new Set(run.cases.flatMap(c => c.steps).filter(s => s.status === 'pass' && s.keyDat).map(s => s.key));
    try { S.xacNhanQuaBuoc(dat, data.keys); } catch (e) { emit({ t: 'ui-log', msg: 'Không ghi được dấu xác nhận key: ' + e.message }); }
    let loi = null;   // case FAIL tự ghi ra file, không đợi bấm Lưu; ghi lỗi (ổ đầy, file đang mở) thì vẫn giữ kết quả
    if (opts.luuLoi) try { const f = R.saveErrors(run, j.label); if (f) loi = { n: f.n, html: '/reports/loi-ui/' + encodeURIComponent(f.ten) + '/loi.html' }; } catch (e) { emit({ t: 'ui-loi', error: e.message }); }
    run.id = j.id; runs.set(String(j.id), { run, label: j.label, saved: null, loi });
    while (runs.size > 20) runs.delete(runs.keys().next().value);
    j.status = run.status;
  }).catch(e => { j.status = 'error'; j.error = e.message; j.cases.forEach(c => { if (c.status === 'wait' || c.status === 'running') c.status = 'skip'; }); })
    .finally(() => { j.endedAt = Date.now(); emit({ t: 'ui-done', job: pubJob() }); });
  return { ok: true, id: j.id };
}
function stop() {
  if (control && job && job.status === 'running') { const j = job, c = control; c.stop = true; if (c.close) setTimeout(() => { if (j.status === 'running') c.close(); }, 3000); }
}
function save(id) {
  const x = runs.get(String(id)); if (!x) throw bad('Kết quả không còn trong bộ nhớ (tool đã khởi động lại).');
  if (!x.saved) { const f = R.save(x.run, x.label); x.saved = { html: '/reports/' + encodeURIComponent(path.basename(f.html)), md: '/reports/' + encodeURIComponent(path.basename(f.md)) }; }
  return x.saved;
}
const running = () => !!(job && job.status === 'running');
const unsaved = () => [...runs.values()].filter(x => !x.saved).length;

module.exports = { cleanOpts, pubRun, pubJob, start, stop, save, runs, running, unsaved, bad };
