/*
 * Test UI Web – báo cáo HTML (1 file, kèm ảnh, mở bằng trình duyệt nào cũng được) và Markdown (dán Jira / gửi Claude).
 * Lưu vào thư mục ketqua: <thời gian>_UI_<tên>.html / .md, bản mới nhất: latest-ui.html / latest-ui.md
 * (không đụng tới latest.html của phần API).
 * Case FAIL tự lưu, không cần bấm: ketqua/loi-ui/<thời gian>_<tên>/ (loi.html, loi.md, ảnh từng bước lỗi) và
 * ketqua/loi-ui/tong-hop-loi.html gộp lỗi của mọi lần chạy.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { OUT } = require('../data/paths');
const { esc, fmtMs } = require('./format');

const NHAN = { pass: 'PASS', fail: 'FAIL', skip: 'BỎ QUA', running: 'ĐANG CHẠY' };
const pad = n => String(n).padStart(2, '0');
const stamp = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
const time = ms => new Date(ms).toLocaleString('vi-VN');
const optLine = o => [o.headless === false ? 'có hiện trình duyệt' : 'chạy ẩn', 'chờ tối đa ' + (o.timeout || 10) + ' giây/bước', o.keepSession && 'dùng chung phiên', Number(o.retries) > 0 && 'chạy lại FAIL ' + o.retries + ' lần', Number(o.slowMo) > 0 && 'chậm ' + o.slowMo + ' ms'].filter(Boolean).join(' · ');

function toHtml(run, title) {
  const t = run.totals, rate = t.pass + t.fail ? Math.round(t.pass / (t.pass + t.fail) * 100) : 0;
  const order = { fail: 0, skip: 1, pass: 2 };
  const list = run.cases.slice().sort((a, b) => order[a.status] - order[b.status]);
  const step = s => `<tr class="s-${s.status}"><td class="no">${esc(s.no)}</td><td><b>${esc(s.label)}</b>${s.key ? ` <code>${esc(s.key)}</code>` : ''}${s.gt ? ` <span class="gt">${esc(s.gt)}</span>` : ''}
    ${s.ghiChu ? `<div class="mo">${esc(s.ghiChu)}</div>` : ''}${s.expected ? `<div class="mo">Mong muốn: ${esc(s.expected)} · Thực tế: ${esc(s.actual === undefined ? '—' : s.actual)}</div>` : ''}${s.note ? `<div class="mo">${esc(s.note)}</div>` : ''}${s.err ? `<div class="err">${esc(s.err)}</div>` : ''}${s.url ? `<div class="mo">Trang: ${esc(s.url)}</div>` : ''}
    ${s.anh ? `<a class="anh" href="${s.anh}" onclick="this.classList.toggle('to');return false" title="Bấm để phóng to / thu nhỏ"><img src="${s.anh}" alt="Ảnh bước ${esc(s.no)}"></a>` : ''}</td><td><span class="b b-${s.status}">${NHAN[s.status] || ''}</span></td><td class="r">${esc(fmtMs(s.ms))}</td></tr>`;
  const net = c => (c.net || []).length ? `<details class="con" ${c.status === 'fail' ? 'open' : ''}><summary>API bị lỗi trong lúc chạy (${c.net.length})</summary>${c.net.map(n => `<div class="mo">Bước ${esc(n.buoc)}: <b>${esc(n.method)}</b> ${esc(n.url)} → ${n.http ? 'HTTP ' + n.http : 'không kết nối được'}</div><pre>${esc(n.body)}</pre>`).join('')}</details>` : '';
  const card = c => `<details class="c" data-s="${c.status}" ${c.status === 'fail' ? 'open' : ''}><summary><span class="b b-${c.status}">${NHAN[c.status]}</span><b>${esc(c.id)}</b><span class="g">${esc(c.ten)}</span><span class="mo">${esc(c.nhom)} · ${c.steps.length} bước · ${esc(fmtMs(c.ms))}${c.lan > 1 ? ' · lần chạy ' + c.lan : ''}</span></summary>
    <div class="body">${c.mongMuon ? `<p><b>Kết quả mong muốn:</b> ${esc(c.mongMuon)}</p>` : ''}${c.err ? `<p class="err"><b>Lý do:</b> ${esc(c.err)}</p>` : ''}
    <table><thead><tr><th>#</th><th>Bước</th><th>Kết quả</th><th class="r">Thời gian</th></tr></thead><tbody>${c.steps.map(step).join('')}</tbody></table>
    ${net(c)}${(c.console || []).length ? `<details class="con"><summary>Lỗi trong console trình duyệt (${c.console.length})</summary><pre>${esc(c.console.join('\n'))}</pre></details>` : ''}</div></details>`;
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>
:root{color-scheme:light dark;--bg:#f5f7fb;--s:#fff;--l:#e5e9f0;--t:#0f172a;--m:#64748b;--p:#16a34a;--pb:#dcfce7;--f:#dc2626;--fb:#fee2e2;--k:#64748b;--kb:#e2e8f0}
@media(prefers-color-scheme:dark){:root{--bg:#0b1020;--s:#121a2e;--l:#222d47;--t:#e5e9f2;--m:#94a3b8;--p:#4ade80;--pb:#0b2e1a;--f:#f87171;--fb:#3a1212;--k:#a3b1c6;--kb:#1e293b}}
*{box-sizing:border-box}body{margin:0;font:14px/1.5 "Segoe UI",system-ui,sans-serif;background:var(--bg);color:var(--t)}main{max-width:1100px;margin:0 auto;padding:24px 16px}h1{font-size:22px;margin:0 0 4px}
.mo{color:var(--m);font-size:12.5px;overflow-wrap:anywhere}.kpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:16px 0}.kpi div{background:var(--s);border:1px solid var(--l);border-radius:10px;padding:10px 14px}.kpi b{display:block;font-size:22px}
.f button{font:inherit;padding:5px 12px;border-radius:99px;border:1px solid var(--l);background:var(--s);color:inherit;cursor:pointer;margin:0 6px 12px 0}.f button.on{border-color:#4f46e5;color:#4f46e5;font-weight:600}
.c{background:var(--s);border:1px solid var(--l);border-radius:10px;margin-bottom:10px}.c[data-s=fail]{border-color:var(--f)}.c>summary{cursor:pointer;padding:10px 14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}.g{flex:1 1 200px}.body{padding:0 14px 14px}
table{width:100%;border-collapse:collapse}th{text-align:left;font-size:11px;text-transform:uppercase;color:var(--m)}td,th{padding:7px 6px;border-top:1px solid var(--l);vertical-align:top}.no{color:var(--m);white-space:nowrap}.r{text-align:right;white-space:nowrap}
.b{font-size:11px;font-weight:700;border-radius:99px;padding:2px 9px;white-space:nowrap}.b-pass{color:var(--p);background:var(--pb)}.b-fail{color:var(--f);background:var(--fb)}.b-skip{color:var(--k);background:var(--kb)}.err{color:var(--f);overflow-wrap:anywhere}.gt{background:var(--kb);border-radius:4px;padding:0 5px;overflow-wrap:anywhere}code{font-size:12px;overflow-wrap:anywhere}
.anh img{max-width:min(420px,100%);border:1px solid var(--l);border-radius:6px;margin-top:6px;display:block}.anh.to img{max-width:100%}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}
</style></head><body><main><h1>${esc(title)}</h1><div class="mo">${esc(time(run.startedAt))} · ${esc(fmtMs(run.endedAt - run.startedAt))} · trình duyệt ${esc(run.browser)} · ${esc(optLine(run.opts))}${run.status === 'stopped' ? ' · <b>đã dừng giữa chừng</b>' : ''}</div>
<div class="kpi"><div>Tổng<b>${t.total}</b></div><div>PASS<b style="color:var(--p)">${t.pass}</b></div><div>FAIL<b style="color:var(--f)">${t.fail}</b></div><div>Bỏ qua<b>${t.skip}</b></div><div>Tỉ lệ pass<b>${rate}%</b></div></div>
<div class="f"><button class="on" data-f="">Tất cả</button><button data-f="fail">FAIL (${t.fail})</button><button data-f="pass">PASS (${t.pass})</button><button data-f="skip">Bỏ qua (${t.skip})</button></div>
${list.map(card).join('\n')}
<script>document.querySelectorAll('.f button').forEach(function(b){b.onclick=function(){document.querySelectorAll('.f button').forEach(function(x){x.classList.toggle('on',x===b)});document.querySelectorAll('.c').forEach(function(c){c.hidden=!!b.dataset.f&&c.dataset.s!==b.dataset.f})}})</script>
</main></body></html>`;
}

const cell = s => String(s === undefined || s === null ? '' : s).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
function toMarkdown(run, title) {
  const t = run.totals, L = [`# ${title}`, '', `- Thời gian: ${time(run.startedAt)} (${fmtMs(run.endedAt - run.startedAt)})`, `- Trình duyệt: ${run.browser} · ${optLine(run.opts)}`, `- Kết quả: **PASS ${t.pass}** · **FAIL ${t.fail}** · BỎ QUA ${t.skip} / tổng ${t.total}`, ''];
  L.push('| Mã | Tên | Kết quả | Thời gian | Lý do |', '|---|---|---|---|---|');
  run.cases.forEach(c => L.push(`| ${cell(c.id)} | ${cell(c.ten)} | ${NHAN[c.status]} | ${fmtMs(c.ms)} | ${cell(c.err)} |`));
  const bad = run.cases.filter(c => c.status === 'fail');
  if (bad.length) L.push('', '## Chi tiết case FAIL');
  bad.forEach(c => {
    L.push('', `### ${c.id} – ${c.ten}`, ''); if (c.mongMuon) L.push(`- Kết quả mong muốn: ${c.mongMuon}`);
    const f = c.steps.filter(s => s.status === 'fail').pop() || {};
    L.push(`- Bước lỗi: ${f.no} – ${f.label}${f.key ? ' `' + f.key + '`' : ''}${f.gt ? ' = "' + f.gt + '"' : ''}`, `- Lỗi: ${f.err || c.err}`); if (f.url) L.push(`- Trang lúc lỗi: ${f.url}`);
    L.push('', 'Các bước tái hiện:', '');
    c.steps.forEach(s => L.push(`- ${s.no}. ${s.label}${s.key ? ' `' + s.key + '`' : ''}${s.gt ? ' = "' + s.gt + '"' : ''} → ${NHAN[s.status]}`));
    if ((c.net || []).length) { L.push('', 'API bị lỗi trong lúc chạy:', ''); c.net.forEach(n => L.push(`- Bước ${n.buoc}: ${n.method} ${n.url} → ${n.http ? 'HTTP ' + n.http : 'không kết nối được'}${n.body ? ': ' + n.body.replace(/\s+/g, ' ').slice(0, 400) : ''}`)); }
    if ((c.console || []).length) L.push('', 'Lỗi console:', '', '```', ...c.console.slice(0, 10), '```');
  });
  return L.join('\n') + '\n';
}

function save(run, label) {
  fs.mkdirSync(OUT, { recursive: true });
  const base = path.join(OUT, `${stamp(new Date(run.startedAt))}_UI_${slug(label) || 'run'}`), title = 'Test UI: ' + label;
  fs.writeFileSync(base + '.html', toHtml(run, title)); fs.writeFileSync(base + '.md', toMarkdown(run, title));
  ['html', 'md'].forEach(x => fs.copyFileSync(base + '.' + x, path.join(OUT, 'latest-ui.' + x)));
  return { html: base + '.html', md: base + '.md' };
}

/* ---------------- tự lưu case FAIL ---------------- */
const LOI = path.join(OUT, 'loi-ui'), TONG = path.join(LOI, 'tong-hop-loi.html'), GIU = 500;
// dữ liệu nằm trong chính file tổng hợp để lần sau ghi nối vào; file bị sửa hỏng thì làm lại từ đầu
function docTongHop() {
  try { const m = fs.readFileSync(TONG, 'utf8').match(/<script type="application\/json" id="du-lieu">([\s\S]*?)<\/script>/), a = m && JSON.parse(m[1]); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function tongHopHtml(rows) {
  const dem = {}; rows.forEach(r => { dem[r.id] = (dem[r.id] || 0) + 1; });
  const tr = r => `<tr data-id="${esc(r.id)}"><td class="n">${esc(time(r.at))}<div class="mo">${esc(r.lan)}</div></td><td><b>${esc(r.id)}</b><div>${esc(r.ten)}</div>${dem[r.id] > 1 ? `<span class="b">lỗi ${dem[r.id]} lần</span>` : ''}</td><td><div class="mo">${esc(r.buoc)}</div><div class="err">${esc(r.loi)}</div>${r.api ? `<div class="mo">API lỗi: ${esc(r.api)}</div>` : ''}${r.url ? `<div class="mo">Trang: ${esc(r.url)}</div>` : ''}</td>
    <td>${r.anh ? `<a href="${esc(r.anh)}" target="_blank"><img loading="lazy" src="${esc(r.anh)}" alt="Ảnh lúc lỗi ${esc(r.id)}"></a>` : '<span class="mo">Không chụp được</span>'}</td><td><a href="${esc(r.html)}">Từng bước</a></td></tr>`;
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tổng hợp case UI lỗi</title><style>
:root{color-scheme:light dark;--bg:#f5f7fb;--s:#fff;--l:#e5e9f0;--t:#0f172a;--m:#64748b;--f:#dc2626;--fb:#fee2e2}@media(prefers-color-scheme:dark){:root{--bg:#0b1020;--s:#121a2e;--l:#222d47;--t:#e5e9f2;--m:#94a3b8;--f:#f87171;--fb:#3a1212}}
*{box-sizing:border-box}body{margin:0;font:14px/1.5 "Segoe UI",system-ui,sans-serif;background:var(--bg);color:var(--t)}main{max-width:1300px;margin:0 auto;padding:24px 16px}h1{font-size:22px;margin:0 0 4px}.mo{color:var(--m);font-size:12.5px;overflow-wrap:anywhere}
.f{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0}.f input,.f select{font:inherit;padding:7px 10px;border:1px solid var(--l);border-radius:8px;background:var(--s);color:inherit;max-width:100%}.f input{flex:1 1 260px}
.w{overflow-x:auto;background:var(--s);border:1px solid var(--l);border-radius:10px}table{width:100%;min-width:760px;border-collapse:collapse}th{text-align:left;font-size:12px;color:var(--m)}td,th{padding:10px;border-top:1px solid var(--l);vertical-align:top}tr:first-child th{border-top:0}.n{white-space:nowrap}.err{color:var(--f);overflow-wrap:anywhere}
.b{font-size:11px;font-weight:700;border-radius:99px;padding:2px 9px;color:var(--f);background:var(--fb)}img{width:220px;border:1px solid var(--l);border-radius:6px;display:block}a{color:#4f46e5}@media(prefers-color-scheme:dark){a{color:#a5b4fc}}</style></head><body><main>
<h1>Tổng hợp case UI lỗi</h1><div class="mo">${rows.length} lỗi của ${Object.keys(dem).length} kịch bản, mới nhất ở trên. Giữ ${GIU} lỗi gần nhất.</div>
<div class="f"><input id="q" type="search" placeholder="Tìm mã, tên, lý do lỗi..." aria-label="Tìm lỗi"><select id="k" aria-label="Lọc kịch bản"><option value="">Mọi kịch bản</option>${Object.keys(dem).sort((a, b) => dem[b] - dem[a]).map(id => `<option value="${esc(id)}">${esc(id)} (${dem[id]})</option>`).join('')}</select></div>
<div class="w"><table><thead><tr><th>Thời gian</th><th>Kịch bản</th><th>Lỗi ở bước</th><th>Ảnh lúc lỗi</th><th>Chi tiết</th></tr></thead><tbody>${rows.map(tr).join('\n')}</tbody></table></div>
<script type="application/json" id="du-lieu">${JSON.stringify(rows).replace(/</g, '\\u003c')}</script>
<script>(function(){var q=document.getElementById('q'),k=document.getElementById('k');function f(){var t=q.value.trim().toLowerCase();document.querySelectorAll('tbody tr').forEach(function(r){r.hidden=!!(k.value&&r.dataset.id!==k.value)||(t&&r.textContent.toLowerCase().indexOf(t)<0)})}q.oninput=f;k.onchange=f})()</script></main></body></html>`;
}
// trả null khi không có case FAIL
function saveErrors(run, label) {
  const bad = run.cases.filter(c => c.status === 'fail'); if (!bad.length) return null;
  const ten = `${stamp(new Date(run.startedAt))}_${slug(label) || 'run'}`, dir = path.join(LOI, ten); fs.mkdirSync(dir, { recursive: true });
  const rows = bad.map(c => {
    const f = c.steps.filter(s => s.status === 'fail'), s = f[f.length - 1] || {}, n = (c.net || [])[c.net.length - 1]; let anh = '';
    c.steps.filter(x => x.anh).forEach(x => {   // ảnh bước lỗi, kèm ảnh của bước "Chụp ảnh" nếu có
      const m = x.anh.match(/^data:image\/(\w+);base64,(.*)$/); if (!m) return; const file = `${slug(c.id)}_buoc-${slug(x.no.replace(/\./g, '-')) || 'loi'}.${m[1] === 'jpeg' ? 'jpg' : 'png'}`;
      fs.writeFileSync(path.join(dir, file), Buffer.from(m[2], 'base64')); if (x === s || (!anh && x.status === 'fail')) anh = ten + '/' + file;
    });
    return { at: run.startedAt, lan: label, id: c.id, ten: c.ten, buoc: s.no ? `Bước ${s.no}: ${s.label}${s.key ? ' · ' + s.key : ''}${s.gt ? ' = ' + s.gt : ''}` : '', loi: s.err || c.err || '', url: s.url || '', api: n ? `${n.method} ${n.url} → ${n.http || 'không kết nối được'} ${n.body.replace(/\s+/g, ' ').slice(0, 200)}` : '', anh, html: ten + '/loi.html' };
  });
  const sub = Object.assign({}, run, { cases: bad, totals: { pass: 0, fail: bad.length, skip: 0, total: bad.length } }), title = 'Case UI lỗi: ' + label;
  fs.writeFileSync(path.join(dir, 'loi.html'), toHtml(sub, title)); fs.writeFileSync(path.join(dir, 'loi.md'), toMarkdown(sub, title));
  fs.writeFileSync(TONG, tongHopHtml(rows.concat(docTongHop()).slice(0, GIU)));
  return { n: bad.length, dir, ten, html: path.join(dir, 'loi.html') };
}
module.exports = { toHtml, toMarkdown, save, saveErrors, docTongHop, LOI, TONG };
