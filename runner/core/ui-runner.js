/*
 * Test UI Web – chạy kịch bản theo Key bằng Playwright.
 * Mỗi bước = Hành động + Key + Giá trị. Key được tra trong kho Key, thử lần lượt các cách tìm
 * (cách 1 không thấy thì thử cách 2...) nên khi web đổi giao diện chỉ cần sửa key ở một chỗ.
 * Trình duyệt: mặc định dùng Edge / Chrome có sẵn trên máy (không phải tải thêm).
 */
'use strict';
const S = require('../data/ui-store');
const { maskForm } = require('../safety/mask');

let PW = null;
function playwright() {
  if (PW) return PW;
  if (Number(process.versions.node.split('.')[0]) < 18) throw new Error('Test UI cần Node.js 18 trở lên (máy đang dùng ' + process.version + '). Cài bản LTS tại https://nodejs.org');
  try { PW = require('playwright-core'); } catch (e) { throw new Error('Chưa cài thư viện playwright-core. Tắt tool rồi chạy lại chay_test.bat (tool tự cài), hoặc chạy: cd runner && npm install'); }
  return PW;
}

const BROWSER_NAMES = { auto: 'Tự chọn (Edge → Chrome → Chromium)', msedge: 'Microsoft Edge có sẵn', chrome: 'Google Chrome có sẵn', chromium: 'Chromium của Playwright (cần tải)' };
async function launch(o) {
  const { chromium } = playwright();
  const pref = o.browser && BROWSER_NAMES[o.browser] ? o.browser : 'auto';
  const order = pref !== 'auto' ? [pref] : process.platform === 'win32' ? ['msedge', 'chrome', 'chromium'] : ['chrome', 'msedge', 'chromium'];
  const errs = [];
  for (const ch of order) {
    try {
      const b = await chromium.launch({ channel: ch === 'chromium' ? undefined : ch, headless: o.headless !== false, slowMo: Math.max(0, Math.min(5000, Number(o.slowMo) || 0)), args: o.headless === false ? ['--start-maximized'] : [] });
      return { browser: b, name: ch };
    } catch (e) { errs.push(ch + ': ' + String(e.message).split('\n')[0]); }
  }
  throw new Error('Không mở được trình duyệt. ' + (pref === 'auto' ? 'Máy chưa có Edge / Chrome; bấm "Tải Chromium" ở trang Chạy UI. ' : 'Thử chọn trình duyệt khác ở Cài đặt chạy. ') + 'Chi tiết: ' + errs.join(' | '));
}

/* ---------------- biến {{ten}} ---------------- */
const pad = n => String(n).padStart(2, '0');
function builtins() {
  const d = new Date();
  return { $ngay: pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(), $ngayISO: d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), $gio: pad(d.getHours()) + ':' + pad(d.getMinutes()), $timestamp: String(d.getTime()), $ngauNhien: String(Math.floor(100000 + Math.random() * 900000)) };
}
function interp(s, vars) {
  return String(s === undefined || s === null ? '' : s).replace(/\{\{\s*([\w$.\-]+)\s*(?:\+\s*(\d+)\s*)?\}\}/g, (m, k, plus) => {
    if (plus !== undefined) { const n = toNum(vars[k]); return n === null ? m : String(n + Number(plus)); }   // {{ton+1}}: lấy con số trong biến rồi cộng
    if (k.startsWith('$')) { const b = builtins(); return k in b ? b[k] : m; }
    return Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m;
  });
}
// lấy con số từ chữ trên màn hình: "Tồn: 1.000" -> 1000, "30.000 đ" -> 30000, "1,5" -> 1.5
function toNum(s) {
  const m = String(s === undefined || s === null ? '' : s).match(/-?\d[\d.,\s\u00a0]*/); if (!m) return null;
  let t = m[0].replace(/[\s\u00a0]/g, '').replace(/[.,]+$/, '');
  if (/^-?\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, ''); else { const i = Math.max(t.lastIndexOf('.'), t.lastIndexOf(',')); if (i >= 0) t = t.slice(0, i).replace(/[.,]/g, '') + '.' + t.slice(i + 1); }
  const n = Number(t); return Number.isFinite(n) ? n : null;
}
const missingVars = s => [...String(s || '').matchAll(/\{\{\s*([\w.\-]+)\s*(?:\+\s*\d+\s*)?\}\}/g)].map(m => m[1]);

/* ---------------- tìm phần tử theo key ---------------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const q = s => JSON.stringify(s);
function locDesc(l) {
  const ex = l.exact ? ', khớp chính xác' : '';
  const nth = l.nth ? `, thứ ${l.nth > 0 ? l.nth : 'cuối' + (l.nth < -1 ? ' ' + (-l.nth) : '')}` : '';
  if (l.by === 'role') return `vai trò ${l.value}${l.name ? ' tên ' + q(l.name) : ''}${ex}${nth}`;
  const by = (S.BY.find(b => b.id === l.by) || {}).label || l.by;
  return `${by} = ${q(l.value)}${ex}${nth}`;
}
function build(scope, l, vars) {
  const v = interp(l.value, l.by === 'css' && /\{\{/.test(l.value) ? new Proxy(vars, { get: (t, k) => String(t[k]).replace(/["\\]/g, '\\$&') }) : vars), exact = !!l.exact;
  switch (l.by) {
    case 'role': { const o = { exact }; const n = interp(l.name, vars); if (n) o.name = n; return scope.getByRole(v, o); }
    case 'label': return scope.getByLabel(v, { exact });
    case 'placeholder': return scope.getByPlaceholder(v, { exact });
    case 'text': return scope.getByText(v, { exact });
    case 'testid': return scope.getByTestId(v);
    case 'title': return scope.getByTitle(v, { exact });
    case 'alt': return scope.getByAltText(v, { exact });
    case 'xpath': return scope.locator('xpath=' + v);
    default: return scope.locator(v);
  }
}
const withNth = (loc, l) => !l.nth ? loc : l.nth > 0 ? loc.nth(l.nth - 1) : loc.nth(l.nth);

// Trả { loc, how, warn }. visible=true: chỉ nhận phần tử đang hiện.
async function resolve(page, keyName, ctx, timeoutMs, visible = true, depth = 0) {
  const k = ctx.keys.get(keyName);
  if (!k) throw new Error(`Không có key "${keyName}" trong Kho Key.`);
  if (depth > 5) throw new Error('Key lồng nhau quá sâu (key "trong" key) – kiểm tra lại key cha.');
  const t0 = Date.now(), deadline = t0 + timeoutMs;
  let scope = page, parentNote = '';
  if (k.trong) { const p = await resolve(page, k.trong, ctx, timeoutMs, visible, depth + 1); scope = p.loc; parentNote = ` (trong "${k.trong}")`; }
  let last = [];
  for (;;) {
    last = [];
    for (let i = 0; i < k.tim.length; i++) {
      const l = k.tim[i];
      let base;
      try { base = build(scope, l, ctx.vars); } catch (e) { last.push(`cách ${i + 1} (${locDesc(l)}): sai cú pháp – ${String(e.message).split('\n')[0]}`); continue; }
      let all, vis;
      try { all = await base.count(); vis = visible ? await base.filter({ visible: true }).count() : all; }
      catch (e) { last.push(`cách ${i + 1} (${locDesc(l)}): lỗi – ${String(e.message).split('\n')[0]}`); continue; }
      if (vis > 0) {
        const src = visible ? base.filter({ visible: true }) : base;
        let loc = withNth(src, l), warn = '';
        if (!l.nth && vis > 1) { loc = src.first(); warn = `Cách tìm khớp ${vis} phần tử, đang dùng phần tử đầu tiên. Nên thêm "thứ tự" hoặc tìm cụ thể hơn để chắc chắn.`; }
        if (i > 0) warn = (warn ? warn + ' ' : '') + `Cách tìm 1 không thấy, đã dùng cách ${i + 1} (${locDesc(l)}) – nên kiểm tra lại cách 1 của key.`;
        return { loc, how: locDesc(l) + parentNote, warn, idx: i };
      }
      last.push(`cách ${i + 1} (${locDesc(l)}): ${all > 0 ? all + ' phần tử nhưng đang ẩn' : 'không thấy'}`);
    }
    if (Date.now() >= deadline || ctx.stopped()) break;
    await sleep(Math.min(250, Math.max(50, deadline - Date.now())));
  }
  const e = new Error(`Không tìm thấy phần tử của key "${keyName}"${parentNote} sau ${Math.round(timeoutMs / 1000)} giây. ${last.join('; ')}.`);
  e.notFound = true; throw e;
}

// đếm phần tử đang hiện: lấy cách tìm đầu tiên có kết quả (dùng cho "không hiện" và "số phần tử"),
// nhờ vậy cách 1 bị hỏng không làm bước "không hiện" PASS nhầm khi cách dự phòng vẫn thấy
async function countVisible(page, keyName, ctx) {
  const k = ctx.keys.get(keyName); if (!k) throw new Error(`Không có key "${keyName}" trong Kho Key.`);
  let scope = page;
  if (k.trong) { try { scope = (await resolve(page, k.trong, ctx, 0)).loc; } catch (e) { return { n: 0, how: 'key cha không hiện' }; } }
  for (const l of k.tim) { const n = await build(scope, l, ctx.vars).filter({ visible: true }).count(); if (n) return { n, how: locDesc(l) }; }
  return { n: 0, how: locDesc(k.tim[0]) };
}

/* ---------------- tiện ích bước ---------------- */
async function poll(fn, timeoutMs, ctx) {
  const deadline = Date.now() + timeoutMs; let r;
  for (;;) {
    r = await fn();
    if (r.ok || Date.now() >= deadline || ctx.stopped()) return r;
    await sleep(200);
  }
}
const norm = s => String(s === undefined || s === null ? '' : s).replace(/\s+/g, ' ').trim();
function cmpNum(actual, expect) {
  const m = String(expect).trim().match(/^(>=|<=|>|<|=|==)?\s*(-?\d+)$/);
  if (!m) return null;
  const n = Number(m[2]), op = m[1] || '=';
  return { ok: op === '>' ? actual > n : op === '<' ? actual < n : op === '>=' ? actual >= n : op === '<=' ? actual <= n : actual === n, text: (op === '==' ? '=' : op) + ' ' + n };
}
function cleanErr(e) {
  let m = String(e && e.message || e).replace(/\u001b\[[0-9;]*m/g, '');
  if (/Target page, context or browser has been closed|browser has been closed/i.test(m)) return 'Trình duyệt / tab đã bị đóng giữa chừng.';
  const first = m.split('\n')[0].replace(/^(locator|page|elementHandle)\.\w+: /, '');
  if (/Timeout \d+ms exceeded/.test(first)) {
    const call = (m.match(/waiting for (.+)/) || [])[1];
    const why = (m.match(/- (element is not (?:visible|enabled|editable|stable)|element is outside of the viewport|.*intercepts pointer events)/) || [])[1];
    return 'Quá thời gian chờ' + (why ? ': ' + why.replace('element is not visible', 'phần tử không hiện').replace('element is not enabled', 'phần tử đang bị khoá').replace('element is not editable', 'ô không cho nhập').replace(/(.*) intercepts pointer events/, 'phần tử bị che bởi $1') : '') + (call && !why ? ' (' + call.slice(0, 160) + ')' : '');
  }
  if (/net::ERR_NAME_NOT_RESOLVED|net::ERR_CONNECTION_REFUSED|net::ERR_CONNECTION_TIMED_OUT|net::ERR_ADDRESS_UNREACHABLE|net::ERR_INTERNET_DISCONNECTED/.test(first)) return 'Không mở được trang (' + (first.match(/net::\w+/) || [''])[0] + ') – kiểm tra địa chỉ, mạng / VPN.';
  if (/Cannot navigate to invalid URL|invalid URL/i.test(first)) return 'Địa chỉ trang không hợp lệ: ' + first;
  return first.slice(0, 600);
}

/* ---------------- bước nhóm Mạng ---------------- */
const OP_RE = '(>=|<=|>|<|==|=)';
// "tienTrinh = GET async-process/get-with-paging" -> { ten, method, url }
function tachDem(val) {
  const m = String(val).trim().match(/^([\w.\-]+)\s*=\s*(?:(GET|POST|PUT|PATCH|DELETE)\s+)?(\S.*)$/i);
  if (!m) throw new Error('Viết theo dạng tên = phần URL, vd tienTrinh = async-process/get-with-paging (tên chỉ gồm chữ không dấu, số, gạch dưới).');
  return { ten: m[1], method: (m[2] || '').toUpperCase(), url: m[3].trim() };
}
// "tienTrinh <= 1 ; 12" -> { ten, so: '<= 1', yen: 12000 }
function tachKtDem(val) {
  const m = String(val).trim().match(new RegExp('^([\\w.\\-]+)\\s*' + OP_RE + '\\s*(-?\\d+)\\s*(?:;\\s*(\\d+(?:[.,]\\d+)?))?$'));
  if (!m) throw new Error('Viết theo dạng tên = số, vd tienTrinh = 1, thongBao <= 1, hoặc tienTrinh = 1 ; 12 (chờ yên 12 giây).');
  const yen = m[4] === undefined ? 2 : Number(m[4].replace(',', '.'));
  return { ten: m[1], so: m[2] + ' ' + m[3], yen: Math.min(600, yen) * 1000 };
}
// mọi tab của kịch bản gọi vào đây: ghi request xhr / fetch khớp các bộ đếm đang bật
function ghiDem(st, q) {
  if (!st.dem || !/^(xhr|fetch)$/.test(q.resourceType())) return;
  Object.values(st.dem).forEach(d => {
    if ((d.method && q.method() !== d.method) || !q.url().includes(d.url)) return;
    d.n++; d.last = Date.now();
    if (d.list.length < 200) d.list.push({ t: d.last, method: q.method(), url: q.url() });
  });
}
const gio = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); };
function duongDan(u) { try { const x = new URL(u); return x.pathname + x.search; } catch (e) { return String(u); } }
async function ktSoRequest(st, val, ctx, res) {
  const k = tachKtDem(val), d = (st.dem || {})[k.ten];
  if (!d) throw new Error(`Chưa có bước "Bắt đầu đếm request" tên ${k.ten} trước bước này.`);
  const t0 = Date.now(), han = t0 + Math.max(ctx.timeout, k.yen + 1000);
  while (Date.now() - Math.max(t0, d.last) < k.yen && Date.now() < han && !ctx.stopped()) await sleep(150);
  const cmp = cmpNum(d.n, k.so), conChay = Date.now() - Math.max(t0, d.last) < k.yen;
  ctx.vars['dem_' + k.ten] = String(d.n);
  res.actual = String(d.n); res.expected = k.ten + ' ' + cmp.text;
  const ds = d.list.slice(-10).map(x => gio(x.t) + ' ' + x.method + ' ' + maskForm(ctx.mask(duongDan(x.url))));
  res.note = `{{dem_${k.ten}}} = ${d.n}` + (ds.length ? '. Request đã đếm: ' + ds.join(' | ') : '') + (conChay ? '. Hết giờ chờ mà vẫn còn request mới.' : '');
  if (!cmp.ok) throw new Error(`Mong muốn số request ${k.ten} ${cmp.text}, thực tế: ${d.n}.` + (ds.length ? ' Các request: ' + ds.join(' | ') : ''));
}
async function ktSoLanHien(page, step, val, ctx, res) {
  const m = String(val).trim().match(new RegExp('^' + OP_RE + '?\\s*(-?\\d+)\\s*(?:;\\s*(\\d+(?:[.,]\\d+)?))?$'));
  if (!m) throw new Error('Viết theo dạng số ; số giây theo dõi, vd 1 ; 5.');
  const giay = m[3] === undefined ? 5 : Math.min(600, Number(m[3].replace(',', '.'))), het = Date.now() + giay * 1000;
  let truoc = 0, lan = 0, nhieuNhat = 0, how = '', cach1 = true;
  while (Date.now() < het && !ctx.stopped()) {
    const c = await countVisible(page, step.key, ctx); how = c.how;
    if (c.n > truoc) lan += c.n - truoc;
    if (c.n && how !== locDesc(ctx.keys.get(step.key).tim[0])) cach1 = false;
    truoc = c.n; nhieuNhat = Math.max(nhieuNhat, c.n); await sleep(120);
  }
  const cmp = cmpNum(lan, (m[1] || '=') + ' ' + m[2]);
  res.keyDat = nhieuNhat === 1 && cach1; res.how = how; res.actual = String(lan); res.expected = cmp.text + ' lần trong ' + giay + ' giây';
  res.note = `Hiện ra ${lan} lần, cùng lúc nhiều nhất ${nhieuNhat}`;
  if (!cmp.ok) throw new Error(`Mong muốn hiện ra ${cmp.text} lần trong ${giay} giây, thực tế: ${lan} lần (cùng lúc nhiều nhất ${nhieuNhat}).`);
}

/* ---------------- chạy 1 bước ---------------- */
async function doStep(st, step, ctx) {
  const page = st.page;
  const tmo = ctx.timeout, val = interp(step.gt, ctx.vars);
  const left = missingVars(val).filter(n => !n.startsWith('$'));
  if (left.length && step.hd !== 'goi_kich_ban') throw new Error('Biến chưa có giá trị: ' + left.map(n => '{{' + n + '}}').join(', ') + ' – điền ở trang "Biến & cài đặt" hoặc dùng bước "Đặt biến" / "Lưu chữ vào biến" trước.');
  const res = { note: '', how: '' };
  // keyDat: cách tìm 1 ra đúng 1 phần tử, bước PASS thì key được tính là đã xác nhận
  const el = async (visible = true, t = tmo) => { const r = await resolve(page, step.key, ctx, t, visible); res.how = r.how; res.keyDat = !r.warn; if (r.warn) res.note = r.warn; return r.loc; };
  const secs = (v, def) => { const n = Number(String(v).replace(',', '.')); return n > 0 ? Math.min(600, n) * 1000 : def; };
  switch (step.hd) {
    case 'mo_trang': {
      let url = val.trim();
      if (url.startsWith('/')) { const base = String(ctx.vars.baseUrl || '').replace(/\/+$/, ''); if (!base) throw new Error('URL bắt đầu bằng "/" nhưng chưa điền biến baseUrl.'); url = base + url; }
      if (!/^[a-z]+:/i.test(url)) url = 'http://' + url;
      await page.goto(url, { timeout: ctx.navTimeout, waitUntil: 'domcontentloaded' });
      res.note = 'Đã mở ' + page.url(); break;
    }
    case 'tai_lai': await page.reload({ timeout: ctx.navTimeout, waitUntil: 'domcontentloaded' }); break;
    case 'quay_lai': await page.goBack({ timeout: ctx.navTimeout, waitUntil: 'domcontentloaded' }); break;
    case 'chuyen_tab': {
      const c = page.context(); let pages = c.pages();
      if (!val.trim()) {
        if (pages.length < 2 || pages[pages.length - 1] === page) {
          const known = new Set(pages);
          await poll(async () => ({ ok: c.pages().some(p => !known.has(p)) }), tmo, ctx);
          pages = c.pages();
          if (pages.every(p => known.has(p)) && pages[pages.length - 1] === page) throw new Error('Không có tab mới nào được mở.');
        }
        st.page = pages[pages.length - 1];
      } else {
        const n = parseInt(val, 10); if (!(n >= 1 && n <= pages.length)) throw new Error(`Không có tab thứ ${val} (đang có ${pages.length} tab).`);
        st.page = pages[n - 1];
      }
      await st.page.bringToFront(); await st.page.waitForLoadState('domcontentloaded', { timeout: ctx.navTimeout }).catch(() => {});
      res.note = 'Đang ở tab: ' + st.page.url(); break;
    }
    case 'dong_tab': {
      const pages = page.context().pages(); if (pages.length < 2) throw new Error('Chỉ còn 1 tab, không đóng được.');
      await page.close(); st.page = page.context().pages().slice(-1)[0]; await st.page.bringToFront(); break;
    }
    case 'bam': {
      const b = S.bienCua(ctx.keys.get(step.key));   // key chọn theo tên: Giá trị là tên cần chọn
      if (b && val.trim()) ctx.vars[b] = val.trim(); else if (b && ctx.vars[b] === undefined) throw new Error(`Key "${step.key}" chọn theo tên: điền tên cần chọn vào ô Giá trị.`);
      await (await el()).click({ timeout: tmo }); break;
    }
    case 'bam_neu_co': {
      const l = await el(true, secs(val, Math.min(tmo, 3000))).catch(e => { if (e.notFound) return null; throw e; });
      if (!l) { res.note = 'Không hiện, bỏ qua'; break; } if (!(await l.isEnabled().catch(() => true))) { res.note = 'Đang bị khoá, bỏ qua'; break; }
      await l.click({ timeout: tmo }); break;
    }
    case 'bam_dup': await (await el()).dblclick({ timeout: tmo }); break;
    case 'bam_phai': await (await el()).click({ button: 'right', timeout: tmo }); break;
    case 're_chuot': await (await el()).hover({ timeout: tmo }); break;
    case 'nhap': await (await el()).fill(val, { timeout: tmo }); break;
    case 'go_phim': { const l = await el(); await l.click({ timeout: tmo }); await l.pressSequentially(val, { delay: 60, timeout: tmo }); break; }
    case 'xoa_o': await (await el()).fill('', { timeout: tmo }); break;
    case 'chon': {
      const l = await el();
      try { await l.selectOption({ label: val }, { timeout: Math.min(tmo, 3000) }); }
      catch (e) { if (/not a <select>|is not a select/i.test(e.message)) throw new Error('Phần tử của key không phải ô chọn (select). Với danh sách tự vẽ: dùng "Bấm" vào ô rồi "Bấm" vào lựa chọn.'); await l.selectOption(val, { timeout: tmo }); }
      break;
    }
    case 'tick': await (await el()).check({ timeout: tmo }); break;
    case 'bo_tick': await (await el()).uncheck({ timeout: tmo }); break;
    case 'nhan_phim': if (step.key) await (await el()).press(val.trim(), { timeout: tmo }); else await page.keyboard.press(val.trim()); break;
    case 'tai_file': await (await el(false)).setInputFiles(val.trim(), { timeout: tmo }); break;
    case 'cuon_toi': await (await el()).scrollIntoViewIfNeeded({ timeout: tmo }); break;
    case 'hop_thoai': st.dialog = /huy|huỷ|hủy|dismiss|cancel|khong|không/i.test(val) ? 'huy' : 'dong_y'; res.note = 'Hộp thoại sau bước này sẽ được ' + (st.dialog === 'huy' ? 'huỷ' : 'đồng ý'); break;
    case 'cho_thay': await el(true, secs(val, tmo)); break;
    case 'cho_an': case 'kt_khong_thay': {
      const r = await poll(async () => { const c = await countVisible(page, step.key, ctx); return { ok: c.n === 0, n: c.n, how: c.how }; }, step.hd === 'cho_an' ? secs(val, tmo) : tmo, ctx);
      res.how = r.how;
      if (!r.ok) throw new Error(`Phần tử của key "${step.key}" vẫn đang hiện (${r.n} phần tử).`);
      break;
    }
    case 'cho': { const ms = secs(val, 0); if (!ms) throw new Error('Giá trị phải là số giây > 0.'); const end = Date.now() + ms; while (Date.now() < end && !ctx.stopped()) await sleep(Math.min(250, end - Date.now())); break; }
    case 'kt_thay': await el(); break;
    case 'kt_chu_chua': case 'kt_chu_bang': case 'kt_gia_tri': {
      const l = await el();
      const want = norm(val);
      const r = await poll(async () => {
        let got;
        try { got = step.hd === 'kt_gia_tri' ? await l.inputValue({ timeout: 1000 }) : await l.innerText({ timeout: 1000 }); } catch (e) { return { ok: false, got: '(không đọc được: ' + cleanErr(e) + ')' }; }
        const g = norm(got);
        return { ok: step.hd === 'kt_chu_chua' ? g.toLowerCase().includes(want.toLowerCase()) : g === want, got: g };
      }, tmo, ctx);
      res.actual = r.got; res.expected = (step.hd === 'kt_chu_chua' ? 'có chứa ' : 'bằng ') + q(want);
      if (!r.ok) throw new Error(`Mong muốn ${step.hd === 'kt_gia_tri' ? 'giá trị ô' : 'chữ'} ${res.expected}, thực tế: ${q(String(r.got).slice(0, 300))}.`);
      break;
    }
    case 'kt_so_tien': {
      const want = toNum(val); if (want === null) throw new Error('Giá trị phải là số tiền, vd 30000.'); const l = await el();
      const r = await poll(async () => { const got = norm(await l.evaluate(n => n.value !== undefined && /^(INPUT|TEXTAREA)$/.test(n.tagName) ? n.value : n.innerText).catch(() => '')); return { ok: toNum(got) === want, got }; }, tmo, ctx);
      res.actual = r.got; res.expected = want.toLocaleString('vi-VN');
      if (!r.ok) throw new Error(`Mong muốn số tiền ${res.expected}, thực tế: ${q(r.got)}.`);
      break;
    }
    case 'kt_so_luong': {
      const k = ctx.keys.get(step.key); if (!k) throw new Error(`Không có key "${step.key}" trong Kho Key.`);
      if (cmpNum(0, val) === null) throw new Error('Giá trị phải là số, vd 3, >0, >=2, <5.');
      const r = await poll(async () => { const c = await countVisible(page, step.key, ctx); const cmp = cmpNum(c.n, val); return { ok: cmp.ok, n: c.n, text: cmp.text, how: c.how }; }, tmo, ctx);
      res.how = r.how; res.actual = String(r.n); res.expected = r.text;
      if (!r.ok) throw new Error(`Mong muốn số phần tử ${r.text}, thực tế: ${r.n}.`);
      break;
    }
    case 'kt_bat': case 'kt_tat': {
      const l = await el(); const want = step.hd === 'kt_bat';
      const r = await poll(async () => { const v = await l.isChecked({ timeout: 1000 }).catch(e => { if (/Not a checkbox|not a checkbox/i.test(e.message)) throw new Error('Phần tử của key không phải ô tick / công tắc.'); return null; }); return { ok: v === want, v }; }, tmo, ctx);
      if (!r.ok) throw new Error(`Mong muốn ${want ? 'đang được tick' : 'chưa tick'}, thực tế: ${r.v === null ? 'không đọc được' : r.v ? 'đang tick' : 'chưa tick'}.`);
      break;
    }
    case 'kt_bam_duoc': case 'kt_bi_khoa': {
      const l = await el(); const want = step.hd === 'kt_bam_duoc';
      const r = await poll(async () => { const v = await l.isEnabled({ timeout: 1000 }).catch(() => null); return { ok: v === want, v }; }, tmo, ctx);
      if (!r.ok) throw new Error(`Mong muốn ${want ? 'bấm được' : 'bị khoá'}, thực tế: ${r.v ? 'bấm được' : 'bị khoá'}.`);
      break;
    }
    case 'kt_thuoc_tinh': {
      const i = val.indexOf('='); if (i < 1) throw new Error('Giá trị phải dạng tên=giá trị, vd class=active.');
      const name = val.slice(0, i).trim(), want = val.slice(i + 1).trim(), l = await el();
      const r = await poll(async () => { const v = await l.getAttribute(name, { timeout: 1000 }).catch(() => null); return { ok: v !== null && (name === 'class' ? v.split(/\s+/).includes(want) || v === want : norm(v) === norm(want)), v }; }, tmo, ctx);
      res.actual = r.v === null ? '(không có thuộc tính)' : r.v; res.expected = name + '=' + want;
      if (!r.ok) throw new Error(`Mong muốn thuộc tính ${name} = ${q(want)}, thực tế: ${r.v === null ? 'không có thuộc tính này' : q(r.v)}.`);
      break;
    }
    case 'kt_url': {
      const r = await poll(async () => ({ ok: decodeURIComponent(page.url()).includes(val.trim()) || page.url().includes(val.trim()), u: page.url() }), tmo, ctx);
      res.actual = r.u; res.expected = 'chứa ' + q(val.trim());
      if (!r.ok) throw new Error(`Mong muốn URL chứa ${q(val.trim())}, thực tế: ${r.u}`);
      break;
    }
    case 'kt_tieu_de': {
      const r = await poll(async () => { const t = await page.title(); return { ok: norm(t).toLowerCase().includes(norm(val).toLowerCase()), t }; }, tmo, ctx);
      res.actual = r.t; res.expected = 'chứa ' + q(val);
      if (!r.ok) throw new Error(`Mong muốn tiêu đề chứa ${q(val)}, thực tế: ${q(r.t)}.`);
      break;
    }
    case 'kt_trang_co_chu': {
      const r = await poll(async () => ({ ok: (await page.getByText(val.trim()).filter({ visible: true }).count()) > 0 }), tmo, ctx);
      res.expected = 'trang có chữ ' + q(val.trim());
      if (!r.ok) throw new Error(`Không thấy chữ ${q(val.trim())} trên trang sau ${Math.round(tmo / 1000)} giây.`);
      break;
    }
    case 'kt_trang_khong_chu': {
      const r = await poll(async () => ({ ok: (await page.getByText(val.trim()).filter({ visible: true }).count()) > 0 }), 2000, ctx);
      res.expected = 'trang không có chữ ' + q(val.trim());
      if (r.ok) throw new Error(`Trang vẫn hiện chữ ${q(val.trim())}, mong muốn là không có.`);
      break;
    }
    case 'cho_het_chu': {
      const r = await poll(async () => ({ ok: (await page.getByText(val.trim()).filter({ visible: true }).count()) === 0 }), tmo, ctx);
      if (!r.ok) throw new Error(`Chữ ${q(val.trim())} vẫn còn trên trang sau ${Math.round(tmo / 1000)} giây. Nếu web hiện bảng phải bấm Đóng thì thêm bước bấm nút đó.`);
      break;
    }
    case 'luu_bien': {
      const name = val.trim().replace(/^\{\{|\}\}$/g, '');
      if (!/^[\w.\-]+$/.test(name)) throw new Error('Tên biến chỉ gồm chữ không dấu, số, gạch dưới, vd maDon.');
      const l = await el();
      const tag = await l.evaluate(n => n.tagName).catch(() => '');
      const v = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) ? await l.inputValue({ timeout: tmo }) : await l.innerText({ timeout: tmo });
      ctx.vars[name] = norm(v); res.note = `{{${name}}} = ${q(ctx.mask(norm(v)))}`; break;
    }
    case 'dat_bien': {
      const i = val.indexOf('='); if (i < 1) throw new Error('Giá trị phải dạng ten=giá trị, vd tenMon=Cà phê.');
      const name = val.slice(0, i).trim(); if (!/^[\w.\-]+$/.test(name)) throw new Error('Tên biến chỉ gồm chữ không dấu, số, gạch dưới.');
      ctx.vars[name] = val.slice(i + 1).trim(); res.note = `{{${name}}} = ${q(ctx.mask(ctx.vars[name]))}`; break;
    }
    case 'dem_request': { const d = tachDem(val); st.dem = st.dem || {}; st.dem[d.ten] = Object.assign(d, { n: 0, last: 0, list: [] });
      res.note = `Bắt đầu đếm ${d.method ? d.method + ' ' : ''}request có URL chứa ${q(d.url)}`; break; }
    case 'kt_so_request': await ktSoRequest(st, val, ctx, res); break;
    case 'kt_so_lan_hien': await ktSoLanHien(page, step, val, ctx, res); break;
    case 'ngat_mang': await page.context().setOffline(true); st.offline = true; res.note = 'Trình duyệt đang mất mạng'; break;
    case 'bat_mang': await page.context().setOffline(false); st.offline = false; res.note = 'Trình duyệt có mạng lại'; break;
    case 'chup_anh': {
      const buf = step.key ? await (await el()).screenshot({ timeout: tmo, type: 'png' }) : await page.screenshot({ type: 'png', fullPage: false });
      res.anh = 'data:image/png;base64,' + buf.toString('base64'); res.note = val || 'Ảnh chụp màn hình'; break;
    }
    default: throw new Error('Hành động "' + step.hd + '" không hỗ trợ.');
  }
  return res;
}

/* ---------------- chạy 1 kịch bản ---------------- */
async function runCase(c, st, ctx, emitStep, prefix = '', stack = []) {
  const out = [];
  if (stack.includes(c.id)) throw new Error('Kịch bản con gọi vòng lặp: ' + stack.concat(c.id).join(' → '));
  for (let i = 0; i < c.buoc.length; i++) {
    const s = c.buoc[i], a = S.ACTION[s.hd] || { label: s.hd || '(chưa chọn)' }, no = prefix + (i + 1);
    const r = { no, hd: s.hd, label: a.label, key: s.key, gt: ctx.mask(interp(s.gt, ctx.vars)), gtRaw: s.gt, ghiChu: s.ghiChu, status: 'running', ms: 0 };
    if (s.tat) { r.status = 'skip'; r.err = 'Bước đang tắt'; out.push(r); emitStep(r); continue; }
    if (ctx.stopped()) { r.status = 'skip'; r.err = 'Đã dừng'; out.push(r); emitStep(r); continue; }
    if (s.hd === 'goi_kich_ban') {
      const sub = ctx.cases.get(interp(s.gt, ctx.vars).trim());
      if (sub && s.key && st.page && (await countVisible(st.page, s.key, ctx).catch(() => ({ n: 0 }))).n > 0) {   // đã đăng nhập / đã ở đúng màn: khỏi chạy lại kịch bản con
        r.status = 'pass'; r.note = `Bỏ qua "${sub.ten}" vì key "${s.key}" đang hiện sẵn`; out.push(r); emitStep(r); continue;
      }
      r.status = sub ? 'pass' : 'fail'; r.err = sub ? '' : 'Không có kịch bản "' + s.gt + '"'; r.note = sub ? '↳ ' + sub.ten : ''; r.sub = true;
      emitStep(r); out.push(r);
      if (!sub) { r.status = 'fail'; await snap(st, r); return { steps: out, failed: true }; }
      const t0 = Date.now();
      const inner = await runCase(sub, st, ctx, emitStep, no + '.', stack.concat(c.id)).catch(e => ({ steps: [Object.assign({}, r, { no: no + '.!', status: 'fail', err: cleanErr(e) })], failed: true }));
      out.push(...inner.steps); r.ms = Date.now() - t0;
      if (inner.failed) { r.status = 'fail'; r.err = 'Kịch bản con ' + sub.id + ' bị lỗi ở bước ' + ((inner.steps.filter(x => x.status === 'fail').pop() || {}).no || '?'); emitStep(r); return { steps: out, failed: true }; }
      emitStep(r); continue;
    }
    emitStep(r); st.no = no;
    const t0 = Date.now();
    try {
      const res = await doStep(st, s, ctx);
      Object.assign(r, res); r.status = 'pass';
      if (ctx.opts.screenshotEach && !r.anh && st.page && !st.page.isClosed()) r.anh = await shot(st.page);
    } catch (e) {
      r.status = 'fail'; r.err = cleanErr(e); r.ms = Date.now() - t0;
      await snap(st, r); out.push(r); emitStep(r); return { steps: out, failed: true };
    }
    r.ms = Date.now() - t0; out.push(r); emitStep(r);
  }
  return { steps: out, failed: false };
}
const shot = p => p.screenshot({ type: 'jpeg', quality: 70, timeout: 8000 }).then(b => 'data:image/jpeg;base64,' + b.toString('base64')).catch(() => '');
async function snap(st, r) {
  try { if (st.page && !st.page.isClosed()) { r.url = st.page.url(); r.anh = await shot(st.page); } } catch (e) {}
}

function newPageSetup(st, p) {
  p.on('dialog', d => (st.dialog === 'huy' ? d.dismiss() : d.accept()).catch(() => {}));
  p.on('console', m => { if (m.type() === 'error' && st.console.length < 30) st.console.push(m.text().slice(0, 400)); });
  // lời gọi API bị lỗi trong lúc chạy: HTTP từ 400, hoặc gửi dữ liệu mà server trả status = false
  p.on('response', async r => {
    const q = r.request(), gui = /^(POST|PUT|PATCH|DELETE)$/.test(q.method()), http = r.status(); if (!/^(xhr|fetch)$/.test(q.resourceType()) || (http < 400 && !gui)) return;
    const net = st.net, x = { buoc: st.no, method: q.method(), url: r.url(), http, body: '' };
    if (http >= 400 && net.length < 30) net.push(x);
    const t = await r.text().catch(() => ''); if (http >= 400) x.body = t.slice(0, 1000); else if (/^\s*\{/.test(t) && /"status"\s*:\s*false/.test(t) && net.length < 30) net.push(Object.assign(x, { body: t.slice(0, 1000) }));
  });
  p.on('request', q => ghiDem(st, q));   // bước "Bắt đầu đếm request"
  p.on('requestfailed', q => { const e = (q.failure() || {}).errorText || ''; if (/^(xhr|fetch)$/.test(q.resourceType()) && !/ERR_ABORTED/.test(e) && st.net.length < 30) st.net.push({ buoc: st.no, method: q.method(), url: q.url(), http: 0, body: e }); });
  p.on('pageerror', e => { if (st.console.length < 30) st.console.push('Lỗi JavaScript: ' + String(e.message).slice(0, 400)); });
}

/*
 * Chạy danh sách kịch bản.
 * opts: { browser, headless, slowMo, timeout (giây/bước), navTimeout (giây), screenshotEach, keepSession, retries, viewport: 'WxH' }
 * on(ev): { t: 'ui-case' | 'ui-step' | 'ui-log', ... }
 */
async function run({ ids, data, opts = {}, on = () => {}, control = {} }) {
  const cases = new Map(data.cases.map(c => [c.id, c])), keys = new Map(data.keys.map(k => [k.key, k]));
  const list = ids.map(id => cases.get(id)).filter(Boolean);
  if (!list.length) throw new Error('Chưa chọn kịch bản nào để chạy.');
  const bad = [];
  list.forEach(c => S.caseErrors(c, data.keys, data.cases).forEach(e => bad.push(c.id + ' – ' + e)));
  if (bad.length) throw new Error('Kịch bản chưa hợp lệ: ' + bad.slice(0, 8).join(' | ') + (bad.length > 8 ? ' ...' : ''));
  const secretVals = Object.entries(Object.assign({}, data.vars, data.secrets)).filter(([k, v]) => (S.isSecretName(k) || k in data.secrets) && String(v || '').length >= 3)
    .flatMap(([, v]) => [String(v), JSON.stringify(String(v)).slice(1, -1), encodeURIComponent(v)]).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => b.length - a.length);
  const mask = s => { let t = String(s === undefined || s === null ? '' : s); secretVals.forEach(v => { t = t.split(v).join('••••••'); }); return t; };
  // che mật khẩu ở mọi chữ đi ra ngoài (lỗi, giá trị thực tế, URL...), không chỉ cột Giá trị
  const maskStep = x => { ['gt', 'err', 'note', 'how', 'actual', 'expected', 'url', 'ghiChu'].forEach(k => { if (x[k]) x[k] = mask(x[k]); }); return x; };
  const o = Object.assign({ headless: true, timeout: 10, navTimeout: 30, retries: 0 }, opts);
  const [vw, vh] = String(o.viewport || '1366x768').split('x').map(Number);
  const runObj = { id: Date.now(), startedAt: Date.now(), cases: [], opts: Object.assign({}, o), status: 'running', browser: '' };
  const stopped = () => !!control.stop;
  on({ t: 'ui-log', msg: 'Đang mở trình duyệt...' });
  const { browser, name } = await launch(o);
  runObj.browser = name; control.close = () => browser.close().catch(() => {});
  on({ t: 'ui-log', msg: 'Đã mở ' + (BROWSER_NAMES[name] || name) + ' – ' + browser.version() });
  let shared = null;
  const ctxOpts = { viewport: o.headless === false ? null : { width: vw || 1366, height: vh || 768 }, locale: 'vi-VN', ignoreHTTPSErrors: true, acceptDownloads: true };
  try {
    for (const c of list) {
      const rc = { id: c.id, ten: c.ten, nhom: c.nhom, mongMuon: c.mongMuon, status: 'running', steps: [], ms: 0, lan: 0 };
      runObj.cases.push(rc); on({ t: 'ui-case', c: slimCase(rc) });
      if (stopped()) { rc.status = 'skip'; rc.err = 'Đã dừng trước khi chạy'; on({ t: 'ui-case', c: slimCase(rc) }); continue; }
      const t0 = Date.now();
      for (let attempt = 0; attempt <= Math.max(0, Math.min(3, Number(o.retries) || 0)); attempt++) {
        rc.lan = attempt + 1; rc.steps = []; rc.console = []; rc.net = [];
        const vars = Object.assign({}, data.vars, data.secrets);
        const ctx = { keys, cases, vars, opts: o, timeout: Math.max(1, Number(o.timeout) || 10) * 1000, navTimeout: Math.max(5, Number(o.navTimeout) || 30) * 1000, stopped, mask };
        const emitStep = s => on({ t: 'ui-step', id: c.id, s: maskStep(Object.assign({}, s, { anh: undefined, coAnh: !!s.anh })) });
        let r, env = shared;
        try {
          if (!env) {
            const bctx = await browser.newContext(ctxOpts), est = { page: null, dialog: 'dong_y', console: [], net: [], no: '' };
            bctx.on('page', p => newPageSetup(est, p));   // mọi tab (kể cả tab mới do web mở) đều tự xử lý hộp thoại + gom lỗi console
            env = { bctx, st: est }; if (o.keepSession) shared = env;
          }
          const st = env.st; st.console = rc.console; st.net = rc.net; st.dialog = 'dong_y'; st.dem = {};
          if (!st.page || st.page.isClosed()) st.page = env.bctx.pages().slice(-1)[0] || await env.bctx.newPage();
          r = await runCase(c, st, ctx, emitStep);
        }
        catch (e) { r = { steps: [{ no: '!', label: 'Lỗi', status: 'fail', err: cleanErr(e) }], failed: true }; }
        if (env && env.st.offline) {   // kịch bản quên bật mạng: bật lại để kịch bản sau không lỗi theo
          env.st.offline = false;
          await env.bctx.setOffline(false).catch(e => on({ t: 'ui-log', msg: 'Không bật lại được mạng trình duyệt: ' + cleanErr(e) }));
        }
        rc.steps = r.steps.map(maskStep); rc.console = rc.console.map(mask);
        if (!o.keepSession && env) await env.bctx.close().catch(() => {});
        rc.net = rc.net.map(n => Object.assign(n, { url: maskForm(mask(n.url)), body: maskForm(mask(n.body)) }));
        const failStep = r.steps.filter(s => s.status === 'fail').pop();   // bước lỗi trong cùng (kịch bản con đứng sau bước gọi nó)
        if (!browser.isConnected()) control.stop = true;   // người dùng đóng trình duyệt: dừng cả lượt, vẫn giữ kết quả các case trước
        rc.status = stopped() && (!failStep || /đã bị đóng giữa chừng/.test(failStep.err)) ? 'skip' : r.failed ? 'fail' : 'pass';
        rc.err = rc.status === 'skip' ? 'Đã dừng giữa chừng' : failStep ? 'Bước ' + failStep.no + ' (' + failStep.label + (failStep.key ? ' · ' + failStep.key : '') + '): ' + failStep.err : '';
        rc.warn = r.steps.filter(s => s.note && /nên /i.test(s.note)).length;
        if (rc.status !== 'fail' || stopped()) break;
        if (attempt < (Number(o.retries) || 0)) on({ t: 'ui-log', msg: c.id + ' FAIL – chạy lại lần ' + (attempt + 2) });
      }
      rc.ms = Date.now() - t0; on({ t: 'ui-case', c: slimCase(rc) });
    }
  } finally {
    await browser.close().catch(() => {});
  }
  runObj.endedAt = Date.now(); runObj.status = stopped() ? 'stopped' : 'done';
  runObj.totals = totals(runObj.cases);
  return runObj;
}
function totals(cs) { const n = s => cs.filter(c => c.status === s).length; return { pass: n('pass'), fail: n('fail'), skip: n('skip'), total: cs.length }; }
const slimCase = c => ({ id: c.id, ten: c.ten, nhom: c.nhom, status: c.status, err: c.err || '', ms: c.ms, lan: c.lan, steps: c.steps.length, warn: c.warn || 0 });

module.exports = { run, launch, resolve, build, interp, locDesc, cleanErr, BROWSER_NAMES, playwright, slimCase, totals };
