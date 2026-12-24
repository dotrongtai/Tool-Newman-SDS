#!/usr/bin/env node
/*
 * Chạy bằng dòng lệnh (không giao diện). Giao diện web: chay_test.bat (Windows) / ./chay_test.sh (macOS, Linux).
 *   node run_folder.js --folder "BH_19"         chạy folder chuẩn bị rồi folder BH_19
 *   node run_folder.js --folder "BH_19,BH_23"   nhiều folder
 *   node run_folder.js --all                    mọi folder nghiệp vụ
 *   --no-setup        bỏ bước chạy folder chuẩn bị
 *   --mac-dinh "A,B"  lần này chạy trước các folder A, B thay cho danh sách folder chuẩn bị đã chọn trên giao diện
 *   --no-save         không ghi báo cáo vào thư mục ketqua
 *   --bien            chỉ in danh sách biến cần điền (tự phát hiện từ collection + environment) rồi thoát
 *   --lap 5           lặp 5 vòng            --du-lieu data.csv   file dữ liệu CSV/JSON, mỗi dòng 1 vòng (cột = biến)
 *   --nghi 500        nghỉ 500 ms giữa các request              --cho 60   chờ mỗi request tối đa 60 giây
 *   --dung-khi-loi    gặp case FAIL đầu tiên thì dừng
 * Các folder trong 1 lệnh chạy chung 1 lượt Newman nên biến set ở folder trước dùng được ở folder sau.
 * Báo cáo: ketqua\<thời gian>_<folder>.html và .md (+ latest.html, latest.md).
 * Biến cần điền: tool tự tìm (giống giao diện), dùng giá trị đã lưu ở runner\.inputs.json / .secrets.json; còn thiếu thì hỏi.
 * Mật khẩu / token: nhập khi được hỏi, hoặc đặt biến môi trường PM_<tên biến> (vd PM_password, PM_dbToken).
 * Mã thoát: 0 = không có case FAIL, 1 = có FAIL hoặc lỗi (dùng được cho CI).
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const L = require('./lib');
const { kiemTra } = require('./core/preflight');

const ask = (q, hidden) => new Promise(res => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
  if (hidden && process.stdin.isTTY) rl._writeToOutput = function (s) { if (s.includes(q)) rl.output.write(s); else rl.output.write('*'); };
  rl.question(q, a => { rl.close(); if (hidden) process.stdout.write('\n'); res(a.trim()); });
});
const MARK = { pass: '✔', fail: '✖', wait: '…' };
const progress = it => process.stdout.write(`${String(it.n).padStart(4)} ${MARK[it.mark]} ${it.iter ? "[vòng " + it.iter + "] " : ""}${it.name.slice(0, 100)}${it.fails ? '  (' + it.fails + ' lỗi)' : ''}\n`);

(async () => {
  const argv = process.argv.slice(2);
  const cfg = L.loadCfg();
  if (!cfg.collection || !cfg.environment) { console.error('[LỖI] Chưa có ' + [!cfg.collection && 'collection', !cfg.environment && 'environment'].filter(Boolean).join(' / ') + '. Hãy import trên giao diện (chay_test.bat → bước 1) hoặc chép file *.postman_collection.json / *.postman_environment.json vào ' + L.AUTO + ' rồi sửa runner/config.json (mẫu: runner/config.example.json).'); process.exit(1); }
  const col = L.readJson(path.join(L.AUTO, cfg.collection));
  const envBase = L.readJson(path.join(L.AUTO, cfg.environment));
  // giá trị đã nhập trên giao diện (cùng máy) được dùng lại
  const tryJson = f => { try { return fs.existsSync(f) ? L.readJson(f) : {}; } catch (e) { return {}; } };
  const inputs = Object.assign({}, tryJson(path.join(L.HERE, '.inputs.json'))[cfg.environment] || {});
  const secrets = Object.assign({}, tryJson(L.SECRET_FILE));
  const fields = L.detectFields(col, envBase, inputs, secrets);
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`Biến cần điền (${cfg.collection} + ${cfg.environment}):`);
  fields.filter(f => f.group === 'main').forEach(f => console.log('  ' + (f.has ? '✔' : f.required ? '✖' : '○') + ' ' + pad(f.key, 22) + pad(f.has ? (f.secret ? '••••••' : f.value) : (f.required ? 'CẦN NHẬP' : 'tuỳ chọn, trống'), 28).slice(0, 28) + ' ' + f.label + (f.usedIn ? '  · dùng ở: ' + f.usedIn.slice(0, 50) : '')));
  const other = fields.filter(f => f.group === 'other');
  if (other.length) console.log('  (+ ' + other.length + ' biến khác đã có giá trị: ' + other.map(f => f.key).join(', ') + ')');
  if (argv.includes('--bien')) return;
  for (const f of fields) {
    if (f.has || !f.required) continue;
    if (!process.stdin.isTTY) { if (f.block) { console.error('[LỖI] Thiếu ' + f.key + ' – đặt biến môi trường PM_' + f.key); process.exit(1); } continue; }
    const v = await ask(`Nhập ${f.label} (${f.key})${f.block ? '' : ' – Enter để bỏ qua'}: `, f.secret);
    if (!v && f.block) { console.error('[LỖI] ' + f.key + ' là bắt buộc.'); process.exit(1); }
    if (v) (f.secret ? secrets : inputs)[f.key] = v;
  }
  let env = L.applyInputs(envBase, inputs, secrets);
  const save = !argv.includes('--no-save');
  const arg = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const opts = { iterations: Number(arg('--lap')) || undefined, delay: Number(arg('--nghi')) || undefined, timeout: Number(arg('--cho')) ? Number(arg('--cho')) * 1000 : undefined, bail: argv.includes('--dung-khi-loi') };
  const ov = L.loadOverrides(cfg.collection);   // kiểm tra đã sửa trên giao diện (runner/sua-kiem-tra.json)
  if (L.overrideCount(ov)) { opts.overrides = ov; console.log('Dùng kiểm tra đã sửa trên giao diện ở ' + L.overrideCount(ov) + ' request.'); }
  if (arg('--du-lieu')) {
    const f = [path.resolve(arg('--du-lieu')), path.join(L.HERE, 'du-lieu', arg('--du-lieu'))].find(x => fs.existsSync(x));
    if (!f) { console.error('[LỖI] Không thấy file dữ liệu ' + arg('--du-lieu')); process.exit(1); }
    const info = L.readDataFile(f); opts.dataFile = f; console.log(`File dữ liệu: ${path.basename(f)} – ${info.rows} dòng, biến: ${info.columns.join(', ')}`);
    opts.dataRows = info.rows;
  }

  const all = L.listFolders(col);
  let folders;
  // folder chạy mặc định: --mac-dinh "A,B" ghi đè một lần; không thì lấy danh sách đã chọn trên giao diện (config.json)
  const pick = p => (all.find(f => f.name === p) || all.find(f => f.depth === 0 && f.name.startsWith(p)) || {}).name;
  let defaults = L.defaultFolders(col, cfg).folders;
  const di = argv.indexOf('--mac-dinh');
  if (di >= 0) { const raw = (argv[di + 1] || '').split(',').map(x => x.trim()).filter(Boolean); defaults = raw.map(pick); if (defaults.some(x => !x)) { console.error('[LỖI] Không tìm thấy folder chuẩn bị: ' + argv[di + 1]); process.exit(1); } }
  if (argv.includes('--all')) folders = all.filter(f => f.depth === 0 && !defaults.includes(f.name)).map(f => f.name);
  else {
    const i = argv.indexOf('--folder');
    if (i < 0 || !argv[i + 1]) { console.log('Dùng: node run_folder.js --folder "BH_19"  |  --all'); return; }
    folders = argv[i + 1].split(',').map(x => x.trim()).filter(Boolean).map(p => (all.find(f => f.name === p) || all.find(f => f.name.startsWith(p)) || {}).name);
    if (folders.some(x => !x)) { console.error('[LỖI] Không tìm thấy folder: ' + argv[i + 1]); process.exit(1); }
  }
  // kiểm tra trước khi chạy: chỉ in ra để biết, không chặn
  const NHAN = { dat: 'Đạt  ', 'chu-y': 'Chú ý', chan: 'LỖI  ' }, truoc = argv.includes('--no-setup') ? [] : defaults;
  console.log('=== Kiểm tra trước khi chạy');
  const kq = await kiemTra({ col, folders: truoc.concat(folders), giuBien: true, env, envGoc: envBase,
    tuNhap: Object.keys(inputs).concat(Object.keys(secrets), Object.keys(L.envSecrets())), cot: opts.dataFile ? L.readDataFile(opts.dataFile).columns : [] });
  kq.forEach(x => console.log(`  [${NHAN[x.muc]}] ${x.ten}: ${x.chiTiet}${x.cach ? ' ' + x.cach : ''}`));
  const meta = (label, fl, st) => ({ label, folders: fl, collection: cfg.collection, environment: cfg.environment, start: st.toLocaleString('vi-VN'), end: new Date().toLocaleString('vi-VN') });
  if (!argv.includes('--no-setup')) {
    const setup = defaults;
    if (setup.length) {
      console.log('=== Chạy folder chuẩn bị: ' + setup.join(' → '));
      const st = new Date(); const sum = await L.runNewman(col, env, setup, progress, { overrides: ov }).promise;
      env = sum.environment.toJSON(); const rep = L.buildReport(sum, meta('SETUP', setup, st));
      console.log(`Folder chuẩn bị: PASS ${rep.run.totals.pass} / FAIL ${rep.run.totals.fail}`);
    }
  }
  console.log('=== Chạy: ' + folders.join(' → '));
  const st = new Date(); const sum = await L.runNewman(col, env, folders, progress, opts).promise;
  const label = folders.length > 3 ? folders.length + '_folder' : folders.map(n => n.split(' ')[0]).join('+');
  const rep = L.buildReport(sum, Object.assign(meta(label, folders, st), { options: Object.assign({}, opts, { dataFile: opts.dataFile ? path.basename(opts.dataFile) : undefined, overrides: L.overrideCount(ov) || undefined }) })); const t = rep.run.totals;
  console.log(`\n===== ${t.cases} case | PASS ${t.pass} | FAIL ${t.fail} | BỎ QUA ${t.skip} | THĂM DÒ ${t.probe} =====`);
  const nn = c => (c.cause ? `\n         có thể do: ${c.cause.ten}. ${c.cause.cach}` : '');
  rep.cases.filter(c => c.status === 'fail').forEach(c => console.log(`✖ ${c.code}${c.iter ? " (vòng " + c.iter + ")" : ""}  mong muốn: ${c.expected}\n         hiện tại: ${c.actual}${nn(c)}`));
  if (save) {
    const o = L.writeRep(rep, label, folders); const c = rep.run.compare;
    if (c) console.log(`So với lần lưu trước (${c.label}): ${c.newFail} mới FAIL, ${c.stillFail} vẫn FAIL, ${c.fixed} đã hết lỗi`);
    else if (rep.run.chuaCoMoc) console.log(L.CHUA_CO_MOC + '.');
    console.log('Báo cáo: ' + o.html + '\n         ' + o.md);
  }
  process.exit(t.fail ? 1 : 0);
})().catch(e => { console.error('[LỖI] ' + e.message); process.exit(1); });
