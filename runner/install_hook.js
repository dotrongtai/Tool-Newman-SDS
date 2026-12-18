#!/usr/bin/env node
/* Cài git pre-commit hook: mỗi lần commit sẽ quét mật khẩu / token, phát hiện thì chặn commit. Chạy: npm run cai-hook */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
let top;
try { top = execSync('git rev-parse --show-toplevel', { cwd: __dirname, encoding: 'utf8' }).trim(); } catch (e) { console.error('[LỖI] Thư mục này chưa phải git repo (chạy git init trước).'); process.exit(1); }
const hook = path.join(top, '.git', 'hooks', 'pre-commit');
const rel = path.relative(top, path.join(__dirname, 'check_secrets.js')).split(path.sep).join('/');
fs.writeFileSync(hook, `#!/bin/sh\nnode "${rel}" --staged || exit 1\n`);
try { fs.chmodSync(hook, 0o755); } catch (e) {}
console.log('Đã cài pre-commit hook: ' + hook);
