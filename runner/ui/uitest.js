/* =====================================================================
   Test UI Web: Kho Key · Kịch bản UI · Biến UI · Chạy UI (route #/ui-...).
   Gọi API /api/ui/* (runner/server/ui-routes.js); dựng bằng component trong components.js.
   Sự kiện chạy trực tiếp nhận qua window 'tool-event' do app.js chuyển tiếp.
   ===================================================================== */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const { esc, attrs, cx, icon, btn, badge, alert, empty, noMatch, filterBar, loading, errorBox, notLoaded, stat, table, code, toast, confirmModal, drawer, withLoading, fmtMs } = window.C;
  const call = async (url, opt) => {
    try { return await (await fetch(url, opt || { signal: AbortSignal.timeout(30000) })).json(); }   // chỉ đọc dữ liệu thì chờ tối đa 30 giây
    catch (e) { return { error: e.name === 'TimeoutError' ? 'Tool không trả lời sau 30 giây.' : 'Không gọi được tool (cửa sổ chay_test.bat đã đóng?).' }; }
  };
  // gọi API, báo lỗi bằng toast; trả null khi lỗi. Riêng lỗi trùng phần tử (trung) trả về để nơi gọi hỏi người dùng
  async function post(name, body, el) {
    const r = await withLoading(el, () => call('/api/ui/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }));
    if (r.error && !r.trung) { toast(r.error, 'error', 9000); return null; } return r;
  }
  const opt = (v, label, cur) => `<option ${attrs({ value: v, selected: v === cur })}>${esc(label)}</option>`;
  const act = (name, i, ic, tip, x = {}) => btn(Object.assign({ icon: ic, tip, size: 'sm', variant: 'ghost', attrs: { 'data-act': name, 'data-i': i } }, x));

  let lost = false;   // mất kết nối tới tool (app.js báo qua tool-event)
  let U = null, job = null, A = {};   // U: dữ liệu từ server, job: lượt chạy hiện tại, A: hành động theo id
  const running = () => !!(job && job.status === 'running');
  // vùng dữ liệu của 4 trang; CHINH: vùng hiện khung lỗi kèm nút Thử lại
  const VUNG = {
    ukPick: 'Đang tải trạng thái trình duyệt...', ukList: 'Đang tải Kho Key...', ucList: 'Đang tải danh sách kịch bản...', ucEdit: 'Đang tải kịch bản...',
    uvBox: 'Đang tải biến...', urList: 'Đang tải danh sách kịch bản...', urRows: 'Đang tải kết quả...', urHist: 'Đang tải kết quả phiên này...',
  };
  const CHINH = ['ukList', 'ucList', 'uvBox', 'urList'], NUT = ['ukAdd', 'ukXacNhan', 'ucAdd', 'ucSinh', 'ucImport'];
  const khoaNut = on => NUT.map($).concat(...document.querySelectorAll('[data-ursel]')).forEach(b => { b.disabled = on; });
  function veVung(msg) {   // msg trống: đang tải; có msg: tải lỗi
    const fix = /^File key-chung/.test(msg) ? 'Sửa file đó hoặc lấy lại bản đúng từ git, rồi bấm Thử lại.'
      : /^File /.test(msg) ? 'Sửa file đó trong thư mục ui-test rồi bấm Thử lại.' : 'Kiểm tra cửa sổ chay_test.bat còn mở rồi bấm Thử lại.';
    const loi = errorBox({ title: 'Không tải được dữ liệu Test UI.', msg, fix, retry: 'ui' });
    Object.entries(VUNG).forEach(([id, chu]) => { $(id).innerHTML = !msg ? loading(chu) : CHINH.includes(id) ? loi : notLoaded(); }); khoaNut(true);
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-retry=ui]'); if (b) withLoading(b, load); });
  async function load() {
    const cho = U ? 0 : setTimeout(() => veVung(''), 150), r = await call('/api/ui/state'); clearTimeout(cho);
    if (r.error) { if (U) toast('Test UI: ' + r.error + ' Màn hình đang giữ dữ liệu cũ.', 'error', 12000); else veVung(r.error); return; }
    if (!U) khoaNut(false);
    U = r; job = r.job || null; A = Object.fromEntries(U.actions.map(a => [a.id, a])); render();
  }
  function render() { renderNav(); renderPick(); renderKeys(); renderCaseList(); if (!E) renderEditor(); if (!varsDirty) renderVars(); renderRun(); }
  function renderNav() {
    const n = x => x ? `<span class="count">${x}</span>` : '';
    $('m-ui-keys').innerHTML = n(U.keys.length); $('m-ui-cases').innerHTML = n(U.cases.length);
    const f = job ? job.cases.filter(c => c.status === 'fail').length : 0;
    $('m-ui-run').innerHTML = running() ? '<span class="spinner" title="Đang chạy"></span>' : f ? `<span class="count count--fail" title="Kịch bản FAIL">${f}</span>` : '';
  }
  async function loadSample(el) { if (await post('mau', {}, el)) { toast('Đã nạp bộ mẫu: 13 key, 5 kịch bản chạy trên trang demo có sẵn.', 'success'); await load(); location.hash = '#/ui-run'; } }
  document.addEventListener('click', e => { const b = e.target.closest('[data-mau]'); if (b) loadSample(b); });
  const sampleBtn = () => btn({ label: 'Nạp bộ mẫu để thử', icon: 'flask', variant: 'secondary', size: 'sm', attrs: { 'data-mau': 1 } });

  /* ---------------- Kho Key ---------------- */
  function locText(l) { const b = U.by.find(x => x.id === l.by) || {}; return l.by === 'role' ? `${l.value} "${l.name || ''}"` : `${(b.label || l.by).replace(/ \(.*/, '')}: ${l.value}`; }
  function renderPick() {
    const o = U.picker.open, last = $('ukUrl') ? $('ukUrl').value : '';
    const url = last || localStorage.getItem('uit-url') || (U.vars.baseUrl ? '{{baseUrl}}' : '{{demoUrl}}');
    $('ukPick').innerHTML = `<div class="card__head"><h2 class="card__title u-grow">Bắt phần tử trên web</h2>${badge(o ? 'pass' : 'idle', o ? 'Đang mở' : 'Chưa mở')}</div>
      <div class="uit-pick__row"><label class="u-sr" for="ukUrl">Địa chỉ web</label><input class="input" id="ukUrl" value="${esc(url)}" placeholder="https://... hoặc {{baseUrl}}">
      ${btn({ id: 'ukOpen', label: o ? 'Đi tới trang này' : 'Mở web để bắt phần tử', icon: 'target', variant: 'primary' })}${o ? btn({ id: 'ukClose', label: 'Đóng trình duyệt' }) : ''}</div>
      ${o ? alert('info', `<b>Chỉ bấm trong cửa sổ ${esc({ msedge: 'Microsoft Edge', chrome: 'Google Chrome' }[U.picker.browser] || 'trình duyệt')} do tool mở</b> (cạnh dưới trang có nút "Bật bắt phần tử"). Trình duyệt bạn đang dùng hằng ngày không bắt được key.<div>${esc(lastPick || 'Chưa nhận phần tử nào.')}</div>`, 'target') : ''}
      <ol class="uit-guide u-sm u-muted u-wrap"><li>Trong cửa sổ tool mở, đăng nhập và vào đúng màn hình cần test.</li><li><b>Lấy cả màn (Alt+K):</b> tool viền xanh chỗ đã có key, viền cam chỗ chưa có, rồi lưu các key được tick một lần.</li><li><b>Lấy từng phần tử (Alt+X):</b> bấm vào nút, ô hoặc chữ cần lấy rồi bấm <b>Lưu key</b> ở góc phải trang. Dùng cho chữ như Tổng tiền, thông báo.</li></ol>`;
    $('ukOpen').onclick = async e => { const u = $('ukUrl').value.trim(); if (!u) return toast('Điền địa chỉ web trước.', 'error'); localStorage.setItem('uit-url', u); await post('picker/open', { url: u }, e.currentTarget); load(); };   // tải lại cả khi lỗi: trình duyệt có thể đã mở nhưng trang không vào được
    if (o) $('ukClose').onclick = async e => { await post('picker/close', {}, e.currentTarget); U.picker.open = false; renderPick(); };
  }
  const VIEC = { gop: 'Gộp thành 1 key', trung: 'Bỏ key trùng', xoa: 'Xoá' };
  // key riêng trùng tên với key chung vừa pull về nhưng cách tìm khác: tool đang dùng bản chung, hỏi người dùng giữ bản nào
  const haiBanHtml = () => U.haiBan.map(p => { const s = U.keys.find(k => k.key === p.key), nut = (ban, label) => btn({ label, size: 'sm', attrs: { 'data-ban': ban, 'data-key': p.key } });
    return `<div class="uit-soat">${alert('warn', `<b>Key <code>${esc(p.key)}</code> có 2 bản khác nhau.</b> Tool đang dùng bản ở kho chung.
      <div class="u-sm">Kho chung: ${esc(locText(s.tim[0]))}</div><div class="u-sm">Máy này: ${esc(locText(p.tim[0]))}</div>
      <div class="alert__acts">${nut('chung', 'Dùng bản kho chung')}${nut('rieng', 'Dùng bản của máy này')}</div>`, 'alert')}</div>`; }).join('');
  function renderSoat() {
    const r = U.raSoat, el = $('ukSoat'); el.innerHTML = haiBanHtml(); if (!r.length) return;
    el.innerHTML += `<div class="uit-soat">${alert('warn', `<b>Có ${r.length} chỗ nên dọn trong Kho Key.</b> Kịch bản đang dùng key cũ được chuyển theo, không bị hỏng.
      ${r.map(x => `<label class="check u-sm"><input type="checkbox" value="${esc(x.id)}" ${x.viec === 'xoa' ? '' : 'checked'}> <span class="u-wrap"><b>${VIEC[x.viec]}:</b> <code>${x.keys.map(esc).join('</code>, <code>')}</code><br><span class="u-xs">${esc(x.lyDo)}</span></span></label>`).join('')}
      <div>${btn({ label: 'Dọn các mục đã tick', icon: 'check', size: 'sm', variant: 'primary', attrs: { 'data-soat': 1 } })}</div>`, 'alert')}</div>`;
  }
  $('ukSoat').addEventListener('click', async e => {
    const c = e.target.closest('[data-ban]');
    if (c) { if (await post('key/chon-ban', { key: c.dataset.key, ban: c.dataset.ban }, c)) { await load(); toast('Đã chọn bản dùng cho key ' + c.dataset.key + '.', 'success'); } return; }
    const b = e.target.closest('[data-soat]'); if (!b) return; const ids = [...document.querySelectorAll('#ukSoat input:checked')].map(x => x.value);
    const r = await post('key/ra-soat', { ids }, b); if (!r) return; if (E && !E.dirty) E = null; await load(); toast(`Đã dọn ${r.n} chỗ trong Kho Key.`, 'success');
  });
  function renderKeys() {
    if (!U) return;
    renderSoat();
    const g = $('ukGroup').value, groups = [...new Set(U.keys.map(k => k.nhom))].sort((a, b) => a.localeCompare(b, 'vi'));
    $('ukGroup').innerHTML = opt('', 'Mọi màn hình', g) + groups.map(x => opt(x, x, g)).join('');
    locKey.sync();
    const q = $('ukSearch').value.trim().toLowerCase(), un = $('ukUnused').checked, kho = $('ukKho').value;
    const list = U.keys.filter(k => (!g || k.nhom === g) && (!kho || (k.kho === 'rieng') === (kho === 'rieng'))
      && (!un || !U.usage[k.key]) && (!q || (k.key + ' ' + k.moTa + ' ' + k.nhom + ' ' + k.tim.map(l => l.value + ' ' + (l.name || '')).join(' ')).toLowerCase().includes(q)));
    if (!U.keys.length) { $('ukList').innerHTML = empty('Kho đang trống. Mở web ở trên để bắt phần tử, bấm Thêm key, hoặc nạp bộ mẫu.', 'target', sampleBtn()); return; }
    let html = '';
    groups.forEach(gr => { const ks = list.filter(k => k.nhom === gr); if (!ks.length) return;
      html += `<div class="uit-group">${esc(gr)} · ${ks.length}</div>` + ks.map(k => { const u = U.usage[k.key] || [], ids = [...new Set(u.map(x => x.id || 'key ' + x.key))];
        return `<div class="table__row" role="row"><div><div class="uit-key">${esc(k.key)}</div><div class="u-xs u-muted u-wrap">${esc(k.moTa)}</div></div>
          <div class="u-sm u-wrap">${esc(locText(k.tim[0]))}${k.tim.length > 1 ? ` <span class="u-muted u-xs">+${k.tim.length - 1} dự phòng</span>` : ''}${k.trong ? `<div class="u-xs u-muted">trong ${esc(k.trong)}</div>` : ''}</div>
          <div>${nhanKey(k)}</div>
          <div class="u-xs u-muted" title="${esc(ids.join(', '))}">${ids.length ? 'Dùng ở ' + ids.length + ' nơi' : 'Chưa dùng'}</div>
          <div class="row row--end">${['test|target|Thử key trên trang đang mở', 'edit|edit|Sửa',
            k.kho === 'sua' ? 'del|x|Bỏ bản đang sửa, về lại bản kho chung' : 'del|trash|Xoá'].map(x => { const [a, ic, t] = x.split('|'); return btn({ icon: ic, tip: t, size: 'sm', variant: 'ghost', attrs: { 'data-act': a, 'data-key': k.key } }); }).join('')}</div></div>`; }).join(''); });
    $('ukList').innerHTML = table({ cls: 'uit-keys table--flush', head: ['Key', 'Cách tìm', 'Trạng thái', 'Đang dùng', ''], rows: html, none: noMatch('Không có key khớp bộ lọc.', 'ukSearch') });
  }
  const locKey = filterBar('ukSearch', { active: () => !!$('ukGroup').value || !!$('ukKho').value || $('ukUnused').checked,
    reset: () => { $('ukGroup').value = $('ukKho').value = ''; $('ukUnused').checked = false; }, render: renderKeys });
  ['ukSearch', 'ukGroup', 'ukKho', 'ukUnused'].forEach(id => $(id).addEventListener('input', renderKeys));
  $('ukAdd').onclick = () => keyForm({});
  $('ukList').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const k = U.keys.find(x => x.key === b.dataset.key);
    if (b.dataset.act === 'edit') return keyForm(k, k.key);
    if (b.dataset.act === 'test') { const r = await post('key/test', { key: k }, b); if (r) toast(r.found ? `Tìm thấy "${k.key}" (đang viền xanh trên web). ${r.warn}` : r.warn, r.found ? 'success' : 'error', 9000); return; }
    const hoi = {
      rieng: { title: 'Xoá key ' + k.key + '?', body: 'Key sẽ bị xoá khỏi kho.', okLabel: 'Xoá key' },
      chung: { title: 'Xoá key chung ' + k.key + '?', body: 'Sau khi bạn commit và push, người khác pull về cũng mất key này.', okLabel: 'Xoá key chung' },
      sua: { title: 'Bỏ bản đang sửa của ' + k.key + '?', body: 'Phần bạn sửa trên máy này sẽ mất, tool dùng lại bản ở kho chung.', okLabel: 'Bỏ bản đang sửa' },
    }[k.kho];
    if (await confirmModal(Object.assign({ danger: true }, hoi)) && await post('key/delete', { key: k.key })) { toast(k.kho === 'sua' ? 'Đã về lại bản kho chung.' : 'Đã xoá key.', 'success'); load(); }
  });
  function nhanKey(k) {
    if (k.kho === 'chung') return badge('info', 'Chung', 'Đã có trong key-chung/keys.json');
    if (k.kho === 'sua') return badge('warn', 'Chung, đang sửa', 'Chỉ máy này dùng bản đang sửa. Xác nhận rồi đưa lại vào kho chung để người khác nhận được');
    if (/^Trùng/.test(k.chan)) return badge('warn', 'Riêng, bị trùng', k.chan);
    return k.xacNhan ? badge('pass', 'Riêng, đã xác nhận', 'Xác nhận lúc ' + new Date(k.xacNhan).toLocaleString('vi-VN')) : badge('idle', 'Riêng, chưa xác nhận');
  }

  /* ---------------- Xác nhận key và đưa vào kho chung ---------------- */
  const KQ = { dat: ['pass', 'Đạt'], trung: ['warn', 'Trùng'], nhieu: ['warn', 'Khớp nhiều chỗ'], duPhong: ['warn', 'Cách 1 hỏng'], khong: ['idle', 'Không thấy ở màn này'] };
  const nenTick = () => new Set(U.keys.filter(k => !k.chan && !['nhieu', 'duPhong'].includes(((XN.kq || {})[k.key] || {}).tt)).map(k => k.key));
  const LENH_GIT = file => `git add ${file}\ngit commit -m "Them key vao kho chung"\ngit push`;
  let XN = null;   // bảng đang mở: { d: drawer, kq: kết quả lần kiểm tra gần nhất, url, loi, chon: key đang tick, xong: kết quả vừa đưa vào kho chung }
  function openXacNhan() {
    const x = XN = { d: null, kq: null, url: '', loi: '', chon: new Set(), xong: null }; x.chon = nenTick();
    x.d = drawer({ title: 'Xác nhận key', sub: 'Key hoạt động và không trùng thì đưa được vào kho chung.', onClose: () => { if (XN === x) XN = null; } }); drawXacNhan();
    x.d.el.addEventListener('change', e => {
      const ten = e.target.dataset.xn; if (!ten) return; x.chon[e.target.checked ? 'add' : 'delete'](ten); drawXacNhan();
      [...x.d.el.querySelectorAll('[data-xn]')].find(c => c.dataset.xn === ten).focus();   // vẽ lại xong vẫn đứng ở ô vừa tick
    });
    x.d.el.addEventListener('click', e => { const b = e.target.closest('[data-act], [data-retry=xn]'); if (b) (b.dataset.act === 'dua' ? duaChung : kiemTraKey)(b); });
  }
  const thuTu = k => { const i = Object.keys(KQ).indexOf(((XN.kq || {})[k.key] || {}).tt); return i < 0 ? 9 : i; };
  const dongXn = (k, tick) => { const r = (XN.kq || {})[k.key];
    return `<label class="uit-xn"><input type="checkbox" data-xn="${esc(k.key)}" ${attrs({ disabled: !tick || !!k.chan, checked: tick && XN.chon.has(k.key), hidden: !tick })}>
      <span class="u-grow u-wrap"><span class="uit-key">${esc(k.key)}</span> <span class="u-xs u-muted">${esc(k.nhom)}${k.moTa ? ' · ' + esc(k.moTa) : ''}</span>
        ${tick && k.chan ? `<br><span class="u-xs">Chưa đưa vào được: ${esc(k.chan)}</span>` : ''}
        ${r && r.note && r.tt !== 'khong' && !(tick && r.tt === 'trung') ? `<br><span class="u-xs u-muted">${esc(r.note)}</span>` : ''}</span>
      ${r ? badge(...KQ[r.tt]) : ''}${tick ? nhanKey(k) : ''}</label>`; };
  function drawXacNhan(dang) {
    const mo = U.picker.open, xep = ds => ds.slice().sort((a, b) => thuTu(a) - thuTu(b) || !!a.chan - !!b.chan), rieng = xep(U.keys.filter(k => k.kho !== 'chung')), chung = xep(U.keys.filter(k => k.kho === 'chung'));
    XN.chon = new Set([...XN.chon].filter(x => rieng.some(k => k.key === x && !k.chan)));
    const dem = XN.kq && Object.entries(KQ).map(([id, [, chu]]) => [chu, Object.values(XN.kq).filter(r => r.tt === id).length]).filter(x => x[1]).map(([chu, n]) => `${chu}: ${n}`).join(' · ');
    const xong = XN.xong ? `${alert('info', `<b>Đã đưa ${XN.xong.n} key vào kho chung.</b> Chạy 3 lệnh dưới ở thư mục tool để người khác pull về là có key.`, 'check')}${code(LENH_GIT(XN.xong.file), 'Lệnh git')}` : '';
    const ds = dang ? loading(`Đang thử ${U.keys.length} key trên màn đang mở...`)
      : `${XN.loi ? errorBox({ title: 'Chưa kiểm tra được.', msg: XN.loi, retry: 'xn' }) : ''}
        ${rieng.length ? `<div class="uit-box">${rieng.map(k => dongXn(k, true)).join('')}</div>` : empty('Không có key riêng nào cần xác nhận. Bắt thêm key ở trang Kho Key rồi quay lại đây.', 'target')}
        ${XN.kq && chung.length ? `<h3 class="field__label uit-sub">Key đã ở kho chung</h3><div class="uit-box">${chung.map(k => dongXn(k, false)).join('')}</div>` : ''}`;
    XN.d.set(`<div class="uit-vars">${xong}
      <p class="u-sm u-muted">Mở web, vào đúng màn hình rồi bấm Kiểm tra. Mỗi màn kiểm tra một lần. Thông báo hiện rồi tắt nhanh thì chạy một kịch bản có dùng key đó, bước PASS là key được xác nhận.</p>
      <div class="row row--wrap">${btn({ label: 'Kiểm tra key trên màn này', icon: 'target', disabled: !mo || !!dang, disabledReason: mo ? '' : 'Chưa mở web', attrs: { 'data-act': 'thu' } })}
        <span class="u-sm u-muted u-wrap">${mo ? 'Web đang mở: ' + esc(XN.url || U.picker.url) : 'Chưa mở web. Đóng bảng này rồi bấm "Mở web để bắt phần tử".'}</span></div>
      ${dem && !dang ? `<div class="u-sm" role="status"><b>Kết quả:</b> ${esc(dem)}</div>` : ''}${ds}
      <div class="uit-foot row row--end">${btn({ label: `Đưa ${XN.chon.size} key vào kho chung`, icon: 'upload', variant: 'primary',
        disabled: !XN.chon.size || !!dang, disabledReason: 'Tick key đã xác nhận trước', attrs: { 'data-act': 'dua' } })}</div></div>`);
  }
  async function kiemTraKey() {
    const x = XN; x.xong = null; x.loi = ''; drawXacNhan(true);
    const r = await call('/api/ui/key/kiem-tra', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); await load(); if (XN !== x) return;
    if (r.error) x.loi = r.error;
    else { x.kq = r.kq; x.url = r.url; x.chon = nenTick(); }
    drawXacNhan();
  }
  async function duaChung(el) {
    const x = XN, r = await post('key/dua-chung', { keys: [...x.chon] }, el); if (!r) return; await load(); if (XN !== x) return;
    x.xong = r; x.chon = new Set(); drawXacNhan(); toast(`Đã đưa ${r.n} key vào kho chung.`, 'success');
  }
  $('ukXacNhan').onclick = openXacNhan;

  let KF = null;   // form key đang mở: { d: drawer, k, old, sug, then }
  function keyForm(k, old, sug = [], then) {
    KF = { k: { key: k.key || '', nhom: k.nhom || '', moTa: k.moTa || '', trong: k.trong || '', tim: k.tim && k.tim.length ? k.tim.map(l => Object.assign({}, l)) : [{ by: 'role', value: 'button', name: '' }] }, old, sug, then };
    const form = KF; KF.d = drawer({ title: old ? 'Sửa key' : 'Thêm key', sub: old && U.usage[old] ? 'Đổi tên key thì mọi kịch bản đang dùng được cập nhật theo.' : '', onClose: () => { if (KF === form) KF = null; } }); drawKey();
    KF.d.el.addEventListener('input', readKey);
    KF.d.el.addEventListener('change', e => { if (e.target.matches('[data-l=by]')) { readKey(); drawKey(); } });
    KF.d.el.addEventListener('click', onKeyClick);
  }
  function drawKey() {
    const { k, sug } = KF, groups = [...new Set(U.keys.map(x => x.nhom))];
    const loc = (l, i) => { const b = U.by.find(x => x.id === l.by) || {};
      return `<div class="uit-loc" data-loc="${i}"><b class="u-xs">${i ? 'Dự phòng ' + i : 'Cách 1'}</b><select class="input input--sm" data-l="by" aria-label="Cách tìm">${U.by.map(x => opt(x.id, x.label, l.by)).join('')}</select>
        ${l.by === 'role' ? `<select class="input input--sm" data-l="value" aria-label="Vai trò">${U.roles.map(r => opt(r, r, l.value)).join('')}</select><input class="input input--sm" data-l="name" aria-label="Tên" placeholder="Chữ trên nút / nhãn ô" value="${esc(l.name || '')}">` : `<input class="input input--sm" data-l="value" aria-label="Giá trị" placeholder="Giá trị" value="${esc(l.value)}">`}
        <label class="check u-xs" title="Bật: phải đúng y hệt, không chỉ chứa"><input type="checkbox" data-l="exact" ${l.exact ? 'checked' : ''}> Đúng y hệt</label>
        <input class="input input--sm uit-loc__nth" type="number" data-l="nth" aria-label="Thứ mấy nếu trùng" title="Có nhiều phần tử giống nhau thì lấy cái thứ mấy (1 = đầu, -1 = cuối)" placeholder="Thứ mấy" value="${esc(l.nth || '')}">
        ${act('up', i, 'chevron', 'Ưu tiên hơn', { cls: 'is-up', disabled: !i })}${act('rm', i, 'x', 'Bỏ cách này', { disabled: k.tim.length < 2 })}<div class="uit-loc__hint">${esc(b.hint || '')}</div></div>`; };
    KF.d.set(`<div class="uit-form uit-form--gap">
      <div class="field"><label class="field__label" for="kfKey">Tên key</label><input class="input input--mono" id="kfKey" value="${esc(k.key)}" placeholder="dang_nhap.nut_dang_nhap"><span class="field__hint">Mẫu: màn_hình.tên_phần_tử, không dấu cách</span></div>
      <div class="field"><label class="field__label" for="kfNhom">Màn hình</label><input class="input" id="kfNhom" list="kfNhoms" value="${esc(k.nhom)}" placeholder="Đăng nhập"><datalist id="kfNhoms">${groups.map(g => opt(g, g)).join('')}</datalist></div>
      <div class="field is-wide"><label class="field__label" for="kfMoTa">Mô tả</label><input class="input" id="kfMoTa" value="${esc(k.moTa)}" placeholder="Nút Đăng nhập màu xanh"></div>
      <div class="field is-wide"><label class="field__label" for="kfTrong">Chỉ tìm bên trong key (tuỳ chọn)</label><input class="input input--mono" id="kfTrong" list="kfKeys" value="${esc(k.trong)}" placeholder="để trống = tìm cả trang"><datalist id="kfKeys">${U.keys.filter(x => x.key !== KF.old).map(x => `<option value="${esc(x.key)}">${esc(x.moTa)}</option>`).join('')}</datalist></div></div>
      <h3 class="field__label uit-sub">Cách tìm (thử lần lượt từ trên xuống)</h3>${k.tim.map(loc).join('')}
      <div>${btn({ label: 'Thêm cách dự phòng', icon: 'plus', size: 'sm', attrs: { 'data-act': 'add' } })}</div>
      ${sug.length ? `<div><h3 class="field__label uit-sub uit-sub--flat">Gợi ý từ phần tử vừa bấm</h3>${sug.map((s, i) => `<div class="uit-sug">${badge(s.n === 1 ? 'pass' : 'warn', s.n === 1 ? 'duy nhất' : s.n + ' chỗ trùng')}<span class="u-grow u-wrap">${esc(s.moTa)}</span>${act('sug', i, 'plus', 'Thêm vào cách tìm')}</div>`).join('')}</div>` : ''}
      <div id="kfTest"></div>
      <div class="row row--end">${btn({ label: 'Thử key', icon: 'target', tip: 'Tìm trên trang web đang mở', attrs: { 'data-act': 'test' } })}${btn({ label: 'Lưu key', icon: 'save', variant: 'primary', attrs: { 'data-act': 'save' } })}</div>`);
  }
  function readKey() {
    if (!KF) return; const k = KF.k; k.key = $('kfKey').value.trim(); k.nhom = $('kfNhom').value; k.moTa = $('kfMoTa').value; k.trong = $('kfTrong').value.trim();
    KF.d.el.querySelectorAll('[data-loc]').forEach(b => { const l = k.tim[+b.dataset.loc], g = n => b.querySelector(`[data-l=${n}]`), was = l.by; l.by = g('by').value; l.value = g('value').value; l.name = g('name') ? g('name').value : ''; l.exact = g('exact').checked; l.nth = g('nth').value;
      if (was !== l.by) { if (l.by === 'role') { l.name = l.value; l.value = 'button'; } else if (was === 'role') l.value = l.name; } });
  }
  async function onKeyClick(e) {
    const b = e.target.closest('[data-act]'); if (!b || !KF) return; readKey(); const k = KF.k, i = +b.dataset.i;
    switch (b.dataset.act) {
      case 'add': k.tim.push({ by: 'text', value: '' }); return drawKey();
      case 'rm': k.tim.splice(i, 1); return drawKey();
      case 'up': [k.tim[i - 1], k.tim[i]] = [k.tim[i], k.tim[i - 1]]; return drawKey();
      case 'sug': { const { n, moTa, ...l } = KF.sug[i]; k.tim = k.tim.filter(x => x.value && (x.by !== 'role' || x.name)).concat(l); return drawKey(); }
      case 'test': { const r = await post('key/test', { key: k }, b); if (!r || !KF) return;
        $('kfTest').innerHTML = alert(r.found ? (r.warn ? 'warn' : 'info') : 'error', `<b>${r.found ? 'Tìm thấy, đang viền xanh trên web.' : 'Chưa tìm thấy.'}</b> ${esc(r.warn)}<div class="u-xs">${r.cach.map((c, n) => `${n + 1}. ${esc(c.moTa)}: ${c.err ? esc(c.err) : c.n + ' phần tử'}`).join('<br>')}</div>`, r.found ? 'check' : 'alert'); return; }
      case 'save': { const { d, old, then } = KF; let r = await post('key', { key: k, old }, b);
        if (r && r.trung) r = await confirmModal({ title: 'Trùng phần tử', body: r.error, okLabel: 'Vẫn lưu', cancelLabel: 'Không lưu' }) && await post('key', { key: k, old, boQuaTrung: true }, b);
        if (!r) return; d.close(); toast('Đã lưu key ' + k.key + (r.renamed ? ` và cập nhật ${r.renamed} bước.` : '.'), 'success');
        if (E && old && old !== k.key) E.c.buoc.forEach(s => { if (s.key === old) s.key = k.key; });   // kịch bản đang mở cũng đổi theo
        await load(); if (then) then(k.key); else if (E) renderEditor(); }
    }
  }
  // người dùng vừa bấm một phần tử trên web: bảng lưu key hiện ngay trên trang web đó.
  // Đang mở form key ở đây thì thêm gợi ý vào form để sửa cách tìm.
  let lastPick = '';
  function onPick(d) {
    lastPick = 'Vừa bấm "' + d.ten + '" – lưu ở bảng góc phải trên trang web.'; renderPick(); if (!KF) return;
    readKey(); KF.sug = d.tim; const strip = ({ n, moTa, ...l }) => l; if (KF.k.tim.every(l => !l.value || (l.by === 'role' && !l.name))) KF.k.tim = d.tim.slice(0, 2).map(strip); drawKey(); toast('Đã nhận phần tử: ' + d.ten, 'success');
  }

  /* ---------------- Kịch bản ---------------- */
  let E = null;   // kịch bản đang sửa: { c, old, dirty, trial }
  const blankStep = () => ({ hd: 'bam', key: '', gt: '', ghiChu: '', tat: false });
  const NEW = () => { let n = 1, id; do id = 'TC_UI_' + String(n++).padStart(3, '0'); while (U.cases.some(c => c.id === id)); return { id, ten: '', nhom: 'Chung', mongMuon: '', moTa: '', con: false, tags: [], buoc: [Object.assign(blankStep(), { hd: 'mo_trang', gt: U.vars.baseUrl ? '{{baseUrl}}' : '' })] }; };
  function renderCaseList() {
    if (!U) return;
    const q = $('ucSearch').value.trim().toLowerCase(), list = U.cases.filter(c => !q || (c.id + ' ' + c.ten + ' ' + c.nhom).toLowerCase().includes(q));
    $('ucList').innerHTML = !U.cases.length ? empty('Chưa có kịch bản.', 'steps', sampleBtn()) : [...new Set(list.map(c => c.nhom))].map(g => `<div class="uit-group">${esc(g)}</div>` + list.filter(c => c.nhom === g).map(c =>
      `<button type="button" class="${cx('uit-item', E && E.old === c.id && 'is-active')}" data-id="${esc(c.id)}"><span class="u-grow u-wrap"><b class="u-sm">${esc(c.id)}</b><br><span class="u-sm">${esc(c.ten)}</span></span>${c.con ? badge('info', 'con', 'Kịch bản con, dùng lại trong kịch bản khác') : ''}${(U.errors[c.id] || []).length ? badge('warn', 'thiếu', U.errors[c.id].join('\n')) : ''}</button>`).join('')).join('') || noMatch('Không có kịch bản khớp.', 'ucSearch');
    locKb.sync();
  }
  const locKb = filterBar('ucSearch', { render: renderCaseList });
  $('ucSearch').oninput = renderCaseList;
  const canLeave = async () => !E || !E.dirty || confirmModal({ title: 'Bỏ thay đổi chưa lưu?', body: 'Kịch bản ' + E.c.id + ' có thay đổi chưa lưu.', okLabel: 'Bỏ thay đổi', danger: true });
  async function openCase(c, isNew) { if (!await canLeave()) return; E = { c: JSON.parse(JSON.stringify(c)), old: isNew ? null : c.id, dirty: !!isNew, trial: null }; renderCaseList(); renderEditor(); }
  $('ucList').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) openCase(U.cases.find(c => c.id === b.dataset.id)); });
  $('ucAdd').onclick = () => openCase(NEW(), true);

  /* ---------------- sinh kịch bản từ kết quả test API ---------------- */
  const MO_CHAY = '<a class="btn btn--sm btn--secondary" data-close href="#/runner">Mở Chạy test</a>';
  let G = null;   // { d: drawer, r: dữ liệu xem trước, khe: lựa chọn key người dùng đã đổi, bo: luồng bỏ tick }
  async function openGen() {
    if (!U) await load(); if (!U || !await canLeave()) return; if (E && E.dirty) { E = null; renderCaseList(); renderEditor(); }
    const g = G = { d: drawer({ title: 'Sinh kịch bản từ test API', sub: 'Lấy các case bán hàng API đã PASS, ghép thành luồng thao tác trên web.', html: '<div class="u-muted u-sm">Đang đọc kết quả API...</div>', onClose: () => { if (G === g) G = null; } }), r: null, khe: null, bo: new Set() };
    g.d.el.querySelector('.drawer').classList.add('drawer--wide'); g.d.el.addEventListener('change', onGenChange); g.d.el.addEventListener('click', onGenClick); loadGen('');
  }
  async function loadGen(id) {
    const g = G, r = await post('sinh/xem', { id, khe: g.khe || undefined }); if (G !== g) return; if (!r) { if (!g.r) g.d.close(); return; }
    g.r = r; if (r.id) g.khe = Object.assign({}, g.khe || r.kheLuu); drawGen();
  }
  const genPick = () => G.r.luong.filter(l => !G.bo.has(l.id) && l.tinhTrang !== 'da-sua');
  function drawGen() {
    const r = G.r; if (!r.id) return G.d.set(empty('Chưa có kết quả test API nào. Chạy collection API trước, xong quay lại đây.', 'flask', MO_CHAY));
    const src = `<div class="field"><label class="field__label" for="gSrc">Dựa vào lượt chạy API</label><select class="input" id="gSrc">${r.nguon.map(n => opt(n.id, `${n.ten} · ${new Date(n.at).toLocaleString('vi-VN')}`, r.id)).join('')}</select></div>`;
    if (!r.luong.length) return G.d.set(src + empty('Lượt chạy này không có đơn hàng nào PASS để dựa vào. Chọn lượt chạy khác.', 'flask'));
    const need = r.khe.filter(k => k.dung || k.tuyChon), miss = need.filter(k => !k.chon), picked = genPick();
    const kRow = k => `<div class="uit-khe"><div class="u-sm u-wrap"><b>${esc(k.ten)}</b><div class="u-xs u-muted">${esc(k.man)}${k.dung ? ` · ${k.dung} luồng cần` : ''}${k.meo ? ' · ' + esc(k.meo) : ''}</div></div>
      ${k.tuDong ? '<span class="u-xs u-muted">Tool tự tìm theo tên</span>' : `<select class="input input--sm" data-khe="${esc(k.id)}" aria-label="Key cho ${esc(k.ten)}">${opt('', U.keys.some(x => x.key === k.key) ? k.key : `Chưa có key (sẽ đặt tên ${k.key})`, k.chon)}${opt('-', 'Không dùng (web không có)', k.chon)}${U.keys.filter(x => x.key !== k.key || k.chon === k.key).map(x => opt(x.key, x.key + (x.moTa ? ' · ' + x.moTa : ''), k.chon)).join('')}</select>`}</div>`;
    const lRow = l => { const giu = l.tinhTrang === 'da-sua'; return `<label class="uit-item"><input type="checkbox" data-luong="${esc(l.id)}" ${giu ? 'disabled' : G.bo.has(l.id) ? '' : 'checked'}><span class="u-grow u-wrap u-sm"><b>${esc(l.ten)}</b><div class="u-xs u-muted">Từ case API ${esc(l.nguon.slice(0, 6).join(', '))}${l.nguon.length > 6 ? '...' : ''} · ${l.buoc} bước</div>${l.luuY ? `<div class="u-xs uit-step__msg is-warn">${esc(l.luuY)}</div>` : ''}</span>
      ${giu ? badge('info', 'Giữ bản bạn sửa', 'Bạn đã sửa kịch bản này nên tool không ghi đè. Muốn sinh lại thì xoá kịch bản đó trước.') : l.tinhTrang === 'cap-nhat' ? badge('idle', 'Cập nhật') : badge('pass', 'Mới')}${l.thieu.length ? badge('warn', `thiếu ${l.thieu.length} key`, l.thieu.map(t => (r.khe.find(k => k.id === t) || {}).ten).join('\n')) : ''}</label>`; };
    const why = {}; r.boQua.forEach(b => { (why[b.lyDo] = why[b.lyDo] || []).push(b.ma); });
    const top = G.d.el.querySelector('.drawer__body').scrollTop;
    G.d.set(`<div class="stack">${src}
      <div class="u-sm">${r.pass}/${r.tong} case API PASS, trong đó ${r.soDon} case bán hàng. Tool ghép được <b>${r.luong.length} luồng</b>, dùng ${r.sp.length} sản phẩm mà API đã tạo.</div>
      ${r.canDien.length ? alert('warn', `Cần điền ở trang Biến UI trước khi chạy: <b>${esc(r.canDien.join(', '))}</b>.`, 'alert') : ''}
      ${miss.length ? alert('warn', `<b>Còn ${miss.length} phần tử chưa có key.</b> Vẫn tạo được kịch bản, nhưng phải có key mới chạy được. Vào Kho Key, mở web tới màn Bán hàng rồi bấm Alt+K để lấy cả màn, sau đó mở lại bảng này để tool tự ghép.`, 'target') : ''}
      <div class="uit-box"><div class="uit-box__head"><b class="u-grow">Luồng sẽ tạo</b><button type="button" class="btn btn--sm btn--ghost" data-g="all">Chọn hết</button><button type="button" class="btn btn--sm btn--ghost" data-g="none">Bỏ chọn</button></div>
        ${[...new Set(r.luong.map(l => l.loai))].map(t => `<div class="uit-group">${esc(t)}</div>${r.luong.filter(l => l.loai === t).map(lRow).join('')}`).join('')}</div>
      <details class="uit-box" ${miss.length ? 'open' : ''}><summary><b>Phần tử cần dùng</b> <span class="u-muted u-sm">${need.length - miss.length}/${need.length} đã xong</span></summary>${miss.concat(need.filter(k => k.chon)).map(kRow).join('')}</details>
      <details class="uit-box"><summary><b>Không sinh</b> <span class="u-muted u-sm">${r.boQua.length} case API</span></summary>${Object.entries(why).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => `<div class="uit-khe uit-khe--1"><div class="u-sm u-wrap"><b>${esc(k)}</b> (${v.length})<div class="u-xs u-muted">${esc(v.join(', '))}</div></div></div>`).join('')}</details>
      <div class="row row--end uit-foot"><span class="u-grow u-xs u-muted">Tạo xong vẫn sửa và thêm kịch bản bằng tay như bình thường.</span>${btn({ label: `Tạo ${picked.length} kịch bản`, icon: 'bolt', variant: 'primary', disabled: !picked.length, disabledReason: 'Chưa chọn luồng nào', attrs: { 'data-g': 'tao' } })}</div></div>`);
    G.d.el.querySelector('.drawer__body').scrollTop = top;
  }
  function onGenChange(e) {
    const t = e.target; if (!G) return;
    if (t.id === 'gSrc') { G.bo.clear(); return loadGen(t.value); }
    if (t.dataset.khe) { G.khe[t.dataset.khe] = t.value || '?'; return loadGen(G.r.id); }
    if (t.dataset.luong) { if (t.checked) G.bo.delete(t.dataset.luong); else G.bo.add(t.dataset.luong); drawGen(); }
  }
  async function onGenClick(e) {
    const b = e.target.closest('[data-g]'); if (!b || !G) return; const g = G, a = b.dataset.g;
    if (a !== 'tao') { g.bo = new Set(a === 'none' ? g.r.luong.map(l => l.id) : []); return drawGen(); }
    const ids = genPick().map(l => l.id), r = await post('sinh/tao', { id: g.r.id, khe: g.khe, chon: ids }, b); if (!r) return; const x = r.result;
    g.d.close(); E = null; await load(); $('ucSearch').value = ''; renderCaseList();
    toast(`Đã tạo ${x.them} kịch bản mới${x.capNhat ? `, cập nhật ${x.capNhat}` : ''}.${x.giu.length ? ` Giữ nguyên ${x.giu.length} kịch bản bạn đã sửa.` : ''}${x.thieu ? ` Còn ${x.thieu} phần tử chưa có key.` : ''}`, x.thieu ? '' : 'success', 12000);
  }
  $('ucSinh').onclick = openGen; $('btnSinhUI').onclick = () => setTimeout(openGen, 0);
  window.addEventListener('beforeunload', e => { if ((E && E.dirty) || varsDirty) e.preventDefault(); });

  function stepWarn(s) {
    const a = A[s.hd]; if (s.tat) return ''; if (!a) return 'Chưa chọn hành động.';
    if (a.key === 'yes' && !s.key) return 'Cần chọn Key.'; if (s.key && !U.keys.some(k => k.key === s.key)) return `Key "${s.key}" chưa có trong Kho Key.`;
    if (a.val === 'yes' && !s.gt.trim()) return 'Cần điền Giá trị.'; return '';
  }
  // trạng thái bước của lượt chạy thử, gồm cả bước nằm trong kịch bản con
  function stepRes(i) {
    if (!E.trial || !job || job.id !== E.trial) return null; const c = job.cases[0], all = (c.steps || []).filter(s => s.no === String(i + 1) || s.no.startsWith((i + 1) + '.'));
    return all.filter(s => s.status === 'fail').pop() || all[0] || null;
  }
  function stepMsg(s, i) {
    const r = stepRes(i), w = stepWarn(s), k = U.keys.find(x => x.key === s.key);
    if (w) return `<div class="uit-step__msg is-warn">${esc(w)}${s.key && !k ? ' ' + btn({ label: 'Tạo key này', size: 'sm', variant: 'ghost', attrs: { 'data-act': 'newkey', 'data-i': i } }) : ''}</div>`;
    if (r && r.err) return `<div class="uit-step__msg is-err">${esc(r.err)}</div>`; if (r && r.note) return `<div class="uit-step__msg">${esc(r.note)}</div>`;
    if (/^(nhap|go_phim)$/.test(s.hd) && /mat_?khau|password/i.test(s.key) && !s.key.startsWith('demo.') && s.gt && !s.gt.includes('{{')) return '<div class="uit-step__msg is-warn">Nên lưu mật khẩu ở Biến UI (tick Ẩn) rồi điền {{matKhau}}, để không lộ khi xuất bộ test.</div>';
    return k && k.moTa ? `<div class="uit-step__msg">${esc(k.moTa)}</div>` : '';
  }
  // Bấm: chỉ hiện ô Giá trị khi key là loại chọn theo tên ({{biến}} trong cách tìm)
  const theoTen = s => s.hd !== 'bam' || !!s.gt || (U.keys.find(k => k.key === s.key) || { tim: [] }).tim.some(l => /\{\{/.test(l.value + (l.name || '')));
  const stepCls = (s, i) => { const r = stepRes(i); return cx('uit-step', s.tat && 'is-off', stepWarn(s) && 'is-bad', r && 'is-' + r.status); };
  function stepRow(s, i, n) {
    const a = A[s.hd] || {}, groups = [...new Set(U.actions.map(x => x.group))], none = t => `<span class="uit-step__none">${t}</span>`;
    const val = s.hd === 'goi_kich_ban' ? `<select class="input input--sm" data-s="gt" aria-label="Kịch bản con">${opt('', 'Chọn kịch bản...', s.gt)}${U.cases.filter(c => c.id !== E.old).sort((x, y) => y.con - x.con).map(c => opt(c.id, c.id + ' – ' + c.ten, s.gt)).join('')}</select>`
      : `<input class="input input--sm" data-s="gt" aria-label="Giá trị" value="${esc(s.gt)}" placeholder="${esc(a.ph || 'Giá trị')}" title="${esc(a.tip || a.ph || '')}">`;
    return `<li class="${stepCls(s, i)}" data-step="${i}"><span class="uit-step__no">${i + 1}</span>
      <div class="uit-step__act"><select class="input input--sm" data-s="hd" aria-label="Hành động bước ${i + 1}" title="${esc(a.tip || '')}">${groups.map(g => `<optgroup label="${esc(g)}">${U.actions.filter(x => x.group === g).map(x => opt(x.id, x.label, s.hd)).join('')}</optgroup>`).join('')}</select></div>
      <div class="uit-step__key">${a.key === 'no' ? none('không cần key') : `<input class="input input--sm input--mono" data-s="key" list="ueKeys" aria-label="Key bước ${i + 1}" value="${esc(s.key)}" placeholder="${s.hd === 'goi_kich_ban' ? 'bỏ qua nếu key này đang hiện' : a.key === 'opt' ? 'key (tuỳ chọn)' : 'gõ để tìm key'}">`}</div>
      <div class="uit-step__val">${a.val === 'no' || !theoTen(s) ? none('không cần giá trị') : val}</div>
      <div data-msg class="uit-step__info">${stepMsg(s, i)}</div>
      <div class="uit-step__acts">${act('up', i, 'chevron', 'Đưa lên', { cls: 'is-up', disabled: !i })}${act('down', i, 'chevron', 'Đưa xuống', { cls: 'is-down', disabled: i === n - 1 })}${act('ins', i, 'plus', 'Thêm bước bên dưới')}${act('dup', i, 'copy', 'Nhân đôi bước')}${act('off', i, s.tat ? 'eyeOff' : 'eye', s.tat ? 'Bật lại bước' : 'Tạm tắt bước')}${act('del', i, 'trash', 'Xoá bước')}</div></li>`;
  }
  function renderEditor() {
    if (!E) {
      const tao = btn({ label: 'Tạo kịch bản', icon: 'plus', size: 'sm', variant: 'secondary', attrs: { 'data-open': 'ucAdd' } });
      $('ucEdit').innerHTML = empty('Chọn một kịch bản bên trái, hoặc tạo kịch bản mới.', 'steps', tao); return;
    }
    const c = E.c, f = (id, label, k, ph, cls = '') => `<div class="field ${cls}"><label class="field__label" for="${id}">${label}</label><input class="input" id="${id}" data-c="${k}" value="${esc(k === 'tags' ? c.tags.join(', ') : c[k])}" placeholder="${esc(ph)}"></div>`;
    $('ucEdit').innerHTML = `<div class="card__head"><h2 class="card__title u-grow">${E.old ? esc(E.old) : 'Kịch bản mới'}</h2><span id="ueDirty">${E.dirty ? badge('warn', 'Chưa lưu') : ''}</span></div>
      <div class="uit-form">${f('ueId', 'Mã', 'id', 'TC_UI_001')}${f('ueNhom', 'Nhóm', 'nhom', 'Bán hàng')}${f('ueTags', 'Tag (cách nhau dấu phẩy)', 'tags', 'smoke')}${f('ueTen', 'Tên kịch bản', 'ten', 'Đăng nhập thành công', 'is-wide')}${f('ueMM', 'Kết quả mong muốn', 'mongMuon', 'Vào được màn Bán hàng', 'is-wide')}
      <label class="check u-sm is-wide"><input type="checkbox" id="ueCon" ${c.con ? 'checked' : ''}> Kịch bản con (vd Đăng nhập): để kịch bản khác gọi lại, không tự chọn khi bấm "Tất cả" ở Chạy UI</label></div>
      <h3 class="field__label uit-sub uit-sub--steps">Các bước</h3>
      <datalist id="ueKeys">${U.keys.map(k => `<option value="${esc(k.key)}">${esc(k.moTa + ' · ' + k.nhom)}</option>`).join('')}</datalist>
      <ol class="uit-steps">${c.buoc.map((s, i) => stepRow(s, i, c.buoc.length)).join('')}</ol>
      <div class="row row--wrap row--gap">${btn({ label: 'Thêm bước', icon: 'plus', variant: 'secondary', attrs: { 'data-act': 'add' } })}<span class="u-grow"></span>
        ${E.old ? btn({ icon: 'trash', tip: 'Xoá kịch bản', variant: 'ghost', attrs: { 'data-act': 'delcase' } }) + btn({ label: 'Nhân bản', icon: 'copy', attrs: { 'data-act': 'dupcase' } }) : ''}
        ${btn({ label: 'Lưu & chạy thử', icon: 'play', tip: 'Lưu rồi chạy riêng kịch bản này, có hiện trình duyệt', disabled: running(), disabledReason: 'Đang có lượt chạy', attrs: { 'data-act': 'trial' } })}${btn({ label: 'Lưu', icon: 'save', variant: 'primary', attrs: { 'data-act': 'savecase' } })}</div>`;
  }
  const dirty = () => { E.dirty = true; $('ueDirty').innerHTML = badge('warn', 'Chưa lưu'); };
  function refreshSteps() { if (!E) return; document.querySelectorAll('#ucEdit [data-step]').forEach(li => { const i = +li.dataset.step, s = E.c.buoc[i]; if (!s) return; li.className = stepCls(s, i); li.querySelector('[data-msg]').innerHTML = stepMsg(s, i); }); }
  $('ucEdit').addEventListener('input', e => {
    if (!E) return; const t = e.target;
    if (t.id === 'ueCon') { E.c.con = t.checked; return dirty(); }
    if (t.dataset.c) { E.c[t.dataset.c] = t.dataset.c === 'tags' ? t.value.split(',').map(x => x.trim()).filter(Boolean) : t.value; return dirty(); }
    if (!t.dataset.s) return; const i = +t.closest('[data-step]').dataset.step, s = E.c.buoc[i], tt = theoTen(s); s[t.dataset.s] = t.dataset.s === 'key' ? t.value.trim() : t.value; dirty();
    if (t.dataset.s === 'key' && tt !== theoTen(s)) { const at = t.selectionStart; renderEditor(); const n = document.querySelector(`#ucEdit [data-step="${i}"] [data-s=key]`); n.focus(); n.setSelectionRange(at, at); return; }
    if (t.dataset.s !== 'hd') return refreshSteps();
    const a = A[s.hd]; if (a.key === 'no') s.key = ''; if (a.val === 'no') s.gt = ''; renderEditor(); document.querySelector(`#ucEdit [data-step="${i}"] [data-s=hd]`).focus();
  });
  async function saveCase(el) {
    const r = await post('case', { kb: E.c, old: E.old }, el); if (!r) return null; E.old = E.c.id; E.dirty = false; await load(); renderEditor(); return r;
  }
  $('ucEdit').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b || !E) return; const i = +b.dataset.i, l = E.c.buoc, a = b.dataset.act;
    if (a === 'newkey') return keyForm({ key: l[i].key }, undefined, [], key => { l[i].key = key; dirty(); renderEditor(); });
    if (a === 'savecase') { const r = await saveCase(b); if (r) toast(r.warnings.length ? 'Đã lưu, còn thiếu: ' + r.warnings[0] : 'Đã lưu kịch bản.', r.warnings.length ? '' : 'success'); return; }
    if (a === 'trial') { const r = await saveCase(b); if (!r) return; if (r.warnings.length) return toast('Chưa chạy được: ' + r.warnings[0], 'error'); const x = await post('run', { ids: [E.old], opts: { headless: false } }); if (x) { E.trial = x.id; refreshSteps(); } return; }
    if (a === 'dupcase') { const c = JSON.parse(JSON.stringify(E.c)); let n = 2; while (U.cases.some(x => x.id === E.c.id + '_' + n)) n++; c.id = E.c.id + '_' + n; c.ten += ' (bản sao)'; return openCase(c, true); }
    if (a === 'delcase') { if (await confirmModal({ title: 'Xoá kịch bản ' + E.old + '?', body: 'Không khôi phục lại được.', okLabel: 'Xoá kịch bản', danger: true }) && await post('case/delete', { id: E.old })) { E = null; toast('Đã xoá kịch bản.', 'success'); load(); } return; }
    if (a === 'add') l.push(blankStep()); else if (a === 'ins') l.splice(i + 1, 0, blankStep()); else if (a === 'dup') l.splice(i + 1, 0, Object.assign({}, l[i])); else if (a === 'off') l[i].tat = !l[i].tat; else if (a === 'del') l.splice(i, 1);
    else if (a === 'up' || a === 'down') { const j = a === 'up' ? i - 1 : i + 1; [l[i], l[j]] = [l[j], l[i]]; } else return;
    if (a !== 'off') E.trial = null; dirty(); renderEditor();
    const to = a === 'add' ? l.length - 1 : a === 'ins' ? i + 1 : -1; if (to >= 0) document.querySelector(`#ucEdit [data-step="${to}"] [data-s=hd]`).focus();
  });
  $('ucImport').onclick = () => $('ucFile').click();
  $('ucFile').onchange = async () => {
    const f = $('ucFile').files[0]; $('ucFile').value = ''; if (!f) return; const content = await f.text();
    const replace = await confirmModal({ title: 'Trùng tên thì ghi đè?', body: 'Key hoặc kịch bản trùng tên với bản đang có: chọn Ghi đè để lấy bản trong file, hoặc Giữ bản của tôi.', okLabel: 'Ghi đè', cancelLabel: 'Giữ bản của tôi' });
    const r = await post('import', { content, replace }, $('ucImport')); if (!r) return; const x = r.result;
    toast(`Đã nhập: thêm ${x.keysAdd} key, ${x.casesAdd} kịch bản, ${x.varsAdd} biến; ghi đè ${x.keysUpd} key, ${x.casesUpd} kịch bản.`, 'success'); if (E && !E.dirty) E = null; load();
  };

  /* ---------------- Biến ---------------- */
  let V = [], varsDirty = false;
  function renderVars(keep) {
    if (!keep) { V = Object.entries(U.vars).map(([k, v]) => ({ k, v })).concat(U.secretNames.map(k => ({ k, v: '', an: true, co: true }))); if (!V.length) V = [{ k: 'baseUrl', v: '' }, { k: 'taiKhoan', v: '' }, { k: 'matKhau', v: '', an: true }]; }
    $('uvBox').innerHTML = `<div class="uit-vars">${V.map((x, i) => `<div class="uit-var" data-v="${i}"><input class="input input--mono" data-f="k" aria-label="Tên biến" value="${esc(x.k)}" placeholder="tenBien"><input ${attrs({ class: 'input', 'data-f': 'v', 'aria-label': 'Giá trị', type: x.an ? 'password' : 'text', autocomplete: 'new-password', value: x.v, placeholder: x.an && x.co ? '•••••• đã lưu, để trống nếu giữ nguyên' : x.k === 'baseUrl' ? 'https://... địa chỉ web cần test' : 'Giá trị' })}>
      <label class="check u-sm" title="Ẩn: lưu riêng trên máy này, che trong báo cáo, không xuất ra file"><input type="checkbox" data-f="an" ${x.an ? 'checked' : ''}> Ẩn</label>${act('del', i, 'trash', 'Xoá biến')}</div>`).join('')}</div>
      <div class="row row--wrap row--gap">${btn({ label: 'Thêm biến', icon: 'plus', variant: 'secondary', attrs: { 'data-act': 'add' } })}<span class="u-grow u-xs u-muted">Mật khẩu / token phải tick Ẩn. Biến baseUrl tự ghép vào trước địa chỉ bắt đầu bằng "/".</span>${btn({ label: 'Lưu biến', icon: 'save', variant: 'primary', attrs: { 'data-act': 'save' } })}</div>`;
  }
  $('uvBox').addEventListener('input', e => { const f = e.target.dataset.f; if (!f) return; const x = V[+e.target.closest('[data-v]').dataset.v]; varsDirty = true; if (f === 'an') { x.an = e.target.checked; renderVars(true); } else x[f] = e.target.value; });
  $('uvBox').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'add') { V.push({ k: '', v: '' }); renderVars(true); return $('uvBox').querySelector('[data-v]:last-child input').focus(); }
    if (b.dataset.act === 'del') { V.splice(+b.dataset.i, 1); varsDirty = true; return renderVars(true); }
    const rows = V.map(x => Object.assign({}, x, { k: x.k.trim() })).filter(x => x.k), dup = rows.find((x, i) => rows.findIndex(y => y.k === x.k) !== i); if (dup) return toast(`Biến "${dup.k}" bị trùng tên.`, 'error');
    const values = {}, secrets = {}; rows.forEach(x => { if (x.an) secrets[x.k] = x.v || null; else values[x.k] = x.v; });
    if (await post('vars', { values, secrets }, b)) { varsDirty = false; toast('Đã lưu biến.', 'success'); load(); }
  });

  /* ---------------- Chạy UI ---------------- */
  const sel = new Set(); let fil = 'all';
  const ST = { wait: ['idle', 'Chờ'], running: ['running', 'Đang chạy'], pass: ['pass'], fail: ['fail'], skip: ['skip'] };
  const stBadge = s => badge(...(ST[s] || ST.wait));
  function renderRun() { renderRunList(); renderOpts(); renderResult(); renderActs(); }
  function renderActs() {
    const last = job && !running() && U.runs.find(r => r.id === job.id), none = !sel.size;
    $('urActs').innerHTML = btn({ label: running() ? 'Đang chạy' : `Chạy ${sel.size || ''} kịch bản`.replace('  ', ' '), icon: 'play', variant: 'primary', disabled: lost || running() || none, disabledReason: lost ? 'Mất kết nối tới tool – mở lại chay_test.bat' : running() ? 'Đang có lượt chạy' : 'Tick ít nhất 1 kịch bản', attrs: { 'data-act': 'run' } }) + (running() ? btn({ label: 'Dừng', icon: 'stop', variant: 'danger', attrs: { 'data-act': 'stop' } }) : '')
      + (last ? `<a class="btn" href="/api/ui/preview?run=${last.id}" target="_blank" rel="noopener">${icon('external', 'btn__icon')}<span>Xem báo cáo</span></a>` + (last.saved ? badge('pass', 'Đã lưu') : btn({ label: 'Lưu báo cáo', icon: 'save', attrs: { 'data-act': 'save', 'data-id': last.id } })) : '');
  }
  async function saveRun(id, el) { if (await post('save', { id: +id }, el)) { toast('Đã lưu báo cáo HTML + MD vào thư mục ketqua. Xem lại ở trang Báo cáo đã lưu.', 'success'); load(); } }
  $('urActs').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'run') { fil = 'all'; const ids = U.cases.map(c => c.id).filter(id => sel.has(id)); await post('run', { ids }, b); }
    if (b.dataset.act === 'stop') post('stop', {}, b); if (b.dataset.act === 'save') saveRun(b.dataset.id, b);
  });
  const shown = () => { const q = $('urSearch').value.trim().toLowerCase(); return U.cases.filter(c => !q || (c.id + ' ' + c.ten + ' ' + c.nhom + ' ' + c.tags.join(' ')).toLowerCase().includes(q)); };
  function renderRunList() {
    if (!U) return;
    [...sel].forEach(id => { if (!U.cases.some(c => c.id === id)) sel.delete(id); }); const list = shown();
    $('urList').innerHTML = !U.cases.length ? empty('Chưa có kịch bản.', 'steps', sampleBtn()) : [...new Set(list.map(c => c.nhom))].map(g => `<div class="uit-group">${esc(g)}</div>` + list.filter(c => c.nhom === g).map(c => { const r = job && job.cases.find(x => x.id === c.id);
      return `<label class="uit-item"><input type="checkbox" value="${esc(c.id)}" ${sel.has(c.id) ? 'checked' : ''}><span class="u-grow u-wrap u-sm"><b>${esc(c.id)}</b> ${esc(c.ten)}</span>${r && ['pass', 'fail'].includes(r.status) ? stBadge(r.status) : c.con ? badge('info', 'con') : ''}</label>`; }).join('')).join('') || noMatch('Không có kịch bản khớp.', 'urSearch');
    locRun.sync(); $('urCount').textContent = sel.size ? sel.size + ' đã chọn' : 'Chưa chọn';
  }
  const locRun = filterBar('urSearch', { render: renderRunList });
  $('urSearch').oninput = renderRunList;
  $('urList').addEventListener('change', e => { if (e.target.checked) sel.add(e.target.value); else sel.delete(e.target.value); $('urCount').textContent = sel.size ? sel.size + ' đã chọn' : 'Chưa chọn'; renderActs(); });
  document.querySelectorAll('[data-ursel]').forEach(b => { b.onclick = () => { const m = b.dataset.ursel, f = new Set((job ? job.cases : []).filter(c => c.status === 'fail').map(c => c.id)); if (m !== 'all') sel.clear(); let thieu = 0; shown().forEach(c => { if (m === 'all' && !c.con && (U.errors[c.id] || []).length) thieu++; else if (m === 'all' ? !c.con : m === 'fail' && f.has(c.id)) sel.add(c.id); }); renderRunList(); renderActs(); if (thieu) toast(`Không chọn ${thieu} kịch bản còn thiếu key (có nhãn "thiếu" ở trang Kịch bản UI).`); if (m === 'fail' && !f.size) toast('Lượt chạy gần nhất không có FAIL.'); }; });
  function renderOpts() {
    const o = U.caiDat, num = (k, label, min, max) => `<label class="run-opts__row u-sm"><span>${label}</span><input class="input input--sm" type="number" data-o="${k}" min="${min}" max="${max}" value="${esc(o[k])}"></label>`, chk = (k, label, on) => `<label class="check u-sm"><input type="checkbox" data-o="${k}" ${on ? 'checked' : ''}> ${label}</label>`;
    $('urOptSum').textContent = '· ' + (o.headless ? 'chạy ẩn' : 'có hiện trình duyệt') + ', chờ ' + o.timeout + ' giây/bước';
    $('urOptBody').innerHTML = `<label class="run-opts__row u-sm"><span>Trình duyệt</span><select class="input input--sm" data-o="browser">${Object.entries(U.browsers).map(([k, v]) => opt(k, v, o.browser)).join('')}</select></label>
      ${chk('headless', 'Hiện trình duyệt khi chạy', !o.headless)}${chk('keepSession', 'Giữ đăng nhập giữa các kịch bản (nhanh hơn)', o.keepSession)}${chk('screenshotEach', 'Chụp ảnh mọi bước (FAIL luôn có ảnh)', o.screenshotEach)}${chk('luuLoi', 'Tự lưu case FAIL ra file kèm ảnh', o.luuLoi)}
      ${num('timeout', 'Chờ mỗi bước tối đa (giây)', 1, 300)}${num('navTimeout', 'Chờ mở trang tối đa (giây)', 5, 300)}${num('slowMo', 'Làm chậm thao tác (ms)', 0, 5000)}${num('retries', 'Chạy lại case FAIL (lần)', 0, 3)}
      <div>${btn({ label: 'Tải Chromium', icon: 'upload', size: 'sm', tip: 'Chỉ cần khi máy không có Edge / Chrome (khoảng 150 MB)', attrs: { 'data-act': 'install' } })}</div>`;
  }
  $('urOptBody').addEventListener('change', async e => {
    const k = e.target.dataset.o; if (!k) return; const t = e.target, c = Object.assign({}, U.caiDat); c[k] = t.type === 'checkbox' ? (k === 'headless' ? !t.checked : t.checked) : t.value;
    if (await post('vars', { caiDat: c })) { const r = await call('/api/ui/state'); if (!r.error) U.caiDat = r.caiDat; } renderOpts();
  });
  $('urOptBody').addEventListener('click', async e => { const b = e.target.closest('[data-act=install]'); if (b && await post('install-browser', {}, b)) toast('Đang tải Chromium, xong sẽ báo.'); });
  function renderResult() {
    const cs = job ? job.cases : [], n = s => cs.filter(c => c.status === s).length, done = n('pass') + n('fail') + n('skip'), tot = cs.length;
    $('urStats').innerHTML = [['all', 'Đã chạy', done + ' / ' + tot], ['pass', 'PASS', n('pass')], ['fail', 'FAIL', n('fail')], ['skip', 'BỎ QUA', n('skip')]].map(([key, label, value]) => stat({ key, label, value, active: fil === key, hasValue: key === 'fail' && value > 0 })).join('');
    const w = s => (tot ? n(s) / tot * 100 : 0) + '%'; $('urBar').innerHTML = `<i class="bg-pass" style="width:${w('pass')}"></i><i class="bg-fail" style="width:${w('fail')}"></i><i class="bg-skip" style="width:${w('skip')}"></i><i class="bg-run is-pulse" style="width:${w('running')}"></i>`;
    $('urTitle').textContent = job ? `${job.label} · ${running() ? 'đang chạy' : job.status === 'stopped' ? 'đã dừng' : job.status === 'error' ? 'lỗi' : 'xong sau ' + fmtMs(job.endedAt - job.startedAt)}` : 'Tick kịch bản rồi bấm Chạy.';
    const rows = cs.filter(c => fil === 'all' || c.status === fil).map(c => `<div ${attrs({ class: cx('table__row is-clickable', c.status === 'fail' && 'table__row--danger'), role: 'button', tabindex: 0, 'data-id': c.id, title: 'Bấm để xem từng bước' })}><span>${stBadge(c.status)}</span><span class="u-wrap"><b>${esc(c.id)}</b> ${esc(c.ten)}${c.err ? `<div class="case__why">${esc(c.err)}</div>` : ''}</span><span class="u-xs u-muted">${fmtMs(c.ms)}</span></div>`).join('');
    $('urRows').innerHTML = (job && job.error ? `<div class="uit-joberr">${alert('error', esc(job.error), 'alert')}</div>` : '') + (tot ? table({ cls: 'uit-res table--flush', head: ['Kết quả', 'Kịch bản', 'Thời gian'], rows, emptyText: 'Không có kịch bản ở trạng thái này.' }) : empty('Chưa chạy lượt nào.', 'play'));
    $('urLoi').innerHTML = U.coLoi ? `<a class="btn btn--sm" href="/reports/loi-ui/tong-hop-loi.html" target="_blank" rel="noopener" title="Lỗi của mọi lần chạy, kèm ảnh lúc lỗi. Nằm trong thư mục ketqua/loi-ui">${icon('external', 'btn__icon')}<span>Tổng hợp case lỗi</span></a>` : '';
    $('urHist').innerHTML = U.runs.length ? U.runs.map(r => `<div class="uit-item uit-item--static"><span class="u-xs u-muted">${esc(new Date(r.at).toLocaleTimeString('vi-VN'))}</span><span class="u-grow u-sm u-wrap"><b>${esc(r.label)}</b> <span class="t-pass">PASS ${r.totals.pass}</span> · <span class="t-fail">FAIL ${r.totals.fail}</span></span>${r.loi ? `<a class="btn btn--sm btn--ghost" href="${esc(r.loi.html)}" target="_blank" rel="noopener" title="Đã tự lưu ${r.loi.n} case lỗi kèm ảnh">Case lỗi</a>` : ''}
      <a class="btn btn--sm" href="${r.saved ? esc(r.saved.html) : '/api/ui/preview?run=' + r.id}" target="_blank" rel="noopener">HTML</a>${r.saved ? `<a class="btn btn--sm btn--ghost" href="${esc(r.saved.md)}" target="_blank" rel="noopener">MD</a>` : btn({ label: 'Lưu báo cáo', size: 'sm', variant: 'secondary', attrs: { 'data-save-ui': r.id } })}</div>`).join('') : empty('Chưa có lượt chạy.', 'history');
  }
  $('urHist').addEventListener('click', e => { const b = e.target.closest('[data-save-ui]'); if (b) saveRun(b.dataset.saveUi, b); });
  $('urStats').addEventListener('click', e => { const b = e.target.closest('[data-filter]'); if (b) { fil = b.dataset.filter; renderResult(); } });
  $('urRows').addEventListener('click', e => { const r = e.target.closest('[data-id]'); if (r) showCase(r.dataset.id); });
  $('urRows').addEventListener('keydown', e => { const r = e.target.closest('[data-id]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); showCase(r.dataset.id); } });
  async function showCase(id) {
    let c = job.cases.find(x => x.id === id); const done = !running() && U.runs.some(r => r.id === job.id);
    if (done) { const r = await call('/api/ui/result?run=' + job.id); if (!r.error) c = r.cases.find(x => x.id === id) || c; }
    const img = s => done && s.coAnh ? `<a href="/api/ui/anh?run=${job.id}&amp;id=${encodeURIComponent(id)}&amp;no=${encodeURIComponent(s.no)}" target="_blank" rel="noopener"><img class="uit-shot" loading="lazy" alt="Ảnh màn hình bước ${esc(s.no)}" src="/api/ui/anh?run=${job.id}&amp;id=${encodeURIComponent(id)}&amp;no=${encodeURIComponent(s.no)}"></a>` : '';
    drawer({ title: esc(c.id + ' – ' + c.ten), sub: stBadge(c.status) + `<span class="u-muted">${fmtMs(c.ms)}</span>`, html: `${c.mongMuon ? `<p class="u-sm"><b>Kết quả mong muốn:</b> ${esc(c.mongMuon)}</p>` : ''}${c.err ? alert('error', esc(c.err), 'alert') : ''}
      <ol class="uit-steps">${(c.steps || []).map(s => `<li class="uit-step uit-step--view is-${esc(s.status)}"><span class="uit-step__no">${esc(s.no)}</span><span class="u-wrap u-sm"><b>${esc(s.label)}</b>${s.key ? ` <code>${esc(s.key)}</code>` : ''}${s.gt ? ` ${esc(s.gt)}` : ''}</span><span class="u-xs u-muted">${fmtMs(s.ms)}</span>
        ${s.err || s.note || s.expected || s.coAnh ? `<div class="uit-step__msg ${s.status === 'fail' ? 'is-err' : ''}">${esc(s.err || s.note || (s.expected ? 'Mong muốn ' + s.expected + ', thực tế ' + s.actual : ''))}${img(s)}</div>` : ''}</li>`).join('') || empty('Chưa có bước nào chạy.')}</ol>
      ${(c.net || []).length ? code(c.net.map(n => `Bước ${n.buoc}: ${n.method} ${n.url} → ${n.http ? 'HTTP ' + n.http : 'không kết nối được'}\n${n.body}`).join('\n\n'), 'API bị lỗi trong lúc chạy') : ''}
      ${(c.console || []).length ? code(c.console.join('\n'), 'Lỗi console trình duyệt') : ''}` });
  }

  /* ---------------- sự kiện trực tiếp ---------------- */
  let rt = null; const soon = () => { if (!rt) rt = setTimeout(() => { rt = null; if (!U) return; renderResult(); renderRunList(); renderNav(); refreshSteps(); }, 150); };
  window.addEventListener('tool-event', ({ detail: m }) => {
    if (m.t === 'ui-lost') { lost = true; if (U) renderActs(); return; }
    if (m.t === 'ui-reconnect') { lost = false; load(); return; } if (!U) return;
    const c = job && job.cases.find(x => x.id === (m.t === 'ui-case' ? m.c.id : m.id));
    if (m.t === 'ui-job') { job = m.job; renderRun(); renderNav(); }
    else if (m.t === 'ui-case' && c) { Object.assign(c, m.c, { steps: m.c.status === 'running' ? [] : c.steps }); soon(); }
    else if (m.t === 'ui-step' && c) { if (m.s.no === '1' && m.s.status === 'running') c.steps = []; const i = c.steps.findIndex(s => s.no === m.s.no); if (i < 0) c.steps.push(m.s); else c.steps[i] = m.s; $('urLive').textContent = `${c.id} · bước ${m.s.no}: ${m.s.label} ${m.s.key || ''}`; soon(); }
    else if (m.t === 'ui-log') $('urLive').textContent = m.msg;
    else if (m.t === 'ui-done') { job = m.job; $('urLive').textContent = ''; const f = job.cases.filter(x => x.status === 'fail').length; if (E && E.trial === job.id) renderEditor(); load();
      toast(job.status === 'error' ? job.error : job.status === 'stopped' ? 'Đã dừng lượt chạy UI.' : f ? `Chạy UI xong: ${f} kịch bản FAIL${U.caiDat.luuLoi ? ', đã tự lưu kèm ảnh ở Tổng hợp case lỗi' : ''}.` : 'Chạy UI xong, tất cả PASS.', job.status === 'error' || f ? 'error' : 'success', 9000); }
    else if (m.t === 'ui-loi') toast('Không tự lưu được case lỗi ra file: ' + m.error, 'error', 12000);
    else if (m.t === 'ui-pick') onPick(m.d);
    else if (m.t === 'ui-key-saved') { lastPick = m.n ? `Đã lưu ${m.n} key từ màn vừa quét.` : 'Đã lưu key ' + m.key + '.'; toast(lastPick, 'success'); load(); }
    else if (m.t === 'ui-picker') { U.picker.open = m.open; renderPick(); }
    else if (m.t === 'ui-install') toast(m.msg, m.ok ? 'success' : 'error', 12000);
  });
  window.addEventListener('tool-route', ({ detail: r }) => { if (r.startsWith('ui-') && !U) load(); });
})();
