/*
 * Test UI Web – "Bắt phần tử": mở trình duyệt có hiện, người dùng bấm vào phần tử trên web,
 * tool trả về các cách tìm kèm số phần tử khớp (1 = duy nhất, tốt nhất). Cũng dùng để "Thử key".
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const E = require('./ui-runner');
const S = require('../data/ui-store');

const OVERLAY = fs.readFileSync(path.join(__dirname, 'ui-overlay.js'), 'utf8');
let ses = null;   // { browser, ctx, page, name }
let opening = false;

const alive = () => !!(ses && ses.browser.isConnected() && ses.ctx.pages().length);
const current = () => { const p = ses.ctx.pages(); return p.includes(ses.page) ? ses.page : (ses.page = p[p.length - 1]); };

// onPick(d): trả gợi ý key cho bảng trên trang web; onSave(k): lưu key, trả { key } hoặc ném lỗi
async function open({ url, browser, headless = false, onPick, onScan, onSave, onClose }) {
  if (opening) throw new Error('Đang mở trình duyệt, đợi một chút.');
  opening = true;
  try {
    if (!alive()) {
      const l = await E.launch({ browser, headless });
      const ctx = await l.browser.newContext({ viewport: headless ? { width: 1366, height: 768 } : null, locale: 'vi-VN', ignoreHTTPSErrors: true });
      const mineSes = { browser: l.browser, ctx, page: null, name: l.name };
      await ctx.exposeBinding('__uitPick', async (src, d) => {
        mineSes.page = src.page;
        try { return await onPick(await check(src.page, d), src.page); } catch (e) { return { error: E.cleanErr(e) }; }
      });
      await ctx.exposeBinding('__uitScan', async (src, d) => {
        mineSes.page = src.page;
        try { return await onScan(src.page, d); } catch (e) { return { error: E.cleanErr(e) }; }
      });
      const token = crypto.randomBytes(16).toString('hex');
      await ctx.exposeBinding('__uitSave', async (src, d) => {
        if (!d || d.token !== token) return { error: 'Yêu cầu không hợp lệ.' };
        try { return await onSave(d); } catch (e) { return { error: e.message, trung: e.trung }; }
      });
      await ctx.addInitScript({ content: OVERLAY.replace('__TOKEN__', token) });
      ctx.on('page', p => { mineSes.page = p; p.on('close', () => { if (!ctx.pages().length) l.browser.close().catch(() => {}); }); });
      l.browser.on('disconnected', () => { if (ses === mineSes) ses = null; onClose(); });
      ses = mineSes; ses.page = await ctx.newPage();
    }
    if (url) await current().goto(/^[a-z]+:/i.test(url) ? url : 'http://' + url, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(e => { throw new Error(E.cleanErr(e)); });
    await current().bringToFront();
    return { open: true, url: current().url(), browser: ses.name };
  } finally { opening = false; }
}

// đếm số phần tử khớp của từng cách tìm; cách khớp đúng 1 phần tử lên đầu, giữ thứ tự ưu tiên
async function check(page, d, du = 0) {   // du: đủ mấy cách duy nhất thì thôi, để quét cả màn cho nhanh (0 = thử hết)
  const tim = [];
  for (const l of (d.tim || []).slice(0, 12)) {
    if (du && tim.filter(t => t.n === 1).length >= du) break;
    let n = 0; try { n = await E.build(page, l, {}).filter({ visible: true }).count(); } catch (e) { continue; }
    if (n) tim.push(Object.assign({}, l, { n, moTa: E.locDesc(l) }));
  }
  tim.sort((a, b) => (a.n === 1 ? 0 : 1) - (b.n === 1 ? 0 : 1));
  return Object.assign({}, d, { tim });
}

const tatCa = keys => ({ keys: new Map(keys.map(k => [k.key, k])), stopped: () => false });
// key chọn theo tên khớp mục này không: thay biến bằng tên của mục rồi tìm thử
async function trungTheoTen(page, keys, vars, g, fn, arg = null) {
  for (const k of keys) {
    const b = S.bienCua(k); if (!b || !g.ten) continue;
    const l = await E.resolve(page, k.key, Object.assign(tatCa(keys), { vars: Object.assign({}, vars, { [b]: g.ten }) }), 0).catch(() => null);
    if (l && await l.loc.evaluate(fn, arg, { timeout: 1000 }).catch(() => false)) return k;
  }
  return null;
}
// các key cũ đang trỏ vào đúng phần tử người dùng vừa bấm. So trực tiếp trên trang nên cách tìm khác nhau vẫn nhận ra
async function trungKhiBam(page, keys, vars, nhom) {
  const same = [], muc = [], ctx = Object.assign(tatCa(keys), { vars }), thu = (l, fn) => l.loc.evaluate(fn, null, { timeout: 1000 }).catch(() => false);
  for (const k of keys) {
    const l = S.bienCua(k) ? null : await E.resolve(page, k.key, ctx, 0).catch(() => null); if (!l) continue;
    if (await thu(l, el => window.__uitCungCur(el))) same.push(k); else if (nhom && await thu(l, el => window.__uitCungMuc(el))) muc.push(k);
  }
  const chung = nhom && await trungTheoTen(page, keys, vars, nhom, el => window.__uitCungMuc(el)); if (chung) same.unshift(chung);
  return { same, muc };   // muc: key cũ trỏ vào mục khác trong cùng danh sách
}
// gợi ý key cho phần tử vừa bấm, kèm lời báo nếu đã có key
async function goiY(page, d, keys, vars) {
  const { same, muc } = await trungKhiBam(page, keys, vars, d.nhom), g = (d.nhom && await keyNhom(page, d.nhom, d, keys)) || S.suggestKey(d, keys);
  if (same.length) return Object.assign(g, { daCo: S.sameElementMsg(same), chacChan: true });
  if (muc.length) g.daCo = `Danh sách này đã có key "${muc[0].key}" (màn hình ${muc[0].nhom}), nhưng key đó chỉ chọn được đúng 1 mục. Cần chọn nhiều mục thì lưu key chọn theo tên này rồi xoá key cũ.`;
  return g;
}
// key gợi ý cho cả nhóm lặp lại: chỉ giữ các cách tìm ra đúng 1 mục khi thử với tên của mục đang xem
async function keyNhom(page, g, d, keys) {
  const [ten, bien, moTa] = S.THEO_TEN[g.loai], tim = [];
  for (const l of S.timTheoTen(g.loai, g.css)) { const n = await E.build(page, l, { [bien]: g.ten }).filter({ visible: true }).count().catch(() => 0); if (n) tim.push(Object.assign(l, { n })); }
  if (!tim.length) return null; tim.sort((a, b) => (a.n === 1 ? 0 : 1) - (b.n === 1 ? 0 : 1)); const co = tim.filter(t => t.n === 1);
  const s = S.suggestKey(Object.assign({}, d, { ten, role: '', tim: co.length ? co : tim }), keys);
  return Object.assign(s, { moTa, daCo: '', chacChan: false, tim: (co.length ? co : tim).slice(0, 2).map(({ n, ...l }) => l), cach: 'điền tên cần chọn ở ô Giá trị của bước Bấm', ghiChu: `Key này dùng chung cho mọi mục trong danh sách. Ở bước Bấm, điền tên cần chọn vào ô Giá trị, vd "${g.ten}".` });
}

// quét cả màn: phần tử nào đã có key, phần tử nào chưa (kèm tên và cách tìm gợi ý)
async function scan(page, { els = [], man = '' }, keys, vars) {
  const ctx = Object.assign(tatCa(keys), { vars }), has = new Map(), cung = new Map(), gop = [];
  for (const k of keys) {
    const l = await E.resolve(page, k.key, ctx, 0).catch(() => null); if (!l) continue;
    const i = await l.loc.evaluate(el => window.__uitIndexOf(el), null, { timeout: 1000 }).catch(() => -1);
    if (i < 0) continue; if (!has.has(i)) has.set(i, k.key);
    cung.set(i, (cung.get(i) || []).concat(k.key));
  }
  for (const d of els) {   // nhóm đã có key chọn theo tên
    if (!d.nhom || !d.nhom.theoTen) continue; const k = await trungTheoTen(page, keys, vars, d.nhom, (el, i) => window.__uitIndexOf(el) === i, d.i);
    if (!k) {   // chỉ có key trỏ vào mục cố định: đề nghị gộp
      const ks = cung.get(d.i) || []; if (!ks.length || !S.THEO_TEN[d.nhom.loai]) continue; const ten = {};
      for (const x of ks) ten[x] = await (await E.resolve(page, x, ctx, 0)).loc.evaluate(el => window.__uitTenMuc(el)).catch(() => '');
      if (ks.every(x => ten[x])) { gop.push({ keys: ks, ten, loai: d.nhom.loai, css: d.nhom.css }); cung.delete(d.i); } continue;
    }
    has.set(d.i, k.key); cung.set(d.i, [k.key].concat((cung.get(d.i) || []).filter(x => x !== k.key)));
  }
  const trungNhau = [...cung].filter(([i, ks]) => ks.length > 1).map(([i, ks]) => ks);
  const co = [...has].map(([i, key]) => ({ i, key })), moi = [], all = keys.slice();
  for (const d of els.filter(x => !has.has(x.i))) {
    const n = d.nhom, c = await check(page, Object.assign({}, d, { title: man }), 2); if (!c.tim.length) continue;
    let g = n && n.theoTen ? await keyNhom(page, n, c, all) : null;
    if (g) g.moTa += n.so > 1 ? ` (${n.so} mục: ${n.vd.join(', ')}${n.so > n.vd.length ? '...' : ''})` : ` (${n.ten})`;
    else {
      if (n) { const chung = c.tim.filter(t => t.n >= n.so && t.by !== 'text'), l = chung[0]; if (n.so > 1 && l) c.tim = [Object.assign({}, l, { n: 1, nth: 1, moTa: l.moTa + ', dòng đầu tiên' })]; }   // nút / ô có ở mỗi dòng: 1 key, lấy dòng đầu
      g = S.suggestKey(c, all); if (n && n.so > 1) g.moTa += ` (có ở ${n.so} dòng, lấy dòng đầu)`;
    }
    const same = S.sameElement(g, all)[0]; if (same) { if (keys.includes(same)) co.push({ i: d.i, key: same.key }); continue; }
    const ten = S.sameName({ moTa: n ? '' : g.moTa }, keys)[0];   // tên giống key đã có nhưng key đó không trỏ vào đây: để người dùng tự quyết
    all.push(g); moi.push(Object.assign(g, { i: d.i, chon: g.trung === 1 && !d.khongTen && !ten, canhBao: ten ? `Tên giống key "${ten.key}" (màn hình ${ten.nhom}), có thể trùng` : d.khongTen ? 'Không có tên, chỉ lưu nếu thật sự cần' : '' }));
  }
  moi.sort((a, b) => !!a.canhBao - !!b.canhBao);
  return { co, moi, trungNhau, gop, nhom: moi.length ? moi[0].nhom : '' };
}

// thử key trên trang đang mở: đếm từng cách tìm và tô viền phần tử tìm thấy
async function test(k, keys, vars) {
  if (!alive()) throw new Error('Chưa mở trình duyệt. Bấm "Mở web để bắt phần tử" trước, vào đúng màn hình rồi thử lại.');
  const page = current(), all = new Map(keys.map(x => [x.key, x])); all.set(k.key, k);
  const ctx = { keys: all, vars, stopped: () => false };
  let scope = page;
  if (k.trong) scope = (await E.resolve(page, k.trong, ctx, 1000)).loc;
  const cach = [];
  for (const l of k.tim) {
    try { cach.push({ moTa: E.locDesc(l), n: await E.build(scope, l, vars).filter({ visible: true }).count() }); }
    catch (e) { cach.push({ moTa: E.locDesc(l), n: 0, err: E.cleanErr(e) }); }
  }
  let found = false, warn = '';
  try {
    const r = await E.resolve(page, k.key, ctx, 1000); found = true; warn = r.warn;
    await r.loc.evaluate(n => { n.scrollIntoView({ block: 'center' }); const o = n.style.outline, f = n.style.outlineOffset; n.style.outline = '3px solid #16a34a'; n.style.outlineOffset = '2px'; setTimeout(() => { n.style.outline = o; n.style.outlineOffset = f; }, 2500); });
  } catch (e) { warn = E.cleanErr(e); }
  return { found, warn, cach, url: page.url() };
}

// thử mọi key trên màn đang mở. tt: dat (cách 1 ra đúng 1 phần tử) | nhieu | duPhong (cách 1 hỏng) | khong; cung: key khác trỏ cùng phần tử
async function kiemTra(keys, vars) {
  if (!alive()) throw new Error('Chưa mở web. Bấm "Mở web để bắt phần tử" ở trang Kho Key, vào đúng màn hình rồi kiểm tra lại.');
  const page = current(), ctx = Object.assign(tatCa(keys), { vars }), kq = {}, thay = [];
  for (const k of keys) {
    const r = await E.resolve(page, k.key, ctx, 0).catch(e => { if (!alive()) throw new Error('Trình duyệt đã đóng khi đang kiểm tra.'); return { loi: E.cleanErr(e) }; });
    kq[k.key] = { tt: r.loi ? 'khong' : r.idx ? 'duPhong' : r.warn ? 'nhieu' : 'dat', note: r.loi || r.warn, cung: [] };
    const h = r.loc && kq[k.key].tt !== 'nhieu' && await r.loc.elementHandle({ timeout: 1000 }).catch(() => null); if (h) thay.push([k.key, h]);
  }
  const cap = await page.evaluate(els => {
    if (!window.__uitDatCur) return []; const ra = els.map(a => { window.__uitDatCur(a); return els.map(b => window.__uitCungCur(b)); }); window.__uitDatCur(null); return ra;
  }, thay.map(x => x[1]));
  cap.forEach((hang, i) => hang.forEach((cung, j) => { if (cung && i !== j) kq[thay[i][0]].cung.push(thay[j][0]); }));
  return { kq, url: page.url() };
}

const close = async () => { if (ses) await ses.browser.close().catch(() => {}); ses = null; };
const status = () => ({ open: alive(), browser: alive() ? ses.name : '', url: alive() ? current().url() : '' });
// key đang nhập trong tool trùng key nào, thử trên trang đang mở (không mở trình duyệt thì bỏ qua)
async function trungKhiLuu(k, keys, vars) {
  if (!alive() || S.bienCua(k)) return []; const page = current(), l = await E.resolve(page, k.key, Object.assign(tatCa(keys.concat(k)), { vars }), 0).catch(() => null); if (!l) return [];
  if (!await l.loc.evaluate(el => window.__uitDatCur && (window.__uitDatCur(el), true), null, { timeout: 1000 }).catch(() => false)) return [];
  return (await trungKhiBam(page, keys, vars)).same;
}
module.exports = { open, scan, goiY, trungKhiLuu, test, kiemTra, close, status, _page: () => (alive() ? current() : null) };
