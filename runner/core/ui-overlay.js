/* Chạy BÊN TRONG trang web đang bắt phần tử (tool tự chèn, không ảnh hưởng server của web).
   Rê chuột: viền xanh quanh phần tử. Bấm: gửi các cách tìm gợi ý về tool, KHÔNG kích hoạt nút trên web.
   Alt+K hoặc nút "Quét màn hình": tìm mọi nút / ô đang hiện, viền xanh = đã có key, viền cam = chưa có, lưu nhiều key một lần.
   Alt+X hoặc nút trên thanh nổi: tắt / bật chế độ bắt để thao tác web bình thường (đăng nhập, mở màn hình...). */
(function () {
  'use strict';
  if (window.__uitOverlay) return;
  window.__uitOverlay = true;
  if (window.top !== window) {   // trong iframe: chưa bắt được, nhưng phải báo cho người dùng biết thay vì im lặng
    window.addEventListener('pointerdown', () => { try { window.top.postMessage({ __uitFrame: 1 }, '*'); } catch (e) {} }, true); return;
  }
  const TOKEN = '__TOKEN__';   // picker.js thay bằng mã ngẫu nhiên: trang web không tự gọi lưu key được
  let on = false, box, bar, host, ui, count = 0;
  const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
  const labelOf = el => el.labels && el.labels.length ? clean([...el.labels[0].childNodes].filter(n => n !== el).map(n => n.textContent).join(' ')) : '';
  // chỉ lấy chữ của NHÃN, không lấy giá trị người dùng đang gõ trong ô
  function nameOf(el) {
    const by = el.getAttribute('aria-labelledby');
    if (el.getAttribute('aria-label')) return clean(el.getAttribute('aria-label'));
    if (by) { const t = clean(by.split(/\s+/).map(i => (document.getElementById(i) || {}).textContent || '').join(' ')); if (t) return t; }
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
      if (/^(button|submit|reset)$/.test(el.type)) return clean(el.value);
      return labelOf(el) || clean(el.title) || clean(el.placeholder);
    }
    return clean(el.innerText) || clean((el.querySelector('img[alt]') || {}).alt) || clean(el.title);
  }
  function roleOf(el) {
    const r = el.getAttribute('role'); if (r) return r.split(' ')[0];
    const t = el.tagName, y = (el.getAttribute('type') || 'text').toLowerCase();
    if (t === 'BUTTON') return 'button';
    if (t === 'A' && el.hasAttribute('href')) return 'link';
    if (t === 'INPUT') return { button: 'button', submit: 'button', reset: 'button', image: 'button', checkbox: 'checkbox', radio: 'radio', search: 'searchbox', number: 'spinbutton', range: 'slider', text: 'textbox', email: 'textbox', tel: 'textbox', url: 'textbox' }[y] || '';
    if (t === 'TEXTAREA') return 'textbox';
    if (t === 'SELECT') return el.multiple ? 'listbox' : 'combobox';
    if (/^H[1-6]$/.test(t)) return 'heading';
    return '';
  }
  // id / class do framework tự sinh thì đổi sau mỗi lần build → không dùng
  const generated = s => /\d{3,}|^(ember|react|mui|mat-|cdk-|ng-|radix|headlessui|:r)|[a-f0-9]{6,}|__/i.test(s);
  function cssPath(el) {
    const parts = [];
    for (let n = el; n && n.nodeType === 1 && n !== document.documentElement && parts.length < 6; n = n.parentElement) {
      if (n.id && !generated(n.id)) { parts.unshift('#' + CSS.escape(n.id)); break; }
      let p = n.tagName.toLowerCase(); const same = n.parentElement ? [...n.parentElement.children].filter(x => x.tagName === n.tagName) : [];
      if (same.length > 1) p += `:nth-of-type(${same.indexOf(n) + 1})`;
      parts.unshift(p);
    }
    return parts.join(' > ');
  }
  // ô chọn tự vẽ (ng-select, select2...): mũi tên, nút xoá, ô gõ bên trong đều là MỘT phần tử
  const CHON = 'ng-select,mat-select,.ng-select,.select2-container,.ant-select,.el-select,.v-select,.multiselect,.p-dropdown';
  const OPT = '[role=option],.ng-option,.select2-results__option';
  const ctl = el => (el.closest(OPT) ? el : el.closest(CHON) || el);
  function suggestCtl(el) {
    const L = [], ph = el.querySelector('.ng-placeholder,[class*=placeholder]'), lb = el.id && document.querySelector(`label[for=${JSON.stringify(el.id)}]`), fc = el.getAttribute('formcontrolname'), id = el.id && !generated(el.id) ? el.id : '';
    if (id) L.push({ by: 'css', value: '#' + CSS.escape(id) }); if (fc) L.push({ by: 'css', value: `[formcontrolname=${JSON.stringify(fc)}]` }); L.push({ by: 'css', value: cssPath(el) });
    return { tim: L, ten: clean(el.getAttribute('aria-label')) || clean(lb && lb.innerText) || clean(ph && ph.textContent) || id || fc || 'Ô chọn', role: 'combobox', tag: 'select', type: '', url: location.href, title: document.title };
  }
  // phần tử lặp lại theo dữ liệu: ô sản phẩm, nhóm hàng, lựa chọn trong danh sách, dòng của bảng... Cả nhóm chỉ cần 1 key
  const GIA = /\d{1,3}([.,]\d{3})+/, lops = el => [...el.classList].filter(c => !generated(c)), kieu = el => el.tagName + '.' + (lops(el)[0] || '');
  const TIEN_ICH = /^(d-|col|row$|p[xytblrse]?-|m[xytblrse]?-|w-|h-|text-|bg-|border|rounded|flex|align-|justify-|cursor|position|active|selected|ng-)/;   // class trang trí, không nói lên loại phần tử
  const lienKet = x => [x, ...x.querySelectorAll('a[href]')].some(a => a.matches('a[href]') && !/^(#|javascript:|$)/i.test(a.getAttribute('href')));
  const VUNG_MENU = 'nav,aside,header,thead,[role=navigation],[role=menu],[role=tablist],[class*=sidebar],[class*=navbar]';
  const tro = el => getComputedStyle(el).cursor === 'pointer';
  // các anh em cùng loại với n: cùng thẻ và có chung class
  function anhEm(n) {
    const c = lops(n), same = [...n.parentElement.children].filter(x => x.tagName === n.tagName && (c.length ? lops(x).some(y => c.includes(y)) : !lops(x).length)), chung = c.filter(y => same.every(x => x.classList.contains(y)));
    return { same, lop: chung.find(y => !TIEN_ICH.test(y)) || chung[0] || '' };
  }
  const len = (el, f) => { for (let n = el, i = 0; n && n.parentElement && n !== document.body && i < 7; n = n.parentElement, i++) { const r = f(n); if (r) return r; } return null; };
  function groupOf(el) {
    const o = el.closest(OPT); if (o) return { loai: 'chon', item: o, lop: lops(o)[0] || '', box: o.closest('[role=listbox],ng-dropdown-panel') || o.parentElement };
    const menu = !!el.closest(VUNG_MENU);
    const ro = menu ? null : len(el, n => {   // có giá / ảnh, hoặc là dòng của bảng
      const { same, lop } = anhEm(n), many = f => same.filter(f).length > same.length / 2; if (n.matches('tr,[role=row]')) return { loai: 'dong', item: n, lop, box: n.closest('table,[role=grid],[role=table]') || n.parentElement };
      if (same.length < 2 || !(many(x => GIA.test(x.textContent)) || (same.length > 2 && many(x => x.querySelector('img') && !lienKet(x))))) return null;
      return { loai: many(x => x.querySelector('input,select,textarea')) ? 'dong' : 'sp', item: n, lop, box: n.parentElement };
    });
    if (ro) return ro; if (el.closest(CHON) || el.matches('input,select,textarea')) return null;
    return len(el, n => {   // danh sách chỉ có chữ: nhóm hàng, khu vực, bàn, mệnh giá...
      if (!(tro(n) || n.matches('button,[role=button],[role=tab]')) || (tro(n.parentElement) && !n.matches('button'))) return null;
      const { same, lop } = anhEm(n), p = n.parentElement, ten = same.map(tenMuc);
      if (same.length < 2 || same.some(x => lienKet(x) || x.querySelector('input,select,textarea')) || ten.some(t => !t || t.length > 60 || /\(?\b(F\d{1,2}|Ctrl|Alt|Esc)\b/.test(t)) || new Set(ten).size < ten.length) return null;
      const chu = [n, p, p.parentElement].map(x => (x ? (x.getAttribute('class') || '') + ' ' + x.id : '')).join(' ').replace(/(btn|button|input|form|radio|check(box)?)[-_]?group/gi, '');
      const nhom = ten.some(t => /^(tất cả|all)(\s|$)/i.test(t)) || /categor|\bcate|group|nhom|danh-?muc|product-?type/i.test(chu), cuon = p.scrollWidth > p.clientWidth + 20 && getComputedStyle(p).overflowX !== 'visible';
      if (!(nhom || cuon || (!menu && same.length >= (n.matches('button,[role=button],[role=tab]') ? 6 : 3)))) return null;
      return { loai: nhom ? 'nhom' : 'muc', item: n, lop, box: p };
    });
  }
  const tenMuc = el => String(el.innerText || '').split('\n').map(clean).find(t => /[a-zà-ỹđ]/i.test(t) && !/^[\d.,\s]+(đ|₫|vnd)?$/i.test(t)) || clean(el.title) || clean((el.querySelector('img[alt]') || {}).alt);
  const boxes = [], sttBox = b => { let i = boxes.indexOf(b); if (i < 0) i = boxes.push(b) - 1; return i; };
  // null: phần tử riêng lẻ. theoTen: bản thân mục (bấm để chọn), khác với nút / ô nằm bên trong mục
  function lap(el) {
    const g = groupOf(el); if (!g) return null; const inner = el !== g.item && el.closest('input,select,textarea,button,a[href],[role=button]'), t = tenMuc(g.item);
    const theoTen = !!t && !(inner && g.item.contains(inner) && inner !== g.item && !clean(inner.innerText).includes(t)) && (el === g.item || clean(el.innerText).includes(t));
    let path = ''; for (let n = el; n !== g.item; n = n.parentElement) path = kieu(n) + '>' + path;
    const nut = !theoTen && el.matches('button,[role=button]') ? nameOf(el) : '', c = g.lop, css = g.loai === 'chon' ? (g.item.matches('[role=option]') ? '[role=option]' : '.' + c) : g.item.tagName.toLowerCase() + (c ? '.' + CSS.escape(c) : '');
    return { id: [g.loai, g.loai === 'sp' ? g.item.tagName + '.' + c : sttBox(g.box), theoTen ? '' : path + nut].join('|'), loai: g.loai, theoTen, ten: t, css: c || /^(chon|dong)$/.test(g.loai) ? css : '' };
  }
  function suggest(el) {
    if (el.matches(CHON)) return suggestCtl(el);
    const L = [], add = l => { if (l.value && !L.some(x => JSON.stringify(x) === JSON.stringify(l))) L.push(l); };
    if (el.getAttribute('formcontrolname')) add({ by: 'css', value: `${el.tagName.toLowerCase()}[formcontrolname=${JSON.stringify(el.getAttribute('formcontrolname'))}]` });
    const tid = el.getAttribute('data-testid'); if (tid) add({ by: 'testid', value: tid });
    ['data-test', 'data-qa', 'data-cy'].forEach(a => { if (el.getAttribute(a)) add({ by: 'css', value: `[${a}=${JSON.stringify(el.getAttribute(a))}]` }); });
    const role = roleOf(el), name = nameOf(el), text = clean(el.innerText);
    if (role && name && name.length <= 80) { add({ by: 'role', value: role, name, exact: true }); }
    const lb = labelOf(el); if (lb) add({ by: 'label', value: lb, exact: true });
    if (el.placeholder) add({ by: 'placeholder', value: clean(el.placeholder), exact: true });
    if (el.id && !generated(el.id)) add({ by: 'css', value: '#' + CSS.escape(el.id) });
    if (el.name && typeof el.name === 'string') add({ by: 'css', value: `${el.tagName.toLowerCase()}[name=${JSON.stringify(el.name)}]` });
    if (text && text.length <= 60 && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) add({ by: 'text', value: text, exact: true });
    if (el.title) add({ by: 'title', value: clean(el.title), exact: true });
    if (el.alt) add({ by: 'alt', value: clean(el.alt), exact: true });
    const cls = [...el.classList].filter(c => !generated(c)).slice(0, 2); if (cls.length) add({ by: 'css', value: el.tagName.toLowerCase() + cls.map(c => '.' + CSS.escape(c)).join('') });
    add({ by: 'css', value: cssPath(el) });
    const so = role !== 'button' && role !== 'link' && /^[\d.,\s%đ₫-]+$/i.test(text || '') && /\d/.test(text) ? tid || (el.id && !generated(el.id) ? el.id : '') : '';   // chữ là con số hay đổi (vd tổng tiền): lấy tên theo mã của phần tử
    const ten = so || name || clean(el.placeholder) || text.slice(0, 60) || clean(el.getAttribute('formcontrolname')) || (el.name && String(el.name)) || (el.id && !generated(el.id) ? el.id : '');
    return { tim: L, ten: ten || (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) ? 'Ô nhập' : 'Biểu tượng'), khongTen: !ten, role, tag: el.tagName.toLowerCase(), type: el.type || '', url: location.href, title: document.title };
  }
  // bấm trúng icon / chữ bên trong nút thì lấy cả nút
  const target = e => { const n = e.composedPath()[0], el = n && n.nodeType === 1 ? n : e.target; return ctl(el.closest('button,a[href],input,select,textarea,label,[role],[data-testid]') || el); };
  const mine = e => { const p = e.composedPath(); return p.includes(bar) || p.includes(host); };
  function paint() {
    if (!bar) return; bar.querySelector('button').textContent = on ? `Đang bắt: bấm vào nút / ô cần lấy (Alt+X để dừng)${count ? ' · đã lưu ' + count + ' key' : ''}` : 'Bật bắt phần tử (Alt+X)';
    bar.style.background = on ? '#4f46e5' : '#334155'; if (on) endScan(); if (!on) box.style.display = 'none';
  }
  function setOn(v) { on = v; paint(); if (!on && host) hide(); }
  function mount() {
    if (bar || !document.body) return;
    box = document.createElement('div'); box.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;border:2px solid #4f46e5;background:rgba(79,70,229,.12);border-radius:4px;display:none';
    bar = document.createElement('div'); bar.style.cssText = 'position:fixed;z-index:2147483647;left:50%;bottom:14px;transform:translateX(-50%);border-radius:99px;box-shadow:0 6px 20px rgba(0,0,0,.3);font:600 13px "Segoe UI",sans-serif';
    const b = document.createElement('button'); b.type = 'button'; b.style.cssText = 'all:unset;cursor:pointer;color:#fff;padding:10px 18px'; b.onclick = () => setOn(!on); bar.appendChild(b);
    const k = document.createElement('button'); k.type = 'button'; k.textContent = 'Quét màn hình (Alt+K)'; k.style.cssText = 'all:unset;cursor:pointer;color:#fff;padding:10px 18px;border-left:1px solid rgba(255,255,255,.35)'; k.onclick = () => scan(); bar.appendChild(k);
    document.documentElement.append(box, bar); paint();
  }
  // bảng nhỏ góc phải: hiện ngay phần tử vừa bấm và lưu key tại chỗ, không phải quay lại cửa sổ tool.
  // Nằm trong shadow DOM nên CSS của web không ảnh hưởng.
  const hide = () => { host.style.display = 'none'; };
  function panel(html) {
    if (!host) {
      host = document.createElement('div'); host.style.cssText = 'position:fixed;z-index:2147483647;right:14px;top:14px;width:340px;max-width:calc(100vw - 28px)';
      const root = host.attachShadow({ mode: 'open' }); root.innerHTML = `<style>*{box-sizing:border-box}.p{background:#fff;color:#0f172a;border:1px solid #cbd5e1;border-radius:12px;box-shadow:0 12px 36px rgba(0,0,0,.3);padding:14px;font:14px/1.45 "Segoe UI",sans-serif}
        h4{margin:0 0 8px;font-size:15px}label{display:block;font-size:12px;font-weight:600;color:#475569;margin-top:8px}input{width:100%;font:inherit;padding:7px 9px;border:1px solid #cbd5e1;border-radius:7px;color:#0f172a;background:#fff}
        .m{font-size:12px;color:#475569;margin-top:8px;overflow-wrap:anywhere}.w{color:#92400e}.e{color:#dc2626}.ok{color:#15803d;font-weight:600}.r{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}button{font:600 13px "Segoe UI",sans-serif;padding:8px 14px;border-radius:7px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;cursor:pointer}.l{max-height:42vh;overflow:auto;border:1px solid #e2e8f0;border-radius:8px;margin-top:6px}.i{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;padding:7px 8px;border-bottom:1px solid #e2e8f0}.i:hover{background:#fff7ed}.i input[type=checkbox]{width:16px;height:16px;margin-top:8px}.i .m{margin-top:2px}a{color:#4f46e5}button:disabled{opacity:.5}button.s{background:#4f46e5;border-color:#4f46e5;color:#fff}</style><div class="p" role="dialog" aria-label="Lưu key"></div>`;
      ui = root.querySelector('.p');
      ['keydown', 'keyup', 'keypress', 'focusin', 'focusout', 'input'].forEach(t => host.addEventListener(t, e => e.stopPropagation()));   // phím gõ trong bảng không kích hoạt phím tắt của web
      document.documentElement.append(host);
    }
    ui.innerHTML = html; host.style.display = 'block';
  }
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const note = (cls, text) => { panel(`<div class="${cls}">${esc(text)}</div><div class="r"><button type="button">Đóng</button></div>`); ui.querySelector('button').onclick = hide; };
  let turn = 0, cur = null;
  // key cũ có đang trỏ vào chính phần tử vừa bấm không (kể cả trỏ vào chữ / icon bên trong, hoặc phần khác của cùng ô chọn)
  const cung = (a, b) => ctl(a) === ctl(b) || (a.contains(b) && target1(a) === target1(b)) || (b.contains(a) && target1(a) === target1(b));
  const target1 = el => ctl(el.closest('button,a[href],label,[role=button],[role=link]') || el);
  window.__uitDatCur = el => { cur = el; };
  window.__uitCungMuc = el => { const a = lap(el), b = cur && lap(cur); return !!(a && b && a.theoTen && b.theoTen && a.id === b.id); };   // cùng danh sách với mục vừa bấm
  window.__uitCungCur = el => !!cur && cung(el, cur);
  async function pick(el) {
    const t = ++turn; let r;
    const g = lap(el), nhom = g && g.theoTen && g.loai !== 'dong' ? g : null;   // bấm một sản phẩm: gợi ý key chọn theo tên, dùng cho mọi sản phẩm
    cur = el; try { panel('<div class="m">Đang nhận phần tử...</div>'); r = await window.__uitPick(Object.assign(suggest(el), { nhom })); } catch (e) { r = { error: e.message }; }
    if (t !== turn) return;   // người dùng đã bấm phần tử khác
    if (!r || r.error) return note('e', 'Chưa lấy được phần tử: ' + ((r && r.error) || 'tool không trả lời, kiểm tra cửa sổ chay_test.bat còn mở không'));
    let force = !!r.daCo;   // đã báo trùng phần tử: bấm "Vẫn lưu" là đồng ý lưu thêm
    panel(`<h4>${force ? (r.chacChan ? 'Phần tử này đã có key' : 'Có thể trùng key đã có') : 'Lưu key cho phần tử này'}</h4>${r.ghiChu ? `<div class="m">${esc(r.ghiChu)}</div>` : ''}${force ? `<div class="m w" role="alert">${esc(r.daCo)}</div>` : ''}<label>Tên key<input data-f="key" value="${esc(r.key)}"></label><label>Màn hình<input data-f="nhom" value="${esc(r.nhom)}"></label><label>Mô tả<input data-f="moTa" value="${esc(r.moTa)}"></label>
      <div class="m">Cách tìm: ${esc(r.cach)}</div>${r.trung > 1 ? `<div class="m w">Có ${r.trung} phần tử giống nhau, key này lấy cái đầu tiên. Sửa "Thứ mấy" ở Kho Key nếu cần cái khác.</div>` : ''}<div class="m e" data-err></div><div class="r"><button type="button" data-x>Bỏ qua</button><button type="button" class="s" data-s>${force ? 'Vẫn lưu' : 'Lưu key'}</button></div>`);
    const f = n => ui.querySelector(`[data-f=${n}]`), save = async () => {
      const s = await window.__uitSave({ token: TOKEN, key: f('key').value, nhom: f('nhom').value, moTa: f('moTa').value, tim: r.tim, boQuaTrung: force }).catch(e => ({ error: e.message }));
      if (t !== turn) return; if (s.error) { ui.querySelector('[data-err]').textContent = s.error; if (s.trung) { force = true; ui.querySelector('[data-s]').textContent = 'Vẫn lưu'; } return; }
      count++; paint(); note('ok', `✓ Đã lưu key ${s.key}. Bấm tiếp phần tử khác để lưu thêm.`);
    };
    ui.querySelector('[data-s]').onclick = save; ui.querySelector('[data-x]').onclick = hide;
    ui.onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input')) save(); if (e.key === 'Escape') hide(); };
    if (force) ui.querySelector('[data-x]').focus(); else { f('key').focus(); f('key').select(); }
  }
  /* ---- quét cả màn hình ---- */
  const CO = 'button,a[href],input:not([type=hidden]),select,textarea,[contenteditable=""],[contenteditable=true],[onclick],[data-testid],' + ['button', 'link', 'tab', 'menuitem', 'option', 'checkbox', 'radio', 'switch', 'combobox', 'textbox', 'searchbox'].map(r => `[role=${r}]`).join(',');
  const shown = el => { const r = el.getBoundingClientRect(); return r.width > 3 && r.height > 3 && getComputedStyle(el).visibility !== 'hidden'; };
  let found = [], groups = [], daiDien = [], layer = null, scanOn = false, state = new Map();   // state: thứ tự phần tử -> { ok: đã có key, label, hot }
  function collect() {
    const pointer = el => getComputedStyle(el).cursor === 'pointer';   // nút tự vẽ bằng div / span: nhận ra nhờ con trỏ hình bàn tay
    const all = [...new Set([...document.body.querySelectorAll('*')].filter(el => !bar.contains(el) && (el.matches(CHON + ',' + OPT) || el.matches(CO) || (!el.closest('button,a[href],label') && pointer(el) && !(el.parentElement && pointer(el.parentElement))))).map(ctl))].filter(shown);
    const set = new Set(all), input = el => /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName), real = el => el.matches('button,a[href],[role=button],[role=link]');
    const inside = el => { for (let p = el.parentElement; p; p = p.parentElement) if (set.has(p)) return p; return null; };
    const wraps = new Set(all.map(inside).filter(p => p && !real(p) && !p.matches(OPT + ',' + CHON)));   // khung bọc ngoài các nút khác: bỏ khung, giữ nút bên trong
    return all.filter(el => !wraps.has(el) && (input(el) || !(inside(el) && real(inside(el))))).slice(0, 400);
  }
  // mỗi nhóm lặp lại lấy phần tử đầu làm đại diện
  function gom() {
    const seen = new Map(); groups = found.map(lap);
    daiDien = groups.map((g, i) => { if (!g) return i; if (!seen.has(g.id)) seen.set(g.id, i); return seen.get(g.id); });
  }
  // key đã lưu có thể trỏ vào chữ / icon bên trong nút, hoặc khung bọc sát ngoài nút
  window.__uitTenMuc = el => { const g = lap(ctl(el)); return g ? g.ten : ''; };
  window.__uitIndexOf = el => { el = ctl(el); let i = found.indexOf(el); if (i < 0) i = found.findIndex(x => x.contains(el)); if (i < 0) { const c = found.filter(x => el.contains(x)); if (c.length === 1) i = found.indexOf(c[0]); } return i < 0 ? i : daiDien[i]; };
  const redraw = () => scanOn && drawBoxes();
  function endScan() { scanOn = false; found = []; if (layer) layer.remove(); layer = null; }
  function drawBoxes() {
    if (!layer) { layer = document.createElement('div'); layer.style.cssText = 'position:fixed;inset:0;z-index:2147483645;pointer-events:none;overflow:hidden'; document.documentElement.append(layer); }
    layer.replaceChildren(...found.map((el, i) => {
      const r = el.getBoundingClientRect(), s = state.get(daiDien[i]), d = document.createElement('div'); if (!s || !r.width) return d;
      d.style.cssText = `position:absolute;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border:2px ${s.ok ? 'solid #16a34a' : 'dashed #ea580c'};border-radius:4px;box-sizing:border-box;${s.hot ? 'background:rgba(234,88,12,.28)' : ''}`;
      if (s.ok && daiDien[i] === i) { const t = document.createElement('span'); t.textContent = s.label.split('.').pop(); t.style.cssText = 'position:absolute;left:0;top:0;background:#16a34a;color:#fff;font:600 10px "Segoe UI",sans-serif;padding:0 4px;white-space:nowrap;max-width:100%;box-sizing:border-box;overflow:hidden;text-overflow:ellipsis'; d.append(t); }
      return d;
    }));
  }
  window.addEventListener('scroll', redraw, true); window.addEventListener('resize', redraw);
  const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
  async function scan() {
    if (scanOn) { endScan(); return hide(); }   // bấm lần nữa: tắt
    setOn(false); found = collect(); gom(); state = new Map(); const t = ++turn;
    panel('<div class="m">Đang quét màn hình...</div>');
    const h = [...document.querySelectorAll('h1')].find(shown), man = clean(h && h.innerText).slice(0, 40) || document.title; let r;
    try { r = await window.__uitScan({ man, els: found.map((el, i) => (daiDien[i] !== i ? null : Object.assign(suggest(el), { i, nhom: groups[i] && Object.assign(groups[i], { so: daiDien.filter(x => x === i).length, vd: [...new Set(groups.filter((g, n) => daiDien[n] === i).map(g => g.ten))].slice(0, 3) }) }))).filter(Boolean) }); } catch (e) { r = { error: e.message }; }
    if (t !== turn) return; if (!r || r.error) { endScan(); return note('e', 'Chưa quét được: ' + ((r && r.error) || 'tool không trả lời, kiểm tra cửa sổ chay_test.bat còn mở không')); }
    r.co.forEach(x => state.set(x.i, { ok: true, label: x.key })); r.moi.forEach(x => state.set(x.i, { ok: false })); scanOn = true; drawBoxes();
    const frame = [...document.querySelectorAll('iframe')].some(shown);
    const dem = () => { const c = [...state.values()].filter(x => x.ok).length; return `Màn này: ${c} đã có key, ${state.size - c} chưa có`; };
    const trung = r.trungNhau.map(x => `<div class="m"><b>${esc(x[0])}</b> và <b>${esc(x.slice(1).join(', '))}</b> cùng một phần tử</div>`).join('');
    panel(`<h4>${dem()}</h4><div class="m"><b class="ok">Viền xanh</b>: đã có key. <b class="w">Viền cam</b>: chưa có.${frame ? ' Phần nằm trong khung nhúng (iframe) chưa quét được.' : ''} <a href="#" data-side>Chuyển bảng sang bên kia</a></div>
      ${trung ? `<div class="m w" role="alert"><b>Kho Key đang có key trùng nhau</b>, nên giữ 1 key và xoá key thừa ở Kho Key:</div>${trung}` : ''}
      ${r.gop.map((x, n) => `<div class="m w"><b>${esc(x.keys.join(', '))}</b> chỉ chọn được mục cố định. Nên gộp thành 1 key chọn theo tên. <a href="#" data-gop="${n}">Gộp ngay</a></div>`).join('')}
      ${r.moi.length ? `<label>Màn hình<input data-f="nhom" value="${esc(r.nhom)}"></label><div class="m"><a href="#" data-tick="1">Chọn hết</a> · <a href="#" data-tick="">Bỏ chọn</a></div><div class="l">${r.moi.map((x, n) => `<div class="i" data-n="${n}"><input type="checkbox" ${x.chon ? 'checked' : ''} aria-label="Lưu ${esc(x.moTa)}"><div><input data-k value="${esc(x.key)}" aria-label="Tên key ${esc(x.moTa)}"><div class="m" data-info>${esc(x.moTa)} · ${esc(x.cach)}${x.canhBao ? ` · <b class="w">${esc(x.canhBao)}</b>` : ''}${x.trung > 1 ? ` · <b class="w">${x.trung} chỗ giống nhau, lấy cái đầu</b>` : ''}</div></div></div>`).join('')}</div>` : '<div class="m">Mọi nút và ô đang hiện đều đã có key.</div>'}
      <div class="m e" data-err></div><div class="r"><button type="button" data-x>Đóng</button>${r.moi.length ? '<button type="button" class="s" data-s></button>' : ''}</div>`);
    ui.querySelector('[data-side]').onclick = e => { e.preventDefault(); const l = host.style.left !== '14px'; host.style.left = l ? '14px' : 'auto'; host.style.right = l ? 'auto' : '14px'; };
    ui.querySelectorAll('[data-gop]').forEach(a => { a.onclick = async e => { e.preventDefault(); const x = r.gop[+a.dataset.gop], s = await window.__uitSave({ token: TOKEN, gop: x }).catch(er => ({ error: er.message })); if (t !== turn) return; a.parentElement.innerHTML = s.error ? `<b class="e">${esc(s.error)}</b>` : `<b class="ok">✓ Đã gộp thành key ${esc(s.key)}</b>`; }; });
    ui.querySelector('[data-x]').onclick = () => { endScan(); hide(); }; if (!r.moi.length) return;
    const rows = () => [...ui.querySelectorAll('.i')], tick = row => row.querySelector('[type=checkbox]'), item = row => r.moi[+row.dataset.n], nhom = ui.querySelector('[data-f=nhom]'), btn = ui.querySelector('[data-s]');
    const cnt = () => { const n = rows().filter(x => tick(x).checked).length; btn.textContent = `Lưu ${n} key`; btn.disabled = !n; }; cnt();
    ui.querySelector('.l').addEventListener('change', cnt);
    ui.querySelectorAll('[data-tick]').forEach(a => { a.onclick = e => { e.preventDefault(); rows().forEach(x => { tick(x).checked = !!a.dataset.tick; }); cnt(); }; });
    rows().forEach(row => { const s = state.get(item(row).i), hot = v => () => { s.hot = v; redraw(); }; row.onmouseenter = hot(true); row.onmouseleave = hot(false); });
    let pre = slug(r.nhom) || 'chung';   // đổi tên màn thì phần đầu của tên key đổi theo
    nhom.oninput = () => { const p = slug(nhom.value) || 'chung'; rows().forEach(x => { const k = x.querySelector('[data-k]'); if (k.value.startsWith(pre + '.')) k.value = p + k.value.slice(pre.length); }); pre = p; };
    btn.onclick = async () => {
      const pick = rows().filter(x => tick(x).checked); btn.disabled = true;
      const s = await window.__uitSave({ token: TOKEN, nhieu: pick.map(x => ({ key: x.querySelector('[data-k]').value, nhom: nhom.value, moTa: item(x).moTa, tim: item(x).tim, boQuaTrung: !!item(x).canhBao })) }).catch(e => ({ error: e.message }));
      if (t !== turn) return; if (s.error) { ui.querySelector('[data-err]').textContent = s.error; return cnt(); }
      count += pick.length - s.loi.length;
      if (!s.loi.length) { endScan(); return note('ok', `✓ Đã lưu ${pick.length} key. Chuyển sang màn khác rồi bấm Alt+K để quét tiếp.`); }
      const bad = new Map(s.loi.map(l => [l.n, l]));
      pick.forEach((x, n) => { if (bad.has(n)) { const l = bad.get(n); if (l.trung) item(x).canhBao = l.error; x.querySelector('[data-info]').innerHTML = `<b class="e">${esc(l.error)}${l.trung ? ' Bấm Lưu lần nữa nếu vẫn muốn lưu.' : ''}</b>`; return; } state.set(item(x).i, { ok: true, label: x.querySelector('[data-k]').value }); x.remove(); });
      ui.querySelector('[data-err]').textContent = `Đã lưu ${pick.length - bad.size} key, còn ${bad.size} key bị trùng hoặc lỗi, xem ở từng dòng.`; ui.querySelector('h4').textContent = dem(); redraw(); cnt();
    };
  }
  window.addEventListener('message', e => { if (on && e.data && e.data.__uitFrame) note('e', 'Phần tử này nằm trong khung nhúng (iframe), tool chưa hỗ trợ bắt.'); });
  window.__uitSetOn = setOn;
  document.addEventListener('mousemove', e => {
    if (!on || !box) return; if (mine(e)) { box.style.display = 'none'; return; }
    const r = target(e).getBoundingClientRect(); Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  }, true);
  ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu'].forEach(t => window.addEventListener(t, e => {
    if (!on || mine(e)) return; e.preventDefault(); e.stopImmediatePropagation();
    if (t === 'pointerdown') { pick(target(e)); box.style.borderColor = '#16a34a'; setTimeout(() => { box.style.borderColor = '#4f46e5'; }, 500); }
  }, true));
  window.addEventListener('keydown', e => { if (e.altKey && e.code === 'KeyK') { e.preventDefault(); e.stopImmediatePropagation(); scan(); } }, true);
  window.addEventListener('keydown', e => { if (e.altKey && e.code === 'KeyX') { e.preventDefault(); setOn(!on); } }, true);
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
