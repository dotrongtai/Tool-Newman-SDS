/*
 * API cho giao diện phần Test API (/api/*) và mở báo cáo. Chỉ đọc yêu cầu, gọi core/api-session, trả kết quả.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const X = require('../core/api-session');
const { OUT } = require('../data/paths');

const POST = {
  '/api/default-folders': b => { X.setDefaults(b); return X.state(); },
  '/api/save': b => ({ ok: true, saved: X.saveResult(b.id), folder: OUT }),
  '/api/inputs': b => { X.saveInputs(b); return Object.assign({ ok: true }, X.state()); },
  '/api/forget': () => { X.forgetSecrets(); return X.state(); },
  '/api/import': b => { const imported = X.importFile(b); return Object.assign({ ok: true, imported }, X.state()); },
  '/api/overrides': b => ({ map: X.setOverride(b) }),
  '/api/data': b => Object.assign({ ok: true }, X.addData(b)),
  '/api/data/delete': b => ({ ok: true, dataFiles: X.deleteData(b.name) }),
  '/api/select': b => { X.select(b); return X.state(); },
  '/api/undone': () => { X.clearDone(); return X.state(); },
  // chạy nền: lỗi khi bắt đầu báo qua log trực tiếp
  '/api/setup': (b, emit) => { X.runSetup().catch(e => emit({ t: 'log', msg: e.message })); return { ok: true }; },
  '/api/run': (b, emit) => { X.runFolders(b.folders || [], b.concurrency, b.options).catch(e => emit({ t: 'log', msg: e.message })); return { ok: true }; },
  '/api/stop': () => { X.stop(); return { ok: true }; },
  '/api/reload': () => { X.reload(); return X.state(); },
};
const GET = {
  '/api/state': () => X.state(),
  '/api/case': q => X.caseDetail(q.get('job'), q.get('key')),
  '/api/default-folders': () => X.getDefaults(),
  '/api/overrides': () => X.getOverrides(),
  '/api/preflight': async q => ({ items: await X.preflight({ folders: q.getAll('folder'), setup: q.get('setup') === '1',
    options: { keepVars: q.get('keepVars') === '1', tiepTuc: q.get('tiepTuc') === '1', dataFile: q.get('dataFile') || '' } }) }),
  '/api/reports': () => {   // báo cáo đã lưu trong thư mục ketqua (chỉ tên, ngày, dung lượng)
    const list = fs.existsSync(OUT) ? fs.readdirSync(OUT).filter(f => /\.(html|md)$/i.test(f)).map(f => { const st = fs.statSync(path.join(OUT, f)); return { name: f, url: X.reportUrl(f), size: st.size, at: st.mtimeMs }; }) : [];
    return { folder: OUT, reports: list.sort((a, b) => b.at - a.at).slice(0, 200) };
  },
};
const TEXT = 'text/plain; charset=utf-8', HTML = 'text/html; charset=utf-8';

function sendReport(res, u, send) {
  if (u.pathname.startsWith('/preview/')) {
    const html = X.preview(u.pathname.split('/')[2], u.searchParams.get('folder'));
    return html === null ? send(res, 404, 'Kết quả không còn trong bộ nhớ (tool đã khởi động lại). Chỉ xem lại được kết quả đã Lưu.', TEXT) : send(res, 200, html, HTML);
  }
  if (u.pathname.startsWith('/reports/loi-ui/')) {   // case UI lỗi tự lưu: chỉ mở file nằm trong ketqua/loi-ui
    const dir = path.join(OUT, 'loi-ui'), f = path.resolve(dir, decodeURIComponent(u.pathname.slice(16)));
    const type = { '.html': HTML, '.md': TEXT, '.jpg': 'image/jpeg', '.png': 'image/png' }[path.extname(f).toLowerCase()];
    if (!f.startsWith(dir + path.sep) || !type || !fs.existsSync(f)) return send(res, 404, 'Không thấy file', TEXT);
    return send(res, 200, fs.readFileSync(f), type);
  }
  const f = path.join(OUT, path.basename(decodeURIComponent(u.pathname.slice(9))));
  if (!fs.existsSync(f)) return send(res, 404, 'Không thấy báo cáo', TEXT);
  if (!/\.(html|md)$/i.test(f)) return send(res, 404, 'Chỉ mở được báo cáo .html / .md', TEXT);
  return send(res, 200, fs.readFileSync(f), f.endsWith('.html') ? HTML : TEXT);
}

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
async function handle(req, res, u, { send, emit, readBody }) {
  const p = u.pathname;
  try {
    if (req.method === 'GET' && /^\/(preview|reports)\//.test(p)) return sendReport(res, u, send);
    if (req.method === 'GET' && has(GET, p)) return send(res, 200, await GET[p](u.searchParams));
    if (req.method === 'POST' && has(POST, p)) return send(res, 200, POST[p](await readBody(req), emit));
    if (has(GET, p) && has(POST, p)) return send(res, 405, { error: 'Chỉ GET / POST' });
    return send(res, 404, { error: 'not found' });
  } catch (e) { return send(res, typeof e.code === 'number' ? e.code : 500, { error: e.message }); }
}
module.exports = { handle };
