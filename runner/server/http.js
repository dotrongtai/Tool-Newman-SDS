/* Việc chung của máy chủ: trả kết quả, đọc nội dung gửi lên, đẩy sự kiện trực tiếp tới giao diện. */
'use strict';
const clients = new Set();
const send = (res, code, body, type) => { res.writeHead(code, { 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const emit = ev => { const s = 'data: ' + JSON.stringify(ev) + '\n\n'; clients.forEach(c => c.write(s)); };
const readBody = req => new Promise(r => { let b = ''; req.setEncoding('utf8'); req.on('data', d => b += d); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch (e) { r({}); } }); });
function events(req, res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.write('data: ' + JSON.stringify({ t: 'hello' }) + '\n\n'); clients.add(res); req.on('close', () => clients.delete(res));
}

module.exports = { send, emit, readBody, events };
