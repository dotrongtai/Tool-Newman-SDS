/*
 * Test tự động cho phần Test API: khoá lại hành vi đang có trước khi tách code.
 * Bật tool thật trên bản sao tạm, chạy collection mẫu với backend giả (be-gia.js). Không đụng dữ liệu đang dùng.
 * Chạy: cd runner && npm run test:api
 * Báo cáo mẫu nằm ở test/mau/. Khi CỐ Ý đổi báo cáo: CAP_NHAT_MAU=1 npm run test:api, rồi xem lại phần thay đổi trước khi commit.
 */
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const B = require('./be-gia');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apitest-')), SRC = path.join(__dirname, '..'), RUN = path.join(tmp, 'runner'), OUT = path.join(tmp, 'ketqua'), MAU = path.join(__dirname, 'mau');
const SKIP = /^(node_modules|config\.json|\.secrets\.json|\.inputs\.json|sua-kiem-tra\.json|du-lieu|backup)$/;
fs.cpSync(SRC, RUN, { recursive: true, filter: f => !SKIP.test(path.relative(SRC, f)) });
fs.symlinkSync(path.join(SRC, 'node_modules'), path.join(RUN, 'node_modules'), 'junction');
const ENV = Object.assign({}, process.env, { EASYPOS_DATA_DIR: tmp, PORT: '18785' });
Object.keys(ENV).forEach(k => { if (/^PM_|^TOOL_CON$|^NODE_TEST/.test(k)) delete ENV[k]; });
const L = require('../lib'), { readHtml } = require('../core/ui-from-api');

const COL = 'mau.postman_collection.json', EV = 'gia.postman_environment.json';
let srv, base, be, beUrl; const events = [];
const wait = ms => new Promise(r => setTimeout(r, ms));
const get = u => fetch(base + u).then(async r => Object.assign(await r.json(), { http: r.status }));
const post = (u, b) => fetch(base + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) }).then(async r => Object.assign(await r.json(), { http: r.status }));
const text = u => fetch(base + u).then(r => r.text());
async function until(fn, msg) { for (let i = 0; i < 200; i++) { const v = await fn(); if (v) return v; await wait(100); } throw new Error('Đợi quá lâu: ' + msg); }
async function run(folders, options, concurrency) {
  const old = ((await get('/api/state')).job || {}).id; await post('/api/run', { folders, options, concurrency });
  return until(async () => { const j = (await get('/api/state')).job; return j && j.id !== old && j.status !== 'running' && j; }, 'chạy ' + folders);
}
const st = j => Object.fromEntries(j.cases.map(c => [c.code, c.status]));
const imp = (kind, name, content) => post('/api/import', { kind, name, content: typeof content === 'string' ? content : JSON.stringify(content) });

async function listen() {   // nghe sự kiện trực tiếp giống giao diện
  const r = await fetch(base + '/api/events'), rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
  try { for (;;) { const { done, value } = await rd.read(); if (done) return; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { events.push(JSON.parse(buf.slice(6, i))); buf = buf.slice(i + 2); } } }
  catch (e) { events.push({ t: 'dong', msg: e.message }); }   // tool tắt khi test xong
}

before(async () => {
  be = B.backend(); await new Promise(r => be.server.listen(0, '127.0.0.1', r)); beUrl = 'http://127.0.0.1:' + be.server.address().port;
  srv = spawn(process.execPath, ['server.js', '--no-open'], { cwd: RUN, env: ENV });
  base = await new Promise((res, rej) => { let o = ''; const on = d => { o += d; const m = o.match(/http:\/\/localhost:\d+/); if (m) res(m[0]); }; srv.stdout.on('data', on); srv.stderr.on('data', on); srv.on('exit', () => rej(new Error('Tool không bật được: ' + o))); });
  listen();
});
after(async () => { if (srv) { const x = new Promise(r => srv.once('exit', r)); srv.kill(); await x; } be.server.closeAllConnections(); be.server.close(); await wait(300); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); });

test('chưa có dữ liệu: tool vẫn mở, trạng thái rỗng, chạy thì không treo', async () => {
  const s = await get('/api/state'); assert.equal(s.collection, ''); assert.deepEqual(s.folders, []); assert.equal(s.job, null);
  assert.equal((await post('/api/default-folders', { folders: [] })).http, 400);
  await post('/api/run', { folders: ['X'] }); await until(() => events.find(e => e.t === 'log' && /Chưa chọn folder/.test(e.msg)), 'báo chưa chọn folder');
});

test('nhập file: từ chối file sai, nhận file đúng, nhập đè thì giữ bản cũ', async () => {
  for (const [kind, c, re] of [['collection', '{hỏng', /không phải JSON/i], ['collection', { a: 1 }, /thiếu info/], ['environment', { a: 1 }, /thiếu values/], ['khac', {}, /Sai loại/]]) { const r = await imp(kind, 'x', c); assert.equal(r.http, 400); assert.match(r.error, re); }
  let s = await imp('collection', 'mau', B.collection()); assert.equal(s.imported, COL); assert.equal(s.collectionName, 'Bộ mẫu test tool');
  s = await imp('environment', '../../gia.json', B.environment(beUrl)); assert.equal(s.imported, EV);
  assert.ok(fs.existsSync(path.join(tmp, EV)), 'tên file không được đi ra thư mục khác');
  await imp('collection', 'mau', B.collection()); assert.equal(fs.readdirSync(path.join(RUN, 'backup')).length, 1);
  assert.deepEqual(s.folders.map(f => [f.name.split(' ')[0], f.depth, f.cases]), [['SETUP', 0, 1], ['TAO', 0, 6], ['SUA', 0, 1], ['CON', 1, 1], ['VONG', 0, 1], ['CHAM', 0, 2], ['DOI', 0, 1]]);
});

test('biến cần điền: tự tìm đúng, thiếu thì chặn, mật khẩu không lộ', async () => {
  let s = await get('/api/state'); const f = k => s.fields.find(x => x.key === k);
  assert.deepEqual(s.missingSecrets.sort(), ['password', 'userID']); assert.equal(f('password').secret, true); assert.equal(f('url_epos').has, true);
  assert.equal(f('Authen'), undefined); assert.equal(f('donId'), undefined);   // collection tự set thì không hỏi
  await post('/api/setup'); await until(() => events.find(e => e.t === 'log' && /Chưa nhập/.test(e.msg)), 'báo thiếu biến');
  s = await post('/api/inputs', { values: { userID: B.TAI_KHOAN, password: B.MAT_KHAU, url_epos: beUrl } });
  assert.deepEqual(s.missingSecrets, []); assert.ok(!JSON.stringify(s).includes(B.MAT_KHAU)); assert.equal(f('userID').value, B.TAI_KHOAN);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(RUN, '.inputs.json'))), { [EV]: { userID: B.TAI_KHOAN } });   // chỉ lưu giá trị khác file environment
  assert.ok(!fs.existsSync(path.join(RUN, '.secrets.json')), 'không tick Ghi nhớ thì không lưu mật khẩu');
});

test('folder chuẩn bị: chọn, chặn tên sai, chạy đăng nhập', async () => {
  assert.equal((await post('/api/default-folders', { folders: ['Không có'] })).http, 400);
  const s = await post('/api/default-folders', { folders: ['SETUP Chuẩn bị', 'SETUP Chuẩn bị'] }); assert.deepEqual(s.defaultFolders, ['SETUP Chuẩn bị']);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(RUN, 'config.json'))), { collection: COL, environment: EV, defaultFolders: { [COL]: ['SETUP Chuẩn bị'] } });
  await post('/api/run', { folders: ['TAO Tạo đơn'] }); await until(() => events.find(e => e.t === 'log' && /Chưa chạy xong các folder chuẩn bị/.test(e.msg)), 'chặn khi chưa chạy folder chuẩn bị');
  await post('/api/setup'); const x = await until(async () => { const v = await get('/api/state'); return v.setup.status !== 'running' && v.setup.status !== 'idle' && v; }, 'chạy folder chuẩn bị');
  assert.equal(x.setup.status, 'done'); assert.equal(x.setup.totals.pass, 1); assert.ok(x.doneFolders['SETUP Chuẩn bị']);
});

let lan1;
test('chạy folder: đủ 6 loại trạng thái, giữ biến giữa folder, chi tiết case có che mật khẩu', async () => {
  const from = events.length, j = lan1 = await run(['TAO Tạo đơn', 'SUA Sửa đơn'], { keepVars: true }, 4);
  assert.deepEqual(st(j), { T01: 'pass', T02: 'fail', T03: 'skip', T04: 'probe', T05: 'no-test', T06: 'fail', S01: 'pass' });
  assert.deepEqual(j.totals, { pass: 2, fail: 2, skip: 1, probe: 1, noTest: 1, done: 7 }); assert.equal(j.concurrency, 1);
  assert.deepEqual(j.perFolder.map(x => x.name), ['TAO', 'SUA']); assert.equal(j.status, 'done');
  const c = j.cases.find(x => x.code === 'T01'), d = await get('/api/case?job=' + j.id + '&key=' + encodeURIComponent(c.key));
  assert.equal(c.expected, 'tạo được đơn'); assert.match(c.actual, /^HTTP 200 · đơn id \d+ \(DH\d+\)$/); assert.equal(c.steps, 2); assert.equal(d.reqs.length, 2);
  assert.ok(!d.reqs[0].url.includes('?')); assert.match(d.reqs[0].curl, /Bearer <TOKEN>/); assert.ok(!JSON.stringify(d).includes(B.TOKEN));
  assert.match(j.cases.find(x => x.code === 'T02').actual, /HTTP 400 · mã SO_LUONG_SAI · Số lượng phải lớn hơn 0/);
  assert.equal((await get('/api/case?job=1&key=x')).http, 404);
  assert.deepEqual(j.cases.filter(x => x.cause).map(x => [x.code, x.cause.ma]), [['T02', 'khac'], ['T06', 'ket-noi']], 'chỉ case FAIL có nguyên nhân');
  const nhan = events.slice(from).findIndex(e => e.t === 'case' && e.c.cause), xong = events.slice(from).findIndex(e => e.t === 'folderDone'); assert.ok(nhan >= 0 && nhan < xong, 'nhãn hiện ngay khi folder xong, không đợi hết lượt');
  const seq = events.slice(from).filter(e => e.jobId === undefined || e.jobId === j.id).map(e => e.t).filter((t, i, a) => t !== a[i - 1]);
  assert.equal(seq[0], 'job'); assert.equal(seq[seq.length - 1], 'done'); assert.equal(events.slice(from).filter(e => e.t === 'folderDone').length, 2);
});

const kiem = (folders, o = {}) => get('/api/preflight?' + new URLSearchParams([...folders.map(f => ['folder', f]), ...Object.entries(o)]));
const muc = (r, ma) => r.items.filter(x => x.ma === ma).map(x => x.muc);
test('kiểm tra trước khi chạy: server trả lời, biến do folder khác tạo, không gửi request của collection', async () => {
  const n = be.seen.length; let r = await kiem(['TAO Tạo đơn', 'SUA Sửa đơn'], { keepVars: 1 });
  assert.deepEqual(r.items.map(x => [x.ma, x.muc]), [['chuan-bi', 'dat'], ['bien', 'dat'], ['server', 'dat']]);
  assert.deepEqual(be.seen.slice(n).map(x => [x.method, x.path, x.auth]), [['GET', '/', undefined]], 'chỉ gọi thử địa chỉ gốc 1 lần, không kèm token');
  assert.ok(!JSON.stringify(r).includes(B.TOKEN) && !JSON.stringify(r).includes(B.MAT_KHAU));
  r = await kiem(['CON Nhóm con'], { keepVars: 1 }); assert.deepEqual(muc(r, 'bien-folder'), ['chu-y']);
  const x = r.items.find(i => i.ma === 'bien-folder'); assert.match(x.chiTiet, /donId do folder "TAO Tạo đơn" tạo/); assert.equal(x.hoi, false);
  assert.deepEqual(muc(await kiem(['TAO Tạo đơn', 'SUA Sửa đơn']), 'bien-folder'), ['chu-y'], 'không giữ biến thì folder sau vẫn thiếu');
  assert.deepEqual((await kiem([], { setup: 1 })).items.map(i => i.muc), ['dat', 'dat']);
  assert.equal((await kiem([])).http, 400); assert.equal((await kiem(['Không có'])).http, 400);
});

test('tiếp tục từ lượt trước: mặc định tắt, bật thì dùng biến của lượt vừa xong, chuẩn bị lại thì quên', async () => {
  await run(['TAO Tạo đơn'], { keepVars: true }); assert.equal((await get('/api/state')).lastRun.label, 'TAO');
  assert.equal(st(await run(['SUA Sửa đơn'], { keepVars: true })).S01, 'fail', 'mặc định bắt đầu lại từ biến sau folder chuẩn bị');
  await run(['TAO Tạo đơn'], { keepVars: true }); assert.deepEqual(muc(await kiem(['SUA Sửa đơn'], { keepVars: 1, tiepTuc: 1 }), 'bien-folder'), []);
  const j = await run(['SUA Sửa đơn'], { keepVars: true, tiepTuc: true }); assert.equal(st(j).S01, 'pass');
  assert.equal(j.options.tiepTuc, true); assert.ok(!JSON.stringify(await get('/api/state')).includes(B.TOKEN), 'biến của lượt trước không ra khỏi bộ nhớ');
  await post('/api/setup'); await until(async () => (await get('/api/state')).setup.status === 'done', 'chuẩn bị lại');
  assert.equal((await get('/api/state')).lastRun, null); assert.equal(st(await run(['SUA Sửa đơn'], { tiepTuc: true })).S01, 'fail');
});

test('kiểm tra server và biến (gọi thẳng core/preflight): cổng đóng, hết giờ, sai tên miền, token cũ, file dữ liệu', async () => {
  const P = require('../core/preflight'), http = require('http'), mo = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)));
  const treo = http.createServer(() => { /* không trả lời */ }), dong = http.createServer(), cTreo = await mo(treo), cDong = await mo(dong); await new Promise(r => dong.close(r));
  const col = B.collection(), e = (url, them = {}) => ({ values: Object.entries(Object.assign({ url_epos: url, userID: 'u', password: 'p' }, them)).map(([key, value]) => ({ key, value })) });
  const chay = (url, folders, o = {}) => P.kiemTra(Object.assign({ col, folders, giuBien: true, env: e(url, o.them), envGoc: e(url, o.them), cho: 300 }, o));
  const sv = async url => (await chay(url, ['SETUP Chuẩn bị'])).find(x => x.ma === 'server');
  try {
    let x = await sv('http://127.0.0.1:' + cDong); assert.equal(x.muc, 'chan'); assert.equal(x.hoi, true); assert.match(x.cach, /tắt hoặc sai cổng/);
    x = await sv('http://127.0.0.1:' + cTreo); assert.equal(x.muc, 'chan'); assert.match(x.chiTiet, /Hết thời gian chờ/);
    x = await sv('http://khong-co.invalid'); assert.equal(x.muc, 'chan'); assert.match(x.chiTiet, /Không tìm thấy địa chỉ/);
    x = await sv('http://a b'); assert.equal(x.muc, 'chan'); assert.match(x.chiTiet, /không phải là địa chỉ/);
    x = await sv(beUrl); assert.equal(x.muc, 'dat'); assert.match(x.chiTiet, /HTTP 401/);
    assert.equal((await P.kiemTra({ col: { item: [{ name: 'R', item: [] }] }, folders: ['R'], env: e(''), envGoc: e('') })).find(i => i.ma === 'server').muc, 'chu-y', 'không có địa chỉ server');
  } finally { treo.closeAllConnections(); treo.close(); }
  const nhac = async (f, o) => (await chay(beUrl, f, o)).filter(i => i.ma === 'bien-folder').map(i => i.chiTiet).join('\n');
  assert.match(await nhac(['DOI Lúc được lúc không']), /Authen do folder "SETUP Chuẩn bị"/); assert.equal(await nhac(['SETUP Chuẩn bị', 'TAO Tạo đơn']), '');
  const cu = { Authen: 'token-cu-trong-file' }, t = await nhac(['DOI Lúc được lúc không'], { them: cu }); assert.match(t, /có thể đã hết hạn/); assert.ok(!t.includes(cu.Authen));
  assert.equal(await nhac(['DOI Lúc được lúc không'], { them: cu, tuNhap: ['Authen'] }), '', 'người dùng tự nhập token thì không nhắc');
  assert.equal(await nhac(['CON Nhóm con'], { them: { Authen: 'x' }, tuNhap: ['Authen'], cot: ['donId'] }), '', 'biến có trong file dữ liệu');
  const long = { item: [{ name: 'TOAN_BO', item: [col.item[0], col.item[1]] }] };   // giống CHAY_TOAN_BO: chỉ đúng folder con cần tick
  assert.match((await P.kiemTra({ col: long, folders: ['TAO Tạo đơn'], env: e(beUrl), envGoc: e(beUrl) })).map(i => i.chiTiet).join(), /do folder "SETUP Chuẩn bị" tạo/);
});

test('không giữ biến: folder sau không thấy đơn của folder trước', async () => {
  const j = await run(['TAO Tạo đơn', 'SUA Sửa đơn'], {}, 2); assert.equal(st(j).S01, 'fail'); assert.equal(j.concurrency, 2);
});

// bỏ phần thay đổi theo từng lần chạy (giờ, cổng, id, thời gian) để so được với báo cáo mẫu
const xep = m => m.split('\n').filter(Boolean).sort().join('\n') + '\n';
const norm = s => s.replace(/\r/g, '').replace(/127\.0\.0\.1:\d+/g, 'MAY_CHU').replace(/\d{1,2}:\d{2}:\d{2} \d{1,2}\/\d{1,2}\/\d{4}/g, 'LUC').replace(/\bDH\d+/g, 'DHn').replace(/(\bid |\/don\/|(?:"|&quot;)id(?:"|&quot;): ?)1\d\d\b/g, '$1ID')
  .replace(/\b\d+(\.\d+)? (ms|giây)\b/g, 'TG').replace(/"(ms|avgMs|durationMs)":\d+/g, '"$1":0').replace(/socket hang up|(read|write) ECONNRESET/g, 'MAT_KET_NOI')
  .replace(/(\| TG \|.*\n)+/g, xep).replace(/(<tr><td[^>]*>TG<\/td>.*?<\/tr>\s*)+/g, m => xep(m.replace(/<\/tr>\s*/g, '</tr>\n')));   // bảng "chậm nhất" xếp theo thời gian thật nên thứ tự đổi mỗi lần
function soMau(ten, noiDung) {
  const f = path.join(MAU, ten); if (process.env.CAP_NHAT_MAU) fs.writeFileSync(f, noiDung);
  assert.equal(noiDung, fs.readFileSync(f, 'utf8').replace(/\r/g, ''), 'Báo cáo khác bản mẫu test/mau/' + ten);
}
test('lưu báo cáo: chỉ md + html, đúng như bản mẫu, có che mật khẩu, không đọc được file ngoài', async () => {
  assert.match(await text(lan1.html), /CHƯA LƯU/); assert.equal(fs.existsSync(OUT) ? fs.readdirSync(OUT).length : 0, 0);
  const r = await post('/api/save', { id: lan1.id }); assert.equal(r.ok, true);
  const files = fs.readdirSync(OUT); assert.ok(files.every(f => /\.(md|html)$/.test(f)), files.join()); assert.equal(files.length, 6);   // md, html, latest x2, 2 folder
  const md = await text('/reports/latest.md'), html = await text(r.saved.html);
  assert.ok(![md, html].some(x => x.includes(B.MAT_KHAU) || x.includes(B.TOKEN)));
  soMau('bao-cao-api.md', norm(md)); soMau('bao-cao-api.html', norm(html));
  assert.equal((await post('/api/save', { id: lan1.id })).saved.html, r.saved.html); assert.equal((await post('/api/save', { id: 1 })).http, 404);
  assert.equal((await fetch(base + '/reports/..%2frunner%2fconfig.json')).status, 404); assert.ok((await get('/api/reports')).reports.length === 6);
});

test('so với lần lưu trước: MỚI FAIL / VẪN FAIL / ĐÃ HẾT LỖI', async () => {
  const a = await run(['DOI Lúc được lúc không']); assert.equal(st(a).D01, 'fail'); await post('/api/save', { id: a.id });
  const b = await run(['DOI Lúc được lúc không']); assert.equal(st(b).D01, 'pass'); await post('/api/save', { id: b.id });
  assert.match(await text('/reports/latest.md'), /ĐÃ HẾT LỖI/);
  const rep = (s, c = 'x') => ({ run: { collection: c }, cases: [{ folder: 'f', code: 'A', status: s }] }), prev = s => ({ run: { collection: 'x' }, cases: [{ key: 'f|A', status: s }] });
  for (const [cu, moi, t] of [['pass', 'fail', 'new-fail'], ['fail', 'fail', 'still-fail'], ['fail', 'pass', 'fixed'], ['pass', 'pass', undefined]]) assert.equal(L.compareRep(rep(moi), prev(cu)).cases[0].trend, t);
  assert.equal(L.compareRep(rep('fail', 'y'), prev('pass')).run.compare, undefined);   // khác collection thì không so
});

test('chỉ so với lần lưu cùng environment và có case trùng, không có thì ghi rõ', async () => {
  const lichSu = async () => (await get('/api/state')).history[0], moi = async f => { await run([f]); return lichSu(); };
  let h = await moi('DOI Lúc được lúc không'); assert.equal(h.chuaCoMoc, false); assert.equal(h.compare.matched, 1);
  await imp('environment', 'gia2', B.environment(beUrl)); await post('/api/inputs', { values: { userID: B.TAI_KHOAN, password: B.MAT_KHAU } });
  const chuanBi = async () => { await post('/api/setup'); await until(async () => (await get('/api/state')).setup.status === 'done', 'chuẩn bị'); }; await chuanBi();
  h = await moi('DOI Lúc được lúc không'); assert.equal(h.compare, undefined, 'khác environment thì không so'); assert.equal(h.chuaCoMoc, true);
  await wait(1100);   // tên file theo giây: đợi để không ghi đè báo cáo vừa lưu ở test trước
  const luu = await post('/api/save', { id: h.id }); assert.match(await text(luu.saved.html), /Chưa có lần lưu nào của các case này trên environment này để so/); assert.match(await text('/reports/latest.md'), /Chưa có lần lưu nào của các case này trên environment này để so/);
  await post('/api/select', { environment: EV }); await chuanBi();
  h = await moi('DOI Lúc được lúc không'); assert.equal(h.compare.matched, 1, 'latest.html là của environment khác: phải tìm được bản cũ hơn'); assert.equal(h.chuaCoMoc, false);
  h = await moi('TAO Tạo đơn'); assert.equal(h.compare.matched, 6, 'bỏ qua lần lưu không có case trùng'); assert.equal(h.compare.newFail, 0);
  const rep = e => ({ run: { collection: 'x', environment: e }, cases: [{ folder: 'f', code: 'A', status: 'fail' }] }), cu = { run: { collection: 'x' }, cases: [{ key: 'f|A', status: 'pass' }] };
  assert.equal(L.compareRep(rep('dev'), cu).run.chuaCoMoc, true, 'báo cáo đời cũ không ghi environment thì không dùng làm mốc');
});

// [mã nhóm, tên request, URL, kiểm tra, mô tả]: chạy thật qua Newman với backend giả
const tra = n => `pm.test('BE nhận đơn: HTTP ${n}', () => pm.response.to.have.status(${n}));`, sai = ten => `pm.test('${ten}', () => { throw new Error('sai dữ liệu, thực tế: HTTP ' + (pm.response && pm.response.code)); });`;
const NGUYEN_NHAN = [
  ['ket-noi', 'K1', '{{url}}/chet', sai('có phản hồi')], ['ket-noi', 'K2', '{{url}}/ma/503', tra(200)], ['ket-noi', 'K3', '{{dbApiUrl}}/ma/502', tra(200)],
  ['dang-nhap', 'Q1', '{{url}}/ma/401', tra(200)], ['dang-nhap', 'Q2', '{{url}}/ma/403/{{thieu}}', tra(400)], ['dang-nhap', 'Q3', '{{url}}/ma/401', sai('BE từ chối đơn (HTTP 4xx)')], ['dang-nhap', 'Q4_DB', '{{dbApiUrl}}/ma/401', tra(200)],
  ['thieu-du-lieu', 'B1', '{{url}}/ma/404/{{thieu}}', tra(200)], ['thieu-du-lieu', 'B2', '{{url}}/ma/404/{{rong}}?a=1', tra(200)], ['thieu-du-lieu', 'B3', '{{url}}/ma/500?id={{rong}}', tra(200)],
  ['be-loi', 'H1', '{{url}}/ma/500', tra(200)], ['be-loi', 'H2', '{{url}}/ma/400?loi=EXCEPTION_ERROR', sai('Không lỗi hệ thống (HTTP < 500, không EXCEPTION_ERROR)')], ['be-loi', 'H3', '{{url}}/ma/500', sai('Không lỗi hệ thống (HTTP < 500, không EXCEPTION_ERROR)')],
  ['kiem-db', 'D1', '{{dbApiUrl}}/ma/200', sai('tồn kho giảm đúng')], ['kiem-db', 'D2_DB', '{{url}}/ma/200', sai('tồn kho giảm đúng')], ['kiem-db', 'D3', '{{dbApiUrl}}/ma/500', tra(200)],
  ['be-khong-chan', 'C1', '{{url}}/ma/200', tra(400)], ['be-khong-chan', 'C2', '{{url}}/ma/200', tra(401)], ['be-khong-chan', 'C3', '{{url}}/ma/200', sai('BE từ chối đơn (HTTP 4xx)')], ['be-khong-chan', 'C4', '{{url}}/ma/200', sai('phải bị chặn'), 'Kỳ vọng: HTTP 400'],
  ['be-khong-chan', 'C5', '{{url}}/ma/200', "pm.test('mã đúng', () => pm.expect(pm.response.code).to.be.oneOf([400, 422]));"],
  // mong muốn chính là 401 / 403 / 500 thì không xếp theo mã HTTP đó
  ['khac', 'M1', '{{url}}/ma/401', tra(401) + sai('lý do đúng')], ['khac', 'M2', '{{url}}/ma/403', tra(401)], ['khac', 'M3', '{{url}}/ma/500', tra(500) + sai('lý do đúng')], ['khac', 'M4', '{{url}}/ma/503', tra(503) + sai('lý do đúng')],
  ['khac', 'M5', '{{url}}/ma/400?loi=EXCEPTION_ERROR', sai('mã lỗi là EXCEPTION_ERROR')], ['khac', 'M6', '{{url}}/ma/404', tra(200)], ['khac', 'M7', '{{url}}/ma/200', sai('số lượng đúng, HTTP khác 400')],
];
test('nguyên nhân FAIL: đúng nhóm, đúng gợi ý, xét bước lỗi đầu tiên; đọc ngược báo cáo vẫn đúng', async () => {
  const rq = ([, ten, url, exec, mota]) => ({ name: ten + ' thử', request: { method: 'GET', url, description: mota }, event: [{ listen: 'test', script: { exec: [exec] } }] });
  const chay = async ds => L.buildReport(await L.runNewman({ info: { name: 'x', schema: B.collection().info.schema }, item: [{ name: 'F', item: ds.map(rq) }] },
    { values: [{ key: 'url', value: beUrl }, { key: 'dbApiUrl', value: beUrl }, { key: 'rong', value: '' }].map(v => Object.assign({ enabled: true }, v)) }, ['F'], null, {}).promise, { label: 'thu', environment: 'e' });
  const rep = await chay(NGUYEN_NHAN), c = k => rep.cases.find(x => x.code === k);
  assert.deepEqual(rep.cases.map(x => [x.code, (x.cause || {}).ma]), NGUYEN_NHAN.map(x => [x[1].replace(/_DB$/, ''), x[0]]));
  assert.match(c('B1').cause.cach, /^Biến chưa có giá trị: thieu\. /); assert.match(c('B3').cause.cach, /: rong\. /); assert.match(c('Q4').cause.cach, /token của Query Studio/); assert.match(c('D3').cause.cach, /^Query Studio trả HTTP 500/);
  const hai = await chay([['', 'A1', '{{url}}/ma/200', tra(200)], ['', 'A1_GET', '{{url}}/ma/500', tra(200)], ['', 'A1_DB', '{{dbApiUrl}}/ma/200', sai('đúng')], ['', 'A2', '{{url}}/ma/200', tra(200)]]);
  assert.deepEqual(hai.cases.map(x => [x.code, x.cause && x.cause.ma]), [['A1', 'be-loi'], ['A2', undefined]]);
  const f = path.join(tmp, 'doc-nguoc.html'), doc = r => { fs.writeFileSync(f, L.toHtml(r, 'x')); return readHtml(f).cases; }, moi = doc(rep), md = L.toMarkdown(rep);
  assert.match(fs.readFileSync(f, 'utf8'), /Có thể do: Kết nối \/ server\./); assert.match(md, /- Nguyên nhân có thể: Kết nối \/ server\. Cách kiểm tra: /); assert.match(md, /phỏng đoán/);
  rep.cases.forEach(x => { delete x.cause; });   // báo cáo đời cũ không có nhãn
  assert.deepEqual(doc(rep), moi, 'thêm nhãn không làm đổi kết quả đọc ngược'); assert.equal(moi.length, NGUYEN_NHAN.length); assert.ok(!/Có thể do|class="nn"/.test(fs.readFileSync(f, 'utf8'))); assert.ok(!/Nguyên nhân/.test(L.toMarkdown(rep)));
});

test('nhiều vòng: lặp N lần, file dữ liệu CSV / JSON, file hỏng thì báo', async () => {
  let j = await run(['VONG Nhiều vòng'], { iterations: 3 }); assert.deepEqual(j.cases.map(c => c.code), ['V01 #1', 'V01 #2', 'V01 #3']); assert.equal(j.totals.pass, 3);
  assert.equal((await post('/api/data', { name: 'a.exe', content: '' })).http, 400); assert.equal((await post('/api/data', { name: 'hong.json', content: '{"a":1}' })).http, 400);
  const d = await post('/api/data', { name: 'sl.csv', content: '\uFEFFsl,ghi_chu\n5,a\n0,b\n' }); assert.equal(d.rows, 2); assert.deepEqual(d.columns, ['sl', 'ghi_chu']);
  j = await run(['VONG Nhiều vòng'], { dataFile: 'sl.csv' }); assert.deepEqual(j.cases.map(c => c.status), ['pass', 'fail']);
  assert.deepEqual((await post('/api/data/delete', { name: 'sl.csv' })).dataFiles, []);
});

test('timeout từng request, dừng ở lỗi đầu tiên, bấm Dừng giữa chừng', async () => {
  let j = await run(['CHAM Chậm'], { timeout: 300 }); assert.equal(j.totals.fail, 2);
  j = await run(['CHAM Chậm', 'VONG Nhiều vòng'], { timeout: 300, bail: true }); assert.equal(j.status, 'stopped'); assert.ok(!j.cases.some(c => c.code === 'V01'));
  await post('/api/run', { folders: ['CHAM Chậm'] }); const id = (await until(async () => { const x = (await get('/api/state')).job; return x.status === 'running' && x; }, 'đang chạy')).id;
  for (const u of ['/api/inputs', '/api/import', '/api/select', '/api/default-folders', '/api/overrides', '/api/reload', '/api/update']) assert.equal((await post(u)).http, 409, u + ' phải bị chặn khi đang chạy');
  await post('/api/stop'); j = await until(async () => { const x = (await get('/api/state')).job; return x.id === id && x.status !== 'running' && x; }, 'dừng'); assert.equal(j.status, 'stopped'); assert.ok(j.cases.length < 2);
});

test('sửa kiểm tra bằng form: tắt kiểm tra cũ, thêm kiểm tra mới, chặn dữ liệu sai', async () => {
  const key = 'TAO Tạo đơn / T02 số lượng 0', add = (kind, op, value, p = '') => ({ kind, op, value, path: p });
  for (const c of [add('status', '=', 'abc'), add('field', '=', '1'), add('time', '<', '0'), add('la', '=', '1'), add('body', '=', 'x')]) assert.equal((await post('/api/overrides', { key, add: [c] })).http, 400, JSON.stringify(c));
  const r = await post('/api/overrides', { key, off: ['[T02] cho tạo số lượng 0: HTTP 200'], add: [add('status', '=', '400'), add('field', '=', 'SO_LUONG_SAI', 'message[0].code'), add('body', 'chứa', "' + hack"), add('header', '=', 'gia', 'X-Ban'), add('time', '<', '5000')] });
  assert.equal(r.map[key].add.length, 5); let j = await run(['TAO Tạo đơn'], {}); const c = j.cases.find(x => x.code === 'T02'), d = await get('/api/case?job=' + j.id + '&key=' + encodeURIComponent(c.key));
  assert.deepEqual(d.reqs[0].asserts.map(a => a.skipped ? 'tắt' : a.ok), ['tắt', true, true, false, true, true]); assert.equal(j.options.overrides, 1);
  assert.deepEqual((await post('/api/overrides', { clearAll: true })).map, {}); j = await run(['TAO Tạo đơn'], {}); assert.match(j.cases.find(x => x.code === 'T02').err, /cho tạo số lượng 0/);
});

test('mọi phép so sánh trên form cho kết quả đúng', async () => {
  const vm = require('vm'), J = { a: { b: 5, r: '', ds: [1], t: 'xin chào' } };
  const chay = c => { let loi = null; const col = L.applyOverrides({ item: [{ name: 'x', event: [] }] }, { x: { add: [c] } }), pm = { test: (n, f) => { try { f(); } catch (e) { loi = e.message; } }, response: { code: 200, responseTime: 50, json: () => J, text: () => JSON.stringify(J), headers: { get: k => (k === 'X' ? 'abc' : undefined) } } }; vm.runInNewContext(col.item[0].event[0].script.exec.join('\n'), { pm }); return loi === null; };
  const f = (p, op, value, dung) => assert.equal(chay({ kind: 'field', path: p, op, value }), dung, p + ' ' + op + ' ' + value);
  f('a.b', '=', '5', true); f('a.b', '=', '6', false); f('a.b', '≠', '6', true); f('a.b', '>', '4', true); f('a.b', '≥', '5', true); f('a.b', '<', '5', false); f('a.b', '≤', '5', true); f('a.t', 'chứa', 'chào', true); f('a.t', 'không chứa', 'chào', false);
  f('a.b', 'có', '', true); f('a.z', 'có', '', false); f('a.z', 'không có', '', true); f('a.r', 'rỗng', '', true); f('a.ds', 'không rỗng', '', true); f('a.ds[0]', '=', '1', true);
  assert.equal(chay({ kind: 'status', op: 'thuộc', value: '200, 201' }), true); assert.equal(chay({ kind: 'status', op: '≠', value: '200' }), false); assert.equal(chay({ kind: 'time', op: '<', value: '40' }), false);
  assert.equal(chay({ kind: 'header', path: 'X', op: 'chứa', value: 'b' }), true); assert.equal(chay({ kind: 'header', path: 'Y', op: 'có', value: '' }), false); assert.equal(chay({ kind: 'body', op: 'không chứa', value: 'chào' }), false);
});

test('sua-kiem-tra.json hỏng: báo tên file, chặn chạy, không ghi đè; sửa xong thì chạy lại được', async () => {
  const f = path.join(RUN, 'sua-kiem-tra.json'), cu = fs.existsSync(f) ? fs.readFileSync(f) : null, hong = '{\n  "a.json": { "r": { "off": ["x"] } },\n}';
  fs.writeFileSync(f, hong); const s = await get('/api/state'), l = s.fileErrors;
  assert.deepEqual(l.map(x => [x.loai, x.chan]), [['sua-kiem-tra', true]]); assert.match(l[0].msg, /File sua-kiem-tra\.json sai cú pháp JSON/);
  for (const b of [{ key: 'TAO Tạo đơn / T01', off: ['x'], add: [] }, { clearAll: true }]) assert.match((await post('/api/overrides', b)).error, /sua-kiem-tra\.json/);
  assert.match((await get('/api/overrides')).error, /sua-kiem-tra\.json/); assert.equal(fs.readFileSync(f, 'utf8'), hong, 'không được ghi đè file đang hỏng');
  const tu = events.length; await post('/api/run', { folders: ['TAO Tạo đơn'] }); await until(() => events.slice(tu).find(e => e.t === 'log' && /sua-kiem-tra\.json/.test(e.msg)), 'chặn chạy');
  await post('/api/setup'); assert.notEqual((await get('/api/state')).setup.status, 'running'); assert.equal(events.slice(tu).filter(e => e.t === 'job').length, 0);
  if (cu) fs.writeFileSync(f, cu); else fs.unlinkSync(f);
  assert.deepEqual((await get('/api/state')).fileErrors, []); assert.equal((await run(['DOI Lúc được lúc không'])).status, 'done');
});

test('collection / environment / config.json hỏng: tool vẫn mở, nêu tên file, chọn hoặc import lại thì hết lỗi', async () => {
  const cot = path.join(tmp, 'hong'), chay = path.join(cot, 'runner'); fs.cpSync(RUN, chay, { recursive: true, filter: x => !SKIP.test(path.relative(RUN, x)) });
  fs.symlinkSync(path.join(SRC, 'node_modules'), path.join(chay, 'node_modules'), 'junction');
  const ghi = (n, c) => fs.writeFileSync(path.join(cot, n), c), cfg = path.join(chay, 'config.json'), mk = 'MatKhau-Bi-Mat';
  ghi('a.postman_collection.json', '{"info":{"name":"a"},"item":['); ghi('b.postman_environment.json', `{"values":[{"key":"password","value":"${mk}"},]}`); ghi('c.postman_collection.json', '\uFEFF' + JSON.stringify(B.collection()));
  fs.writeFileSync(cfg, '{ "collection": "a.postman_collection.json", '); fs.writeFileSync(path.join(chay, '.inputs.json'), '{hỏng');
  const p = spawn(process.execPath, ['server.js', '--no-open'], { cwd: chay, env: Object.assign({}, ENV, { EASYPOS_DATA_DIR: cot, PORT: '18795' }) }), dong = new Promise(r => p.once('exit', r));
  try {
    const goc = await new Promise((res, rej) => { let o = ''; p.stdout.on('data', d => { o += d; const m = o.match(/http:\/\/localhost:\d+/); if (m) res(m[0]); }); p.on('exit', () => rej(new Error('Tool không mở được: ' + o))); });
    const goi = (u, b) => fetch(goc + u, b && { method: 'POST', body: JSON.stringify(b) }).then(r => r.json()), loai = s => s.fileErrors.map(x => x.loai).sort();
    let s = await goi('/api/state'); assert.deepEqual(loai(s), ['bien', 'collection', 'config', 'environment']); assert.ok(s.fileErrors.every(x => x.cach && /File .+ sai cú pháp JSON/.test(x.msg)));
    assert.ok(!JSON.stringify(s).includes(mk), 'thông báo lỗi không được chép nội dung file'); assert.deepEqual(s.folders, []);
    assert.match((await goi('/api/inputs', { values: {} })).error, /sai cú pháp JSON/); assert.match((await goi('/api/default-folders', { folders: [] })).error, /sai cú pháp JSON/);
    s = await goi('/api/select', { collection: 'c.postman_collection.json' }); assert.deepEqual(loai(s), ['bien', 'environment']); assert.ok(s.folders.length, 'đọc được file có BOM');
    assert.ok(fs.readdirSync(path.join(chay, 'backup')).some(x => /^config\.json\.\d+\.hong$/.test(x)), 'cất bản config.json hỏng trước khi ghi');
    s = await goi('/api/import', { kind: 'environment', name: 'b', content: JSON.stringify(B.environment(beUrl)) }); assert.deepEqual(loai(s), ['bien']);
    s = await goi('/api/inputs', { values: { userID: 'u' } }); assert.deepEqual(loai(s), []); assert.ok(fs.readdirSync(path.join(chay, 'backup')).some(x => /^\.inputs\.json\.\d+\.hong$/.test(x)));
  } finally { p.kill(); await dong; }
});

test('folder chuẩn bị FAIL: kiểm tra báo Chặn và cho người dùng chọn chạy tiếp', async () => {
  const cho = tt => until(async () => (await get('/api/state')).setup.status === tt, 'folder chuẩn bị ' + tt);
  await post('/api/inputs', { values: { password: 'sai-mat-khau' } });
  let r = await kiem(['DOI Lúc được lúc không']); assert.deepEqual(r.items.filter(x => x.muc === 'chan').map(x => [x.ma, x.hoi]), [['chuan-bi', false]]);
  await post('/api/setup'); await cho('failed'); r = await kiem(['DOI Lúc được lúc không']);
  const x = r.items.find(i => i.ma === 'chuan-bi'); assert.equal(x.muc, 'chan'); assert.equal(x.hoi, true); assert.match(x.chiTiet, /1 case FAIL/);
  const b = r.items.find(i => i.ma === 'bien-folder'); assert.match(b.chiTiet, /Authen do folder/); assert.match(b.cach, /^Chạy lại folder chuẩn bị/, 'folder chuẩn bị không tick được nên không bảo tick');
  assert.equal((await run(['DOI Lúc được lúc không'])).status, 'done', 'chọn Vẫn chạy thì chạy được');
  await post('/api/inputs', { values: { password: B.MAT_KHAU } }); await post('/api/setup'); await cho('done');
});

test('ghi nhớ và xoá mật khẩu', async () => {
  await post('/api/inputs', { values: { password: B.MAT_KHAU }, remember: true }); assert.equal(JSON.parse(fs.readFileSync(path.join(RUN, '.secrets.json'))).password, B.MAT_KHAU);
  assert.deepEqual((await post('/api/reload')).missingSecrets, []);
  assert.deepEqual((await post('/api/forget')).missingSecrets, ['password']); assert.ok(!fs.existsSync(path.join(RUN, '.secrets.json')));
});

const cli = (args, pw = B.MAT_KHAU) => new Promise(r => { const p = spawn(process.execPath, ['run_folder.js', ...args], { cwd: RUN, env: Object.assign({}, ENV, pw ? { PM_password: pw } : {}), stdio: ['ignore', 'pipe', 'pipe'] }); let o = ''; [p.stdout, p.stderr].forEach(s => s.on('data', d => { o += d; })); p.on('close', code => r({ code, o })); });
test('dòng lệnh run_folder.js: liệt kê biến, mã thoát 0 / 1, không lưu, thiếu mật khẩu thì dừng', async () => {
  let r = await cli(['--bien']); assert.equal(r.code, 0); assert.match(r.o, /password/); assert.ok(!r.o.includes(B.MAT_KHAU));
  r = await cli(['--folder', 'TAO'], ''); assert.equal(r.code, 1); assert.match(r.o, /Thiếu password/);
  const n = fs.readdirSync(OUT).length; r = await cli(['--folder', 'VONG', '--lap', '2', '--no-save']); assert.equal(r.code, 0, r.o); assert.match(r.o, /2 case \| PASS 2 \| FAIL 0/); assert.match(r.o, /\[Đạt  \] Server url_epos/); assert.equal(fs.readdirSync(OUT).length, n);
  r = await cli(['--folder', 'TAO,SUA']); assert.equal(r.code, 1); assert.match(r.o, /7 case \| PASS 2 \| FAIL 2 \| BỎ QUA 1 \| THĂM DÒ 1/); assert.match(r.o, /có thể do: Kết nối \/ server\./); assert.ok(fs.readdirSync(OUT).length > n);
  assert.equal((await cli(['--folder', 'KHONG_CO'])).code, 1);
});

test('che mật khẩu / token ở mọi dạng', () => {
  const jwt = ['eyJ' + 'a'.repeat(10), 'b'.repeat(12), 'c'.repeat(12)].join('.');
  for (const s of [JSON.stringify({ password: 'bimat1' }), JSON.stringify({ dbToken: 'bimat1' }), 'password=bimat1&x=1', 'Bearer bimat1', 'api_key: bimat1', jwt]) { const o = L.maskForm(L.mask(s)); assert.ok(!o.includes('bimat1') && !o.includes(jwt), o); }
  assert.equal(L.mask(undefined), undefined); assert.equal(L.maskForm('soLuong=2'), 'soLuong=2');
});
