/* Biến: tìm biến người dùng cần điền, ghép giá trị đã nhập và mật khẩu vào environment. */
'use strict';
const { listFolders } = require('./collection');

const SECRET_KEYS = ['password', 'dbToken'];
function applySecrets(env, secrets) {
  env = JSON.parse(JSON.stringify(env));
  for (const k of SECRET_KEYS) {
    if (!secrets[k]) continue;
    const v = (env.values || []).find(x => x.key === k);
    if (v) { if (!v.value) v.value = secrets[k]; } else (env.values = env.values || []).push({ key: k, value: secrets[k], enabled: true });
  }
  return env;
}
// ---------------- tự tìm các biến người dùng cần điền ----------------
// Quét collection theo đúng thứ tự chạy: biến nào được dùng ({{ten}} trong url/header/body/auth, hoặc đọc trong script)
// mà KHÔNG được request đứng trước tự set (pm.environment.set, setj('ten',...)...) thì người dùng phải điền.
const LABELS = {
  userID: 'Tài khoản đăng nhập', username: 'Tài khoản đăng nhập', password: 'Mật khẩu', companyId: 'Mã công ty (companyId)',
  dbToken: 'Token Query Studio (dbToken)', url_epos: 'Địa chỉ BE (url_epos)', dbApiUrl: 'Địa chỉ Query Studio (dbApiUrl)',
  user2: 'Tài khoản công ty 2', pass2: 'Mật khẩu công ty 2', com2: 'Mã công ty 2',
  typeTpl: 'Loại mẫu in dùng để test', kBillId: 'Id đơn để xem trước bản in', kType: 'Loại mẫu in của đơn kBillId',
  kBillId2: 'Id đơn loại khác (so sánh)', kType2: 'Loại mẫu in của đơn kBillId2', xDeviceId: 'Header X-DEVICE-ID',
};
const SECRET_RE = /pass(word|wd)?\d*$|^pass|password|pwd|token|secret|^authen|api[_-]?key|private[_-]?key|client[_-]?secret/i;
const isSecretKey = (k, v) => (v && v.type === 'secret') || SECRET_RE.test(k);
const STAGE = { pre: 0, req: 1, test: 2 };
const RE = {
  tpl: /\{\{([A-Za-z_][\w.\-]*)\}\}/g,
  pmGet: /pm\.(?:environment|variables|collectionVariables|globals|iterationData)\.get\(\s*['"`]([A-Za-z_][\w.\-]*)['"`]\s*\)/g,
  pmSet: /pm\.(?:environment|variables|collectionVariables|globals)\.set\(\s*['"`]([A-Za-z_][\w.\-]*)['"`]/g,
  fnSet: /(?:^|[^\w.$])set\w*\(\s*['"`]([A-Za-z_][\w.\-]*)['"`]/g,                         // hàm tự viết: setj('x', ...)
  fnGet: /(?:^|[^\w.$])([A-Za-z_$][\w$]*)\(\s*['"`]([A-Za-z_][\w.\-]*)['"`]\s*\)/g,        // hàm tự viết: env('x'), getj('x')
  preSet: /\.set\(\s*(?:['"]([A-Za-z_][\w.\-]*)['"]\s*\+|`([A-Za-z_][\w.\-]*)\$\{)/g,        // set('t1LRate' + i) / set(`t1LRate${i}`)
  arrSet: /\[((?:\s*['"][A-Za-z_][\w.\-]*['"]\s*,?)+)\]\s*\.forEach\(\s*\(?\s*([A-Za-z_$][\w$]*)\s*\)?\s*=>\s*\{?\s*pm\.\w+\.set\(\s*\2\b/g,   // ['a','b'].forEach(k => pm.environment.set(k, ...))
};
const scriptsOf = ev => (ev || []).filter(e => e && e.script).map(e => ({ stage: e.listen === 'test' ? 'test' : 'pre', code: [].concat(e.script.exec || []).join('\n') }));
// biến đọc trong script nhưng có giá trị dự phòng (x || 1, x ?? 1) hoặc chỉ dùng khi có (const a = get('x'); if (a) ...) => không bắt buộc
function optionalUse(code, m) {
  const after = code.slice(m.index + m[0].length);
  if (/^\s*(\|\||\?\?|[!=]==?)/.test(after)) return true;            // x || 1, x ?? 1, x === 'true'
  const start = m.index + m[0].search(/[A-Za-z_$]/);
  const before = code.slice(Math.max(0, start - 60), start);
  if (/if\s*\(\s*!?\s*(String\(|Number\()?$/.test(before)) return true;   // if (get('x')) ...
  const a = before.match(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*$/);
  return !!(a && new RegExp('if\\s*\\(\\s*' + a[1].replace(/\$/g, '\\$') + '\\s*[)&|]').test(after.slice(0, 400)));
}
function scanCollection(col, envKeys) {
  const uses = new Map(), sets = new Map(), login = new Set(), base = new Set(), prefixes = [];
  let idx = 0;
  const use = (k, name, stage, kind, optional) => {
    let u = uses.get(k);
    if (!u) uses.set(k, u = { idx, req: name, stage, count: 0, script: false, guarded: false, inField: false });
    u.count++; if (kind === 'field') u.inField = true; else if (optional) u.guarded = true; else u.script = true;
  };
  let curName = '';
  const set = (k, stage) => { if (!sets.has(k)) sets.set(k, { idx, stage, name: curName }); };
  const scanScript = (code, name, stage) => {
    curName = name;
    for (const m of code.matchAll(RE.pmSet)) set(m[1], stage);
    for (const m of code.matchAll(RE.fnSet)) set(m[1], stage);
    for (const m of code.matchAll(RE.preSet)) prefixes.push({ p: m[1] || m[2], idx, stage });
    for (const m of code.matchAll(RE.arrSet)) [...m[1].matchAll(/['"]([^'"]+)['"]/g)].forEach(x => set(x[1], stage));
    for (const m of code.matchAll(RE.pmGet)) use(m[1], name, stage, 'script', optionalUse(code, m));
    for (const m of code.matchAll(RE.fnGet)) if (!/^set/i.test(m[1]) && envKeys.has(m[2])) use(m[2], name, stage, 'script', optionalUse(code, m));
    for (const m of code.matchAll(RE.tpl)) use(m[1], name, stage, 'script', false);   // pm.variables.replaceIn('{{x}}')
  };
  const firstName = items => { for (const i of items || []) { if (i.item) { const n = firstName(i.item); if (n) return n; } else return i.name; } return ''; };
  (function walk(items, scope, auths) {
    for (const it of items || []) {
      if (it.item) {
        const fs0 = scriptsOf(it.event), nm = firstName(it.item);
        fs0.filter(s => s.stage === 'pre').forEach(s => scanScript(s.code, nm, 'pre'));
        walk(it.item, scope.concat(fs0), it.auth ? auths.concat(it.auth) : auths);
        fs0.filter(s => s.stage === 'test').forEach(s => scanScript(s.code, nm, 'test'));
        continue;
      }
      const own = scriptsOf(it.event);
      own.filter(s => s.stage === 'pre').forEach(s => scanScript(s.code, it.name, 'pre'));
      const r = Object.assign({}, it.request || {}); delete r.description;
      const field = JSON.stringify([r, r.auth ? null : auths[auths.length - 1] || null]);
      const fv = [...field.matchAll(RE.tpl)].map(m => m[1]);
      fv.forEach(k => use(k, it.name, 'req', 'field', false));
      const u = r.url, raw = typeof u === 'string' ? u : (u && u.raw) || '';
      const mb = raw.match(/^\{\{(\w+)\}\}/); if (mb) base.add(mb[1]);
      if (/login|authenticate|signin|sign-in|đăng nhập/i.test(it.name + ' ' + raw)) fv.forEach(k => login.add(k));
      own.filter(s => s.stage === 'test').forEach(s => scanScript(s.code, it.name, 'test'));
      idx++;
    }
  })(col.item, [], col.auth ? [col.auth] : []);
  // script cấp collection chạy trước mọi request: tính như dùng ở request đầu tiên
  const first = firstName(col.item);
  idx = 0; scriptsOf(col.event).forEach(s => scanScript(s.code, first + ' (script cấp collection)', s.stage));
  // biến được tự set trước lần dùng đầu tiên => không cần người dùng điền
  const before = (s, u) => !u || s.idx < u.idx || (s.idx === u.idx && STAGE[s.stage] <= STAGE[u.stage]);
  const auto = k => { const s = sets.get(k), u = uses.get(k);
    if (s && before(s, u)) return true;
    return prefixes.some(x => k.startsWith(x.p) && /^\d+$|^[A-Za-z]?\d*$/.test(k.slice(x.p.length)) && before(x, u)); };   // t1LRate0, t1LRate1...
  // bắt buộc: dùng trong url/header/body/auth, hoặc đọc trong script mà không lần nào kiểm tra có/không (if (x), x || mặc định, x === 'true')
  uses.forEach(u => { u.required = u.inField || (u.script && !u.guarded); });
  return { uses, sets, login, base, auto };
}
function detectFields(col, env, inputs, secrets) {
  inputs = inputs || {}; secrets = Object.assign({}, envSecrets(), secrets || {});
  const vals = {}; (env.values || []).forEach(v => { vals[v.key] = v; });
  const sc = scanCollection(col, new Set(Object.keys(vals)));
  const keys = [];
  const add = k => { if (k && !keys.includes(k)) keys.push(k); };
  sc.login.forEach(add); sc.base.forEach(add);          // tài khoản / mật khẩu / công ty, địa chỉ server: luôn hỏi
  sc.uses.forEach((u, k) => add(k));                    // mọi biến collection dùng
  const out = [];
  for (const k of keys) {
    if (sc.auto(k)) continue;                           // request trước tự sinh ra (Authen, id vừa tạo...)
    const v = vals[k] || {}, u = sc.uses.get(k), secret = isSecretKey(k, vals[k]);
    const fileVal = v.value === undefined || v.value === null ? '' : String(v.value);
    const own = inputs[k] !== undefined && inputs[k] !== null && String(inputs[k]) !== '';   // ô trống trong .inputs.json = dùng giá trị file
    const cur = secret ? (secrets[k] || fileVal) : (own ? String(inputs[k]) : fileVal);
    // biến collection tự set ở request sau (vd Authen dùng trong header của chính request đăng nhập, set ở script test): không bắt buộc nhập
    const setLater = sc.sets.has(k) && !sc.base.has(k);
    const has = !!cur.trim(), required = !setLater && (!!(u && u.required) || sc.login.has(k) || sc.base.has(k));
    const why = setLater ? 'collection tự set ở request ' + (sc.sets.get(k).name || 'sau') : sc.login.has(k) ? 'đăng nhập' : sc.base.has(k) ? 'địa chỉ server' : !(k in vals) ? 'không có trong environment' : !fileVal.trim() ? 'trống trong environment' : 'collection dùng';
    const main = secret || sc.login.has(k) || sc.base.has(k) || !has || !fileVal.trim();
    out.push({
      key: k, label: LABELS[k] || k, secret, value: secret ? '' : cur, masked: secret && has ? '••••••' : '',
      has, required, group: main ? 'main' : 'other', why,
      block: required && !has && (secret || sc.login.has(k) || sc.base.has(k)),   // thiếu thì không cho chạy SETUP (đăng nhập / server / bí mật)
      usedIn: u ? u.req : '', useCount: u ? u.count : 0, inEnv: k in vals,
      fromFile: !!fileVal.trim(), saved: secret ? !!secrets[k] : own,
    });
  }
  // nhóm chính lên trước: bắt buộc mà thiếu → đăng nhập/server/bí mật → không bắt buộc; nhóm "khác" giữ thứ tự dùng
  const rank = f => f.group === 'other' ? 3 : (f.required && !f.has) ? 0 : f.required ? 1 : 2;
  return out.map((f, i) => [f, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]);
}
// Collection chỉ còn các folder được chọn, theo đúng thứ tự chọn (giữ script và auth của folder cha như Newman)
function tachFolder(col, names) {
  const all = listFolders(col);
  const item = names.map(n => {
    const f = all.find(x => x.name === n); if (!f) return null;
    if (!f.depth) return col.item.find(x => x.item && x.name === n);
    const cha = col.item.find(x => x.item && x.name === f.parent);
    return Object.assign({}, cha, { item: [cha.item.find(x => x.item && x.name === n)] });
  }).filter(Boolean);
  return Object.assign({}, col, { item });
}
// Biến bắt buộc mà nhóm folder này dùng nhưng không tự tạo ra -> [{ key, req, secret, tu: [folder khác có tạo biến đó] }]
function bienFolderKhac(col, names, envKeys) {
  const sc = scanCollection(tachFolder(col, names), envKeys), all = listFolders(col), noiTao = new Map();
  for (const f of all) {
    for (const k of scanCollection(tachFolder(col, [f.name]), envKeys).sets.keys()) {
      const ds = noiTao.get(k) || []; if (f.depth && ds.includes(f.parent)) ds.splice(ds.indexOf(f.parent), 1);   // chỉ rõ folder con thay cho folder cha
      noiTao.set(k, ds.concat(f.name));
    }
  }
  const can = [...sc.uses].filter(([k, u]) => (u.required || sc.login.has(k) || sc.base.has(k)) && !sc.sets.has(k) && !sc.auto(k));
  return can.map(([key, u]) => ({ key, req: u.req, secret: isSecretKey(key), tu: noiTao.get(key) || [] }));
}
// Biến bí mật đang có giá trị ngay trong file environment (chỉ trả tên, không trả giá trị) – cảnh báo trước khi commit
const envSecretWarnings = env => (env.values || []).filter(v => isSecretKey(v.key, v) && v.value && !/^\{\{[^}]+\}\}$/.test(String(v.value).trim())).map(v => v.key);
// Biến môi trường hệ điều hành PM_<tên biến> (vd PM_password, PM_dbToken) – dùng khi chạy dòng lệnh / CI, không phải lưu file
function envSecrets() { const o = {}; Object.keys(process.env).forEach(k => { if (k.startsWith('PM_') && process.env[k]) o[k.slice(3)] = process.env[k]; }); return o; }
function applyInputs(env, inputs, secrets) {
  secrets = Object.assign({}, envSecrets(), secrets || {});
  env = JSON.parse(JSON.stringify(env)); env.values = env.values || [];
  const put = (k, val, force) => { if (val === undefined || val === null || val === '') return; const v = env.values.find(x => x.key === k); if (v) { if (force || !v.value) v.value = String(val); } else env.values.push({ key: k, value: String(val), enabled: true }); };
  Object.entries(inputs || {}).forEach(([k, v]) => put(k, v, true));
  Object.entries(secrets || {}).forEach(([k, v]) => put(k, v, true));   // mật khẩu người dùng nhập luôn thắng giá trị trong file
  return env;
}
const missingSecrets = (env, secrets) => SECRET_KEYS.filter(k => !((env.values || []).find(x => x.key === k && x.value)) && !secrets[k]);

module.exports = { SECRET_KEYS, applySecrets, isSecretKey, scanCollection, detectFields, tachFolder, bienFolderKhac, envSecretWarnings, envSecrets, applyInputs, missingSecrets };
