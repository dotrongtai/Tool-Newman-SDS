/* =====================================================================
   Component dùng chung – mỗi hàm trả về chuỗi HTML (đã escape dữ liệu).
   Thêm component mới: viết một hàm nhận object tham số, dùng esc() cho
   mọi dữ liệu người dùng / server, dùng class trong ui/styles.css.
   Dùng: C.btn({ label, icon, variant, size, tip }), C.badge('pass'), C.icon('play'), ...
   ===================================================================== */
(function (global) {
  'use strict';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // attrs({ id: 'a', disabled: true, title: null }) -> 'id="a" disabled'
  const attrs = o => Object.entries(o || {})
    .filter(([, v]) => v !== false && v !== null && v !== undefined)
    .map(([k, v]) => v === true ? k : `${k}="${esc(v)}"`).join(' ');
  const cx = (...a) => a.flat().filter(Boolean).join(' ');

  const STATUS = {
    pass: 'PASS', fail: 'FAIL', skip: 'BỎ QUA', probe: 'THĂM DÒ', running: 'ĐANG CHẠY',
    'no-test': 'KHÔNG TEST', idle: 'CHƯA CHẠY', warn: 'CHÚ Ý', info: 'THÔNG TIN',
  };

  const fmtMs = ms => { if (ms == null) return ''; if (ms < 1000) return Math.round(ms) + 'ms'; const s = Math.round(ms / 1000); return s < 60 ? s + 's' : Math.floor(s / 60) + 'm' + String(s % 60).padStart(2, '0') + 's'; };
  const fmtSize = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB';

  /* Icon SVG nội tuyến (nét 24×24, màu theo currentColor) – thêm icon: thêm một dòng vào ICONS */
  const ICONS = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    env: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    play: '<path d="M7 5v14l11-7z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    report: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    save: '<path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v6h8V3M7 21v-7h10v7"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    flask: '<path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/><path d="M7 15h10"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    warn: '<path d="M12 5v9M12 19h0"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
    steps: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
    alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h0"/>',
  };
  const icon = (name, cls = '') => `<svg class="${cx('icon', cls)}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;

  /** Nút. variant: primary | secondary | danger | ghost | (mặc định); size: sm | lg; icon: tên trong ICONS; tip: tooltip */
  function btn({ label = '', icon: ic = '', variant = '', size = '', tip = '', id, block, disabled, disabledReason, cls = '', attrs: extra = {} } = {}) {
    const title = disabled && disabledReason ? disabledReason : tip || null;
    const i = ic ? icon(ic, 'btn__icon') : '';
    return `<button type="button" ${attrs({
      id, class: cx('btn', variant && 'btn--' + variant, size && 'btn--' + size, block && 'btn--block', !label && 'btn--icon', cls),
      title, 'data-tip': !label && tip ? tip : null, 'aria-label': !label ? tip || null : null, disabled, ...extra,
    })}>${i}${label ? `<span>${esc(label)}</span>` : ''}</button>`;
  }

  /** Badge trạng thái: badge('pass') hoặc badge('warn', 'tuỳ chọn') */
  const badge = (tone, text, tip) => `<span ${attrs({ class: cx('badge', 'badge--' + tone), title: tip || null })}>${esc(text || STATUS[tone] || tone)}</span>`;
  /** Badge HTTP method màu theo loại: GET xanh lá, POST cam, PUT xanh dương, PATCH tím, DELETE đỏ */
  const method = m => m ? `<span class="method method--${esc(String(m).toLowerCase())}">${esc(String(m).toUpperCase())}</span>` : '<span class="method">—</span>';
  /** Mã HTTP: 2xx xanh, 4xx cam, 5xx đỏ */
  const http = code => code ? `<span class="http http--${String(code)[0]}xx">${esc(code)}</span>` : '<span class="u-muted">—</span>';
  /** Chấm trạng thái nhỏ */
  const dot = tone => `<span class="dot dot--${esc(tone)}" aria-hidden="true"></span>`;

  /** Hộp thông báo: alert('warn', html, icon) – html đã được escape từ trước */
  const alert = (tone, html, ic) => `<div class="alert alert--${esc(tone)}" role="${tone === 'error' ? 'alert' : 'status'}">${ic ? icon(ic, 'alert__icon') : ''}<div class="u-wrap">${html}</div></div>`;

  const empty = (text, ic = 'flask', action = '') => `<div class="empty-state">${icon(ic, 'empty-state__icon')}<span>${esc(text)}</span>${action}</div>`;

  /** Tìm / lọc không ra kết quả: câu báo + nút Xoá lọc của thanh lọc có ô tìm id (xem filterBar) */
  const noMatch = (text, id) => empty(text, 'search', btn({ label: 'Xoá lọc', icon: 'x', size: 'sm', attrs: { 'data-clear': id } }));

  /** Đang tải: nói rõ đang làm gì, đặt ở đúng vùng dữ liệu */
  const loading = text => `<div class="empty-state" role="status"><span class="spinner" aria-hidden="true"></span><span>${esc(text)}</span></div>`;

  /** Khung lỗi tại chỗ: errorBox({ title, msg, fix, retry, action }) – retry là việc làm lại, trang bắt qua [data-retry] */
  const errorBox = ({ title, msg = '', fix = '', retry = '', action = '' }) => `<div class="region-error">${alert('error', `<b>${esc(title)}</b> ${esc(msg)}${fix ? `<div>${esc(fix)}</div>` : ''}
    ${retry || action ? `<div class="alert__acts">${retry ? btn({ label: 'Thử lại', icon: 'refresh', size: 'sm', attrs: { 'data-retry': retry } }) : ''}${action}</div>` : ''}`, 'alert')}</div>`;
  /** Vùng phụ cùng trang với khung lỗi: chỉ ghi ngắn, không lặp lại nguyên nhân */
  const notLoaded = () => '<p class="region-note">Chưa tải được dữ liệu.</p>';

  /** Ô số liệu (dashboard) – không bấm được */
  const kpi = ({ label, value, sub = '', tone = '', ic = '' }) =>
    `<div class="${cx('kpi', tone && 'kpi--' + tone)}">${ic ? `<span class="kpi__icon">${icon(ic)}</span>` : ''}<div class="kpi__body"><span class="kpi__label">${esc(label)}</span><span class="kpi__value">${esc(value)}</span>${sub ? `<span class="kpi__sub">${esc(sub)}</span>` : ''}</div></div>`;

  /** Ô số liệu bấm để lọc (runner) */
  const stat = ({ key, label, value, active, hasValue }) =>
    `<button type="button" ${attrs({ class: cx('stat', 'stat--' + key, active && 'is-active', hasValue && 'has-value'), 'data-filter': key, 'aria-pressed': active ? 'true' : 'false', title: 'Lọc: ' + label })}>
      <span class="stat__label">${esc(label)}</span><span class="stat__value">${esc(value)}</span></button>`;

  const chip = ({ label, count, active, value, tip, tone }) =>
    `<button type="button" ${attrs({ class: cx('chip', tone && 'chip--' + tone, active && 'is-active'), 'data-value': value, title: tip || null, 'aria-pressed': active ? 'true' : 'false' })}>${esc(label)}${count != null ? ` · ${esc(count)}` : ''}</button>`;

  const totals = t => `<span class="t-pass">PASS ${t.pass || 0}</span> · <span class="t-fail">FAIL ${t.fail || 0}</span> · <span class="t-skip">BỎ QUA ${t.skip || 0}</span> · <span class="t-probe">THĂM DÒ ${t.probe || 0}</span>`;

  /** Thanh tỉ lệ nhỏ PASS/FAIL/BỎ QUA/THĂM DÒ */
  function miniBar(t) {
    const n = (t.pass || 0) + (t.fail || 0) + (t.skip || 0) + (t.probe || 0); if (!n) return '<div class="minibar"></div>';
    const w = k => ((t[k] || 0) / n * 100).toFixed(2) + '%';
    return `<div class="minibar" title="PASS ${t.pass || 0} · FAIL ${t.fail || 0} · BỎ QUA ${t.skip || 0} · THĂM DÒ ${t.probe || 0}"><i class="bg-pass" style="width:${w('pass')}"></i><i class="bg-fail" style="width:${w('fail')}"></i><i class="bg-skip" style="width:${w('skip')}"></i><i class="bg-probe" style="width:${w('probe')}"></i></div>`;
  }

  /** Biểu đồ donut SVG thuần: donut({ pass, fail, skip, probe }, 'nhãn giữa') */
  function donut(t, center = '') {
    const parts = [['pass', t.pass || 0], ['fail', t.fail || 0], ['skip', t.skip || 0], ['probe', t.probe || 0]];
    const n = parts.reduce((a, p) => a + p[1], 0), R = 15.9155; let off = 25, arcs = '';
    if (n) parts.forEach(([k, v]) => { if (!v) return; const p = v / n * 100; arcs += `<circle class="donut__arc stroke-${k}" cx="21" cy="21" r="${R}" stroke-dasharray="${p.toFixed(3)} ${(100 - p).toFixed(3)}" stroke-dashoffset="${off.toFixed(3)}"><title>${esc(STATUS[k])}: ${v}</title></circle>`; off -= p; });
    return `<svg class="donut" viewBox="0 0 42 42" role="img" aria-label="Tỉ lệ kết quả"><circle class="donut__track" cx="21" cy="21" r="${R}"/>${arcs}<text x="21" y="21" class="donut__text">${esc(center)}</text><text x="21" y="26.5" class="donut__sub">${n ? 'tỉ lệ pass' : 'chưa chạy'}</text></svg>`;
  }

  const legend = t => `<ul class="legend">${[['pass', 'PASS'], ['fail', 'FAIL'], ['skip', 'BỎ QUA'], ['probe', 'THĂM DÒ']].map(([k, l]) => `<li><span class="legend__sw bg-${k}"></span>${l}<b>${t[k] || 0}</b></li>`).join('')}</ul>`;

  /** Bảng: table({ cls, head: ['Cột 1', ...], rows: html, emptyText }) – cột đặt bằng biến CSS --cols trong class */
  const table = ({ cls = '', head = [], rows = '', emptyText = 'Không có dữ liệu.', none = '', id }) =>
    `<div class="table ${esc(cls)}"><div class="table__scroll">${head.length ? `<div class="table__head" role="row">${head.map(h => `<span role="columnheader">${esc(h)}</span>`).join('')}</div>` : ''}<div ${attrs({ id })} role="rowgroup">${rows || none || empty(emptyText)}</div></div></div>`;

  /** Khối code đơn sắc, tự định dạng JSON nếu được */
  function code(text, label = '') {
    let t = String(text ?? ''); try { if (/^\s*[{[]/.test(t)) t = JSON.stringify(JSON.parse(t), null, 2); } catch (e) {}
    return `<div class="code">${label ? `<div class="code__label">${esc(label)}</div>` : ''}<pre><code>${esc(t || '(trống)')}</code></pre></div>`;
  }

  /* ---------------- component riêng của tool ---------------- */

  /** Một dòng biến kiểu key / value */
  function varRow(f) {
    const status = f.has ? badge('pass', 'Đã có') : f.required ? badge('fail', 'Cần nhập') : badge('idle', 'Tuỳ chọn');
    const ph = f.secret ? (f.has ? '•••••• đã có – để trống nếu giữ nguyên' : 'nhập ' + f.label.toLowerCase()) : (f.required ? 'bắt buộc' : 'để trống nếu không dùng');
    const id = 'v_' + f.key.replace(/[^\w-]/g, '_');
    const meta = [f.label !== f.key ? f.label : '', f.why].filter(Boolean).join(' · ');
    const input = `<input ${attrs({ id, class: cx('input', 'input--mono', !f.has && f.required && 'input--invalid'), type: f.secret ? 'password' : 'text', 'data-k': f.key,
      autocomplete: f.secret ? 'new-password' : 'off', value: f.secret ? '' : f.value, placeholder: ph, 'aria-describedby': id + '_use', spellcheck: 'false' })}>`;
    return `<div class="${cx('table__row', !f.has && f.required && 'table__row--need')}" role="row" data-need="${!f.has && f.required ? 1 : 0}">
      <div class="var__name"><label class="var__key" for="${esc(id)}">${f.secret ? icon('lock', 'var__lock') : ''}${esc(f.key)}</label><div class="var__meta">${esc(meta)}</div></div>
      <div class="var__input">${f.secret ? `<div class="input-group">${input}${btn({ icon: 'eye', tip: 'Hiện / ẩn giá trị đang gõ', size: 'sm', variant: 'ghost', cls: 'input-group__btn', attrs: { 'data-reveal': id } })}</div>` : input}</div>
      <div class="var__use" id="${esc(id)}_use" title="${esc(f.usedIn)}"><span class="table__cell-label">Dùng ở</span>${esc(f.usedIn || '—')}${f.useCount > 1 ? ` <span class="u-muted">(+${f.useCount - 1})</span>` : ''}</div>
      <div class="var__status">${status}</div></div>`;
  }

  /** Một dòng folder; selectable=true thì có checkbox chọn chạy; toggle=true/false thì có công tắc "Chạy mặc định" (chỉ folder cấp 1) */
  function folderItem(f, done, checked, selectable = true, toggle) {
    const tag = done ? badge(done.totals.fail ? 'fail' : 'pass', done.totals.fail ? 'FAIL ' + done.totals.fail : 'Đã chạy', 'Lần chạy lúc ' + (done.at || '')) : '';
    const inner = `${selectable ? `<input ${attrs({ type: 'checkbox', value: f.name, disabled: !!f.setup, checked: !!checked, 'data-parent': f.parent || '' })}>` : icon('folder', 'tree__icon')}
      <span class="tree__name">${esc(f.name)}</span>
      <span class="tree__tags">${f.setup && toggle === undefined ? badge('info', 'Chuẩn bị', 'Folder chuẩn bị – chạy bằng nút "Chạy folder chuẩn bị"') : ''}${tag}<span class="tree__count" title="Số case">${esc(f.cases)}</span>
        ${toggle !== undefined && !f.depth ? `<label class="switch" title="Bật: folder này chạy trước mọi lượt (đăng nhập, chuẩn bị dữ liệu)"><input type="checkbox" role="switch" data-def="${esc(f.name)}" ${toggle ? 'checked' : ''}><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Folder chuẩn bị</span></label>` : ''}</span>`;
    return selectable
      ? `<label ${attrs({ class: cx('tree__item', f.depth && 'tree__item--sub', f.setup && 'tree__item--setup', done && 'tree__item--done'), title: f.setup ? 'Folder chuẩn bị – chạy bằng nút "Chạy folder chuẩn bị" trên thanh trên' : f.name, 'data-name': f.name })}>${inner}</label>`
      : `<div ${attrs({ class: cx('tree__item', 'tree__item--static', f.depth && 'tree__item--sub'), title: f.name, 'data-name': f.name })}>${inner}</div>`;
  }

  /** Danh sách folder chạy mặc định có nút lên / xuống / bỏ (data-act + data-i) */
  const defaultList = list => list.length ? `<ol class="deflist">${list.map((n, i) => `<li class="deflist__item"><span class="deflist__no">${i + 1}</span><span class="u-wrap u-grow">${esc(n)}</span>
      <span class="deflist__acts">${btn({ icon: 'chevron', tip: 'Chạy sớm hơn', size: 'sm', variant: 'ghost', cls: 'is-up', disabled: i === 0, attrs: { 'data-act': 'up', 'data-i': i } })}${btn({ icon: 'chevron', tip: 'Chạy muộn hơn', size: 'sm', variant: 'ghost', cls: 'is-down', disabled: i === list.length - 1, attrs: { 'data-act': 'down', 'data-i': i } })}${btn({ icon: 'x', tip: 'Bỏ khỏi danh sách folder chuẩn bị', size: 'sm', variant: 'ghost', attrs: { 'data-act': 'del', 'data-i': i } })}</span></li>`).join('')}</ol>`
    : empty('Không có folder chuẩn bị – mỗi lượt chạy dùng thẳng environment và biến đã nhập. Bật công tắc "Folder chuẩn bị" ở cây folder để thêm.', 'folder');

  /** Gợi ý kiểm tra trong chi tiết case FAIL (cause do tool đoán, báo cáo cũ không có) */
  const causeBox = n => n ? alert('info', `<b>Có thể do: ${esc(n.ten)}.</b> Cách kiểm tra: ${esc(n.cach)}
    <div class="u-muted u-xs">Tool đoán theo quy tắc, hãy xem request / response để chắc chắn.</div>`, 'search') : '';

  /** Một dòng case trong bảng kết quả (bấm mở panel chi tiết) */
  function caseRow(c, selected) {
    const bad = c.status === 'fail';
    const nn = bad && c.cause ? ' ' + badge('info', c.cause.ten, 'Nguyên nhân có thể, tool đoán theo quy tắc. Bấm để xem cách kiểm tra') : '';
    const why = c.err && (bad || c.status === 'skip') ? `<div class="case__why">${esc(c.err)}</div>` : '';
    return `<div ${attrs({ class: cx('table__row', 'is-clickable', bad && 'table__row--danger', selected && 'is-selected'), 'data-k': c.key, tabindex: 0, role: 'row', title: 'Bấm để xem request / response' })}>
      <span>${badge(c.status === 'no-test' ? 'idle' : c.status, STATUS[c.status])}</span>
      <span>${method(c.method)}</span>
      <span class="u-wrap"><span class="case__code">${esc(c.code)}</span> ${esc(c.name.replace(c.code, '').trim())}${nn}<div class="u-muted u-xs u-ellipsis">${esc(c.folder)}</div>${why}</span>
      <span class="case__http">${http(c.http)}</span>
      <span class="case__time u-muted u-xs">${fmtMs(c.ms)}</span></div>`;
  }

  /** Tên lượt chạy để hiển thị (lượt chuẩn bị được lưu với nhãn SETUP) */
  const runLabel = x => (x.label === 'SETUP' ? 'Folder chuẩn bị' : x.label);

  /** Một dòng kết quả phiên này */
  function historyRow(x) {
    const t = x.totals || {}, link = x.saved ? x.saved.html : x.html;
    return `<div class="table__row" role="row">
      <span class="u-xs u-muted">${esc(x.at)}</span>
      <span class="u-wrap"><b>${esc(runLabel(x))}</b>${x.stopped ? ' ' + badge('skip', 'đã dừng') : ''}${x.compare && x.compare.newFail ? ' ' + badge('fail', x.compare.newFail + ' mới FAIL') : ''}${x.compare && x.compare.fixed ? ' ' + badge('pass', x.compare.fixed + ' hết lỗi') : ''}${x.chuaCoMoc && !x.saved ? '<div class="u-xs u-muted">Chưa có lần lưu nào của các case này trên environment này để so</div>' : ''}</span>
      <span class="hist__bar">${miniBar(t)}<span class="u-xs">${totals(t)}</span></span>
      <span class="u-xs u-muted">${fmtMs(x.ms)}</span>
      <span class="row row--end">${link ? `<a class="btn btn--sm" href="${esc(link)}" target="_blank" rel="noopener" title="Mở báo cáo HTML trong tab mới">${icon('external', 'btn__icon')}<span>HTML</span></a>` : ''}
        ${x.saved ? `<a class="btn btn--sm btn--ghost" href="/reports/${esc(encodeURIComponent(x.saved.md))}" target="_blank" rel="noopener" title="Mở báo cáo Markdown (dán Jira / gửi Claude)">MD</a>` : btn({ label: 'Lưu báo cáo', icon: 'save', size: 'sm', variant: 'secondary', tip: 'Ghi báo cáo vào thư mục ketqua', attrs: { 'data-save': x.id } })}</span></div>`;
  }

  /** Một dòng báo cáo đã lưu (thư mục ketqua) */
  const reportRow = r => `<div class="table__row" role="row">
      <span>${icon('report', 'tree__icon')}</span><span class="u-wrap u-mono u-sm">${esc(r.name)}</span>
      <span class="u-xs u-muted">${esc(new Date(r.at).toLocaleString('vi-VN'))}</span><span class="u-xs u-muted">${fmtSize(r.size)}</span>
      <span class="row row--end"><a class="btn btn--sm" href="${esc(r.url)}" target="_blank" rel="noopener" title="Mở trong tab mới">${icon('external', 'btn__icon')}<span>Mở</span></a></span></div>`;

  /* ---------------- toast / modal / drawer / loading (thao tác DOM) ---------------- */

  function toast(msg, tone = '', ms = 6000) {
    let st = document.querySelector('.toast-stack');
    if (!st) { st = document.createElement('div'); st.className = 'toast-stack'; st.setAttribute('aria-live', 'polite'); document.body.appendChild(st); }
    const el = document.createElement('div');
    el.className = cx('toast', tone && 'toast--' + tone); el.setAttribute('role', tone === 'error' ? 'alert' : 'status');
    el.innerHTML = `${icon(tone === 'error' ? 'alert' : tone === 'success' ? 'check' : 'bolt', 'toast__icon')}<span class="u-wrap">${esc(msg)}</span><button type="button" class="toast__close" aria-label="Đóng" title="Đóng">${icon('x')}</button>`;
    el.querySelector('button').onclick = () => el.remove();
    st.appendChild(el); while (st.children.length > 3) st.firstChild.remove();
    setTimeout(() => el.remove(), ms);
  }

  /** Thanh lọc quanh ô tìm có id: tự thêm nút "Xoá lọc", chỉ hiện khi đang tìm hoặc đang lọc.
      active(): còn bộ lọc khác đang bật không; reset(): trả các bộ lọc đó về mặc định; render(): vẽ lại danh sách.
      Gọi sync() trong hàm vẽ danh sách để nút ẩn / hiện đúng. */
  const filterBars = {};
  function filterBar(id, { active = () => false, reset = () => {}, render }) {
    const box = document.getElementById(id);
    box.closest('.search').insertAdjacentHTML('afterend', btn({ label: 'Xoá lọc', icon: 'x', size: 'sm', variant: 'ghost', cls: 'toolbar__clear', attrs: { 'data-clear': id, hidden: true } }));
    const nut = box.closest('.toolbar').querySelector('.toolbar__clear');
    const bar = { on: () => !!box.value.trim() || active(), sync: () => { nut.hidden = !bar.on(); }, clear: () => { box.value = ''; reset(); render(); bar.sync(); box.focus(); } };
    filterBars[id] = bar; return bar;
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-clear]'); if (b) filterBars[b.dataset.clear].clear(); });

  /** Hộp xác nhận: await confirmModal({ title, body, okLabel, danger }) -> true/false */
  function confirmModal({ title, body, okLabel = 'Đồng ý', cancelLabel = 'Huỷ', danger }) {
    return new Promise(resolve => {
      const prev = document.activeElement;
      const wrap = document.createElement('div');
      wrap.className = 'modal'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-labelledby', 'modalTitle');
      wrap.innerHTML = `<div class="modal__box"><h2 class="modal__title" id="modalTitle">${esc(title)}</h2><div class="u-muted">${esc(body)}</div>
        <div class="modal__actions">${btn({ label: cancelLabel, attrs: { 'data-act': 'no' } })}${btn({ label: okLabel, variant: danger ? 'danger' : 'primary', attrs: { 'data-act': 'yes' } })}</div></div>`;
      const close = v => { wrap.remove(); document.removeEventListener('keydown', onKey); if (prev && prev.focus) prev.focus(); resolve(v); };
      const onKey = e => { if (e.key === 'Escape') close(false); };
      wrap.addEventListener('click', e => { if (e.target === wrap) close(false); const a = e.target.closest('[data-act]'); if (a) close(a.dataset.act === 'yes'); });
      document.addEventListener('keydown', onKey);
      document.body.appendChild(wrap); wrap.querySelector('[data-act="yes"]').focus();
    });
  }

  /** Panel trượt bên phải: const d = drawer({ title, html }); d.set(html); d.close() */
  function drawer({ title = '', sub = '', html = '', onClose } = {}) {
    document.querySelectorAll('.drawer-wrap').forEach(x => x.remove());
    const prev = document.activeElement;
    const wrap = document.createElement('div'); wrap.className = 'drawer-wrap';
    wrap.innerHTML = `<div class="drawer__backdrop"></div><aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawerTitle">
      <header class="drawer__head"><div class="u-grow"><h2 class="drawer__title" id="drawerTitle">${title}</h2><div class="drawer__sub">${sub}</div></div>
      ${btn({ icon: 'x', tip: 'Đóng (Esc)', variant: 'ghost', attrs: { 'data-close': 1 } })}</header><div class="drawer__body">${html}</div></aside>`;
    const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); if (prev && prev.focus) prev.focus(); if (onClose) onClose(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    wrap.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target.classList.contains('drawer__backdrop')) close(); });
    document.addEventListener('keydown', onKey); document.body.appendChild(wrap); wrap.querySelector('[data-close]').focus();
    return { el: wrap, set: h => { wrap.querySelector('.drawer__body').innerHTML = h; }, close };
  }

  /** Tab: tabs([{ id, label, html }]) – bấm chuyển tab do initTabs() gắn sự kiện */
  const tabs = (list, name = 't') => `<div class="tabs" data-tabs="${esc(name)}"><div class="tabs__list" role="tablist">${list.map((t, i) =>
    `<button type="button" role="tab" class="tabs__tab ${i ? '' : 'is-active'}" aria-selected="${i ? 'false' : 'true'}" data-tab="${esc(t.id)}">${esc(t.label)}${t.count != null ? `<span class="tabs__count">${esc(t.count)}</span>` : ''}</button>`).join('')}</div>
    ${list.map((t, i) => `<div class="tabs__panel" role="tabpanel" data-panel="${esc(t.id)}" ${i ? 'hidden' : ''}>${t.html}</div>`).join('')}</div>`;
  function initTabs(root) {
    root.addEventListener('click', e => {
      const b = e.target.closest('.tabs__tab'); if (!b) return; const box = b.closest('.tabs');
      box.querySelectorAll('.tabs__tab').forEach(x => { const on = x === b; x.classList.toggle('is-active', on); x.setAttribute('aria-selected', on); });
      box.querySelectorAll('.tabs__panel').forEach(p => { p.hidden = p.dataset.panel !== b.dataset.tab; });
    });
  }

  /** Chạy fn trong lúc nút hiện spinner + bị khoá: await withLoading(button, () => fetch(...)) */
  async function withLoading(el, fn) {
    if (!el) return fn();
    el.classList.add('is-loading'); el.setAttribute('aria-busy', 'true'); const was = el.disabled; el.disabled = true;
    try { return await fn(); } finally { el.classList.remove('is-loading'); el.removeAttribute('aria-busy'); el.disabled = was; }
  }

  global.C = { esc, attrs, cx, fmtMs, fmtSize, STATUS, ICONS, icon, btn, badge, method, http, dot, alert, empty, noMatch, loading, errorBox, notLoaded, kpi, stat, chip, totals, miniBar, donut, legend, table, code,
    varRow, folderItem, defaultList, caseRow, causeBox, runLabel, historyRow, reportRow, toast, confirmModal, drawer, tabs, initTabs, filterBar, withLoading };
})(window);
