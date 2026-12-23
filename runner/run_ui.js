#!/usr/bin/env node
/*
 * Chạy kịch bản UI bằng dòng lệnh (không mở giao diện tool). Dùng chung Kho Key, kịch bản, biến đã lưu trên giao diện.
 *   node run_ui.js --all                      mọi kịch bản (trừ kịch bản con)
 *   node run_ui.js --id "TC_UI_001,TC_UI_002" theo mã
 *   node run_ui.js --nhom "Bán hàng"          theo nhóm          --tag smoke   theo tag
 *   --hien            hiện trình duyệt khi chạy          --trinh-duyet msedge|chrome|chromium
 *   --cho 20          chờ mỗi bước tối đa 20 giây        --chay-lai 1   chạy lại case FAIL 1 lần
 *   --bo-test f.uitest.json   chạy từ file bộ test đã xuất, không dùng dữ liệu đang lưu
 *   --no-save         không ghi báo cáo và không tự lưu case lỗi vào ketqua
 * Biến / mật khẩu: lấy từ trang "Biến UI", hoặc đặt biến môi trường UI_<tên biến> (vd UI_matKhau).
 * Mã thoát: 0 = tất cả PASS, 1 = có FAIL / lỗi / bị dừng.
 */
'use strict';
const fs = require('fs');
const http = require('http');
const S = require('./data/ui-store');
const E = require('./core/ui-runner');
const R = require('./report/ui-report');
const { DEMO } = require('./server/ui-routes');

const argv = process.argv.slice(2), has = n => argv.includes('--' + n);
const arg = n => { const i = argv.indexOf('--' + n); if (i < 0) return ''; const v = argv[i + 1]; if (!v || v.startsWith('--')) throw new Error('Thiếu giá trị sau --' + n); return v; };
const listOf = s => s.split(',').map(x => x.trim()).filter(Boolean);

(async () => {
  const data = S.load();
  if (arg('bo-test')) { data.keys = []; data.cases = []; const r = S.merge(data, JSON.parse(fs.readFileSync(arg('bo-test'), 'utf8')), true); if (r.errors.length) throw new Error(r.errors.join(' | ')); }
  Object.keys(process.env).filter(k => k.startsWith('UI_')).forEach(k => { const n = k.slice(3); (S.isSecretName(n) ? data.secrets : data.vars)[n] = process.env[k]; });
  const ids = listOf(arg('id')), nhom = arg('nhom').toLowerCase(), tags = listOf(arg('tag'));
  if (!has('all') && !ids.length && !nhom && !tags.length) throw new Error('Chọn kịch bản: --all, --id "A,B", --nhom "Tên nhóm" hoặc --tag ten');
  const lost = ids.filter(id => !data.cases.some(c => c.id === id)); if (lost.length) throw new Error('Không có kịch bản: ' + lost.join(', '));
  const pick = data.cases.filter(c => ids.length ? ids.includes(c.id) : !c.con && (!nhom || c.nhom.toLowerCase() === nhom) && (!tags.length || tags.some(t => c.tags.includes(t))));
  let demo = null;
  if (!data.vars.demoUrl) { demo = http.createServer((q, r) => { r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.end(fs.readFileSync(DEMO)); }); await new Promise(r => demo.listen(0, '127.0.0.1', r)); data.vars.demoUrl = `http://127.0.0.1:${demo.address().port}/demo/`; }
  const opts = Object.assign({}, data.caiDat); if (has('hien')) opts.headless = false; if (arg('trinh-duyet')) opts.browser = arg('trinh-duyet'); if (arg('cho')) opts.timeout = arg('cho'); if (arg('chay-lai')) opts.retries = arg('chay-lai');
  const control = { stop: false }; process.on('SIGINT', () => { control.stop = true; });
  try {
    const run = await E.run({ ids: pick.map(c => c.id), data, opts, control, on: ev => { if (ev.t === 'ui-case' && ev.c.status !== 'running') console.log(`${{ pass: '✔ PASS', fail: '✖ FAIL', skip: '- BỎ QUA' }[ev.c.status]}  ${ev.c.id} ${ev.c.ten}${ev.c.err ? '\n        ' + ev.c.err : ''}`); else if (ev.t === 'ui-log') console.log(ev.msg); } });
    console.log(`\nPASS ${run.totals.pass} · FAIL ${run.totals.fail} · BỎ QUA ${run.totals.skip} / tổng ${run.totals.total}`);
    if (!has('no-save')) {
      const ten = has('all') ? 'tat_ca' : arg('nhom') || arg('tag') || (ids.length === 1 ? ids[0] : ids.length + '_kich_ban'); console.log('Báo cáo: ' + R.save(run, ten).html);
      const loi = opts.luuLoi === false ? null : R.saveErrors(run, ten); if (loi) console.log('Case lỗi: ' + loi.html + '\nTổng hợp lỗi: ' + R.TONG);
    }
    process.exitCode = run.totals.fail || run.status !== 'done' ? 1 : 0;
  } finally { if (demo) demo.close(); }
})().catch(e => { console.error('[LỖI] ' + e.message); process.exitCode = 1; });
