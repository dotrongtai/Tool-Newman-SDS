#!/usr/bin/env node
/*
 * Kiểm tra code của tool theo bộ rule phát triển, không cần cài thêm thư viện.   Chạy: npm run kiem-tra
 *  - Cú pháp mọi file .js
 *  - Lỗi bị chặn hẳn: debugger, console.log trong giao diện / máy chủ, giao diện hoặc lớp dữ liệu gọi thẳng Newman / Playwright
 *  - Nợ cũ chỉ được giảm, không được tăng (số hiện có ghi ở kiem_tra_code.json): catch rỗng, dòng quá dài, tên khai báo mà không dùng
 * Sau khi dọn bớt nợ: node kiem_tra_code.js --chot  để ghi lại mức mới (chỉ ghi khi không tăng).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const HERE = __dirname, MOC = path.join(HERE, 'kiem_tra_code.json'), DAI = 220;
const files = (function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? (/^(node_modules|backup|du-lieu)$/.test(f.name) ? [] : walk(path.join(d, f.name))) : f.name.endsWith('.js') ? [path.join(d, f.name)] : []);
})(HERE).map(f => path.relative(HERE, f).split(path.sep).join('/')).sort();

const DONG_LENH = /^(run_folder|run_ui|check_secrets|kiem_tra_code|install_hook|cap_nhat|server)\.js$/;   // chạy trong cửa sổ lệnh nên được in ra màn hình
const DUOC_CHAY = { newman: /^core\/api-runner\.js$/, 'playwright-core': /^(core\/ui-runner|server\/ui-routes)\.js$/ };            // nơi duy nhất được gọi thư viện chạy test
// lớp dưới không được gọi ngược lên lớp trên
const CAM = [[/^(core|data|report|safety)\//, /require\('[^']*\/server\//, 'gọi ngược lên lớp server/'], [/^(data|safety)\//, /require\('\.\.\/(core|report|server)\//, 'lớp dữ liệu gọi lớp chạy / báo cáo'], [/^ui\//, /\brequire\(/, 'giao diện gọi thẳng code phía sau']];
const DEM = {
  catchRong: { ten: 'catch rỗng (nuốt lỗi)', dem: s => (s.match(/catch\s*(\([^)]*\))?\s*\{\s*(\/\*[^*]*\*\/)?\s*\}/g) || []).length },
  dongDai: { ten: 'dòng dài hơn ' + DAI + ' ký tự', dem: s => s.split('\n').filter(l => l.length > DAI).length },
  khongDung: { ten: 'tên khai báo mà không dùng', dem: s => khongDung(s).length },
};
// hàm / hằng khai báo ở đầu dòng mà cả file chỉ xuất hiện đúng 1 lần
const khongDung = s => [...s.matchAll(/^ {0,2}(?:async )?(?:function|const|let) +([A-Za-z_$][\w$]*)/gm)].map(m => m[1]).filter(n => s.split(new RegExp('(?<![\\w$])' + n.replace(/\$/g, '\\$') + '(?![\\w$])')).length === 2);

const loi = [], hien = {};
for (const f of files) {
  const s = fs.readFileSync(path.join(HERE, f), 'utf8'), code = s.replace(/^\s*(\/\/|\*|\/\*).*$/gm, ''), test = f.startsWith('test/');
  const r = spawnSync(process.execPath, ['--check', path.join(HERE, f)], { encoding: 'utf8' }); if (r.status) loi.push(f + ': sai cú pháp. ' + (r.stderr.split('\n').find(l => /Error/.test(l)) || ''));
  if (test || f === 'kiem_tra_code.js') continue;
  if (/^\s*debugger\b/m.test(code)) loi.push(f + ': còn debugger');
  if (!DONG_LENH.test(f) && /console\.log\(/.test(code)) loi.push(f + ': còn console.log');
  for (const [lib, noi] of Object.entries(DUOC_CHAY)) if (new RegExp(`require(\\.resolve)?\\(['"]${lib}`).test(code) && !noi.test(f)) loi.push(f + ': gọi thẳng ' + lib + ' – phải đi qua lớp chạy test');
  for (const [noi, re, ly] of CAM) if (noi.test(f) && re.test(code)) loi.push(f + ': ' + ly);
  hien[f] = Object.fromEntries(Object.entries(DEM).map(([k, d]) => [k, d.dem(s)]).filter(x => x[1]));
}
const moc = fs.existsSync(MOC) ? JSON.parse(fs.readFileSync(MOC, 'utf8')) : null;
const chot = process.argv.includes('--chot'), tong = (o, k) => Object.values(o).reduce((a, n) => a + (n[k] || 0), 0);
if (moc && chot) { for (const k of Object.keys(DEM)) if (tong(hien, k) > tong(moc, k)) loi.push(`${DEM[k].ten}: tổng tăng từ ${tong(moc, k)} lên ${tong(hien, k)}`); }   // chốt lại sau khi chuyển file: so tổng
else if (moc) for (const [f, n] of Object.entries(hien)) for (const k of Object.keys(DEM)) {
  const cu = (moc[f] || {})[k] || 0; if ((n[k] || 0) > cu) loi.push(`${f}: ${DEM[k].ten} tăng từ ${cu} lên ${n[k]}` + (k === 'khongDung' ? ' (' + khongDung(fs.readFileSync(path.join(HERE, f), 'utf8')).join(', ') + ')' : ''));
}
if (loi.length) { console.error('CHƯA ĐẠT:\n  - ' + loi.join('\n  - ')); process.exit(1); }
if (!moc || chot) fs.writeFileSync(MOC, JSON.stringify(Object.fromEntries(Object.entries(hien).filter(x => Object.keys(x[1]).length)), null, 2) + '\n');
console.log(`OK – ${files.length} file. Nợ cũ còn: ` + Object.keys(DEM).map(k => tong(hien, k) + ' ' + DEM[k].ten).join(', '));
