/*
 * Test tự động cho giao diện: đọc ui/styles.css và so với design-system/tool-newman-sds/MASTER.md (độ tương phản, cỡ chữ, token).
 * Không cần trình duyệt. Chạy: cd runner && npm run test:giao-dien
 */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const CSS = fs.readFileSync(path.join(__dirname, '..', 'ui', 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const khoiRoot = css => { const i = css.indexOf(':root {'); return css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i)); };
const docToken = khoi => Object.fromEntries([...khoi.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const SANG = docToken(khoiRoot(CSS)), TOI = Object.assign({}, SANG, docToken(khoiRoot(CSS.slice(CSS.indexOf('prefers-color-scheme: dark')))));

function mau(theme, ten) {   // giá trị hex của token, đi theo var(--...) nếu token trỏ sang token khác
  const v = theme[ten]; assert.ok(v, 'thiếu token ' + ten);
  const tro = v.match(/^var\((--[\w-]+)\)$/); if (tro) return mau(theme, tro[1]);
  assert.match(v, /^#[0-9a-f]{6}$/i, `${ten} phải là màu hex 6 số, đang là "${v}"`); return v;
}
function doSang(hex) {   // độ sáng tương đối theo WCAG 2
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function tuongPhan(a, b) { const [x, y] = [doSang(a), doSang(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); }

const NEN = ['--c-bg', '--c-surface', '--c-surface-2', '--c-surface-hover'];
const CHU = [   // [chữ, các nền chữ đó nằm trên]: tối thiểu 4.5:1
  ['--c-text', [...NEN, '--c-primary-soft']], ['--c-text-muted', NEN], ['--c-primary-text', ['--c-surface', '--c-surface-2', '--c-primary-soft']],
  ['--c-on-primary', ['--c-primary', '--c-primary-hover', '--c-primary-active']], ['--c-on-danger', ['--c-danger']],
  ...['pass', 'fail', 'skip', 'run', 'probe', 'warn'].map(t => [`--c-${t}`, [`--c-${t}-bg`, '--c-surface']]),
  ...['--m-get', '--m-post', '--m-put', '--m-patch', '--m-delete', '--http-2xx', '--http-3xx', '--http-4xx', '--http-5xx', '--http-none'].map(t => [t, ['--c-surface']]),
  ['--c-side-text', ['--c-side', '--c-side-2', '--c-side-hover']], ['--c-side-muted', ['--c-side', '--c-side-2']], ['--c-code-text', ['--c-code-bg']],
];
const VIEN = [['--c-input-border', ['--c-surface']], ['--c-focus', ['--c-bg', '--c-surface']]];   // viền mang nghĩa: tối thiểu 3:1

for (const [ten, theme] of [['sáng', SANG], ['tối', TOI]]) {
  test(`theme ${ten}: chữ đạt 4.5:1, viền ô nhập và focus đạt 3:1`, () => {
    const loi = [];
    for (const [ds, min] of [[CHU, 4.5], [VIEN, 3]]) for (const [chu, nen] of ds) for (const n of nen) {
      const t = tuongPhan(mau(theme, chu), mau(theme, n)); if (t < min) loi.push(`${chu} trên ${n}: ${t.toFixed(2)}:1, cần ${min}:1`);
    }
    assert.deepEqual(loi, []);
  });
}

test('nhãn và nút lọc thông tin dùng màu Indigo, không trùng màu ĐANG CHẠY', () => {
  const luat = [...CSS.matchAll(/([^{}]*\.(?:badge|chip)--info[^{}]*)\{([^}]*)\}/g)]; assert.equal(luat.length, 3);
  luat.forEach(m => { assert.match(m[2], /--c-primary-text/); assert.ok(!/--c-run/.test(m[2]), m[1].trim()); });
});

test('mọi token được dùng đều đã khai báo', () => {
  const khai = new Set([...CSS.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
  assert.deepEqual([...new Set([...CSS.matchAll(/var\((--[\w-]+)/g)].map(m => m[1]))].filter(t => !khai.has(t)), []);
});

test('không có chữ nhỏ hơn 12px, lớp xếp chồng chỉ dùng token --z-*', () => {
  const nho = [...CSS.matchAll(/font-size\s*:\s*([\d.]+)(rem|px)/g)].filter(m => m[1] * (m[2] === 'rem' ? 16 : 1) < 12);
  assert.deepEqual(nho.map(m => m[0]).filter(x => !/font-size: (7|2\.9)px/.test(x)), []);   // hai cỡ này là đơn vị trong hình SVG của biểu đồ tròn
  assert.deepEqual([...CSS.matchAll(/z-index\s*:\s*([^;}]+)/g)].map(m => m[1].trim()).filter(v => !v.startsWith('var(--z-')), []);
});

test('icon chỉ dùng SVG, không viết style thẳng trong HTML (trừ độ rộng thanh tiến độ)', () => {
  const loi = [], doc = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const bo = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/ .*$/gm, '');
  for (const f of ['ui.html', 'ui/app.js', 'ui/components.js', 'ui/uitest.js']) bo(doc(f)).split('\n').forEach(d => {
    const kyTu = d.match(/[\u2300-\u27BF\u2B00-\u2BFF]|[\u{1F000}-\u{1FAFF}]/u); if (kyTu) loi.push(`${f}: ký tự ${kyTu[0]} dùng làm icon`);
    for (const m of d.matchAll(/style="(?!width:\$\{)[^"]*"/g)) loi.push(`${f}: ${m[0]}`);
  });
  assert.deepEqual(loi, []);
  const coIcon = new Set([...doc('ui/components.js').matchAll(/^ {4}(\w+): '<(?:path|rect|circle)/gm)].map(m => m[1]));
  const goi = ['ui.html', 'ui/app.js', 'ui/uitest.js', 'ui/components.js'].flatMap(f => [...doc(f).matchAll(/(?:\bicon\('|\bicon: '|data-icon=")(\w+)/g)].map(m => m[1]));
  assert.deepEqual([...new Set(goi)].filter(n => !coIcon.has(n)), [], 'tên icon không có trong ICONS');
});

test('nhãn trên giao diện theo từ điển trong UX_REFERENCE.md, không còn nhãn cũ', () => {
  const CU = /Chạy mặc định|[Ff]older (chạy )?mặc định|>Mặc định<|'Mặc định'|Bỏ làm mờ|Lưu kết quả|Lịch sử chạy|bấm Run|>Run<|Mở Runner|Các lần chạy UI trong phiên/;
  const boChuThich = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/ .*$/gm, '');
  const loi = [];
  for (const f of ['ui.html', 'ui/app.js', 'ui/components.js', 'ui/uitest.js', 'ui/styles.css', 'core/api-session.js']) {
    boChuThich(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).split('\n').forEach(d => { const m = d.match(CU); if (m) loi.push(f + ': ' + m[0]); });
  }
  assert.deepEqual(loi, []);
});
