/*
 * Nút "Cập nhật tool" trên giao diện: nạp mã mới mà không phải đóng / mở lại chay_test.bat.
 * server.js chạy thành 2 tiến trình: tiến trình cha (start) chỉ giữ cửa sổ, tiến trình con là tool thật.
 * Bấm nút: con cài thư viện nếu thiếu, kiểm tra mã mới có mở được không, rồi thoát với mã RESTART; cha mở lại con ở đúng cổng cũ.
 * Mã mới bị lỗi thì tool cũ vẫn chạy tiếp và báo lý do. (Riêng sửa file này thì cần mở lại chay_test.bat một lần.)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn, fork } = require('child_process');

const RESTART = 75, HERE = __dirname, STARTED = Date.now();
const isChild = () => !!(process.env.TOOL_CON && process.send);

function start() {
  let port = process.env.PORT;
  const run = args => {
    const env = Object.assign({}, process.env, { TOOL_CON: '1' }); if (port) env.PORT = String(port);
    const p = fork(path.join(HERE, 'server.js'), args, { env });
    p.on('message', m => { if (m && m.port) port = m.port; });
    p.on('exit', code => {
      if (code !== RESTART) process.exit(code === null ? 1 : code);
      console.log('Đang mở lại tool với bản mới...'); run([...new Set([...args, '--no-open'])]);   // tab đang mở tự tải lại, không mở thêm tab
    });
  };
  run(process.argv.slice(2));
}

// file mã mới hơn lúc tool khởi động (chép file mới vào hoặc git pull)
function hasNew(dir = HERE) {
  return fs.readdirSync(dir, { withFileTypes: true }).some(f => {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) return !/^(node_modules|backup|du-lieu|test)$/.test(f.name) && hasNew(p);
    return (/\.(js|html|css)$/.test(f.name) || f.name === 'package.json') && fs.statSync(p).mtimeMs > STARTED;
  });
}

const readPkg = f => JSON.parse(fs.readFileSync(f, 'utf8'));
function missingDeps() {
  const want = readPkg(path.join(HERE, 'package.json')).dependencies || {};
  return Object.keys(want).filter(n => { try { return readPkg(path.join(HERE, 'node_modules', n, 'package.json')).version !== want[n]; } catch (e) { return true; } });
}
const exec = (cmd, args, opt) => new Promise(r => {
  const p = spawn(cmd, args, Object.assign({ cwd: HERE, windowsHide: true }, opt)); let out = '';
  [p.stdout, p.stderr].forEach(s => s.on('data', d => { out = (out + d).slice(-3000); }));
  p.on('error', e => r({ code: 1, out: e.message })); p.on('close', code => r({ code, out }));
});
const errLine = out => (out.split('\n').find(l => /Error|ERR!/.test(l)) || out.trim().split('\n').pop() || '').trim();

// chuẩn bị trước khi mở lại; ném lỗi thì tool đang chạy giữ nguyên
async function prepare() {
  const deps = missingDeps();
  if (deps.length) {
    const r = await exec('npm install --no-fund --no-audit', [], { shell: true });   // shell: trên Windows npm là file .cmd
    if (r.code) throw new Error('Cài thư viện ' + deps.join(', ') + ' thất bại, kiểm tra mạng / proxy. ' + errLine(r.out));
  }
  const ui = fs.readdirSync(path.join(HERE, 'ui')).filter(f => f.endsWith('.js')).map(f => ['--check', path.join('ui', f)]);
  const checks = [['--check', 'server.js'], ...ui, ['-e', "require('./server/api-routes'); require('./server/ui-routes')"]];
  for (const a of checks) { const r = await exec(process.execPath, a); if (r.code) throw new Error('Bản mới bị lỗi nên tool giữ bản đang chạy. ' + errLine(r.out)); }
}

module.exports = { RESTART, STARTED, isChild, start, hasNew, prepare };
