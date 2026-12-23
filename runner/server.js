#!/usr/bin/env node
/*
 * Giao diện web chạy test Postman theo folder (Newman). Mở bằng chay_test.bat → trình duyệt http://localhost:8765
 * - Nhập mật khẩu + dbToken (lưu ở runner\.secrets.json nếu chọn ghi nhớ)
 * - Tự chạy SETUP_01 + SP_SETUP, sau đó chọn folder để chạy, xem PASS/FAIL trực tiếp
 * - Báo cáo ghi ở thư mục ketqua: .html (xem trên trình duyệt) và .md (dán Jira / gửi Claude đọc)
 * File này chỉ mở cổng và chia đường dẫn: server/api-routes (Test API), server/ui-routes (Test UI Web); điều phối lượt chạy ở core/.
 * Server chỉ nghe trên 127.0.0.1 (máy bạn), không mở ra mạng ngoài.
 */
if (Number(process.versions.node.split('.')[0]) < 16) { console.error('[LỖI] Cần Node.js 16 trở lên (đang dùng ' + process.version + '). Tải bản LTS tại https://nodejs.org'); process.exit(1); }
const CN = require('./cap_nhat');
if (!CN.isChild()) return CN.start();   // tiến trình cha: chỉ giữ cửa sổ và mở lại tool khi bấm "Cập nhật tool"
process.on('disconnect', () => process.exit(0));   // cửa sổ bị đóng thì tắt theo
const http = require('http');
const fs = require('fs');
const path = require('path');
const { send, emit, readBody, events } = require('./server/http');
const API = require('./server/api-routes');
const UI = require('./server/ui-routes');   // Test UI Web (kho Key, kịch bản, chạy Playwright)
const X = require('./core/api-session');

const PORT0 = Number(process.env.PORT || 8765);   // đổi cổng: đặt biến môi trường PORT
X.onEvent(emit);

let updating = false;
async function update() {
  if (updating) throw new Error('Đang cập nhật, đợi một chút.');
  if (X.running() || UI.running()) throw new Error('Đang chạy test, đợi xong hoặc bấm Dừng rồi cập nhật.');
  updating = true;
  try { await CN.prepare(); await UI.close(); } catch (e) { updating = false; throw e; }
}
async function updateRoute(req, res) {   // GET: có bản mới không, sẽ mất gì · POST: nạp bản mới
  if (req.method === 'GET') return send(res, 200, { id: CN.STARTED, coMoi: CN.hasNew(), mat: X.unsaved(UI.unsaved()) });
  if (!UI.sameOrigin(req)) return send(res, 403, { error: 'Chỉ dùng được từ giao diện của tool.' });
  try { await update(); } catch (e) { return send(res, 409, { error: e.message }); }
  res.on('close', () => setTimeout(() => process.exit(CN.RESTART), 100)); return send(res, 200, { ok: true });
}
function staticFile(res, name) {   // file tĩnh của giao diện: chỉ tên file .css/.js trong runner/ui, không cho đi ra thư mục khác
  const f = path.join(__dirname, 'ui', name);
  if (!/^[\w.-]+\.(css|js)$/.test(name) || name.includes('..') || !fs.existsSync(f)) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
  return send(res, 200, fs.readFileSync(f), name.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8');
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), p = u.pathname;
  try {
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) return send(res, 200, fs.readFileSync(path.join(__dirname, 'ui.html')), 'text/html; charset=utf-8');
    if (req.method === 'GET' && p.startsWith('/ui/')) return staticFile(res, decodeURIComponent(p.slice(4)));
    if (req.method === 'GET' && p === '/api/events') return events(req, res);
    if (p === '/api/update') return await updateRoute(req, res);
    if (p.startsWith('/api/ui/') || p === '/demo' || p === '/demo/') return await UI.handle(req, res, u, { send, emit, readBody, apiRuns: X.apiRuns });
    return await API.handle(req, res, u, { send, emit, readBody });
  } catch (e) { send(res, 500, { error: e.message }); }
});
function listen(port, left) {
  server.once('error', e => { if (e.code === 'EADDRINUSE' && left > 0) listen(port + 1, left - 1); else { console.error(e.message); process.exit(1); } });
  server.listen(port, '127.0.0.1', () => {
    const url = 'http://localhost:' + port; process.send({ port });
    console.log('Giao diện chạy test: ' + url + '\n(Giữ cửa sổ này mở trong lúc chạy. Đóng cửa sổ = tắt tool.)');
    if (!process.argv.includes('--no-open')) {
      const cmd = process.platform === 'win32' ? 'start "" "' + url + '"' : process.platform === 'darwin' ? 'open "' + url + '"' : 'xdg-open "' + url + '" >/dev/null 2>&1';
      require('child_process').exec(cmd, () => {});   // không mở được thì người dùng tự mở link
    }
  });
}
listen(PORT0, 10);
