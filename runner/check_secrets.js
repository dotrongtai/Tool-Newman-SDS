#!/usr/bin/env node
/*
 * Quét mật khẩu / token trước khi đẩy lên Git.
 *   node check_secrets.js            quét mọi file .json, .md, .sql trong thư mục Automation (trừ node_modules, ketqua)
 *   node check_secrets.js --staged   chỉ quét file đang git add (dùng trong git pre-commit hook)
 * Thoát với mã 1 nếu phát hiện, để commit bị chặn.
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = process.env.EASYPOS_DATA_DIR ? path.resolve(process.env.EASYPOS_DATA_DIR) : path.resolve(__dirname, '..');
const SKIP_DIR = /(^|[\\/])(node_modules|ketqua|backup|\.git)([\\/]|$)/;
const SECRET_KEY = /pass(word)?|pwd|token|secret|authen|api[_-]?key/i;
const isTemplate = v => /^\{\{[^}]+\}\}$/.test(String(v).trim());

function files() {
  if (process.argv.includes('--staged')) {
    let out = '';
    try { out = execSync('git diff --cached --name-only --diff-filter=ACM', { cwd: ROOT, encoding: 'utf8' }); } catch (e) { return []; }
    return out.split(/\r?\n/).filter(Boolean).map(f => path.join(ROOT, f)).filter(f => fs.existsSync(f));
  }
  const res = [];
  (function walk(d) {
    for (const n of fs.readdirSync(d)) {
      const p = path.join(d, n);
      if (SKIP_DIR.test(path.relative(ROOT, p))) continue;
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p); else res.push(p);
    }
  })(ROOT);
  return res;
}

const problems = [];
const add = (f, msg) => problems.push(path.relative(ROOT, f) + ': ' + msg);
for (const f of files()) {
  if (path.basename(f) === path.basename(__filename)) continue;   // bỏ qua file quét này (có từ khoá trong regex)
  const base = path.basename(f);
  if (/^\.(secrets|inputs|bien-mat)\.json$/.test(base)) { add(f, 'file chứa mật khẩu/giá trị nhập tay của máy bạn – không được commit'); continue; }
  if (!/\.(json|md|sql|txt|js|html)$/i.test(base)) continue;
  let s; try { s = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
  // 1. JWT thật (eyJ...)
  const jwt = s.match(/eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}/);
  if (jwt) add(f, 'có JWT/token thật: ' + jwt[0].slice(0, 16) + '...');
  // 2. Bearer <token> viết cứng
  const br = s.match(/Bearer\s+(?!\{\{)[A-Za-z0-9._\-]{20,}/);
  if (br) add(f, 'có header Bearer viết cứng: ' + br[0].slice(0, 20) + '...');
  // 3. environment: biến bí mật có giá trị
  if (/\.postman_environment\.json$/i.test(base)) {
    try {
      const env = JSON.parse(s);
      (env.values || []).forEach(v => {
        if ((v.type === 'secret' || SECRET_KEY.test(v.key)) && v.value && !isTemplate(v.value)) add(f, `biến "${v.key}" đang có giá trị – xoá trắng trước khi commit (người chạy tự nhập trên tool)`);
      });
    } catch (e) {}
  }
  // 4. "password": "xxx" viết cứng trong body/JSON
  const pw = [...s.matchAll(/\\?"(password|passwd|dbToken)\\?"\s*:\s*\\?"([^"\\{][^"\\]*)\\?"/gi)].filter(m => m[2] && m[2] !== '***');
  if (pw.length) add(f, `có "${pw[0][1]}" viết cứng trong file`);
}

if (problems.length) {
  console.error('\n[CHẶN] Phát hiện thông tin bí mật, không commit:\n  - ' + problems.join('\n  - ') + '\n');
  process.exit(1);
}
console.log('OK – không thấy mật khẩu / token trong ' + (process.argv.includes('--staged') ? 'các file đang commit' : ROOT));
