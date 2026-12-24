/*
 * Test tự động cho phần Test UI Web: bật tool thật trên thư mục dữ liệu tạm, bấm trên giao diện bằng trình duyệt ẩn.
 * Chạy: cd runner && npm test   (cần Edge / Chrome trên máy; không đụng dữ liệu đang dùng)
 */
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uitest-')), SRC = path.join(__dirname, '..'), RUN = path.join(tmp, 'runner');
// chạy trên bản sao của runner: config.json, mật khẩu, collection đang chọn của người dùng không bị đụng tới
const SKIP = /^(node_modules|config\.json|\.secrets\.json|\.inputs\.json|sua-kiem-tra\.json|du-lieu|backup)$/;
fs.cpSync(SRC, RUN, { recursive: true, filter: f => !SKIP.test(path.relative(SRC, f)) });
fs.symlinkSync(path.join(SRC, 'node_modules'), path.join(RUN, 'node_modules'), 'junction');
process.env.EASYPOS_DATA_DIR = tmp;
const E = require('../core/ui-runner'), S = require('../data/ui-store'), P = require('../core/ui-picker'), KC = require('../data/key-chung');
let srv, base, br, page;
const env = Object.assign({}, process.env, { EASYPOS_DATA_DIR: tmp, PORT: '18765', UIT_HEADLESS_PICKER: '1' });
const get = u => fetch(base + '/api/ui/' + u).then(r => r.json());
const post = (u, b, h) => fetch(base + '/api/ui/' + u, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, h), body: JSON.stringify(b || {}) }).then(async r => Object.assign(await r.json(), { http: r.status }));
async function finish() { for (let i = 0; i < 300; i++) { const s = await get('state'); if (s.job && s.job.status !== 'running') return s; await new Promise(r => setTimeout(r, 200)); } throw new Error('Chạy quá lâu'); }
const step = (hd, key = '', gt = '') => ({ hd, key, gt });
// trang thử cho nhóm Mạng: nút gọi API 3 lần (URL có token), nút gọi 1 lần ghi kết quả, toast hiện lần lượt 2 lần
const MANG = `<button id=r onclick="for(let i=0;i<3;i++)fetch('/api/x?token=abc123')">Gọi</button>
  <button id=o onclick="fetch('/api/x').then(()=>this.textContent='ok',()=>this.textContent='loi')">Mạng</button><button id=to onclick="toast()">Toast</button>
  <script>function toast(){[0,500].forEach(t=>setTimeout(()=>{const d=document.createElement('p');d.className='toast';d.textContent='TB';document.body.append(d);setTimeout(()=>d.remove(),300)},t))}</script>`;
const MANG_KEYS = ['r', 'o', 'to', 'toast'];
const MANG_STEPS = [step('dem_request', '', 'x = GET /api/x'), step('bam', 'r'), step('kt_so_request', '', 'x = 3 ; 1'), step('dem_request', '', 'x = /api/x'), step('kt_so_request', '', 'x = 0 ; 0,5'),
  step('bam', 'to'), step('kt_so_lan_hien', 'toast', '2 ; 1,5'), step('ngat_mang'), step('bam', 'o'), step('kt_chu_bang', 'o', 'loi'), step('bat_mang'), step('bam', 'o'), step('kt_chu_bang', 'o', 'ok')];

before(async () => {
  srv = spawn(process.execPath, ['server.js', '--no-open'], { cwd: RUN, env });
  base = await new Promise((res, rej) => { let o = ''; srv.stdout.on('data', d => { o += d; const m = o.match(/http:\/\/localhost:\d+/); if (m) res(m[0]); }); srv.stderr.on('data', d => { o += d; }); srv.on('exit', () => rej(new Error('Tool không bật được: ' + o))); });
  br = (await E.launch({})).browser; page = await br.newPage({ viewport: { width: 1366, height: 800 } });
});
after(async () => { await P.close(); if (br) await br.close(); if (srv) srv.kill(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); });

test('phần API cũ vẫn trả trạng thái', async () => { const s = await fetch(base + '/api/state').then(r => r.json()); assert.ok(Array.isArray(s.folders)); });

test('trên giao diện: nạp bộ mẫu, chọn tất cả, chạy, PASS hết, lưu báo cáo', async () => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(base + '/#/ui-cases'); await page.getByRole('button', { name: 'Nạp bộ mẫu để thử' }).first().click();
  await page.waitForURL(/ui-run/); await page.getByRole('button', { name: 'Tất cả', exact: true }).and(page.locator('[data-ursel]')).click();
  await page.locator('#urActs').getByRole('button', { name: /Chạy 4 kịch bản/ }).click();
  await page.getByText('Chạy UI xong, tất cả PASS.').waitFor({ timeout: 60000 });
  await page.locator('#urActs').getByRole('button', { name: 'Lưu báo cáo' }).click(); await page.getByText('Đã lưu báo cáo').waitFor();
  const html = fs.readFileSync(path.join(tmp, 'ketqua', 'latest-ui.html'), 'utf8'); assert.match(html, /DEMO_04/); assert.match(html, /data:image\/png/);
  assert.ok(!fs.existsSync(path.join(tmp, 'ketqua', 'latest.html')), 'không ghi đè báo cáo API'); assert.deepEqual(errs, []);
});

test('trên giao diện: mở trang Collections thì công tắc của folder đã chọn phải bật ngay', async () => {
  const B = require('./be-gia'), goi = (u, b) => fetch(base + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  await goi('/api/import', { kind: 'collection', name: 'mau', content: JSON.stringify(B.collection()) });
  await goi('/api/default-folders', { folders: ['SETUP Chuẩn bị'] });
  const p = await br.newPage(); await p.goto(base + '/#/collections'); const bat = p.locator('#colTree [data-def]'); await bat.first().waitFor({ state: 'attached' });
  assert.deepEqual(await bat.evaluateAll(x => x.filter(i => i.checked).map(i => i.dataset.def)), ['SETUP Chuẩn bị']); await p.close();
});

const TRANG = { dashboard: 'kpis', collections: 'colTree', environments: 'varsMain', runner: 'tree', history: 'hist', reports: 'reports', 'ui-keys': 'ukList', 'ui-cases': 'ucList', 'ui-vars': 'uvBox', 'ui-run': 'urList' };
test('trên giao diện: 10 trang đều báo đang tải, tải lỗi thì có khung lỗi và nút Thử lại', async () => {
  const p = await br.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); let kieu = 'cham', tha = []; const DOC = /\/api\/(state|reports|ui\/state)$/;
  await p.route(DOC, r => (kieu === 'loi' ? r.fulfill({ contentType: 'application/json', body: '{"error":"thử lỗi <b>"}' }) : kieu === 'cham' ? tha.push(r) : r.continue()));
  const xem = async (id, fn) => { await p.evaluate(x => { location.hash = '#/' + x; }, id); await fn(p.locator('#' + TRANG[id]), id); };
  await p.goto(base + '/#/dashboard'); for (const id of Object.keys(TRANG)) await xem(id, o => o.getByText(/^Đang tải .+\.\.\.$/).waitFor());
  assert.equal(await p.locator('#btnRun').isDisabled(), true); assert.equal(await p.locator('#ucAdd').isDisabled(), true);
  await p.locator('#histSearch').evaluate(i => { i.value = 'x'; i.dispatchEvent(new Event('input')); }); await p.locator('#ukSearch').evaluate(i => i.dispatchEvent(new Event('input')));   // gõ lúc chưa tải xong không được lỗi
  kieu = 'loi'; await Promise.all(tha.map(r => r.fulfill({ contentType: 'application/json', body: '{"error":"thử lỗi <b>"}' })));
  for (const id of Object.keys(TRANG)) await xem(id, async o => { await o.getByText('thử lỗi <b>').waitFor(); assert.equal(await o.getByRole('button', { name: 'Thử lại' }).count(), 1, id); });
  for (const id of ['dashboard', 'reports', 'ui-keys']) {   // reports và ui-keys tự tải lại mỗi lần mở trang: đợi lần đó báo lỗi xong mới thử nút
    kieu = 'loi'; const tai = { reports: '/api/reports', 'ui-keys': '/api/ui/state' }[id], xong = tai && p.waitForResponse(r => r.url().endsWith(tai)); await p.evaluate(x => { location.hash = '#/' + x; }, id); await xong;
    kieu = 'dung'; const o = p.locator('#' + TRANG[id]); await o.getByRole('button', { name: 'Thử lại' }).click(); await o.getByRole('button', { name: 'Thử lại' }).waitFor({ state: 'detached' });
  }
  for (const id of Object.keys(TRANG)) await xem(id, async o => { await o.getByRole('button', { name: 'Thử lại' }).waitFor({ state: 'detached' }); assert.ok((await o.innerText()).trim(), id); });
  assert.equal(await p.locator('#ucAdd').isDisabled(), false); assert.deepEqual(errs, []); await p.close();
});

test('trên giao diện: mất kết nối thì khoá nút Chạy; tool mở lại thì tự tải lại, giữ phần đang nhập', async () => {
  const bat = () => new Promise((res, rej) => { const x = spawn(process.execPath, ['server.js', '--no-open'], { cwd: RUN, env: Object.assign({}, env, { PORT: '18775' }) }); let o = ''; x.stdout.on('data', d => { o += d; if (/localhost:18775/.test(o)) res(x); }); x.on('exit', () => rej(new Error(o))); });
  const tat = x => new Promise(r => { x.once('exit', r); x.kill(); }), goc = 'http://localhost:18775', B = require('./be-gia'); let x = await bat(); const p = await br.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  try {
    for (const [kind, name, d] of [['collection', 'mau', B.collection()], ['environment', 'gia', B.environment('http://127.0.0.1:9')]]) await fetch(goc + '/api/import', { method: 'POST', body: JSON.stringify({ kind, name, content: JSON.stringify(d) }) });
    await p.goto(goc + '/#/environments'); const o = p.locator('#varsMain input[type=password]').first(); await o.fill('dang-nhap-do');
    await p.goto(goc + '/#/ui-cases'); await p.locator('#ucAdd').click(); await p.getByLabel('Tên kịch bản').fill('Đang viết dở');
    await tat(x); await p.getByText('Mất kết nối – mở lại chay_test.bat').waitFor(); assert.equal(await p.locator('#btnRun').isDisabled(), true); assert.match(await p.locator('#btnRun').getAttribute('title'), /Mất kết nối/);
    x = await bat(); await p.getByText('Đã kết nối lại và tải lại dữ liệu.').waitFor({ timeout: 20000 });
    assert.equal(await p.getByLabel('Tên kịch bản').inputValue(), 'Đang viết dở'); assert.equal(await o.inputValue(), 'dang-nhap-do'); assert.doesNotMatch(await p.locator('#btnRun').getAttribute('title'), /Mất kết nối/); assert.deepEqual(errs, []);
  } finally { await p.close({ runBeforeUnload: false }); await tat(x); }
});

test('trên giao diện: file hỏng thì nêu tên file ở đầu trang, khoá nút Chạy; sửa xong bấm Thử lại là hết', async () => {
  const f = path.join(RUN, 'sua-kiem-tra.json'), p = await br.newPage(); fs.writeFileSync(f, '{hỏng');
  await p.goto(base + '/#/runner'); const k = p.locator('#fileErrors'); await k.getByText('File sua-kiem-tra.json sai cú pháp JSON').waitFor(); assert.match(await p.locator('#btnRun').getAttribute('title'), /sua-kiem-tra\.json đang lỗi/);
  fs.unlinkSync(f); await k.getByRole('button', { name: 'Thử lại' }).click(); await p.waitForFunction(() => !document.getElementById('fileErrors').innerText.trim()); await p.close();
});

test('trên giao diện: tự tạo kịch bản FAIL, thấy lý do và ảnh', async () => {
  await page.goto(base + '/#/ui-cases'); await page.locator('#ucAdd').click();
  await page.getByLabel('Tên kịch bản').fill('Kịch bản lỗi');
  await page.locator('[data-step="0"] [data-s=gt]').fill('{{demoUrl}}');
  await page.getByRole('button', { name: 'Thêm bước', exact: true }).click();
  await page.locator('[data-step="1"] [data-s=hd]').selectOption('kt_chu_bang');
  await page.locator('[data-step="1"] [data-s=key]').fill('demo.login.nut_dang_nhap'); await page.locator('[data-step="1"] [data-s=gt]').fill('Vào');
  await page.locator('#ucEdit').getByRole('button', { name: 'Lưu', exact: true }).click(); await page.getByText('Đã lưu kịch bản.').waitFor();
  await post('run', { ids: ['TC_UI_001'], opts: { timeout: 1 } }); const s = await finish();
  assert.equal(s.job.cases[0].status, 'fail'); assert.match(s.job.cases[0].err, /thực tế: "Đăng nhập"/);
  await page.goto(base + '/#/ui-run'); await page.locator('#urRows [data-id=TC_UI_001]').click();
  const img = page.locator('.drawer .uit-shot'); await img.scrollIntoViewIfNeeded(); await page.waitForFunction(() => { const i = document.querySelector('.drawer .uit-shot'); return i && i.naturalWidth > 100; });
});

test('bắt phần tử: gợi ý cách tìm duy nhất, không kích hoạt nút, lưu thành key', async () => {
  const picked = new Promise(r => { P.open({ url: base + '/demo/', headless: true, onPick: d => { r(d); return { error: 'chỉ thử' }; }, onSave() {}, onClose() {} }).then(async () => { const p = P._page(); await p.evaluate(() => window.__uitSetOn(true)); await p.getByRole('button', { name: 'Đăng nhập', exact: true }).click(); }); });
  const d = await picked; assert.equal(d.ten, 'Đăng nhập'); assert.equal(d.tim[0].by, 'role'); assert.equal(d.tim[0].n, 1);
  assert.equal(await P._page().locator('#err').innerText(), '', 'nút trên web không được chạy khi đang bắt');
  const t = await P.test(S.cleanKey({ key: 'x', tim: d.tim }), [], {}); assert.equal(t.found, true);
});

test('bắt phần tử rồi lưu ngay trên trang web, key hiện trong Kho Key', async () => {
  await P.close(); const UI = require('../server/ui-routes'), http = require('http'), evs = [];
  const send = (res, c, b, t) => { res.writeHead(c, { 'Content-Type': t || 'application/json' }); res.end(typeof b === 'string' || Buffer.isBuffer(b) ? b : JSON.stringify(b)); };
  const readBody = q => new Promise(r => { let b = ''; q.on('data', d => { b += d; }); q.on('end', () => r(JSON.parse(b || '{}'))); });
  const web = http.createServer((q, r) => q.url === '/kh' ? send(r, 200, `<title>Khách hàng | EasyPOS</title><button onclick="document.title='BI BAM'"><svg width=20 height=20><path d="M0 0h20v20z"/></svg>Thêm khách</button><i class=x>a</i><i class=x>a</i><iframe src="/kh2"></iframe><script>addEventListener('keydown',()=>{document.title='LOT PHIM'})</script>`, 'text/html; charset=utf-8')
    : q.url === '/kh2' ? send(r, 200, '<button>Trong khung</button>', 'text/html') : UI.handle(q, r, new URL(q.url, 'http://x'), { send, readBody, emit: e => evs.push(e) }));
  await new Promise(r => web.listen(0, '127.0.0.1', r)); const o = 'http://127.0.0.1:' + web.address().port; process.env.UIT_HEADLESS_PICKER = '1';
  try {
    const r = await fetch(o + '/api/ui/picker/open', { method: 'POST', body: JSON.stringify({ url: o + '/kh' }) }).then(x => x.json()); assert.ok(r.ok, r.error);
    const w = P._page(), form = w.getByRole('dialog', { name: 'Lưu key' }); await w.getByText('Bật bắt phần tử (Alt+X)').click();
    await w.locator('svg').click(); assert.equal(await form.getByLabel('Tên key').inputValue(), 'khach_hang.nut_them_khach');
    await form.getByLabel('Tên key').fill('khach_hang.nut them'); await form.getByRole('button', { name: 'Lưu key' }).click(); await form.getByText('không dấu cách').waitFor();
    await form.getByLabel('Tên key').fill('khach_hang.nut_them'); await form.getByLabel('Tên key').press('Enter'); await form.getByText('Đã lưu key khach_hang.nut_them').waitFor();
    assert.match(await w.title(), /Khách hàng/, 'không kích hoạt nút / phím tắt của web'); await w.getByText('đã lưu 1 key').waitFor();
    await w.locator('svg').click(); await form.getByText('đã có key "khach_hang.nut_them"').waitFor();   // bấm lại đúng nút vừa lưu
    await form.getByLabel('Tên key').fill('Khach_hang.NUT_them'); await form.getByRole('button', { name: 'Vẫn lưu' }).click(); await form.getByText('Trùng tên').waitFor();
    assert.equal(S.load().keys.filter(k => k.nhom === 'Khách hàng').length, 1); await form.getByLabel('Tên key').fill('khach_hang.nut_them_2'); await form.getByRole('button', { name: 'Vẫn lưu' }).click(); await form.getByText('Đã lưu key khach_hang.nut_them_2').waitFor();
    await w.locator('.x').first().click(); await form.getByText('Cách tìm').waitFor();
    await w.frameLocator('iframe').getByText('Trong khung').click(); await form.getByText('khung nhúng').waitFor();
    assert.match((await w.evaluate(() => window.__uitSave({ key: 'gia_mao', tim: [{ by: 'css', value: 'a' }] }))).error, /không hợp lệ/);
    assert.ok(evs.some(e => e.t === 'ui-key-saved'));
  } finally { await P.close(); web.closeAllConnections(); web.close(); }
  await page.goto(base + '/#/ui-keys'); await page.reload(); await page.locator('#ukList').getByText('khach_hang.nut_them', { exact: true }).waitFor();
});

test('lưu key trong tool: trùng tên bị chặn, trùng phần tử thì hỏi trước', async () => {
  const names = async () => (await get('state')).keys.map(k => k.key), tim = [{ by: 'css', value: '#trung' }];
  assert.equal((await post('key', { key: { key: 'trung.a', nhom: 'T', tim } })).http, 200);
  const ten = await post('key', { key: { key: 'Trung.A', tim: [{ by: 'css', value: '#khac' }] }, boQuaTrung: true }); assert.equal(ten.http, 400); assert.match(ten.error, /Trùng tên/); assert.ok(!ten.trung);
  await page.goto(base + '/#/ui-keys'); await page.reload(); await page.getByRole('button', { name: 'Thêm key' }).first().click();
  await page.locator('#kfKey').fill('trung.b'); await page.locator('[data-l=by]').selectOption('css'); await page.locator('[data-loc="0"] [data-l=value]').fill('#trung');
  const save = page.locator('.drawer [data-act=save]'), modal = page.getByRole('dialog', { name: 'Trùng phần tử' });
  await save.click(); await modal.getByText('đã có key "trung.a"').waitFor(); await modal.getByRole('button', { name: 'Không lưu' }).click(); assert.ok(!(await names()).includes('trung.b'));
  await save.click(); await modal.getByRole('button', { name: 'Vẫn lưu' }).click(); await page.getByText('Đã lưu key trung.b').waitFor(); assert.ok((await names()).includes('trung.b'));
  assert.equal((await post('key', { key: { key: 'trung.b', nhom: 'T', moTa: 'chỉ sửa mô tả', tim }, old: 'trung.b' })).http, 200, 'không hỏi lại khi không đổi cách tìm');
  assert.equal((await post('key', { key: { key: 'trung.c', tim: [{ by: 'css', value: '#trung', nth: 2 }] } })).http, 200, 'phần tử thứ 2 là phần tử khác');
});

test('cách tìm 1 hỏng thì dùng cách dự phòng và cảnh báo', async () => {
  await post('key', { key: { key: 'hong', nhom: 'T', tim: [{ by: 'css', value: '#khong_co' }, { by: 'css', value: '#u' }] }, boQuaTrung: true });
  await post('case', { kb: { id: 'DU_PHONG', ten: 'Dự phòng', buoc: [step('mo_trang', '', '{{demoUrl}}'), step('nhap', 'hong', 'a'), step('kt_gia_tri', 'hong', 'a')] } });
  await post('run', { ids: ['DU_PHONG'] }); const s = await finish(); assert.equal(s.job.cases[0].status, 'pass'); assert.match(s.job.cases[0].steps[1].note, /đã dùng cách 2/);
});

test('đổi tên key cập nhật kịch bản; key đang dùng không xoá được', async () => {
  const k = (await get('state')).keys.find(x => x.key === 'hong'); const r = await post('key', { key: Object.assign({}, k, { key: 'doi_ten' }), old: 'hong' }); assert.equal(r.renamed, 2);
  assert.equal((await get('state')).cases.find(c => c.id === 'DU_PHONG').buoc[1].key, 'doi_ten'); assert.equal((await post('key/delete', { key: 'doi_ten' })).http, 400);
});

test('mật khẩu không lộ: state, bộ test xuất ra, báo cáo', async () => {
  await post('vars', { values: { a: '1' }, secrets: { matKhau: 'BiMat#789' } });
  await post('case', { kb: { id: 'MK', ten: 'Mật khẩu', buoc: [step('mo_trang', '', '{{demoUrl}}'), step('nhap', 'demo.login.o_tai_khoan', '{{matKhau}}'), step('kt_gia_tri', 'demo.login.o_tai_khoan', 'khác {{matKhau}}')] } });
  await post('run', { ids: ['MK'], opts: { timeout: 1 } }); const s = await finish(); const r = await post('save', { id: s.job.id });
  const all = JSON.stringify(s) + JSON.stringify(await get('export')) + JSON.stringify(await get('result?run=' + s.job.id)) + await fetch(base + r.saved.html).then(x => x.text()) + await fetch(base + r.saved.md).then(x => x.text());
  assert.equal(s.job.cases[0].status, 'fail'); assert.ok(!all.includes('BiMat#789')); assert.equal((await post('vars', { values: { token: 'x' } })).http, 400);
});

test('mọi hành động còn lại chạy đúng trên trang thử', async () => {
  const http = require('http'), file = path.join(tmp, 'a.txt'); fs.writeFileSync(file, 'x');
  const web = http.createServer((q, r) => { if (q.url.startsWith('/api/')) return r.end('{"status":true}'); r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.end(q.url === '/2' ? '<title>Trang hai</title><p>Tab mới</p>' : `<title>Trang một</title>
    <select id=s><option value=1>Một</option><option value=2>Hai</option></select><input type=checkbox id=c><input type=file id=f onchange="document.title='File '+this.files[0].name">
    <button id=d ondblclick="this.className='dup xong'" oncontextmenu="this.title='phai';return false" onmouseover="this.dataset.re=1">Nút</button><a id=t href="/2" target=_blank>Mở tab</a>
    <button id=h onclick="this.textContent=confirm('ok?')?'co':'khong'">Hỏi</button><div id=an>Đang tải</div><b id=tien>30.000 đ</b><i id=cuoi style="display:block;margin-top:3000px">Cuối</i><script>setTimeout(()=>an.remove(),600)</script>${MANG}`); });
  await new Promise(r => web.listen(0, '127.0.0.1', r)); const u = 'http://127.0.0.1:' + web.address().port;
  const keys = ['s', 'c', 'f', 'd', 't', 'h', 'an', 'cuoi', 'tien'].concat(MANG_KEYS).map(k => S.cleanKey({ key: k, tim: [{ by: 'css', value: k === 'toast' ? '.toast' : '#' + k }] })), vars = { baseUrl: u };
  const b = [step('mo_trang', '', '/'), step('cho_het_chu', '', 'Đang tải'), step('cho_an', 'an', '5'), step('bam_neu_co', 'an', '0,3'), step('kt_trang_khong_chu', '', 'Đang tải'), step('kt_so_tien', 'tien', '30000'), step('chon', 's', 'Hai'), step('kt_gia_tri', 's', '2'), step('kt_tat', 'c'), step('tick', 'c'), step('kt_bat', 'c'), step('bo_tick', 'c'), step('kt_tat', 'c'), step('bam_dup', 'd'), step('kt_thuoc_tinh', 'd', 'class=xong'),
    step('bam_phai', 'd'), step('kt_thuoc_tinh', 'd', 'title=phai'), step('re_chuot', 'd'), step('kt_thuoc_tinh', 'd', 'data-re=1'), step('bam', 'h'), step('kt_chu_bang', 'h', 'co'), step('hop_thoai', '', 'huy'), step('bam', 'h'), step('kt_chu_bang', 'h', 'khong'), step('kt_bam_duoc', 'h'), step('tai_file', 'f', file), step('kt_tieu_de', '', 'File a.txt'),
    step('cuon_toi', 'cuoi'), step('chup_anh', 'cuoi'), step('cho', '', '0,2'), step('bam', 't'), step('chuyen_tab'), step('kt_tieu_de', '', 'Trang hai'), step('chuyen_tab', '', '1'), step('kt_tieu_de', '', 'File'), step('chuyen_tab', '', '2'), step('dong_tab'), step('tai_lai'), step('kt_tieu_de', '', 'Trang một'), step('mo_trang', '', '/2'), step('quay_lai'), step('kt_thay', 's'), step('kt_trang_co_chu', '', 'Mở tab'), step('kt_url', '', u), ...MANG_STEPS];
  try {
    const r = await E.run({ ids: ['X'], data: { keys, cases: [S.cleanCase({ id: 'X', ten: 'X', buoc: b })], vars, secrets: {} }, opts: { timeout: 3 } }); assert.equal(r.cases[0].status, 'pass', r.cases[0].err); assert.equal(r.cases[0].steps.length, b.length);
    const used = new Set(b.map(x => x.hd).concat(JSON.parse(fs.readFileSync(path.join(RUN, 'uitest', 'mau', 'bo-mau-demo.uitest.json'))).cases.flatMap(c => c.buoc.map(x => x.hd)))); assert.deepEqual(S.ACTIONS.map(a => a.id).filter(a => !used.has(a)), [], 'hành động chưa có test');
  } finally { web.closeAllConnections(); web.close(); }
});

test('nhóm Mạng: đếm sai thì FAIL và che token, sai cú pháp báo rõ, quên bật mạng thì kịch bản sau vẫn có mạng', async () => {
  const http = require('http'), web = http.createServer((q, r) => { if (q.url.startsWith('/api/')) return r.end('{"status":true}'); r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.end(MANG); });
  await new Promise(r => web.listen(0, '127.0.0.1', r)); const u = 'http://127.0.0.1:' + web.address().port;
  const keys = MANG_KEYS.map(k => S.cleanKey({ key: k, tim: [{ by: 'css', value: k === 'toast' ? '.toast' : '#' + k }] }));
  const kb = (id, buoc) => S.cleanCase({ id, ten: id, buoc: [step('mo_trang', '', u)].concat(buoc) });
  const cases = [kb('DEM_SAI', [step('dem_request', '', 'x = /api/x'), step('bam', 'r'), step('kt_so_request', '', 'x = 1 ; 1')]),
    kb('CHUA_DEM', [step('kt_so_request', '', 'y = 0')]), kb('CU_PHAP', [step('dem_request', '', 'chỉ có url')]),
    kb('TOAST_SAI', [step('bam', 'to'), step('kt_so_lan_hien', 'toast', '1 ; 1,5')]),
    kb('QUEN_BAT', [step('ngat_mang')]), kb('SAU_DO', [step('bam', 'o'), step('kt_chu_bang', 'o', 'ok')])];
  try {
    const r = await E.run({ ids: cases.map(c => c.id), data: { keys, cases, vars: {}, secrets: {} }, opts: { timeout: 3, keepSession: true } });
    const c = id => r.cases.find(x => x.id === id);
    assert.equal(c('DEM_SAI').status, 'fail'); assert.match(c('DEM_SAI').err, /thực tế: 3/); assert.match(c('DEM_SAI').err, /token=\*\*\*/); assert.doesNotMatch(JSON.stringify(c('DEM_SAI')), /abc123/);
    assert.match(c('CHUA_DEM').err, /Chưa có bước "Bắt đầu đếm request" tên y/);
    assert.match(c('CU_PHAP').err, /Viết theo dạng tên = phần URL/);
    assert.equal(c('TOAST_SAI').status, 'fail'); assert.match(c('TOAST_SAI').err, /thực tế: 2 lần/);
    assert.equal(c('QUEN_BAT').status, 'pass'); assert.equal(c('SAU_DO').status, 'pass', c('SAU_DO').err);
  } finally { web.closeAllConnections(); web.close(); }
});

test('dừng giữa chừng', async () => {
  await post('case', { kb: { id: 'LAU', ten: 'Lâu', buoc: [step('cho', '', '30')] } }); await post('run', { ids: ['LAU'] }); await new Promise(r => setTimeout(r, 1500));
  assert.equal((await post('run', { ids: ['LAU'] })).http, 400); await post('stop'); const s = await finish(); assert.equal(s.job.status, 'stopped'); assert.equal(s.job.cases[0].status, 'skip');
});

test('chặn trang web lạ gọi API', async () => { assert.equal((await post('mau', {}, { Origin: 'http://evil.example' })).http, 403); });

test('chạy collection API (Newman) vẫn đúng', async () => {
  const imp = (kind, name, o) => fetch(base + '/api/import', { method: 'POST', body: JSON.stringify({ kind, name, content: JSON.stringify(o) }) }).then(r => r.json());
  const ev = (...exec) => [{ listen: 'test', script: { exec } }];
  await imp('collection', 'thu', { info: { name: 'Thu', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' }, item: [{ name: 'F1', item: [
    { name: 'A_01 ok', request: { method: 'GET', url: '{{url}}/api/state' }, event: ev("pm.test('200', () => pm.response.to.have.status(200))") }, { name: 'A_02 sai', request: { method: 'GET', url: '{{url}}/api/state' }, event: ev("pm.test('404', () => pm.response.to.have.status(404))") }] }] });
  await imp('environment', 'thu', { name: 'thu', values: [{ key: 'url', value: base, enabled: true }] });
  await fetch(base + '/api/run', { method: 'POST', body: JSON.stringify({ folders: ['F1'], options: { keepVars: true } }) });
  let j; for (let i = 0; i < 100; i++) { j = (await fetch(base + '/api/state').then(r => r.json())).job; if (j && j.status !== 'running') break; await new Promise(r => setTimeout(r, 100)); }
  assert.equal(j.totals.pass, 1); assert.equal(j.totals.fail, 1);
});

test('trên giao diện: lọc theo nguyên nhân FAIL, xem gợi ý kiểm tra, đang chạy thì báo chờ', async () => {
  const p = await br.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(base + '/#/runner');
  const hang = p.locator('#failCauses'), nut = hang.locator('.chip'), dong = p.locator('#rows .table__row'); await dong.first().waitFor(); assert.equal(await dong.count(), 2);
  assert.equal(await nut.innerText(), 'BE nhận dữ liệu phải chặn · 1'); assert.equal(await p.locator('#causeWait').isVisible(), false); assert.match(await dong.first().innerText(), /BE nhận dữ liệu phải chặn/);
  await nut.click(); assert.equal(await dong.count(), 1); assert.equal(await nut.getAttribute('aria-pressed'), 'true'); await p.locator('.toolbar [data-clear=q]').click(); assert.equal(await dong.count(), 2); assert.equal(await nut.getAttribute('aria-pressed'), 'false');
  await nut.click(); await nut.click(); assert.equal(await dong.count(), 2, 'bấm lại thì bỏ lọc');
  for (const o of ['#stats [data-filter=fail]', '#failChips .chip', '#causeChips .chip']) {   // bấm bằng phím xong vẫn đứng ở nút đó, bấm tiếp thì bỏ lọc
    const n = p.locator(o), dang = () => n.evaluate(x => x === document.activeElement); await n.focus(); await p.keyboard.press('Enter');
    assert.equal(await n.getAttribute('aria-pressed'), 'true', o); assert.equal(await dang(), true, o + ': mất vị trí bàn phím'); await p.locator('.toolbar [data-clear=q]').click(); assert.equal(await n.getAttribute('aria-pressed'), 'false', o);
  }
  const ls = await p.evaluate(() => [null, { html: '/reports/a.html', md: 'a.md' }].map(saved => window.C.historyRow({ id: 1, label: 'F1', chuaCoMoc: true, saved }).includes('Chưa có lần lưu nào'))); assert.deepEqual(ls, [true, false], 'đã lưu thì không ghi "chưa có lần lưu nào"');
  await dong.first().click(); const goiY = p.locator('.drawer .alert--info'); await goiY.waitFor(); assert.match(await goiY.innerText(), /Có thể do: BE nhận dữ liệu phải chặn\.[\s\S]*Cách kiểm tra:[\s\S]*Tool đoán theo quy tắc/); await p.keyboard.press('Escape');
  const ca = (key, status) => ({ key, code: key, name: key + ' x', folder: 'F1', status, err: '', steps: 1 }), gui = cases => 'data: ' + JSON.stringify({ t: 'job', job: { id: 1, kind: 'run', folders: ['F1'], total: 3, status: 'running', startedAt: Date.now(), totals: {}, cases } }) + '\n\n';
  const mo = async cases => { const q = await br.newPage(); let lan = 0; await q.route('**/api/events', async r => { if (lan++) return r.abort(); await q.locator('#tree .tree__item').first().waitFor({ state: 'attached' }); r.fulfill({ contentType: 'text/event-stream', body: gui(cases) }); }); await q.goto(base + '/#/runner'); await q.locator('#rows [data-k=Z1]').waitFor(); return q; };
  let q = await mo([ca('Z1', 'fail')]); assert.equal(await q.locator('#causeWait').innerText(), 'Nhãn hiện khi folder chạy xong.'); assert.equal(await q.locator('#causeChips .chip').count(), 0); await q.close();
  q = await mo([ca('Z1', 'pass')]); assert.equal(await q.locator('#failCauses').isVisible(), false, 'không có FAIL thì ẩn cả hàng'); await q.close();
  assert.deepEqual(errs, []); await p.close();
});

test('trên giao diện: log trực tiếp dùng icon SVG, chữ lạ được escape, chỉ giữ 300 dòng cuối', async () => {
  const p = await br.newPage(), id = (await fetch(base + '/api/state').then(r => r.json())).job.id; let lan = 0;
  const dong = Array.from({ length: 1000 }, (_, i) => 'data: ' + JSON.stringify({ t: 'item', jobId: id, worker: 1, mark: ['pass', 'fail', 'wait'][i % 3], name: '<b>R</b> ' + i }) + '\n\n').join('');
  await p.route('**/api/events', async r => { if (lan++) return r.abort(); await p.locator('#tree .tree__item').first().waitFor({ state: 'attached' }); r.fulfill({ contentType: 'text/event-stream', body: dong }); });
  await p.goto(base + '/#/runner'); await p.locator('.tabs__tab[data-tab=log]').click(); await p.waitForFunction(() => document.getElementById('cntLog').textContent === '1000');
  const d = p.locator('#log .log__line'); assert.equal(await d.count(), 300); assert.equal(await d.locator('.log__mark svg').count(), 300);
  assert.match(await d.last().innerText(), /<b>R<\/b> 999/); assert.match(await p.locator('#live').innerText(), /<b>R<\/b> 999/); await p.close();
});

// [trang, ô tìm, vùng danh sách, bật thêm bộ lọc khác]
const LOC = [['collections', 'colSearch', 'colTree'], ['environments', 'varSearch', 'varsMain', p => p.locator('#onlyNeed').check()], ['runner', 'treeSearch', 'tree'], ['runner', 'q', 'rows', p => p.locator('#stats [data-filter=pass]').click()],
  ['history', 'histSearch', 'hist', p => p.locator('#histFail').check()], ['reports', 'repSearch', 'reports', p => p.locator('[data-rep=md]').click()],
  ['ui-keys', 'ukSearch', 'ukList', p => p.locator('#ukUnused').check()], ['ui-cases', 'ucSearch', 'ucList'], ['ui-run', 'urSearch', 'urList']];
test('trên giao diện: 9 ô tìm đều có nút Xoá lọc, tìm không ra thì báo tại chỗ', async () => {
  const p = await br.newPage({ viewport: { width: 1366, height: 800 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  for (const [trang, o, vung, them] of LOC) {
    await p.goto(base + '/#/' + trang); await p.reload(); const box = p.locator('#' + vung), nut = p.locator(`.toolbar [data-clear=${o}]`), dong = box.locator('.tree__item, .table__row, .uit-item');
    await dong.first().waitFor(); const n = await dong.count(), hien = () => dong.evaluateAll(x => x.filter(i => i.checkVisibility()).length), dau = await hien();
    assert.ok(dau > 0, o + ': cần có dữ liệu để thử'); assert.equal(await nut.isVisible(), false, o + ': chưa lọc thì không hiện nút');
    await p.fill('#' + o, 'zzzz'); assert.equal(await nut.isVisible(), true, o); assert.equal(await hien(), 0, o);
    await p.locator(`.empty-state [data-clear=${o}]`).click();
    assert.deepEqual([await p.inputValue('#' + o), await hien(), await dong.count(), await nut.isVisible()], ['', dau, n, false], o + ': bấm Xoá lọc thì về như cũ');
    if (!them) continue;
    await them(p); assert.equal(await nut.isVisible(), true, o + ': bộ lọc khác cũng hiện nút'); await nut.click(); assert.deepEqual([await hien(), await nut.isVisible()], [dau, false], o + ': xoá cả bộ lọc khác');
  }
  assert.deepEqual(errs, []); await p.close();
});

test('sinh kịch bản UI từ kết quả API rồi chạy thật trên web: luồng đúng PASS, lỗi tự lưu ra file', async () => {
  const W = require('./web-ban-hang'), w = W.web(); await new Promise(r => w.server.listen(0, '127.0.0.1', r)); const url = 'http://127.0.0.1:' + w.server.address().port, body = o => ({ method: 'POST', body: JSON.stringify(o) });
  try {
    await fetch(base + '/api/import', body({ kind: 'collection', name: 'ban', content: JSON.stringify(W.collection()) })); await fetch(base + '/api/import', body({ kind: 'environment', name: 'ban', content: JSON.stringify({ name: 'ban', values: [{ key: 'url', value: url, enabled: true }] }) }));
    await fetch(base + '/api/run', body({ folders: ['BAN_HANG'], options: { keepVars: true } })); let j; for (let i = 0; i < 150; i++) { j = (await fetch(base + '/api/state').then(r => r.json())).job; if (j && j.status !== 'running' && j.folders[0] === 'BAN_HANG') break; await new Promise(r => setTimeout(r, 100)); }
    assert.equal(j.totals.pass, 14); assert.equal(j.totals.fail, 1);
    // đọc từ bộ nhớ và đọc ngược file báo cáo phải ra cùng một kết quả
    const tom = x => [x.luong.map(l => l.id), x.sp, x.soDon, x.boQua];
    const mem = await post('sinh/xem', {}); assert.match(mem.id, /^mem:/); await fetch(base + '/api/save', body({ id: j.id })); const file = await post('sinh/xem', { }); assert.match(file.id, /^file:/, 'đã lưu thì chỉ hiện báo cáo đã lưu, không hiện 2 lần'); assert.deepEqual(tom(file), tom(mem));
    const co = mem.luong.map(l => l.id); ['API_BAN_LIEN_TUC', 'API_BAN_KET_HOP', 'API_THIEU_TON_1', 'API_THIEU_TON_SUA_LAI', 'API_TAM_HOAN_THANH', 'API_TAM_HUY', 'API_TAM_SUA_SL', 'API_D01', 'API_D05', 'API_GIO_TRONG', 'API_SL_0'].forEach(id => assert.ok(co.includes(id), 'thiếu luồng ' + id));
    assert.equal(co[co.length - 1], 'API_DU_TON_ROI_HET'); assert.ok(!mem.luong.some(l => l.nguon.includes('D99') || l.nguon.includes('VL_N01')), 'case FAIL / case kỹ thuật không được dùng'); assert.deepEqual(mem.canDien, ['matKhau', 'baseUrl'].filter(x => mem.canDien.includes(x)));

    // người dùng đã có vài key đặt tên riêng, phần còn lại theo tên tool gợi ý
    const key = (k, value, x) => post('key', { key: Object.assign({ key: k, nhom: 'Web thử', tim: [Object.assign({ by: 'css', value }, x)] }), boQuaTrung: true });
    for (const [k, v, x] of [['login.ten_dang_nhap', '#tk'], ['login.mat_khau', '#mk'], ['login.nut_dang_nhap', '#dn button'], ['trang_chu.ban_hang', '#menu'], ['ban.o_tim_san_pham', '#tim'], ['ban_hang.khung_ket_qua_tim', '#kq'], ['ban_hang.o_so_luong', '.sl', { nth: 1 }], ['ban_hang.tong_tien', '#tong'], ['ban_hang.o_khach_dua', '#dua'],
      ['ban_hang.nut_thanh_toan', '#tt'], ['ban_hang.nut_xac_nhan_thanh_toan', '#xn'], ['ban_hang.nut_luu_tam', '#luu'], ['ban_hang.nut_danh_sach_don_tam', '#ds'], ['ban_hang.don_tam_moi_nhat', '.t', { nth: 1 }]]) { const r = await key(k, v, x); assert.ok(r.ok, r.error); }
    const old = (await get('state')).vars; delete old.baseUrl; delete old.taiKhoan; await post('vars', { values: old, secrets: { matKhau: 'MatKhau#1' } });

    // trên giao diện: mở bảng, thấy còn thiếu 1 key, tạo
    await page.goto(base + '/#/ui-cases'); await page.reload(); await page.getByRole('button', { name: 'Sinh từ test API' }).click(); const d = page.getByRole('dialog', { name: 'Sinh kịch bản từ test API' });
    await d.getByText('Còn 1 phần tử chưa có key').waitFor(); assert.equal(await d.locator('[data-khe=o_tim]').inputValue(), 'ban.o_tim_san_pham'); if (process.env.UIT_SHOT) { await page.waitForTimeout(400); await page.screenshot({ path: process.env.UIT_SHOT + '/sinh-tu-api.png' }); }
    await d.getByRole('button', { name: `Tạo ${co.length} kịch bản` }).click(); await page.getByText(`Đã tạo ${co.length} kịch bản mới`).waitFor(); await page.locator('#ucList [data-id=API_TAM_HUY]').getByText('thiếu').waitFor();
    await key('ban_hang.nut_huy_don', '#huy'); let st = await get('state'); assert.equal(st.vars.baseUrl, url); assert.equal(st.vars.taiKhoan, '0900000000');
    assert.equal(st.vars.tbSuaDon, 'Cập nhật đơn hàng thành công'); assert.equal(st.cases.find(c => c.id === 'API_TAM_HOAN_THANH').buoc.pop().gt, '{{tbSuaDon}}', 'đơn tạm mở lại: web báo cập nhật, không phải tạo mới');
    assert.ok(co.every(id => !st.errors[id].length), JSON.stringify(st.errors));

    // tồn kho lấy từ API lúc vượt tồn, các đơn API sau đó không bán Bánh quy nữa nên số tồn còn đúng tới luồng cuối
    const truoc = w.kho['Bánh quy 0102'].ton; await post('vars', { values: Object.assign({}, st.vars, { api_sp2_ton: String(truoc) }) });
    await post('run', { ids: co.filter(id => id !== 'API_DU_TON_ROI_HET'), opts: { timeout: 4 } }); st = await finish(); assert.deepEqual(st.job.cases.filter(c => c.status !== 'pass').map(c => c.id + ': ' + c.err), []);
    await post('vars', { values: Object.assign({}, (await get('state')).vars, { api_sp2_ton: String(w.kho['Bánh quy 0102'].ton) }) }); await post('run', { ids: ['API_DU_TON_ROI_HET'], opts: { timeout: 4 } }); st = await finish(); assert.equal(st.job.cases[0].status, 'pass', st.job.cases[0].err); assert.equal(w.kho['Bánh quy 0102'].ton, 0);
    assert.ok(!st.runs[0].loi, 'không có FAIL thì không ghi file lỗi');

    // web bị lỗi không chặn vượt tồn: case FAIL, tự lưu html + md + ảnh + file tổng hợp mà không bấm Lưu
    w.suaLoi = 'khong-chan-ton'; await post('run', { ids: ['API_THIEU_TON_1'], opts: { timeout: 1 } }); await finish(); w.suaLoi = '';
    // chờ 4 giây: kịch bản phải đợi thông báo Lưu tạm (1,2 giây) tắt; case PASS không được thêm dòng vào file tổng hợp lỗi
    await post('run', { ids: ['API_TAM_HUY'], opts: { timeout: 4 } }); st = await finish(); assert.equal(st.job.cases[0].status, 'pass', st.job.cases[0].err); w.don.clear();
    const loi = path.join(tmp, 'ketqua', 'loi-ui'), dirs = fs.readdirSync(loi).filter(f => /API_THIEU_TON_1$/.test(f)); assert.equal(dirs.length, 1); const files = fs.readdirSync(path.join(loi, dirs[0])).sort(); assert.equal(files.length, 3); assert.match(files[0], /^API_THIEU_TON_1_buoc-\d+\.jpg$/); assert.deepEqual(files.slice(1), ['loi.html', 'loi.md']);
    const R = require('../report/ui-report'), rows = R.docTongHop(); assert.equal(rows[0].id, 'API_THIEU_TON_1'); assert.match(rows[0].loi, /vượt quá số lượng tồn kho/);
    await page.goto(base + '/#/ui-run'); await page.reload(); const [tab] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name: 'Tổng hợp case lỗi' }).click()]); await tab.locator('tbody img').first().scrollIntoViewIfNeeded(); await tab.waitForFunction(() => document.querySelector('tbody img').naturalWidth > 100);
    if (process.env.UIT_SHOT) await tab.screenshot({ path: process.env.UIT_SHOT + '/tong-hop-loi.png' }); await tab.locator('tbody a', { hasText: 'Từng bước' }).first().click(); await tab.getByRole('heading', { name: 'Case UI lỗi' }).waitFor(); await tab.close();
    assert.equal((await fetch(base + '/reports/loi-ui/' + encodeURIComponent('../../runner/config.json'))).status, 404); assert.equal((await fetch(base + '/reports/loi-ui/..%2Flatest.html')).status, 404);

    // sinh lại: bản người dùng đã sửa được giữ, bản chưa sửa được cập nhật
    const kb = (await get('state')).cases.find(c => c.id === 'API_D01'); kb.buoc.push(step('cho', '', '1')); await post('case', { kb, old: 'API_D01' }); const lai = (await post('sinh/tao', { id: mem.id, chon: co })).result; assert.deepEqual(lai.giu, ['API_D01']); assert.equal(lai.them, 0); assert.equal(lai.capNhat, co.length - 1);
  } finally { w.server.closeAllConnections(); w.server.close(); }
});

test('quét màn hình (Alt+K): biết phần tử nào chưa có key, lưu nhiều key một lần', async () => {
  const luu = []; let keys = [S.cleanKey({ key: 'da_co', tim: [{ by: 'css', value: '#pay' }] })]; await P.close();
  await P.open({ url: base + '/demo/', headless: true, onPick() {}, onClose() {}, onScan: (p, d) => P.scan(p, d, keys, {}), onSave: k => { luu.push(...k.nhieu); keys = keys.concat(k.nhieu.map(S.cleanKey)); return { loi: [] }; } });
  const w = P._page(), f = w.getByRole('dialog', { name: 'Lưu key' }); await w.fill('#u', 'demo'); await w.fill('#p', '123456'); await w.click('#f button'); await w.locator('#q').waitFor();
  await w.keyboard.press('Alt+KeyK'); await f.getByText('Màn này: 1 đã có key, 4 chưa có').waitFor(); if (process.env.UIT_SHOT) await w.screenshot({ path: process.env.UIT_SHOT + '/quet-man-hinh.png' });
  await f.getByRole('button', { name: 'Lưu 4 key' }).click(); await f.getByText('Đã lưu 4 key').waitFor(); assert.deepEqual(luu.map(k => k.key).sort(), ['ban_hang.nut_dang_xuat', 'ban_hang.o_tim_mon', 'ban_hang.san_pham_theo_ten', 'ban_hang.tong_tien'], '6 sản phẩm chỉ là 1 key, tổng tiền không lấy số làm tên');
  await w.keyboard.press('Alt+KeyK'); await f.getByText('Màn này: 5 đã có key, 0 chưa có').waitFor(); await w.keyboard.press('Alt+KeyK'); assert.equal(await f.isVisible(), false); await P.close();
});

test('sản phẩm / lựa chọn chỉ tính 1 key, key trỏ cùng chỗ với key cũ thì báo trùng', async () => {
  const html = `<title>Bán lẻ | EasyPOS</title><form><div><div><span class=ic style="cursor:pointer"><svg width=16 height=16><path d="M0 0h16v16z"/></svg></span><input name=email placeholder="Tên đăng nhập"></div></div>
    <ng-select id=companyId class=ng-select style="display:block;width:300px"><div class=ng-select-container><div class=ng-value-container><div class=ng-placeholder>Chọn công ty</div><div class=ng-value>A</div><div class=ng-input><input role=combobox></div></div><span class=ng-clear-wrapper>x</span><span class=ng-arrow-wrapper>v</span></div>
    <ng-dropdown-panel role=listbox><div role=option>Công ty A 5120565284</div><div role=option>Công ty B 5238936409</div><div role=option>Công ty C "1"</div></ng-dropdown-panel></ng-select></form>
    <div class=luoi>${['Trà chanh', 'Trà chanh lớn', 'Kẹo "dẻo"'].map((t, i) => `<div class="the col-4"><div class=card style="cursor:pointer" onclick="document.title='Chọn '+this.querySelector('p').textContent"><img alt="" src="data:,"><p>${t}</p><b>${i + 1}0.000</b></div></div>`).join('')}</div>
    <table><thead><tr><th>Tên</th></tr></thead><tbody>${['Trà chanh', 'Kẹo'].map(t => `<tr><td>${t}</td><td><input aria-label="Số lượng" value=1></td><td><button>Xoá</button></td></tr>`).join('')}</tbody></table><nav><a href="#a">Đơn hàng</a><a href="#b">Khách hàng</a></nav>
    <ul class="ds-nhom d-flex">${['Tất cả', 'Đồ uống', 'Bánh kẹo'].map((t, i) => `<li class="d-flex o-nhom ${i ? '' : 'active'}" style="cursor:pointer" onclick="document.title='Nhóm '+this.textContent">${t}</li>`).join('')}</ul>
    <div>${['Bàn 1', 'Bàn 2', 'Bàn 3', 'Bàn 4'].map(t => `<div class=o style="cursor:pointer"><span>${t}</span></div>`).join('')}</div>
    <div class=btn-group><button class=btn>Lưu tạm (F8)</button><button class=btn>In tạm tính</button><button class=btn>Thanh toán (F9)</button></div>
    <div class=sidebar-left>${['Kho', 'Báo cáo', 'Cài đặt'].map(t => `<div style="cursor:pointer">${t}</div>`).join('')}</div>`;
  const web = require('http').createServer((q, r) => { r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.end(html); }); await new Promise(r => web.listen(0, '127.0.0.1', r)); const url = 'http://127.0.0.1:' + web.address().port; await P.close();
  const k = (key, moTa, ...tim) => S.cleanKey({ key, moTa, nhom: 'Bán lẻ', tim }), css = value => ({ by: 'css', value }), opt = name => ({ by: 'role', value: 'option', name, exact: true });
  let quet, keys = [k('span_drop_list_chi_nhanh', 'Danh sách chi nhánh', css('#companyId > div > span:nth-of-type(2)')), k('chon_input', 'input', css('#companyId > div > div > div:nth-of-type(3) > input')), k('chon_chi_nhanh', 'Chọn chi nhánh', opt('Công ty A 5120565284'))];
  const bam = async (w, l) => { await w.evaluate(() => window.__uitSetOn(true)); await l.click(); await w.getByRole('dialog', { name: 'Lưu key' }).locator('h4').waitFor(); return w.getByRole('dialog', { name: 'Lưu key' }).innerText(); };
  try {
    await P.open({ url, headless: true, onClose() {}, onSave: () => ({ loi: [] }), onScan: async (p, d) => (quet = await P.scan(p, d, keys, {})), onPick: (d, p) => P.goiY(p, d, keys, {}) });
    const w = P._page(), f = w.getByRole('dialog', { name: 'Lưu key' }); await w.keyboard.press('Alt+KeyK'); await f.getByText('Màn này').waitFor();
    assert.deepEqual(quet.trungNhau, [['span_drop_list_chi_nhanh', 'chon_input']]); await f.getByText('đang có key trùng nhau').waitFor();
    assert.deepEqual(quet.co.map(x => x.key).sort(), ['chon_chi_nhanh', 'span_drop_list_chi_nhanh'], '3 lựa chọn đã có 1 key là đủ');
    const ten = quet.moi.map(x => x.key.replace(/^.*\./, '') + (x.chon ? '' : '?')).sort(); assert.deepEqual(ten, ['bao_cao', 'bieu_tuong?', 'cai_dat', 'kho', 'link_don_hang', 'link_khach_hang', 'muc_theo_ten', 'nhom_theo_ten', 'nut_in_tam_tinh', 'nut_luu_tam_f8', 'nut_thanh_toan_f9', 'nut_xoa', 'o_so_luong', 'o_ten_dang_nhap', 'san_pham_theo_ten'], 'nhóm hàng, bàn, sản phẩm mỗi loại 1 key; nút chức năng và menu vẫn tách riêng');
    assert.deepEqual(quet.gop.map(x => x.keys), [['chon_chi_nhanh']]); await f.getByText('Gộp ngay').waitFor();
    if (process.env.UIT_SHOT) await w.screenshot({ path: process.env.UIT_SHOT + '/quet-trung.png' }); await w.keyboard.press('Alt+KeyK');
    assert.match(await bam(w, w.locator('.ng-value')), /đã có key[\s\S]*span_drop_list_chi_nhanh/, 'phần khác của cùng ô chọn'); assert.match(await bam(w, w.getByText('Công ty B')), /đã có key "chon_chi_nhanh".*chỉ chọn được đúng 1 mục/);
    keys = keys.concat(quet.moi.map(S.cleanKey)); assert.match(await bam(w, w.getByText('Trà chanh lớn')), /đã có key[\s\S]*san_pham_theo_ten/); assert.match(await bam(w, w.getByText('Đơn hàng')), /đã có key[\s\S]*link_don_hang/);
    assert.match(await bam(w, w.getByText('Bánh kẹo')), /đã có key[\s\S]*nhom_theo_ten/);
    // chạy thật: 1 key bấm được từng sản phẩm, kể cả tên có dấu nháy và tên chứa tên khác
    const sp = keys.find(x => x.key.endsWith('san_pham_theo_ten')).key, b = [step('mo_trang', '', url)].concat(['Trà chanh', 'Trà chanh lớn', 'Kẹo "dẻo"'].flatMap(t => [step('bam', sp, t), step('kt_tieu_de', '', 'Chọn ' + t)])).concat(step('bam', keys.find(x => x.key.endsWith('nhom_theo_ten')).key, 'Đồ uống'), step('kt_tieu_de', '', 'Nhóm Đồ uống'));
    const r = await E.run({ ids: ['X'], data: { keys, cases: [S.cleanCase({ id: 'X', ten: 'X', buoc: b }), S.cleanCase({ id: 'Y', ten: 'Y', buoc: [b[0], step('bam', sp)] })], vars: {}, secrets: {} }, opts: { timeout: 2 } }); assert.equal(r.cases[0].status, 'pass', r.cases[0].err);
    const y = await E.run({ ids: ['Y'], data: { keys, cases: [S.cleanCase({ id: 'Y', ten: 'Y', buoc: [b[0], step('bam', sp)] })], vars: {}, secrets: {} }, opts: { timeout: 1 } }); assert.match(y.cases[0].err, /điền tên cần chọn/);
  } finally { await P.close(); web.closeAllConnections(); web.close(); }
});

test('rà soát Kho Key: gộp key chọn mục cố định, bỏ key thừa, kịch bản chuyển theo', () => {
  const k = (key, moTa, at, ...tim) => S.cleanKey({ key, moTa, nhom: 'M', tim, capNhat: at }), opt = name => ({ by: 'role', value: 'option', name, exact: true }), css = value => ({ by: 'css', value });
  const d = { vars: {}, keys: [k('chon_chi_nhanh', 'Chọn chi nhánh', '1', opt('Quán A 01')), k('m.quan_b_02', 'Quán B 02', '2', opt('Quán B 02')), k('m.svg', 'svg', '2', css('a > svg')), k('m.div', 'div', '2', css('#x')), k('luu', 'Lưu', '1', css('#luu')), k('m.nut_luu', 'Lưu lại', '2', css('#luu'))],
    cases: [S.cleanCase({ id: 'A', ten: 'A', buoc: [step('bam', 'm.quan_b_02'), step('kt_thay', 'chon_chi_nhanh'), step('bam', 'm.nut_luu'), step('bam', 'm.div')] })] };
  const r = S.raSoat(d); assert.deepEqual(r.map(x => [x.viec, x.keys]), [['gop', ['chon_chi_nhanh', 'm.quan_b_02']], ['xoa', ['m.svg']], ['trung', ['luu', 'm.nut_luu']]], 'key đang dùng thì không đề nghị xoá');
  S.donKho(d, r.map(x => x.id)); assert.deepEqual(d.keys.map(x => x.key).sort(), ['chon_chi_nhanh', 'luu', 'm.div']); assert.equal(d.vars.ten_chi_nhanh, 'Quán A 01');
  assert.deepEqual(d.cases[0].buoc.map(s => [s.hd, s.key, s.gt]), [['bam', 'chon_chi_nhanh', 'Quán B 02'], ['dat_bien', '', 'ten_chi_nhanh=Quán A 01'], ['kt_thay', 'chon_chi_nhanh', ''], ['bam', 'luu', ''], ['bam', 'm.div', '']]); assert.deepEqual(S.raSoat(d), []); assert.deepEqual(S.caseErrors(d.cases[0], d.keys, d.cases), []);
});

test('kho key chung: ghép 2 kho, chỉ ghi kho riêng, giữ key khi đổi nhánh, hỏi khi có 2 bản', () => {
  const css = value => [{ by: 'css', value }], k = (key, tim, x) => S.cleanKey(Object.assign({ key, nhom: 'M', tim: css(tim), capNhat: '2026-01-01' }, x)), kho = d => Object.fromEntries(d.keys.map(x => [x.key, x.kho]));
  const giu = [S.F.keys, KC.FILE].map(f => (fs.existsSync(f) ? fs.readFileSync(f) : null));
  try {
    fs.rmSync(KC.FILE, { force: true }); fs.writeFileSync(S.F.keys, JSON.stringify({ keys: [{ key: 'cu', tim: css('#cu') }] }));
    assert.deepEqual(S.load().keys.map(x => [x.kho, x.xacNhan]), [['rieng', undefined]], 'dữ liệu cũ: key riêng, chưa xác nhận');
    KC.ghi([k('b', '#b', { xacNhan: '2026-01-02' }), k('a', '#a', { trungVoi: 'x' })]); const txt = fs.readFileSync(KC.FILE, 'utf8');
    assert.deepEqual(txt.split('\n').map(l => l.slice(0, 9)), ['{"version', '{"key":"a', '{"key":"b', ']}', ''], 'mỗi key 1 dòng, sắp theo tên'); assert.ok(!txt.includes('trungVoi'));
    let d = S.load(); assert.deepEqual(kho(d), { a: 'chung', b: 'chung', cu: 'rieng' });
    // sửa key chung: chỉ ghi ở kho riêng, sửa về như cũ thì lại là bản chung
    d.keys.find(x => x.key === 'a').moTa = 'sửa'; S.saveKeys(d.keys); assert.equal(fs.readFileSync(KC.FILE, 'utf8'), txt); d = S.load(); assert.equal(kho(d).a, 'sua');
    d.keys.find(x => x.key === 'a').moTa = ''; S.saveKeys(d.keys); d = S.load(); assert.equal(kho(d).a, 'chung');
    // chuyển sang nhánh chưa có kho chung: key a còn bản dự phòng; người khác đổi key a thì dùng bản mới, không hỏi
    fs.rmSync(KC.FILE); assert.deepEqual(kho(S.load()), { a: 'rieng', cu: 'rieng' }); KC.ghi([k('a', '#a_moi', { capNhat: '2026-02-01' })]); d = S.load(); assert.equal(d.keys.find(x => x.key === 'a').tim[0].value, '#a_moi'); assert.deepEqual(d.haiBan, []);
    // pull về key trùng tên với key riêng nhưng cách tìm khác: giữ cả hai tới khi chọn
    KC.ghi([k('cu', '#khac')]); d = S.load(); assert.deepEqual([d.keys.find(x => x.key === 'cu').tim[0].value, d.haiBan[0].tim[0].value], ['#khac', '#cu']);
    S.saveKeys(d.keys); assert.equal(S.load().haiBan.length, 1, 'lưu việc khác không làm mất bản riêng');
    S.saveKeys(d.keys.map(x => (x.key === 'cu' ? d.haiBan[0] : x))); d = S.load(); assert.deepEqual([kho(d).cu, d.haiBan.length, d.keys.find(x => x.key === 'cu').tim[0].value], ['sua', 0, '#cu']);
    KC.ghi([k('cu', '#khac_nua', { capNhat: '2026-03-01' })]); d = S.load(); assert.equal(d.haiBan.length, 1, 'bản chung đổi sau khi mình sửa thì hỏi lại'); S.saveKeys(d.keys, ['cu']); assert.equal(S.load().haiBan.length, 0);
    // file còn dấu xung đột: báo tên file + dòng, không ghi đè
    const hong = fs.readFileSync(KC.FILE, 'utf8').replace('{"key"', '<<<<<<< HEAD\r\n{"key"'); fs.writeFileSync(KC.FILE, hong);
    assert.throws(() => S.load(), /File key-chung\/keys\.json còn dấu xung đột git ở dòng 2/); assert.throws(() => S.saveKeys([]), /xung đột/); assert.equal(fs.readFileSync(KC.FILE, 'utf8'), hong);
    fs.writeFileSync(KC.FILE, '{"keys":['); assert.throws(() => S.load(), /File key-chung\/keys\.json/);
  } finally { [S.F.keys, KC.FILE].forEach((f, i) => (giu[i] ? fs.writeFileSync(f, giu[i]) : fs.rmSync(f, { force: true }))); }
});

test('kho key chung: lý do chưa đưa vào được; dọn key không bỏ key chung', () => {
  const k = (key, value, x) => Object.assign(S.cleanKey({ key, nhom: 'M', moTa: key, tim: [{ by: 'css', value }], capNhat: '2', xacNhan: '2' }), { kho: 'rieng' }, x), a = k('a', '#a', { kho: 'chung' });
  const ly = (x, ...khac) => KC.lyDoChan(x, [x, ...khac], [{ key: 'demo.x' }]);
  assert.equal(ly(k('b', '#b'), a), ''); assert.match(ly(k('b', '#b', { xacNhan: undefined })), /Chưa xác nhận/); assert.match(ly(k('demo.x', '#b')), /bộ mẫu/); assert.match(ly(k('A', '#b'), a), /Trùng tên/);
  assert.match(ly(k('b', '#a', { capNhat: '1' }), a), /Trùng với "a" đã có ở kho chung/); assert.match(ly(k('b', '#b', { trungVoi: 'a' }), a), /Trùng với "a"/); assert.equal(ly(k('b', '#b', { trungVoi: 'da_xoa' })), '');
  assert.match(ly(k('b', 'a[href="http://10.0.0.5/x"]')), /địa chỉ web/); assert.throws(() => KC.duaVao([], [k('c', '#c', { trong: 'b' }), k('b', '#b')], ['c'], []), /key cha "b"/);
  assert.deepEqual(KC.duaVao([], [k('c', '#c', { trong: 'b' }), k('b', '#b')], ['c', 'b'], []).length, 2);
  const d = { vars: {}, cases: [S.cleanCase({ id: 'A', ten: 'A', buoc: [step('bam', 'cu_hon')] })], keys: [k('cu_hon', '#a', { capNhat: '1' }), a, k('svg', '#z', { kho: 'chung', moTa: 'svg' })] };
  const r = S.raSoat(d); assert.deepEqual(r.map(x => x.keys), [['a', 'cu_hon']]); S.donKho(d, r.map(x => x.id)); assert.equal(d.cases[0].buoc[0].key, 'a');
  assert.ok(!JSON.stringify(S.exportPack({ keys: d.keys, cases: [], vars: {} })).match(/kho|xacNhan/));
});

test('trên giao diện: xác nhận key, đưa vào kho chung, máy khác chỉ có kho chung vẫn chạy được', async () => {
  await P.close(); await post('picker/close'); const cu = fs.readFileSync(S.F.keys), luu = (key, value, x) => post('key', { key: Object.assign({ key, nhom: 'Kho chung', moTa: key, tim: [{ by: 'css', value }] }, x), boQuaTrung: true });
  const lay = async ten => (await get('state')).keys.find(k => k.key === ten), p = await br.newPage({ viewport: { width: 1366, height: 900 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  try {
    fs.writeFileSync(S.F.keys, '{"keys":[]}'); await p.goto(base + '/#/ui-keys'); await p.reload(); const mo = p.locator('#ukXacNhan'), o = p.locator('.drawer');
    await mo.click(); await o.getByText('Không có key riêng nào').waitFor(); assert.equal(await o.getByRole('button', { name: 'Kiểm tra key trên màn này' }).isDisabled(), true); await p.keyboard.press('Escape');
    for (const [k, v] of [['kc.tai_khoan', '#u'], ['kc.mat_khau', '#p'], ['kc.tai_khoan_2', 'input#u'], ['kc.nhieu', 'input'], ['kc.man_khac', '#khong_co'], ['kc.loi', '#err:not(:empty)']]) assert.equal((await luu(k, v)).http, 200);
    await luu('kc.du_phong', '#hong', { tim: [{ by: 'css', value: '#hong' }, { by: 'css', value: '#f button' }] });
    assert.match((await post('key/kiem-tra')).error, /Chưa mở web/); assert.match((await post('key/dua-chung', { keys: ['kc.tai_khoan'] })).error, /Chưa xác nhận/);
    await post('picker/open', { url: base + '/demo/' }); await p.reload(); await mo.click(); await o.getByRole('button', { name: 'Kiểm tra key trên màn này' }).click(); await o.getByText('Kết quả:').waitFor();
    const dong = ten => o.locator('.uit-xn', { has: p.locator(`[data-xn="${ten}"]`) }), chu = async ten => (await dong(ten).innerText()).replace(/\s+/g, ' ');
    assert.match(await chu('kc.tai_khoan'), /Đạt.*đã xác nhận/); assert.match(await chu('kc.tai_khoan_2'), /Trùng với "kc.tai_khoan"/); assert.match(await chu('kc.nhieu'), /Khớp nhiều chỗ/); assert.match(await chu('kc.man_khac'), /Không thấy ở màn này/); assert.match(await chu('kc.du_phong'), /Cách 1 hỏng/);
    assert.equal(await dong('kc.tai_khoan_2').locator('input').isDisabled(), true); if (process.env.UIT_SHOT) await p.screenshot({ path: process.env.UIT_SHOT + '/xac-nhan-key.png' });
    await dong('kc.mat_khau').locator('input').uncheck(); await o.getByRole('button', { name: 'Đưa 1 key vào kho chung' }).click(); await o.getByText('git add key-chung/keys.json').waitFor();
    if (process.env.UIT_SHOT) await p.screenshot({ path: process.env.UIT_SHOT + '/da-dua-vao-kho-chung.png' }); await p.keyboard.press('Escape'); await p.locator('#ukKho').selectOption('chung');
    assert.equal(await p.locator('#ukList .table__row').count(), 1); if (process.env.UIT_SHOT) { await p.locator('#ukKho').selectOption(''); await p.screenshot({ path: process.env.UIT_SHOT + '/kho-key.png' }); }
    // sửa key chung: nhãn đang sửa, mất xác nhận; không đổi tên; bỏ bản sửa thì về bản chung
    const goc = await lay('kc.tai_khoan'); assert.equal(goc.kho, 'chung'); assert.match((await post('key', { key: Object.assign({}, goc, { key: 'kc.ten_moi' }), old: goc.key })).error, /không đổi tên được/);
    await post('key', { key: Object.assign({}, goc, { tim: [{ by: 'css', value: '#u.x' }], xacNhan: 'giả' }), old: goc.key, boQuaTrung: true }); let k = await lay(goc.key); assert.deepEqual([k.kho, k.xacNhan, k.chan], ['sua', undefined, 'Chưa xác nhận']);
    await post('key/delete', { key: goc.key }); assert.equal((await lay(goc.key)).kho, 'chung');
    // bước PASS tìm thấy phần tử thì key được xác nhận; bước "không hiện" thì không
    await post('case', { kb: { id: 'KC_1', ten: 'Kho chung', buoc: [step('mo_trang', '', '{{demoUrl}}'), step('nhap', 'kc.tai_khoan', 'a'), step('kt_khong_thay', 'kc.man_khac'), step('bam', 'kc.du_phong'), step('kt_thay', 'kc.loi')] } });
    assert.equal((await lay('kc.loi')).xacNhan, undefined);
    await post('run', { ids: ['KC_1'], opts: { timeout: 2 } }); assert.equal((await finish()).job.cases[0].status, 'pass'); assert.ok((await lay('kc.loi')).xacNhan); assert.equal((await lay('kc.man_khac')).xacNhan, undefined); assert.equal((await lay('kc.du_phong')).xacNhan, undefined);
    // máy khác: kho riêng trống, chỉ pull được kho chung
    fs.writeFileSync(S.F.keys, '{"keys":[]}'); await post('case', { kb: { id: 'KC_2', ten: 'Máy khác', buoc: [step('mo_trang', '', '{{demoUrl}}'), step('nhap', 'kc.tai_khoan', 'a'), step('kt_gia_tri', 'kc.tai_khoan', 'a')] } });
    await post('run', { ids: ['KC_2'], opts: { timeout: 2 } }); assert.equal((await finish()).job.cases[0].status, 'pass');
    // trùng tên khác cách tìm: hỏi ở đầu danh sách
    fs.writeFileSync(S.F.keys, JSON.stringify({ keys: [{ key: 'kc.tai_khoan', nhom: 'M', tim: [{ by: 'css', value: '#cua_toi' }] }] })); await p.reload(); await p.getByText('có 2 bản khác nhau').waitFor(); if (process.env.UIT_SHOT) await p.screenshot({ path: process.env.UIT_SHOT + '/hai-ban.png' });
    assert.match((await post('key/delete', { key: 'kc.tai_khoan' })).error, /2 bản/); await p.getByRole('button', { name: 'Dùng bản của máy này' }).click(); await p.getByText('có 2 bản khác nhau').waitFor({ state: 'detached' }); k = await lay('kc.tai_khoan'); assert.deepEqual([k.kho, k.tim[0].value], ['sua', '#cua_toi']);
    // xoá key chung: mất khỏi file chung
    await post('key/delete', { key: 'kc.tai_khoan' }); for (const id of ['KC_1', 'KC_2']) await post('case/delete', { id }); await p.reload(); await p.locator('#ukList [data-act=del]').click(); await p.getByText('người khác pull về cũng mất key này').waitFor(); await p.getByRole('button', { name: 'Xoá key chung' }).click(); await p.getByText('Đã xoá key.').waitFor();
    assert.deepEqual(KC.doc(), []); assert.deepEqual(errs, []);
  } finally { await post('picker/close'); fs.writeFileSync(S.F.keys, cu); fs.rmSync(KC.FILE, { force: true }); await p.close(); }
});

test('đọc số trên màn hình đúng kiểu viết Việt Nam', () => { const v = { a: '1.000', b: 'Tồn: 1,5', c: '30.000 đ', d: '12' }; assert.equal(E.interp('{{a+1}} {{b+1}} {{c+0}} {{d+3}}', v), '1001 2.5 30000 15'); });

test('dòng lệnh run_ui.js: mã thoát 0 khi PASS, 1 khi FAIL', async () => {
  const run = a => new Promise(r => { const p = spawn(process.execPath, ['run_ui.js', ...a, '--no-save'], { cwd: RUN, env }); let o = ''; p.stdout.on('data', d => { o += d; }); p.stderr.on('data', d => { o += d; }); p.on('close', c => r({ c, o })); });
  const [a, b] = await Promise.all([run(['--id', 'DEMO_01']), run(['--id', 'TC_UI_001', '--cho', '1'])]); assert.equal(a.c, 0, a.o); assert.equal(b.c, 1, b.o);
});

test('nút Cập nhật tool: bản lỗi thì giữ bản cũ, bản tốt thì tự mở lại và tải lại trang', async () => {
  const upd = o => fetch(base + '/api/update', o).then(async r => Object.assign(await r.json(), { http: r.status })), f = path.join(RUN, 'data', 'ui-store.js'), good = fs.readFileSync(f, 'utf8');
  const old = await upd(); assert.equal(old.coMoi, false); assert.match(old.mat.join(), /kết quả chạy chưa lưu/);
  assert.equal((await upd({ method: 'POST', headers: { Origin: 'http://web-la.vn' } })).http, 403);
  fs.writeFileSync(f, good + '\n)('); const e = await upd({ method: 'POST' }); assert.equal(e.http, 409); assert.match(e.error, /giữ bản đang chạy.*SyntaxError/); assert.equal((await upd()).id, old.id);
  fs.writeFileSync(f, good); await page.goto(base + '/#/ui-keys'); await page.reload(); const b = page.locator('#btnUpdate');
  await b.getByText('Có bản mới').waitFor(); await b.click(); await page.getByRole('dialog', { name: 'Cập nhật tool?' }).getByRole('button', { name: 'Vẫn cập nhật' }).click();
  await page.getByText('Đã cập nhật tool.').waitFor(); const now = await upd(); assert.notEqual(now.id, old.id); assert.equal(now.coMoi, false); assert.ok((await get('state')).keys.length, 'dữ liệu còn nguyên');
});
