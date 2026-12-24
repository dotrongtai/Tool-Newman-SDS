/* =====================================================================
   Web app chạy test API: các trang Tổng quan · Collections · Environments & Biến ·
   Chạy test · Lịch sử · Báo cáo (hash route #/tên-trang).
   Chỉ gọi API của server.js; giao diện dựng bằng component trong components.js.
   ===================================================================== */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const { esc, icon, btn, badge, method, http, alert, empty, noMatch, filterBar, loading, errorBox, notLoaded, kpi, stat, chip, totals, donut, legend, table, code, tabs, initTabs,
    varRow, folderItem, defaultList, caseRow, causeBox, runLabel, historyRow, reportRow, toast, confirmModal, drawer, withLoading, fmtMs, STATUS } = window.C;
  // nút hiện spinner trong lúc gọi API, xong thì tính lại trạng thái bật/tắt của mọi nút
  const busy = (el, fn) => withLoading(el, fn).finally(() => buttons());

  const CHO_TOI_DA = 30000;   // đọc dữ liệu quá lâu thì báo lỗi, không để màn hình xoay mãi
  const loiGoi = e => e.name === 'TimeoutError' ? `Tool không trả lời sau ${CHO_TOI_DA / 1000} giây.` : 'Không gọi được tool (cửa sổ chay_test.bat đã đóng?).';
  const api = {
    get: u => fetch(u, { signal: AbortSignal.timeout(CHO_TOI_DA) }).then(r => r.json()).catch(e => ({ error: loiGoi(e) })),
    post: (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) })
      .then(r => r.json()).catch(e => ({ error: 'Không gọi được tool (cửa sổ chạy tool đã đóng?): ' + e.message })),
  };

  /* ---------------- icon cho phần HTML tĩnh ---------------- */
  function hydrateIcons(root = document) {
    root.querySelectorAll('[data-icon]').forEach(el => {
      const n = el.dataset.icon;
      if (el.className) { el.innerHTML = icon(n); el.removeAttribute('data-icon'); return; }
      el.outerHTML = icon(n, el.closest('.btn') ? 'btn__icon' : el.closest('.nav__item') ? 'nav__icon' : el.closest('.search') ? 'search__icon' : '');
    });
  }
  hydrateIcons();
  initTabs(document.body);

  /* ---------------- trạng thái ---------------- */
  let S = null, job = null, cases = new Map(), filter = 'all', folderFilter = '', causeFilter = '', varsSig = '', reports = null, repKind = '', selKey = '', logN = 0;
  let pf = {};   // kiểm tra trước khi chạy: { dang, setup, dau, loi, items }
  const running = () => !!(job && job.status === 'running');

  let lost = false, dangTai = false;   // lost: mất kết nối tới tool; dangTai: đang đọc /api/state

  // mỗi vùng dữ liệu: chữ hiện lúc đang tải. CHINH: vùng hiện khung lỗi kèm nút Thử lại, vùng còn lại chỉ ghi chú ngắn
  const VUNG = {
    kpis: 'Đang tải kết quả chạy gần nhất...', checklist: 'Đang tải trạng thái chuẩn bị...', recent: 'Đang tải các lần chạy...', donut: 'Đang tải tỉ lệ kết quả...', rows: 'Đang tải kết quả...',
    colTree: 'Đang tải cây folder...', defList: 'Đang tải folder chuẩn bị...', envInfo: 'Đang tải environment...', setupBody: 'Đang tải trạng thái...',
    varsMain: 'Đang tải danh sách biến...', tree: 'Đang tải danh sách folder...', hist: 'Đang tải kết quả phiên này...',
  };
  const CHINH = ['kpis', 'colTree', 'varsMain', 'tree', 'hist'];
  function veVung(msg) {   // msg trống: đang tải; có msg: tải lỗi
    const loi = errorBox({ title: 'Không tải được dữ liệu của tool.', msg, fix: 'Kiểm tra cửa sổ chay_test.bat còn mở rồi bấm Thử lại.', retry: 'state' });
    Object.entries(VUNG).forEach(([id, chu]) => {
      const h = !msg ? loading(chu) : CHINH.includes(id) ? loi : notLoaded();
      $(id).innerHTML = id === 'checklist' ? `<li>${h}</li>` : h;
    });
    varsSig = ''; $('moreVars').hidden = true;
  }
  async function load(el) {
    dangTai = true; if (!S) buttons();   // chưa có dữ liệu thì khoá các nút cần dữ liệu
    const cho = S ? 0 : setTimeout(() => veVung(''), 150);   // tải nhanh thì không nháy chữ "Đang tải"
    const s = await busy(el, () => api.get('/api/state')); clearTimeout(cho); dangTai = false;
    if (s.error) {
      if (S) toast('Không tải lại được: ' + s.error + ' Màn hình đang giữ dữ liệu cũ.', 'error', 12000); else veVung(s.error);
      buttons(); return false;
    }
    const dangNhap = bienDangNhap(); S = s; render(); traLaiBien(dangNhap);
    if (S.job) setJob(S.job); else if (job) xoaLuotChay(); else { renderRows(); renderStats(); renderDashboard(); }
    return true;
  }
  const THU_LAI = { state: load, files: el => docLaiFile(el), reports: el => loadReports(el), case: (el, key) => openCase(key), preflight: (el, loai) => kiemTra(el, loai === 'setup') };
  document.addEventListener('click', e => {
    const mo = e.target.closest('[data-open]'); if (mo) return $(mo.dataset.open).click();   // nút ở ô trống bấm hộ nút chính của trang
    const b = e.target.closest('[data-retry]'); if (!b) return;
    const i = b.dataset.retry.indexOf(':'), viec = i < 0 ? b.dataset.retry : b.dataset.retry.slice(0, i); if (THU_LAI[viec]) THU_LAI[viec](b, b.dataset.retry.slice(i + 1));
  });
  function render() { renderFileErrors(); renderDefaults(); renderFiles(); renderVars(); renderSetup(); renderTree(); renderHist(); renderNav(); renderDashboard(); renderOpts(); buttons(); }

  /* ---------------- điều hướng (hash route) ---------------- */
  const ROUTES = ['dashboard', 'collections', 'environments', 'runner', 'history', 'reports', 'ui-keys', 'ui-cases', 'ui-vars', 'ui-run'];
  const go = r => { if (location.hash !== '#/' + r) location.hash = '#/' + r; else route(); };
  function route() {
    const r = (location.hash.match(/^#\/([\w-]+)/) || [])[1];
    const cur = ROUTES.includes(r) ? r : 'dashboard';
    document.querySelectorAll('.page').forEach(p => { p.hidden = p.dataset.page !== cur; });
    document.querySelectorAll('.nav__item').forEach(a => { const on = a.dataset.route === cur; a.classList.toggle('is-active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.title = (document.querySelector(`.nav__item[data-route="${cur}"] .nav__label`) || {}).textContent + ' · EasyPOS API Runner';
    setMenu(false); $('content').scrollTop = 0; window.scrollTo(0, 0);
    if (cur === 'reports') loadReports();
    $('app').classList.toggle('is-uitest', cur.startsWith('ui-'));   // trang Test UI: ẩn collection / environment / Run của phần API trên thanh trên
    window.dispatchEvent(new CustomEvent('tool-route', { detail: cur }));
  }
  window.addEventListener('hashchange', route);
  const setMenu = on => { $('app').classList.toggle('is-menu-open', on); $('scrim').hidden = !on; $('btnMenu').setAttribute('aria-expanded', on); };
  $('btnMenu').onclick = () => setMenu(!$('app').classList.contains('is-menu-open'));
  $('scrim').onclick = () => setMenu(false);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('app').classList.contains('is-menu-open')) setMenu(false); });

  /* ---------------- file dữ liệu bị hỏng ---------------- */
  const loiFile = (...loai) => (S.fileErrors || []).find(x => loai.includes(x.loai));
  const fileChan = () => (S.fileErrors || []).find(x => x.chan);   // còn file này thì chưa chạy test được
  const lyDoFile = x => `File ${x.file} đang lỗi – xem khung báo lỗi ở đầu trang`;
  const CHO_FILE = 'Sửa file đang lỗi trước';
  const vungFileHong = x => `<div class="region-error">${alert('error', `Chưa đọc được file <b>${esc(x.file)}</b>. Cách sửa ở khung đầu trang.`, 'alert')}</div>`;
  function renderFileErrors() {
    const ds = S.fileErrors || [], mo = { collection: MO_COL, environment: MO_ENV, 'mat-khau': MO_ENV, bien: MO_ENV };
    const thuLai = btn({ label: 'Thử lại', icon: 'refresh', size: 'sm', attrs: { 'data-retry': 'files' } });
    const h = ds.map(x => alert(x.chan ? 'error' : 'warn',
      `<b>${esc(x.msg)}</b><div>${esc(x.cach)}</div><div class="alert__acts">${thuLai}${mo[x.loai] || ''}</div>`, 'alert')).join('');
    if ($('fileErrors').dataset.sig === h) return;   // không đọc lại cùng một lỗi mỗi lần vẽ
    $('fileErrors').dataset.sig = h; $('fileErrors').innerHTML = h;
  }

  /* ---------------- trạng thái từng phần (dùng chung cho menu, checklist) ---------------- */
  function parts() {
    const st = (S.setup || {}).status, block = S.missingSecrets.length, emptyReq = (S.emptyRequired || []).length, run = job && job.kind === 'run' ? job : null;
    return {
      files: S.collection && S.environment && !loiFile('collection', 'environment') ? 'ok' : 'bad',
      vars: loiFile('collection', 'environment') ? 'todo' : block ? 'bad' : emptyReq ? 'warn' : 'ok', block, emptyReq,
      setup: st === 'done' ? 'ok' : st === 'failed' ? 'warn' : st === 'running' ? 'run' : 'todo',
      run: run ? (running() ? 'run' : (run.totals || {}).fail ? 'warn' : 'ok') : 'todo',
    };
  }
  function renderNav() {
    $('m-reports').innerHTML = reports && reports.length ? `<span class="count">${reports.length}</span>` : '';
    if (!S) return;
    const p = parts(), top = S.folders.filter(f => !f.depth);
    $('m-collections').innerHTML = top.length ? `<span class="count">${top.length}</span>` : '';
    $('m-environments').innerHTML = p.block + p.emptyReq ? `<span class="count count--${p.block ? 'fail' : 'warn'}" title="Biến còn trống">${p.block + p.emptyReq}</span>` : (p.vars === 'ok' && S.environment ? icon('check', 'nav__ok') : '');
    $('m-runner').innerHTML = running() ? '<span class="spinner" title="Đang chạy"></span>' : job && job.kind === 'run' && (job.totals || {}).fail ? `<span class="count count--fail" title="Case FAIL">${job.totals.fail}</span>` : '';
    $('m-history').innerHTML = (S.history || []).length ? `<span class="count">${S.history.length}</span>` : '';
    const ei = S.envInfo || {};
    $('sbEnv').innerHTML = S.environment ? `<span class="envcard__label">Environment</span><b class="u-ellipsis" title="${esc(S.environment)}">${esc(S.envName || S.environment)}</b>
      ${ei.url_epos ? `<span class="u-mono u-ellipsis" title="${esc(ei.url_epos)}">${esc(ei.url_epos)}</span>` : ''}${ei.userID ? `<span class="u-ellipsis">${esc(ei.userID)}${ei.companyId ? ' · công ty ' + esc(ei.companyId) : ''}</span>` : ''}`
      : '<span class="envcard__label">Environment</span><a href="#/environments">Chưa chọn – import</a>';
    $('tbCol').textContent = S.collectionName || S.collection || 'Chưa có – import'; $('tbCol').title = S.collection || '';
  }

  /* ---------------- Tổng quan ---------------- */
  function lastRun() {
    if (job && job.kind === 'run') return { label: job.folders.join(' · '), t: Object.assign({}, job.totals), total: job.total, ms: (job.endedAt || Date.now()) - job.startedAt, live: running() };
    const h = (S.history || []).find(x => x.label !== 'SETUP');
    return h ? { label: h.label, t: h.totals || {}, total: null, ms: h.ms } : null;
  }
  function renderDashboard() {
    if (!S) return;
    const r = lastRun(), t = r ? r.t : {}, done = (t.pass || 0) + (t.fail || 0) + (t.skip || 0) + (t.probe || 0), rate = done ? Math.round((t.pass || 0) / done * 100) : null;
    const nCase = S.folders.filter(f => !f.depth && !f.setup).reduce((a, f) => a + f.cases, 0);
    $('kpis').innerHTML = [
      kpi({ label: 'Tổng case', value: r ? done + (r.total ? ' / ' + r.total : '') : nCase, sub: r ? 'lần chạy gần nhất' : 'trong collection', ic: 'flask' }),
      kpi({ label: 'PASS', value: r ? t.pass || 0 : '—', tone: 'pass', ic: 'check' }),
      kpi({ label: 'FAIL', value: r ? t.fail || 0 : '—', tone: 'fail', ic: 'x' }),
      kpi({ label: 'BỎ QUA', value: r ? t.skip || 0 : '—', tone: 'skip', ic: 'chevron' }),
      kpi({ label: 'THĂM DÒ', value: r ? t.probe || 0 : '—', tone: 'probe', ic: 'search' }),
      kpi({ label: 'Tỉ lệ pass', value: rate == null ? '—' : rate + '%', tone: rate == null ? '' : rate >= 90 ? 'pass' : rate >= 70 ? 'warn' : 'fail', ic: 'dashboard' }),
      kpi({ label: 'Thời gian', value: r ? fmtMs(r.ms) : '—', sub: r && r.live ? 'đang chạy...' : '', ic: 'history' }),
    ].join('');
    $('dashJob').textContent = r ? r.label : 'Chưa có lần chạy'; $('dashJob').title = r ? r.label : '';
    $('donut').innerHTML = donut(t, rate == null ? '—' : rate + '%') + legend(t);
    const p = parts(), mark = s => ({ ok: icon('check'), warn: icon('warn'), bad: icon('warn'), run: '<span class="spinner"></span>' }[s] || '');
    const hong = loiFile('collection', 'environment');
    const steps = [
      ['files', 'Import collection & environment', hong ? 'File đang lỗi: ' + esc(hong.file) : S.collection && S.environment ? `${esc(S.collectionName || S.collection)}` : 'Kéo thả file Postman export vào trang Collections', 'collections', 'Mở Collections'],
      ['vars', 'Điền biến', hong ? CHO_FILE : p.block ? 'Thiếu: ' + esc(S.missingSecrets.join(', ')) : p.emptyReq ? 'Còn trống: ' + esc(S.emptyRequired.join(', ')) : 'Đủ biến cần thiết', 'environments', 'Điền biến'],
      ['setup', 'Chạy folder chuẩn bị', hong ? CHO_FILE : !(S.defaultFolders || []).length ? 'Không có folder chuẩn bị – chạy thẳng' : { ok: 'Đã chạy xong – sẵn sàng chạy test', warn: 'Có lỗi – xem báo cáo', run: 'Đang chạy...' }[p.setup] || esc(S.defaultFolders.map(x => x.split(' ')[0]).join(' → ')), 'collections', 'Chọn folder'],
      ['run', 'Chọn folder và chạy', { ok: 'Lần chạy gần nhất không có FAIL', warn: 'Lần chạy gần nhất có FAIL', run: 'Đang chạy...' }[p.run] || 'Chọn folder ở trang Chạy test', 'runner', 'Mở Chạy test'],
    ];
    $('checklist').innerHTML = steps.map(([k, title, sub, to, label], i) => { const s = p[k]; return `<li class="checklist__item is-${s}">
      <span class="checklist__mark">${mark(s) || i + 1}</span><span class="checklist__text"><b>${title}</b><span class="u-wrap">${sub}</span></span>
      <a class="btn btn--sm ${s === 'ok' ? 'btn--ghost' : 'btn--secondary'}" href="#/${to}">${esc(label)}${icon('chevron', 'btn__icon')}</a></li>`; }).join('');
    const h = (S.history || []).slice(0, 5);
    $('recent').innerHTML = h.length ? table({ cls: 'hist table--flush', head: ['Thời gian', 'Lượt chạy', 'Kết quả', 'Thời lượng', ''], rows: h.map(historyRow).join('') }) : empty('Chưa có lần chạy nào.', 'history', MO_CHAY);
  }

  const nutImport = (loai, moNut) => btn({ label: 'Import ' + loai, icon: 'upload', size: 'sm', variant: 'secondary', attrs: { 'data-open': moNut } });
  const MO_COL = '<a class="btn btn--sm btn--secondary" href="#/collections">Mở Collections</a>';
  const MO_ENV = '<a class="btn btn--sm btn--secondary" href="#/environments">Mở Environments</a>';
  const MO_CHAY = '<a class="btn btn--sm btn--secondary" href="#/runner">Mở Chạy test</a>';

  /* ---------------- Collections ---------------- */
  function renderFiles() {
    const opt = (list, cur, none) => (list.length ? '' : `<option value="">${none}</option>`) + list.map(f => `<option ${f === cur ? 'selected' : ''} value="${esc(f)}">${esc(f)}</option>`).join('');
    $('selCol').innerHTML = opt(S.files.collections, S.collection, '(chưa có – bấm Import)'); $('selEnv').innerHTML = opt(S.files.environments, S.environment, '(chưa có environment)');
    $('selCol').title = S.collection || ''; $('selEnv').title = S.environment || 'Chọn environment dùng để chạy';
    const top = S.folders.filter(f => !f.depth), nCase = top.reduce((a, f) => a + f.cases, 0);
    const colHong = loiFile('collection');
    $('colInfo').textContent = colHong ? 'File này đang lỗi, chọn file khác hoặc import lại.' : S.collection ? `${S.collectionName ? S.collectionName + ' · ' : ''}${top.length} folder · ${nCase} case` : 'Chưa có collection.';
    $('colCount').textContent = S.collection ? `${top.length} folder · ${nCase} case` : '';
    $('colTree').innerHTML = S.folders.map(f => folderItem(Object.assign({}, f, { setup: isDraftDef(f) }), doneInfo(f), false, false, draft.includes(f.name))).join('') || (colHong ? vungFileHong(colHong)
      : empty('Chưa có collection. Import file, hoặc kéo thả file vào ô bên cạnh.', 'folder', nutImport('collection', 'btnImpCol')));
    veCol();
    const ei = S.envInfo || {};
    $('envInfo').innerHTML = S.environment ? [['File', S.environment], ['Tên', S.envName], ['Base URL', ei.url_epos], ['Tài khoản', ei.userID], ['Công ty', ei.companyId]]
      .filter(x => x[1]).map(([k, v]) => `<span>${k}</span><span class="${k === 'Base URL' || k === 'File' ? 'u-mono' : ''}">${esc(v)}</span>`).join('') : '<span>Environment</span><span>Chưa có – bấm Import environment.</span>';
  }
  // lọc cây folder theo chữ: giữ folder khớp và folder cha của nó
  function filterTree(box, q) {
    if (!S) return; q = (q || '').trim().toLowerCase(); const items = [...box.querySelectorAll('.tree__item')];
    const hit = new Set(items.filter(i => !q || i.dataset.name.toLowerCase().includes(q)).map(i => i.dataset.name));
    if (q) S.folders.forEach(f => { if (f.parent && hit.has(f.name)) hit.add(f.parent); if (f.parent && hit.has(f.parent) && f.parent.toLowerCase().includes(q)) hit.add(f.name); });
    items.forEach(i => { i.hidden = !hit.has(i.dataset.name); });
    const none = box.querySelector('.tree__none'); if (none) none.remove();
    if (q && items.length && !hit.size) box.insertAdjacentHTML('beforeend', `<div class="tree__none">${noMatch('Không có folder khớp.', box === $('tree') ? 'treeSearch' : 'colSearch')}</div>`);
    (box === $('tree') ? locTree : locCol).sync();
  }
  const veCol = () => filterTree($('colTree'), $('colSearch').value), veTree = () => filterTree($('tree'), $('treeSearch').value);
  const locCol = filterBar('colSearch', { render: veCol }), locTree = filterBar('treeSearch', { render: veTree });
  $('colSearch').oninput = veCol; $('treeSearch').oninput = veTree;

  /* ---------------- Folder chạy mặc định (bản nháp → Lưu) ---------------- */
  let draft = [], dirty = false;
  const isDraftDef = f => draft.includes(f.name) || (!!f.parent && draft.includes(f.parent));
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  function renderDefaults() {
    if (!dirty) draft = (S.defaultFolders || []).slice();
    $('defList').innerHTML = loiFile('collection') ? notLoaded() : defaultList(draft);
    $('defBadge').innerHTML = (S.defaultFolders || []).length ? badge('info', S.defaultFolders.length + ' folder') : badge('idle', 'Chưa chọn');
    const st = $('defStatus'); st.classList.toggle('is-dirty', dirty);
    st.textContent = dirty ? 'Chưa lưu thay đổi' : (draft.length ? draft.length + ' folder' : 'Trống – chạy thẳng');
    const r = running();
    setDisabled($('btnDefSave'), r || !dirty || !S.collection, r ? 'Đang chạy – đợi xong hoặc bấm Dừng' : 'Chưa có thay đổi');
    setDisabled($('btnDefReset'), r || !draft.length, r ? 'Đang chạy – đợi xong hoặc bấm Dừng' : 'Danh sách đang trống');
  }
  function setDraft(list) {
    draft = list; dirty = !same(draft, S.defaultFolders || []);
    renderDefaults(); renderFiles();
  }
  $('colTree').addEventListener('change', e => {
    const i = e.target; if (!i.matches('[data-def]')) return; const n = i.dataset.def;
    setDraft(i.checked ? draft.filter(x => x !== n).concat(n) : draft.filter(x => x !== n));
    const again = $('colTree').querySelector(`[data-def="${CSS.escape(n)}"]`); if (again) again.focus();
  });
  $('defList').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; const i = +b.dataset.i, l = draft.slice();
    if (b.dataset.act === 'del') l.splice(i, 1);
    else { const j = b.dataset.act === 'up' ? i - 1 : i + 1; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; }
    setDraft(l);
    const nb = $('defList').querySelector(`[data-act="${b.dataset.act}"][data-i="${b.dataset.act === 'up' ? i - 1 : b.dataset.act === 'down' ? i + 1 : i}"]`); if (nb && !nb.disabled) nb.focus();
  });
  async function saveDefaults(body, el, msg) {
    const r = await busy(el, () => api.post('/api/default-folders', body)); if (r.error) return toast(r.error, 'error');
    S = r; dirty = false; render(); toast(msg, 'success');
  }
  $('btnDefSave').onclick = e => saveDefaults({ folders: draft }, e.currentTarget, draft.length ? 'Đã lưu folder chuẩn bị. Bấm "Chạy folder chuẩn bị" trước khi chạy test.' : 'Đã lưu: không có folder chuẩn bị – bấm Chạy là chạy thẳng.');
  $('btnDefReset').onclick = () => { setDraft([]); toast('Đã bỏ chọn tất cả – bấm Lưu để áp dụng.'); };

  /* ---------------- Environments & Biến ---------------- */
  // chữ người dùng gõ mà chưa lưu: giữ lại khi tool tự tải lại dữ liệu
  const oBien = () => [...$('page-environments').querySelectorAll('input[data-k]')];
  const bienDangNhap = () => oBien().filter(i => i.value !== i.defaultValue).map(i => ({ k: i.dataset.k, v: i.value, focus: i === document.activeElement }));
  const traLaiBien = ds => ds.forEach(x => { const i = oBien().find(o => o.dataset.k === x.k); if (!i) return; i.value = x.v; if (x.focus) i.focus(); });
  function renderVars() {
    const f = S.fields || [], main = f.filter(x => x.group === 'main'), other = f.filter(x => x.group === 'other');
    const block = S.missingSecrets.length, emptyReq = (S.emptyRequired || []).length;
    $('varSum').innerHTML = !S.collection || !S.environment || loiFile('collection', 'environment') ? '' : block + emptyReq ? badge(block ? 'fail' : 'warn', `${block + emptyReq} biến còn trống`) : badge('pass', 'Đủ biến');
    const fHong = loiFile('collection', 'environment');
    const sig = (fHong ? fHong.file : '') + '|' + S.environment + '|' + S.collection + '|' + f.map(x => x.key + (x.has ? 1 : 0) + (x.secret ? '' : x.value)).join(',');
    if (sig !== varsSig) {   // chỉ dựng lại form khi danh sách biến đổi → không mất chữ đang gõ
      varsSig = sig;
      const head = ['Biến', 'Giá trị', 'Dùng lần đầu ở', 'Trạng thái'];
      $('varsMain').innerHTML = fHong ? vungFileHong(fHong) : !S.collection || !S.environment
        ? empty('Import collection và environment trước, tool sẽ tự liệt kê biến cần điền.', 'env', S.collection ? nutImport('environment', 'btnImpEnv') : MO_COL)
        : table({ cls: 'vars table--flush', head, rows: main.map(varRow).join(''), emptyText: 'Collection không cần nhập thêm biến nào.' });
      $('varsOther').innerHTML = table({ cls: 'vars table--flush', head, rows: other.map(varRow).join('') });
      $('moreSum').textContent = `Biến khác collection dùng, đã có giá trị trong environment (${other.length})`;
      $('moreVars').hidden = !other.length;
      filterVars();
    }
    const w = [];
    if (block) w.push(alert('error', `Thiếu <b>${S.missingSecrets.map(esc).join(', ')}</b> – chưa chạy folder chuẩn bị được.`, 'alert'));
    if (emptyReq) w.push(alert('warn', `Biến bắt buộc còn trống: <b>${S.emptyRequired.map(esc).join(', ')}</b>. Vẫn chạy được, nhưng case dùng các biến này sẽ lỗi.`, 'alert'));
    if ((S.envWarnings || []).length) w.push(alert('warn', `File <b>${esc(S.environment)}</b> đang chứa giá trị cho <b>${S.envWarnings.map(esc).join(', ')}</b>. Đừng đưa file này lên GitHub.`, 'lock'));
    $('envWarn').innerHTML = w.join('');
  }
  function filterVars() {
    const q = $('varSearch').value.trim().toLowerCase(), need = $('onlyNeed').checked;
    $('page-environments').querySelectorAll('.vars .table__row').forEach(r => { r.hidden = (need && r.dataset.need !== '1') || (q && !r.textContent.toLowerCase().includes(q)); });
    if (q || need) $('moreVars').open = true;
    // bảng không còn dòng nào khớp thì ẩn cả tiêu đề cột; không bảng nào khớp thì báo và cho xoá lọc
    const loc = locVar.on() && !!$('varsMain').querySelector('.vars'), het = box => loc && !box.querySelector('.vars .table__row:not([hidden])');
    const [a, b] = [$('varsMain'), $('varsOther')].map(het);
    $('varsMain').hidden = a; $('moreVars').classList.toggle('is-none', b);
    $('varsNone').innerHTML = a && b ? noMatch(need && !q ? 'Không còn biến nào cần nhập.' : 'Không có biến khớp bộ lọc.', 'varSearch') : '';
    locVar.sync();
  }
  const locVar = filterBar('varSearch', { active: () => $('onlyNeed').checked, reset: () => { $('onlyNeed').checked = false; }, render: filterVars });
  $('varSearch').oninput = filterVars; $('onlyNeed').onchange = filterVars;
  $('page-environments').addEventListener('click', e => {
    const b = e.target.closest('[data-reveal]'); if (!b) return; const i = $(b.dataset.reveal); const show = i.type === 'password';
    i.type = show ? 'text' : 'password'; b.innerHTML = icon(show ? 'eyeOff' : 'eye', 'btn__icon'); b.setAttribute('aria-pressed', show);
  });
  const collectVars = () => { const v = {}; $('page-environments').querySelectorAll('input[data-k]').forEach(i => { v[i.dataset.k] = i.value; }); return v; };
  async function saveVars(andSetup, el) {
    const r = await busy(el, () => api.post('/api/inputs', { values: collectVars(), remember: $('remember').checked }));
    if (r.error) return toast(r.error, 'error');
    S = r; varsSig = ''; cases = new Map(); render(); renderRows(); renderStats();
    if (r.missingSecrets.length) return toast('Còn thiếu: ' + r.missingSecrets.join(', '), 'error');
    if (!andSetup) return toast('Đã lưu biến.', 'success');
    startSetup(); toast('Đã lưu biến, đang chạy folder chuẩn bị...');
  }
  $('btnSaveVars').onclick = e => saveVars(true, e.currentTarget);
  $('btnSaveOnly').onclick = e => saveVars(false, e.currentTarget);
  $('btnForget').onclick = async e => {
    const ok = await confirmModal({ title: 'Xoá mật khẩu đã lưu?', body: 'Mật khẩu / token lưu trên máy này (runner/.secrets.json) sẽ bị xoá. Lần sau cần nhập lại.', okLabel: 'Xoá mật khẩu', danger: true });
    if (!ok) return; const el = e.target.closest('button');
    const r = await busy(el, () => api.post('/api/forget')); if (r.error) return toast(r.error, 'error');
    S = r; varsSig = ''; render(); toast('Đã xoá mật khẩu đã lưu.', 'success');
  };

  /* ---------------- SETUP ---------------- */
  function renderSetup() {
    const st = S.setup || { status: 'idle' }, need = S.missingSecrets.length > 0;
    const m = { idle: ['idle', 'Chưa chạy'], running: ['running', 'Đang chạy'], done: ['pass', 'Sẵn sàng'], failed: ['fail', 'Có lỗi'] };
    const [b, t] = need ? ['fail', 'Thiếu biến'] : (m[st.status] || m.idle);
    $('setupBadge').innerHTML = st.status === 'running' ? `<span class="badge badge--running"><span class="spinner" aria-hidden="true"></span> ${t}</span>` : badge(b, t);
    const setupFolders = S.defaultFolders || [];
    $('setupBody').innerHTML = `
      <div class="u-sm u-muted u-wrap">${loiFile('collection') ? 'Chưa đọc được danh sách vì file collection đang lỗi.' : setupFolders.length ? 'Chạy: ' + setupFolders.map(x => `<code>${esc(x)}</code>`).join(' → ') : 'Không có folder chuẩn bị – test chạy thẳng với environment + biến đã nhập.'} <a href="#/collections">Đổi</a></div>
      ${st.totals ? `<div class="u-sm">${totals(st.totals)} <span class="u-muted">· ${esc(st.at || '')}</span></div>` : ''}
      ${st.error ? alert('error', esc(st.error), 'alert') : ''}
      ${st.status === 'failed' && !st.error ? alert('error', 'Folder chuẩn bị có case FAIL – các folder sau có thể lỗi theo. Mở báo cáo folder chuẩn bị để xem bước hỏng.', 'alert') : ''}
      <div class="row">${st.html ? `<a class="btn btn--sm" href="${esc(st.html)}" target="_blank" rel="noopener" title="Mở báo cáo folder chuẩn bị trong tab mới">${icon('external', 'btn__icon')}<span>Xem báo cáo</span></a>` : ''}
        <span class="u-muted u-xs">Chạy bằng nút <b>Chạy folder chuẩn bị</b> trên thanh trên cùng.</span></div>`;
  }
  const startSetup = async el => {
    if (!await duocChay(el, true)) return;
    const r = await busy(el, () => api.post('/api/setup')); if (r && r.error) toast(r.error, 'error');
  };
  $('btnSetup').onclick = e => startSetup(e.currentTarget);

  /* ---------------- Runner: chọn folder ---------------- */
  function doneInfo(f) {
    const D = S.doneFolders || {}; if (D[f.name]) return D[f.name]; if (f.parent && D[f.parent]) return D[f.parent];
    const kids = S.folders.filter(x => x.parent === f.name);
    if (!f.depth && kids.length && kids.every(k => D[k.name])) { const t = { pass: 0, fail: 0, skip: 0, probe: 0 }; kids.forEach(k => Object.keys(t).forEach(x => { t[x] += D[k.name].totals[x] || 0; })); return { totals: t, at: D[kids[0].name].at }; }
    return null;
  }
  const selected = () => [...$('tree').querySelectorAll('input:checked')].map(x => x.value);
  function renderTree() {
    const sel = new Set(selected());
    $('tree').innerHTML = S.folders.map(f => folderItem(f, doneInfo(f), sel.has(f.name))).join('') || (loiFile('collection') ? vungFileHong(loiFile('collection')) : empty('Chưa có folder. Import collection trước.', 'folder', MO_COL));
    veTree(); selCount();
  }
  $('tree').addEventListener('change', e => {
    const i = e.target; if (!i.matches('input[type=checkbox]')) return; const t = $('tree');
    if (!i.dataset.parent) t.querySelectorAll(`input[data-parent="${CSS.escape(i.value)}"]`).forEach(c => { c.checked = false; });
    else if (i.checked) { const p = t.querySelector(`input[value="${CSS.escape(i.dataset.parent)}"]`); if (p) p.checked = false; }
    selCount();
  });
  function setChecked(pred) { $('tree').querySelectorAll('.tree__item:not([hidden]) input:not([disabled])').forEach(i => { i.checked = pred(S.folders.find(x => x.name === i.value), i); }); selCount(); }
  function selCount() { const s = selected(); const n = s.reduce((a, v) => a + ((S.folders.find(f => f.name === v) || {}).cases || 0), 0); $('selCount').textContent = s.length ? `${s.length} folder · ${n} case` : 'Chưa chọn'; buttons(); }

  function setDisabled(el, off, reason, tip) { if (!el) return; el.disabled = !!off; el.title = off ? (reason || '') : (tip || el.dataset.tipDefault || ''); }
  const NUT_CAN_TOOL = ['btnRun', 'btnKiemTra', 'btnStop', 'btnSetup', 'btnDefSave', 'btnDefReset', 'btnReload', 'btnImpCol', 'btnImpEnv', 'selCol', 'selEnv', 'btnSaveVars', 'btnSaveOnly'];
  function buttons() {
    if (lost || !S) return NUT_CAN_TOOL.forEach(id => setDisabled($(id), true, lost ? 'Mất kết nối tới tool – mở lại chay_test.bat' : 'Chưa tải được dữ liệu của tool'));
    const hong = fileChan(), bienHong = loiFile('collection', 'environment');
    const defs = S.defaultFolders || [], r = running(), setupOk = !defs.length || S.setup.status === 'done' || S.setup.status === 'failed', n = selected().length;
    setDisabled($('btnRun'), r || hong || !setupOk, r ? 'Đang có lượt chạy' : hong ? lyDoFile(hong) : 'Bấm "Chạy folder chuẩn bị" trước', n ? `Chạy ${n} folder đã chọn` : 'Chọn folder ở trang Chạy test rồi bấm Chạy');
    $('btnRunText').textContent = n ? `Chạy ${n} folder` : 'Chạy';
    setDisabled($('btnKiemTra'), r || pf.dang || hong || !n, r ? 'Đang có lượt chạy' : pf.dang ? 'Đang kiểm tra' : hong ? lyDoFile(hong) : 'Chọn ít nhất 1 folder',
      'Kiểm tra biến và server của các folder đã chọn, chưa chạy test');
    renderPreflight();
    setDisabled($('btnStop'), !r, 'Không có lượt nào đang chạy', 'Dừng lượt đang chạy');
    setDisabled($('btnSetup'), r || hong || S.missingSecrets.length > 0 || !S.collection || !defs.length, r ? 'Đang có lượt chạy' : hong ? lyDoFile(hong) : !S.collection ? 'Chưa có collection' : !defs.length ? 'Chưa chọn folder chuẩn bị – chọn ở trang Collections' : 'Điền đủ biến ở trang Environments trước', 'Chạy trước: ' + defs.join(' → '));
    renderDefaults();
    ['btnReload', 'btnImpCol', 'btnImpEnv', 'selCol', 'selEnv', 'btnSaveVars', 'btnSaveOnly'].forEach(id => setDisabled($(id), r, 'Đang chạy – đợi xong hoặc bấm Dừng'));
    if (bienHong) ['btnSaveVars', 'btnSaveOnly', 'btnDefSave'].forEach(id => setDisabled($(id), true, lyDoFile(bienHong)));
    $('drop').setAttribute('aria-disabled', r);
  }

  /* ---------------- Lịch sử & Báo cáo ---------------- */
  function renderHist() {
    if (!S) return;
    const q = $('histSearch').value.trim().toLowerCase(), onlyFail = $('histFail').checked;
    const h = (S.history || []).filter(x => (!q || runLabel(x).toLowerCase().includes(q)) && (!onlyFail || (x.totals || {}).fail));
    $('hist').innerHTML = (S.history || []).length ? table({ cls: 'hist table--flush', head: ['Thời gian', 'Lượt chạy', 'Kết quả', 'Thời lượng', ''], rows: h.map(historyRow).join(''), none: noMatch('Không có lượt khớp bộ lọc.', 'histSearch') })
      : empty('Chưa có lượt chạy nào trong phiên này.', 'history', MO_CHAY);
    locHist.sync();
  }
  const locHist = filterBar('histSearch', { active: () => $('histFail').checked, reset: () => { $('histFail').checked = false; }, render: renderHist });
  $('histSearch').oninput = renderHist; $('histFail').onchange = renderHist;
  document.addEventListener('click', e => { const b = e.target.closest('[data-save]'); if (b) save(b.dataset.save, b); });
  async function save(id, el) { const r = await busy(el, () => api.post('/api/save', { id })); if (r.error) return toast(r.error, 'error'); toast('Đã lưu báo cáo .html và .md vào thư mục ketqua (latest.html / latest.md cũng được cập nhật).', 'success'); reports = null; }

  async function loadReports(el) {
    if (!el && reports) return renderReports();
    reports = null; $('reports').innerHTML = loading('Đang tải danh sách báo cáo...');
    const r = await busy(el, () => api.get('/api/reports'));
    if (r.error) {
      $('reports').innerHTML = errorBox({ title: 'Không tải được danh sách báo cáo.', msg: r.error, fix: 'File báo cáo vẫn nằm trong thư mục ketqua, mở trực tiếp được.', retry: 'reports' });
      return;
    }
    reports = r.reports; renderReports(); renderNav();
  }
  function renderReports() {
    locRep.sync(); if (!reports) return;   // đang tải hoặc đang hiện khung lỗi
    const q = $('repSearch').value.trim().toLowerCase();
    const list = reports.filter(x => (!q || x.name.toLowerCase().includes(q)) && (!repKind || x.name.toLowerCase().endsWith('.' + repKind)));
    $('reports').innerHTML = reports.length ? table({ cls: 'reports table--flush', head: ['', 'File', 'Ngày lưu', 'Dung lượng', ''], rows: list.map(reportRow).join(''), none: noMatch('Không có file khớp bộ lọc.', 'repSearch') })
      : empty('Chưa có báo cáo nào được lưu. Chạy xong bấm Lưu báo cáo.', 'report', MO_CHAY);
  }
  const locRep = filterBar('repSearch', { active: () => !!repKind, reset: () => chonLoai(''), render: renderReports });
  $('repSearch').oninput = renderReports; $('btnReports').onclick = e => loadReports(e.currentTarget);
  const chonLoai = k => { repKind = k; document.querySelectorAll('[data-rep]').forEach(x => x.classList.toggle('is-active', x.dataset.rep === k)); };
  document.querySelectorAll('[data-rep]').forEach(b => { b.onclick = () => { chonLoai(b.dataset.rep); renderReports(); }; });

  /* ---------------- lượt chạy + kết quả ---------------- */
  function setJob(j) {
    job = j; cases = new Map(); (j.cases || []).forEach(c => cases.set(c.key, c));
    $('jobTitle').textContent = (j.kind === 'setup' ? 'Folder chuẩn bị: ' : '') + j.folders.join(' · ');
    $('jobTitle').title = $('jobTitle').textContent;
    jobChip(); renderRows(); renderStats(); buttons(); perFolder(); if (S) { renderNav(); renderSetup(); renderDashboard(); }
  }
  // tool đã mở lại nên không còn lượt chạy trong bộ nhớ: dọn kết quả cũ để không bấm vào thứ đã mất
  function xoaLuotChay() {
    job = null; cases = new Map(); filter = 'all'; folderFilter = ''; causeFilter = '';
    $('jobTitle').textContent = $('jobTitle').title = 'Chọn folder rồi bấm Chạy.'; $('jobChip').innerHTML = ''; $('live').textContent = '';
    ['jobLink', 'btnSinhUI', 'btnSave', 'savedTag'].forEach(id => { $(id).hidden = true; });
    renderRows(); renderStats(); perFolder(); buttons(); renderNav(); renderDashboard();
  }
  function jobChip() {
    const m = { running: ['running', 'Đang chạy'], done: ['pass', 'Hoàn tất'], stopped: ['skip', 'Đã dừng'], error: ['fail', 'Lỗi'] };
    const [c, t] = m[job.status] || m.running;
    $('jobChip').innerHTML = (job.status === 'running' ? `<span class="badge badge--running"><span class="spinner" aria-hidden="true"></span> ${t}</span>` : badge(c, t)) + (job.concurrency > 1 ? ` <span class="badge badge--info">song song ${job.concurrency}</span>` : '');
    const a = $('jobLink'); if (job.html) a.href = job.html; a.hidden = !job.html;
    const done = job.status !== 'running' && job.html; $('btnSinhUI').hidden = !(done && job.kind !== 'setup' && job.totals && job.totals.pass); $('btnSave').hidden = !(done && !job.saved); $('savedTag').hidden = !(done && job.saved);
  }
  function perFolder() { $('perFolder').innerHTML = job && job.perFolder && job.perFolder.length ? '<span class="u-muted">Báo cáo từng folder:</span> ' + job.perFolder.map(p => `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a>`).join(' · ') : ''; }
  // Vẽ lại một hàng nút lọc: không đổi thì bỏ qua, có đổi thì trả lại vị trí bàn phím cho nút đang chọn (lúc chạy hàng này được vẽ mỗi giây)
  const daVe = {};
  function veNut(id, html) {
    if (daVe[id] === html) return;
    const box = $(id), cu = document.activeElement, giu = box.contains(cu) ? Object.assign({}, cu.dataset) : null;
    box.innerHTML = daVe[id] = html;
    const moi = giu && [...box.children].find(x => x.dataset.filter === giu.filter && x.dataset.value === giu.value); if (moi) moi.focus({ preventScroll: true });
  }
  function renderStats() {
    const all = [...cases.values()], n = s => all.filter(c => c.status === s).length, done = all.filter(c => c.status !== 'running').length;
    const total = Math.max(job ? job.total : 0, all.length), f = n('fail');
    veNut('stats', [['all', 'Đã chạy', done + ' / ' + total], ['pass', 'PASS', n('pass')], ['fail', 'FAIL', f], ['skip', 'BỎ QUA', n('skip')], ['probe', 'THĂM DÒ', n('probe')], ['running', 'Đang chạy', n('running')]]
      .map(([key, label, value]) => stat({ key, label, value, active: filter === key, hasValue: key === 'fail' && f > 0 })).join(''));
    const w = s => total ? n(s) / total * 100 : 0;
    $('bar').innerHTML = `<i class="bg-pass" style="width:${w('pass')}%"></i><i class="bg-fail" style="width:${w('fail')}%"></i><i class="bg-skip" style="width:${w('skip') + w('no-test')}%"></i><i class="bg-probe" style="width:${w('probe')}%"></i><i class="bg-run is-pulse" style="width:${w('running')}%"></i>`;
    $('bar').setAttribute('aria-valuenow', total ? Math.round(done / total * 100) : 0);
    let eta = ''; if (running() && done > 0) { const el = Date.now() - job.startedAt; eta = ' · còn khoảng ' + fmtMs(el / done * (total - done)); }
    $('pct').textContent = (total ? Math.round(done / total * 100) : 0) + '%' + eta;
    $('jobTime').textContent = job ? fmtMs((job.endedAt || Date.now()) - job.startedAt) : '';
    const byF = {}; all.filter(c => c.status === 'fail').forEach(c => { const k = c.folder.split(' / ')[0]; byF[k] = (byF[k] || 0) + 1; });
    const keys = Object.keys(byF); $('failFolders').hidden = !keys.length;
    veNut('failChips', keys.map(k => chip({ label: k.split(' ')[0], count: byF[k], value: k, active: folderFilter === k, tip: k })).join(''));
    renderCauses(all.filter(c => c.status === 'fail'));
  }
  // hàng lọc theo nguyên nhân: nhãn có khi folder chạy xong, chưa có thì báo đang chờ
  function renderCauses(fails) {
    const dem = new Map(); fails.filter(c => c.cause).forEach(c => { const x = dem.get(c.cause.ma) || { ten: c.cause.ten, n: 0 }; x.n++; dem.set(c.cause.ma, x); });
    const cho = running() && fails.some(c => !c.cause);
    $('failCauses').hidden = !dem.size && !cho; $('causeWait').hidden = !cho;
    veNut('causeChips', [...dem].sort((a, b) => b[1].n - a[1].n).map(([ma, x]) => chip({ label: x.ten, count: x.n, value: ma, active: causeFilter === ma, tip: 'Lọc: ' + x.ten, tone: 'info' })).join(''));
  }
  $('stats').addEventListener('click', e => { const s = e.target.closest('[data-filter]'); if (!s) return; filter = s.dataset.filter; renderStats(); renderRows(); });
  $('failChips').addEventListener('click', e => { const b = e.target.closest('[data-value]'); if (!b) return; folderFilter = folderFilter === b.dataset.value ? '' : b.dataset.value; renderStats(); renderRows(); });
  $('causeChips').addEventListener('click', e => { const b = e.target.closest('[data-value]'); if (!b) return; causeFilter = causeFilter === b.dataset.value ? '' : b.dataset.value; renderStats(); renderRows(); });
  function visible(c) {
    const q = $('q').value.toLowerCase();
    if ($('onlyFail').checked && c.status !== 'fail') return false;
    if (filter !== 'all' && c.status !== filter) return false;
    if (folderFilter && !c.folder.startsWith(folderFilter)) return false;
    if (causeFilter && !(c.status === 'fail' && c.cause && c.cause.ma === causeFilter)) return false;
    return !q || [c.code, c.name, c.folder, c.err, c.expected, c.actual, c.cause && c.cause.ten].join(' ').toLowerCase().includes(q);
  }
  function renderRows() {
    const list = [...cases.values()].filter(visible), fails = list.filter(c => c.status === 'fail'), rest = list.filter(c => c.status !== 'fail').reverse();
    $('cntRows').textContent = list.length;
    $('rows').innerHTML = fails.concat(rest).map(c => caseRow(c, c.key === selKey)).join('') ||
      (cases.size ? noMatch('Không có case khớp bộ lọc.', 'q') : empty('Chưa có kết quả. Chọn folder rồi bấm Chạy.', 'play'));
    locCase.sync();
  }
  const locCase = filterBar('q', { active: () => filter !== 'all' || !!folderFilter || !!causeFilter || $('onlyFail').checked,
    reset: () => { filter = 'all'; folderFilter = ''; causeFilter = ''; $('onlyFail').checked = false; renderStats(); }, render: renderRows });
  $('rows').addEventListener('click', e => { const r = e.target.closest('.table__row[data-k]'); if (r && !e.target.closest('a')) openCase(r.dataset.k); });
  $('rows').addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const r = e.target.closest('.table__row[data-k]'); if (r) { e.preventDefault(); openCase(r.dataset.k); } });
  $('q').oninput = renderRows; $('onlyFail').onchange = renderRows;

  /* ---------------- panel chi tiết case: request / response / assertion ---------------- */
  // nút Copy cURL trong chi tiết case
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-copy-curl]'); if (!b) return; e.preventDefault();
    const t = b.parentElement.querySelector('pre').textContent, lab = b.querySelector('span');
    const ok = () => { if (lab) { lab.textContent = 'Đã copy'; setTimeout(() => { lab.textContent = 'Copy cURL'; }, 1500); } };
    const fb = () => { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); ok(); } catch (x) {} a.remove(); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(ok, fb); else fb();
  });
  async function openCase(key) {
    const c = cases.get(key); if (!c) return;
    selKey = key; document.querySelectorAll('#rows .is-selected').forEach(x => x.classList.remove('is-selected'));
    const row = document.querySelector(`#rows [data-k="${CSS.escape(key)}"]`); if (row) row.classList.add('is-selected');
    const d = drawer({ title: `<span class="case__code">${esc(c.code)}</span> ${esc(c.name.replace(c.code, '').trim())}`,
      sub: `${badge(c.status === 'no-test' ? 'idle' : c.status, STATUS[c.status])} ${method(c.method)} ${http(c.http)} <span class="u-muted">${fmtMs(c.ms)} · ${esc(c.folder)}</span>`,
      html: loading('Đang tải chi tiết case...'), onClose: () => { selKey = ''; document.querySelectorAll('#rows .is-selected').forEach(x => x.classList.remove('is-selected')); } });
    const r = job ? await api.get(`/api/case?job=${encodeURIComponent(job.id)}&key=${encodeURIComponent(key)}`) : { error: 'Không có lượt chạy' };
    const reqs = r.reqs || [], asserts = reqs.flatMap(q => (q.asserts || []).map(a => Object.assign({ step: q.name }, a)));
    const bad = c.status === 'fail';
    const overview = `<div class="compare">
        <div><span class="compare__h">Kết quả mong muốn</span>${esc(c.expected || '(không ghi kỳ vọng)')}</div>
        <div class="${bad ? 'is-bad' : ''}"><span class="compare__h">Kết quả hiện tại</span>${esc(c.actual || '')}</div>
        ${c.err ? `<div class="${bad ? 'is-bad' : ''}"><span class="compare__h">${bad ? 'Lý do FAIL' : 'Ghi chú'}</span>${esc(c.err)}</div>` : ''}</div>
      ${bad ? causeBox(c.cause) : ''}
      ${r.error ? errorBox({ title: 'Không tải được request / response.', msg: r.error, fix: job && job.html ? 'Mở báo cáo HTML để xem chi tiết đầy đủ.' : 'Chạy lại folder để xem chi tiết.', retry: 'case:' + key }) : ''}
      ${job && job.html ? `<div><a class="btn btn--sm" href="${esc(job.html)}" target="_blank" rel="noopener">${icon('external', 'btn__icon')}<span>Mở báo cáo HTML</span></a></div>` : ''}`;
    if (r.error) return d.set(`<div class="stack">${overview}</div>`);
    const reqHtml = reqs.length ? reqs.map((q, i) => `<details class="req" open>
        <summary class="req__head">${method(q.method)}<span class="req__name u-wrap">${esc(q.name)}${q.check ? ' <span class="badge badge--info">kiểm tra</span>' : ''}</span>${http(q.code)}<span class="u-muted u-xs">${q.ms != null ? esc(q.ms) + ' ms' : ''}</span></summary>
        <div class="req__body"><div class="url u-mono">${esc(q.url || '')}</div>${q.err ? alert('error', esc(q.err), 'alert') : ''}
        ${q.reqBody ? code(q.reqBody, 'Request body') : ''}${code(q.resBody, 'Response body')}
        ${q.curl ? `<div class="curl-box"><button type="button" class="btn btn--sm" data-copy-curl>${icon('copy', 'btn__icon')}<span>Copy cURL</span></button>${code(q.curl, 'cURL (thay <TOKEN> bằng token thật)')}</div>` : ''}</div></details>`).join('')
      : empty('Không có request nào được ghi lại.', 'report');
    const asHtml = asserts.length ? `<ul class="asserts">${asserts.map(a => `<li class="assert ${a.skipped ? 'is-skip' : a.ok ? 'is-ok' : 'is-bad'}">
        <span class="assert__mark">${a.skipped ? icon('minus') : a.ok ? icon('check') : icon('x')}</span><span class="u-wrap">${esc(a.name)}${a.err ? `<div class="assert__err">${esc(a.err)}</div>` : ''}<div class="u-muted u-xs">${esc(a.step)}</div></span></li>`).join('')}</ul>`
      : empty('Case này không có assertion.', 'check');
    const ovr = await api.get('/api/overrides');
    const editable = reqs.filter(q => q.path);
    d.set(tabs([{ id: 'ov', label: 'Tổng quan + Request / Response / cURL', count: reqs.length, html: `<div class="stack">${overview}</div><div class="code__label code__label--gap">Request / Response / cURL</div>` + reqHtml }, { id: 'as', label: 'Assertion', count: asserts.length, html: asHtml },
      { id: 'ed', label: 'Sửa kiểm tra', html: '<div id="ovBox"></div>' }], 'case'));
    initTabs(d.el);
    if (ovr.error) { d.el.querySelector('#ovBox').innerHTML = errorBox({ title: 'Chưa mở được phần sửa kiểm tra.', msg: ovr.error, retry: 'case:' + key }); return; }
    initOverrideEditor(d.el.querySelector('#ovBox'), editable, ovr);
  }

  /* ---------------- sửa kiểm tra bằng form (không viết code) ---------------- */
  // các trường trong response JSON lần chạy gần nhất -> gợi ý cho ô "Trường"
  function jsonFields(text) {
    let j; try { j = JSON.parse(text); } catch (e) { return []; }
    const out = [];
    (function walk(v, p, d) {
      if (out.length > 300 || d > 6) return;
      if (p) out.push({ path: p, value: v === null ? 'null' : typeof v === 'object' ? (Array.isArray(v) ? '[' + v.length + ' phần tử]' : '{…}') : String(v) });
      if (v && typeof v === 'object') { if (Array.isArray(v)) { if (v.length) walk(v[0], p + '[0]', d + 1); } else Object.keys(v).forEach(k => walk(v[k], p ? p + '.' + k : k, d + 1)); }
    })(j, '', 0);
    return out;
  }
  function initOverrideEditor(box, reqs, ovr) {
    const KINDS = ovr.kinds, NOV = ovr.noValue, TAG = ovr.offTag; let map = ovr.map || {};
    if (!reqs.length) { box.innerHTML = empty('Chạy case này một lần để tool biết các kiểm tra của nó, rồi mới sửa được.', 'check'); return; }
    const baseName = n => String(n).endsWith(TAG) ? String(n).slice(0, -TAG.length) : String(n);
    const label = c => (c.kind === 'field' ? c.path : c.kind === 'header' ? 'header ' + c.path : KINDS[c.kind].label) + ' ' + c.op + (NOV.includes(c.op) ? '' : ' ' + c.value);
    const draw = () => {
      box.innerHTML = `<p class="u-muted u-sm">Tắt kiểm tra sai hoặc thêm kiểm tra mới bằng cách chọn và điền, không cần viết code. Phần sửa lưu riêng trên máy (<code>runner/sua-kiem-tra.json</code>), file collection giữ nguyên. <b>Chạy lại folder để áp dụng.</b></p>` +
        reqs.map((q, i) => {
          const o = map[q.path] || { off: [], add: [] }, fields = jsonFields(q.resBody || '');
          const own = [...new Set((q.asserts || []).map(a => baseName(a.name)).filter(n => !/^\[Sửa\] /.test(n) && n !== 'Gửi request'))];
          const kindOpts = Object.entries(KINDS).map(([k, v]) => `<option value="${esc(k)}">${esc(v.label)}</option>`).join('');
          return `<section class="ov" data-i="${i}"><h3 class="ov__title">${method(q.method)} ${esc(q.name)}</h3>
            <div class="ov__h u-xs u-muted">Kiểm tra trong collection (bỏ tick = tắt)</div>
            ${own.length ? own.map(n => `<label class="check u-sm ov__row"><input type="checkbox" data-off="${esc(n)}" ${o.off.includes(n) ? '' : 'checked'}> <span class="u-wrap ${o.off.includes(n) ? 'u-muted ov__offname' : ''}">${esc(n)}</span></label>`).join('') : '<div class="u-muted u-sm">(không có)</div>'}
            ${o.off.filter(n => !own.includes(n)).map(n => `<label class="check u-sm ov__row"><input type="checkbox" data-off="${esc(n)}"> <span class="u-wrap u-muted ov__offname">${esc(n)} (không thấy ở lần chạy này)</span></label>`).join('')}
            <div class="ov__h u-xs u-muted">Kiểm tra thêm</div>
            ${o.add.length ? o.add.map((c, j) => `<div class="ov__row u-sm">${icon('plus')}<span class="u-grow u-wrap">${esc(label(c))}</span><button type="button" class="btn btn--sm btn--ghost" data-del="${j}" title="Xoá kiểm tra này">Xoá</button></div>`).join('') : '<div class="u-muted u-sm">(chưa có)</div>'}
            <div class="ov__form">
              <select class="input input--sm" data-f="kind" aria-label="Loại kiểm tra">${kindOpts}</select>
              <input class="input input--sm" data-f="path" list="ovf${i}" placeholder="Tên trường, vd data.id" aria-label="Trường">
              <datalist id="ovf${i}">${fields.map(f => `<option value="${esc(f.path)}">${esc(f.value.slice(0, 60))}</option>`).join('')}</datalist>
              <select class="input input--sm" data-f="op" aria-label="Phép so sánh"></select>
              <input class="input input--sm" data-f="value" placeholder="Giá trị mong muốn" aria-label="Giá trị">
              <button type="button" class="btn btn--sm btn--primary" data-add>Thêm</button>
            </div>
            <div class="u-xs u-muted" data-hint></div></section>`;
        }).join('');
      box.querySelectorAll('.ov').forEach(sec => syncForm(sec));
    };
    const syncForm = sec => {
      const f = n => sec.querySelector(`[data-f="${n}"]`), k = f('kind').value, q = reqs[sec.dataset.i];
      const cur = f('op').value; f('op').innerHTML = KINDS[k].ops.map(o => `<option>${esc(o)}</option>`).join(''); if (KINDS[k].ops.includes(cur)) f('op').value = cur;
      f('path').hidden = !(k === 'field' || k === 'header'); f('path').placeholder = k === 'header' ? 'Tên header, vd Content-Type' : 'Tên trường, vd data.id';
      if (k === 'header') f('path').removeAttribute('list'); else f('path').setAttribute('list', 'ovf' + sec.dataset.i);
      f('value').hidden = NOV.includes(f('op').value);
      f('value').placeholder = k === 'status' ? 'vd 200 hoặc 200,201' : k === 'time' ? 'vd 3000' : 'Giá trị mong muốn';
      let hint = '';
      if (k === 'field' && f('path').value) { const x = jsonFields(q.resBody || '').find(y => y.path === f('path').value.trim()); hint = x ? 'Lần chạy vừa rồi: ' + f('path').value.trim() + ' = ' + x.value : 'Không thấy trường này trong response lần chạy vừa rồi.'; }
      if (k === 'status') hint = 'Lần chạy vừa rồi: HTTP ' + (q.code == null ? '-' : q.code);
      if (k === 'time') hint = 'Lần chạy vừa rồi: ' + (q.ms == null ? '-' : q.ms + ' ms');
      sec.querySelector('[data-hint]').textContent = hint;
    };
    const save = async (key, o, okMsg) => {
      const r = await api.post('/api/overrides', { key, off: o.off, add: o.add });
      if (r.error) { toast(r.error, 'error'); return false; }
      map = r.map; draw(); toast(okMsg + ' Chạy lại folder để áp dụng.', 'success'); return true;
    };
    box.addEventListener('change', e => {
      const sec = e.target.closest('.ov'); if (!sec) return; const q = reqs[sec.dataset.i];
      if (e.target.dataset.off !== undefined) {
        const o = JSON.parse(JSON.stringify(map[q.path] || { off: [], add: [] })), n = e.target.dataset.off;
        o.off = e.target.checked ? o.off.filter(x => x !== n) : o.off.concat(n);
        save(q.path, o, e.target.checked ? 'Đã bật lại kiểm tra.' : 'Đã tắt kiểm tra.');
      } else if (e.target.dataset.f) syncForm(sec);
    });
    box.addEventListener('input', e => { const sec = e.target.closest('.ov'); if (sec && e.target.dataset.f === 'path') syncForm(sec); });
    box.addEventListener('click', e => {
      const sec = e.target.closest('.ov'); if (!sec) return; const q = reqs[sec.dataset.i];
      const o = JSON.parse(JSON.stringify(map[q.path] || { off: [], add: [] }));
      const del = e.target.closest('[data-del]');
      if (del) { o.add.splice(Number(del.dataset.del), 1); save(q.path, o, 'Đã xoá kiểm tra.'); return; }
      if (e.target.closest('[data-add]')) {
        const f = n => sec.querySelector(`[data-f="${n}"]`);
        const c = { kind: f('kind').value, path: f('path').hidden ? '' : f('path').value.trim(), op: f('op').value, value: f('value').hidden ? '' : f('value').value.trim() };
        o.add.push(c); save(q.path, o, 'Đã thêm kiểm tra.');
      }
    });
    draw();
  }

  /* ---------------- log trực tiếp ---------------- */
  // dấu trạng thái của một request: icon + chữ cho trình đọc màn hình
  const dau = m => ({ fail: icon('x') + '<span class="u-sr">Lỗi</span>', wait: icon('clock') + '<span class="u-sr">Đang chờ</span>' }[m] || icon('check') + '<span class="u-sr">Đạt</span>');
  // log về dồn dập khi chạy song song: gom lại, 100 ms vẽ một lần, chỉ giữ 300 dòng cuối
  let logCho = [], logHen = null;
  function addLog(m) {
    logCho.push(Object.assign({ gio: new Date().toLocaleTimeString('vi-VN') }, m)); if (logCho.length > 300) logCho.shift();
    logN++; if (!logHen) logHen = setTimeout(veLog, 100);
  }
  function veLog() {
    logHen = null; const box = $('log'), m = logCho[logCho.length - 1]; $('cntLog').textContent = logN; if (!m) return;
    const stick = box.scrollTop + box.clientHeight >= box.scrollHeight - 20, nhieu = job && job.concurrency > 1;
    box.insertAdjacentHTML('beforeend', logCho.map(x => `<div class="log__line log__line--${esc(x.mark || 'pass')}"><span class="log__time">${x.gio}</span><span class="log__mark">${dau(x.mark)}</span>
      ${x.worker > 1 || nhieu ? `<span class="log__w">#${esc(x.worker)}</span>` : ''}<span class="u-wrap">${esc(x.name)}</span></div>`).join(''));
    logCho = []; while (box.children.length > 300) box.firstElementChild.remove();
    if (stick) box.scrollTop = box.scrollHeight;
    if (job) { $('live').innerHTML = dau(m.mark) + ' ' + esc(m.name); $('live').title = m.name; }
  }
  const xoaLog = () => { logCho = []; logN = 0; $('log').innerHTML = ''; $('cntLog').textContent = 0; };

  /* ---------------- sự kiện trực tiếp từ server ---------------- */
  const es = new EventSource('/api/events'); let rt = null;
  const schedule = () => { if (!rt) rt = setTimeout(() => { rt = null; renderRows(); renderStats(); renderDashboard(); }, 250); };
  es.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.t.startsWith('ui-')) { if (m.t === 'ui-saved') reports = null; return window.dispatchEvent(new CustomEvent('tool-event', { detail: m })); }   // sự kiện của phần Test UI Web (ui/uitest.js)
    if (!S && ['setup', 'folderDone', 'saved'].includes(m.t)) return;   // chưa tải xong: load() sẽ lấy đủ
    if (m.t === 'job') { causeFilter = ''; setJob(m.job); xoaLog(); }
    else if (m.t === 'case' && job && m.jobId === job.id) { cases.set(m.c.key, m.c); job.totals = m.totals || job.totals; schedule(); }
    else if (m.t === 'item' && job && m.jobId === job.id) addLog(m);
    else if (m.t === 'done') {
      setJob(m.job); api.get('/api/state').then(s => { if (!s.error) { S = s; render(); } });
      const f = (m.job.totals || {}).fail || 0;
      if (f && m.job.kind !== 'setup') { $('onlyFail').checked = false; filter = 'fail'; renderStats(); renderRows(); }
      toast(m.job.kind === 'setup' ? 'Xong folder chuẩn bị – chọn folder ở trang Chạy test rồi bấm Chạy.' : (f ? `Chạy xong: ${f} case FAIL (đang lọc FAIL).` : 'Chạy xong, không có FAIL.') + ' Bấm Lưu báo cáo để ghi vào thư mục ketqua.', f ? 'error' : 'success');
    }
    else if (m.t === 'setup') { S.setup = m.setup; renderSetup(); renderNav(); renderDashboard(); buttons(); }
    else if (m.t === 'folderDone') { S.doneFolders = S.doneFolders || {}; S.doneFolders[m.name] = m.info; renderTree(); renderFiles(); }
    else if (m.t === 'log') toast(m.msg, 'error');
    else if (m.t === 'saved') { S.history = m.history; renderHist(); renderDashboard(); renderNav(); reports = null; if (job && String(job.id) === String(m.id)) { job.saved = m.saved; jobChip(); } }
  };
  const conn = ok => { $('conn').classList.toggle('is-off', !ok); $('conn').querySelector('.dot').className = 'dot dot--' + (ok ? 'pass' : 'fail'); $('connText').textContent = ok ? 'Đã kết nối tool' : 'Mất kết nối – mở lại chay_test.bat'; };
  const baoUI = t => window.dispatchEvent(new CustomEvent('tool-event', { detail: { t } }));
  es.onerror = () => { conn(false); if (lost) return; lost = true; buttons(); baoUI('ui-lost'); };
  es.onopen = async () => {
    const lai = lost; lost = false; conn(true); baoUI('ui-reconnect');
    if (!lai && (S || dangTai)) return;   // lần mở trang đầu tiên: load() bên dưới đang chạy
    const coKetQua = !!job; reports = null; if (location.hash === '#/reports') loadReports();
    if (!await load() || !lai) return;
    toast(coKetQua && !job ? 'Đã kết nối lại. Tool vừa mở lại nên kết quả chưa lưu trước đó không còn.' : 'Đã kết nối lại và tải lại dữ liệu.', 'success', 9000);
  };
  setInterval(() => { if (running()) { renderStats(); renderDashboard(); } }, 1000);

  /* ---------------- cập nhật tool (runner/cap_nhat.js) ---------------- */
  // có file mã mới thì nút đổi màu xanh; kiểm tra lúc mở trang và mỗi khi quay lại tab
  async function checkUpdate() {
    const r = await api.get('/api/update'); if (r.error) return null;
    $('btnUpdate').classList.toggle('is-new', !!r.coMoi); $('updText').textContent = r.coMoi ? 'Có bản mới, cập nhật' : 'Cập nhật tool'; return r;
  }
  async function updateTool() {
    const old = await checkUpdate(); if (!old) return toast('Tool đang tắt, mở lại chay_test.bat.', 'error');
    if (old.mat.length && !await confirmModal({ title: 'Cập nhật tool?', body: 'Cập nhật xong sẽ mất: ' + old.mat.join('; ') + '.', okLabel: 'Vẫn cập nhật', cancelLabel: 'Để sau' })) return;
    await busy($('btnUpdate'), async () => {
      $('updText').textContent = 'Đang cập nhật...';
      const r = await api.post('/api/update'); if (r.error) { toast(r.error, 'error', 12000); return checkUpdate(); }
      for (let i = 0; i < 60; i++) {   // đợi tool mở lại (mã khởi động đổi) rồi tải lại trang
        await new Promise(x => setTimeout(x, 500)); const s = await api.get('/api/update');
        if (!s.error && s.id !== old.id) { sessionStorage.setItem('daCapNhat', '1'); location.reload(); return; }
      }
      $('updText').textContent = 'Cập nhật tool'; toast('Tool chưa mở lại được, xem lỗi trong cửa sổ chay_test.bat.', 'error', 15000);
    });
  }
  $('btnUpdate').onclick = updateTool; window.addEventListener('focus', checkUpdate); checkUpdate();
  if (sessionStorage.getItem('daCapNhat')) { sessionStorage.removeItem('daCapNhat'); toast('Đã cập nhật tool.', 'success'); }

  /* ---------------- import / chọn file ---------------- */
  const kindOf = (name, text) => {
    if (/postman_environment/i.test(name)) return 'environment'; if (/postman_collection/i.test(name)) return 'collection';
    try { const j = JSON.parse(text); return Array.isArray(j.values) ? 'environment' : j.info && Array.isArray(j.item) ? 'collection' : ''; } catch (e) { return ''; }
  };
  async function importOne(file, kind, el) {
    const text = await file.text(); kind = kind || kindOf(file.name, text);
    if (!kind) return toast(file.name + ': không phải file Postman collection / environment.', 'error');
    const r = await busy(el, () => api.post('/api/import', { kind, name: file.name, content: text }));
    if (r.error) return toast(r.error, 'error');
    S = r; varsSig = ''; cases = new Map(); render(); renderRows(); renderStats();
    const need = (r.fields || []).filter(f => f.required && !f.has).length;
    toast(`Đã import ${r.imported}. ${need ? need + ' biến còn trống – điền ở trang Environments.' : 'Biến đã đủ, bấm "Chạy folder chuẩn bị".'}`, 'success');
    if (need) go('environments');
  }
  const bindFile = (inp, kind, btnId) => { inp.onchange = () => { const f = inp.files[0]; inp.value = ''; if (f) importOne(f, kind, $(btnId)); }; };
  bindFile($('fileCol'), 'collection', 'btnImpCol'); bindFile($('fileEnv'), 'environment', 'btnImpEnv');
  $('btnImpCol').onclick = () => $('fileCol').click(); $('btnImpEnv').onclick = () => $('fileEnv').click();
  const drop = $('drop');
  drop.addEventListener('click', () => { if (!running()) $('fileAny').click(); });
  drop.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !running()) { e.preventDefault(); $('fileAny').click(); } });
  $('fileAny').onchange = async () => { const fs = [...$('fileAny').files]; $('fileAny').value = ''; for (const f of fs) await importOne(f); };
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('is-over'); }));
  drop.addEventListener('drop', async e => { if (running()) return toast('Đang chạy, đợi xong hoặc bấm Dừng.', 'error'); for (const f of e.dataTransfer.files) await importOne(f); });
  const pick = async (b, el) => { const r = await busy(el, () => api.post('/api/select', b)); if (r.error) return toast(r.error, 'error'); S = r; varsSig = ''; render(); toast('Đã đổi ' + (b.collection ? 'collection' : 'environment') + '. Bấm lại "Chạy folder chuẩn bị" trước khi chạy test.', 'success'); };
  $('selCol').onchange = e => pick({ collection: $('selCol').value }, e.currentTarget); $('selEnv').onchange = e => pick({ environment: $('selEnv').value }, e.currentTarget);

  /* ---------------- chạy ---------------- */
  $('btnRun').onclick = async e => {
    const nut = e.currentTarget, sel = selected();
    if (!sel.length) { go('runner'); return toast('Chọn ít nhất 1 folder rồi bấm Chạy.', 'error'); }
    go('runner'); if (!await duocChay(nut, false)) return;
    filter = 'all'; folderFilter = '';
    const r = await busy(nut, () => api.post('/api/run', { folders: sel, concurrency: $('conc').value, options: runOptions() }));
    if (r && r.error) toast(r.error, 'error');
  };

  /* ---------------- kiểm tra trước khi chạy ---------------- */
  const MUC = { dat: ['pass', 'Đạt'], 'chu-y': ['warn', 'Chú ý'], chan: ['fail', 'Chặn'] };
  // kết quả chỉ đúng với lựa chọn lúc kiểm tra: đổi folder, biến, file hoặc tuỳ chọn thì phải kiểm tra lại
  function dauPreflight(setup) {
    const o = runOptions(), chung = [S.collection, S.environment];
    if (setup) return JSON.stringify(chung);
    return JSON.stringify([chung, selected(), o.keepVars, o.tiepTuc, o.dataFile, (S.setup || {}).at, S.fields.map(f => [f.key, f.value, f.has])]);
  }
  function renderPreflight() {
    if (!S) return;
    const cu = pf.items && pf.dau !== dauPreflight(pf.setup), items = cu ? null : pf.items;
    const dem = items ? Object.entries(MUC).map(([k, [b, t]]) => [b, t, items.filter(x => x.muc === k).length]).filter(x => x[2]) : [];
    $('pfSum').innerHTML = dem.map(([b, t, n]) => badge(b, `${t} ${n}`)).join('');
    let h = '<p class="region-note">' + (cu ? 'Lựa chọn đã đổi từ lần kiểm tra trước. Bấm <b>Kiểm tra</b> để kiểm tra lại.'
      : 'Chưa kiểm tra. Chọn folder rồi bấm <b>Kiểm tra</b>. Khi bấm <b>Chạy</b>, tool cũng tự kiểm tra trước.') + '</p>';
    if (pf.dang) h = loading('Đang kiểm tra biến và server...');
    else if (pf.loi) h = errorBox({ title: 'Chưa kiểm tra được.', msg: pf.loi, retry: 'preflight:' + (pf.setup ? 'setup' : 'run') });
    else if (items) {
      const dong = x => `<div class="u-sm u-wrap">${badge(...MUC[x.muc])} <b>${esc(x.ten)}</b>: ${esc(x.chiTiet)}${x.cach ? `<div class="u-muted">${esc(x.cach)}</div>` : ''}</div>`;
      h = `<div class="stack stack--sm">${items.map(dong).join('')}</div>`;
    }
    if ($('preflight').dataset.sig === h) return;   // không đọc lại cùng nội dung mỗi lần vẽ
    $('preflight').dataset.sig = h; $('preflight').innerHTML = h;
  }
  async function kiemTra(el, setup) {
    const o = runOptions(), q = new URLSearchParams({ setup: setup ? 1 : 0, keepVars: o.keepVars ? 1 : 0, tiepTuc: o.tiepTuc ? 1 : 0, dataFile: setup ? '' : o.dataFile });
    if (!setup) selected().forEach(f => q.append('folder', f));
    pf = { dang: true, setup, dau: dauPreflight(setup) }; buttons();
    const r = await busy(el, () => api.get('/api/preflight?' + q));
    pf = { setup, dau: pf.dau, loi: r.error || '', items: r.error ? null : r.items }; buttons();
    return pf.items;
  }
  // true: được chạy tiếp. Dòng Chặn có thể bỏ qua (server, folder chuẩn bị FAIL) thì hỏi người dùng
  async function duocChay(el, setup) {
    const items = await kiemTra(el, setup), chan = (items || []).filter(x => x.muc === 'chan'), han = chan.find(x => !x.hoi);
    if (items && !chan.length) return true;
    go('runner');
    if (!items) { toast('Chưa kiểm tra được nên chưa chạy: ' + pf.loi, 'error'); return false; }
    if (han) { toast(`${han.ten}: ${han.chiTiet} ${han.cach}`, 'error'); return false; }
    return confirmModal({ title: 'Có mục chưa đạt, vẫn chạy?', body: chan.map(x => `${x.ten}: ${x.chiTiet} ${x.cach}`).join(' '), okLabel: 'Vẫn chạy', cancelLabel: 'Không chạy' });
  }
  $('btnKiemTra').onclick = e => kiemTra(e.currentTarget, false);

  /* ---------------- tuỳ chọn chạy (giống Collection Runner của Postman + giữ biến giữa folder) ---------------- */
  const OPT_KEY = 'newman-runner-opts';
  const OPT_IDS = { keepVars: 'optKeep', tiepTuc: 'optTiepTuc', bail: 'optBail', iterations: 'optIter', dataFile: 'optData', delay: 'optDelay', timeoutSec: 'optTimeout' };
  function runOptions() {
    const o = { keepVars: $('optKeep').checked, tiepTuc: $('optTiepTuc').checked, bail: $('optBail').checked, iterations: Number($('optIter').value) || 1, dataFile: $('optData').value,
      delay: Number($('optDelay').value) || 0, timeout: (Number($('optTimeout').value) || 120) * 1000 };
    return o;
  }
  function saveOpts() {
    const v = {}; for (const [k, id] of Object.entries(OPT_IDS)) { const el = $(id); v[k] = el.type === 'checkbox' ? el.checked : el.value; }
    try { localStorage.setItem(OPT_KEY, JSON.stringify(v)); } catch (e) {}
    optSummary();
  }
  function loadOpts() {
    let v = {}; try { v = JSON.parse(localStorage.getItem(OPT_KEY) || '{}'); } catch (e) {}
    for (const [k, id] of Object.entries(OPT_IDS)) { if (v[k] === undefined || k === 'dataFile') continue; const el = $(id); if (el.type === 'checkbox') el.checked = !!v[k]; else el.value = v[k]; }
    $('optData').dataset.want = v.dataFile || '';
  }
  function optSummary() {
    const o = runOptions(), d = (S && S.dataFiles || []).find(x => x.name === o.dataFile), a = [];
    if (o.keepVars) a.push('giữ biến'); if (o.tiepTuc) a.push('tiếp tục từ lượt trước'); if (o.iterations > 1) a.push(o.iterations + ' vòng'); if (d) a.push(d.name + ' (' + d.rows + ' dòng)');
    if (o.delay) a.push('nghỉ ' + o.delay + ' ms'); if (o.bail) a.push('dừng ở lỗi đầu'); if (o.timeout !== 120000) a.push('chờ ' + o.timeout / 1000 + ' giây');
    $('optSum').textContent = a.length ? '· ' + a.join(', ') : '';
    $('conc').disabled = o.keepVars; $('conc').title = o.keepVars ? 'Đang bật "Giữ biến giữa các folder" nên chạy lần lượt' : 'Số folder chạy song song';
    const lt = S && S.lastRun; $('tiepTucInfo').hidden = !o.tiepTuc;
    $('tiepTucInfo').textContent = lt ? `Dùng biến của lượt ${lt.label}, xong lúc ${lt.at}.` : 'Chưa có lượt trước, sẽ chạy với biến ban đầu.';
    if (S) renderPreflight();
    $('dataInfo').textContent = d ? (d.error ? 'Lỗi: ' + d.error : d.rows + ' dòng → ' + d.rows + ' vòng chạy. Biến: ' + d.columns.map(c => '{{' + c + '}}').join(', ')) : '';
  }
  function renderOpts() {
    if (!S) return;
    const sel = $('optData'), want = sel.value || sel.dataset.want || '';
    sel.innerHTML = '<option value="">Không dùng</option>' + (S.dataFiles || []).map(d => `<option value="${esc(d.name)}">${esc(d.name)}${d.error ? ' (lỗi)' : ' – ' + d.rows + ' dòng'}</option>`).join('');
    if ((S.dataFiles || []).some(d => d.name === want)) sel.value = want;
    optSummary();
  }
  loadOpts();
  Object.values(OPT_IDS).forEach(id => $(id).addEventListener('change', saveOpts));
  $('btnData').onclick = () => $('fileData').click();
  $('fileData').onchange = async () => {
    const f = $('fileData').files[0]; $('fileData').value = ''; if (!f) return;
    const r = await busy($('btnData'), async () => api.post('/api/data', { name: f.name, content: await f.text() }));
    if (r.error) return toast(r.error, 'error');
    S.dataFiles = r.dataFiles; $('optData').dataset.want = r.name; $('optData').value = ''; renderOpts(); $('optData').value = r.name; saveOpts();
    toast(`Đã nạp ${r.name}: ${r.rows} dòng (mỗi dòng 1 vòng chạy).`, 'success');
  };
  $('btnStop').onclick = e => busy(e.currentTarget, () => api.post('/api/stop'));
  $('btnSave').onclick = e => job && save(job.id, e.currentTarget);
  async function docLaiFile(el) {
    const r = await busy(el, () => api.post('/api/reload')); if (r.error) return toast(r.error, 'error');
    S = r; varsSig = ''; render();
    if (fileChan()) return toast(fileChan().msg + ' Chưa sửa xong.', 'error');
    toast('Đã đọc lại file. Bấm lại "Chạy folder chuẩn bị" trước khi chạy test.', 'success');
  }
  $('btnReload').onclick = e => docLaiFile(e.currentTarget);
  $('selAll').onclick = () => setChecked((f, i) => !i.dataset.parent);
  $('selNone').onclick = () => setChecked(() => false);
  $('selNew').onclick = () => setChecked((f, i) => { const kids = S.folders.filter(x => x.parent === f.name);
    if (!i.dataset.parent) return !kids.length || !kids.some(k => doneInfo(k)) ? !doneInfo(f) : false;
    const p = S.folders.find(x => x.name === f.parent); return S.folders.filter(x => x.parent === p.name).some(k => doneInfo(k)) && !doneInfo(f); });
  $('selFail').onclick = () => setChecked(f => { const d = (S.doneFolders || {})[f.name]; return !!(d && d.totals.fail); });
  $('btnUndone').onclick = async e => { const r = await busy(e.currentTarget, () => api.post('/api/undone')); if (!r.error) { S = r; renderTree(); renderFiles(); } };

  route();
  load();
})();
