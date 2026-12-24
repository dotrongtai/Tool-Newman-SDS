/* Biến kiểm tra điền trên form thành script và ghép vào bản sao collection trước khi chạy. */
'use strict';
const { itemKey } = require('../data/collection');

const OFF_TAG = ' (đã tắt trên tool)';
// Các loại kiểm tra trên form (nhãn hiển thị cho người không viết code)
const CHECK_KINDS = {
  status: { label: 'Mã HTTP', ops: ['=', '≠', 'thuộc'] },
  field: { label: 'Trường trong response', ops: ['=', '≠', 'chứa', 'không chứa', '>', '≥', '<', '≤', 'có', 'không có', 'rỗng', 'không rỗng'] },
  body: { label: 'Nội dung response', ops: ['chứa', 'không chứa'] },
  time: { label: 'Thời gian phản hồi (ms)', ops: ['<', '≤'] },
  header: { label: 'Header response', ops: ['có', '=', 'chứa'] },
};
const NO_VALUE = ['có', 'không có', 'rỗng', 'không rỗng'];
function checkError(c) {
  const k = CHECK_KINDS[c && c.kind]; if (!k) return 'Chưa chọn loại kiểm tra';
  if (!k.ops.includes(c.op)) return 'Phép so sánh không hợp lệ';
  if ((c.kind === 'field' || c.kind === 'header') && !String(c.path || '').trim()) return c.kind === 'field' ? 'Chưa điền tên trường (vd data.id)' : 'Chưa điền tên header';
  if (!NO_VALUE.includes(c.op) && String(c.value === undefined ? '' : c.value).trim() === '' && c.kind !== 'field') return 'Chưa điền giá trị';
  if (c.kind === 'time' && !(Number(c.value) > 0)) return 'Thời gian phải là số ms lớn hơn 0';
  if (c.kind === 'status' && !String(c.value).split(/[,\s]+/).filter(Boolean).every(x => /^\d{3}$/.test(x))) return 'Mã HTTP phải là số 3 chữ số (nhiều mã cách nhau dấu phẩy)';
  return '';
}
const checkLabel = c => '[Sửa] ' + (c.kind === 'field' ? c.path : c.kind === 'header' ? 'header ' + c.path : CHECK_KINDS[c.kind].label) + ' ' + c.op + (NO_VALUE.includes(c.op) ? '' : ' ' + c.value);
// sinh 1 dòng pm.test từ kiểm tra trên form (giá trị đưa vào bằng JSON.stringify nên không chèn được code)
function checkScript(c) {
  const J = JSON.stringify, name = J(checkLabel(c));
  const helpers = 'function __v(s){s=String(s).trim();if(s===\'\')return \'\';try{return JSON.parse(s);}catch(e){return s;}}' +
    'function __get(o,p){return String(p).replace(/\\[(\\d+)\\]/g,\'.$1\').split(\'.\').filter(Boolean).reduce(function(a,k){return a==null?undefined:a[k];},o);}' +
    'function __eq(a,b){return JSON.stringify(a)===JSON.stringify(b)||String(a)===String(b);}' +
    'function __s(a){return typeof a===\'string\'?a:JSON.stringify(a);}function __ok(ok,m){if(!ok)throw new Error(m);}';
  let body;
  if (c.kind === 'status') body = `var codes=${J(String(c.value).split(/[,\s]+/).filter(Boolean).map(Number))};var ok=codes.indexOf(pm.response.code)>=0;__ok(${J(c.op)}==='≠'?!ok:ok,'HTTP '+pm.response.code);`;
  else if (c.kind === 'time') body = `var t=pm.response.responseTime,lim=${Number(c.value)};__ok(${J(c.op)}==='<'?t<lim:t<=lim,'thời gian '+t+' ms');`;
  else if (c.kind === 'body') body = `var has=pm.response.text().indexOf(${J(String(c.value))})>=0;__ok(${J(c.op)}==='chứa'?has:!has,'nội dung response '+(has?'có':'không có')+' '+${J(String(c.value))});`;
  else if (c.kind === 'header') body = `var h=pm.response.headers.get(${J(c.path)});var op=${J(c.op)},v=${J(String(c.value || ''))};var ok=op==='có'?h!==undefined&&h!==null:op==='='?String(h)===v:String(h||'').indexOf(v)>=0;__ok(ok,'header = '+h);`;
  else body = `var j;try{j=pm.response.json();}catch(e){throw new Error('Response không phải JSON');}var a=__get(j,${J(c.path)}),e=__v(${J(String(c.value === undefined ? '' : c.value))}),op=${J(c.op)},ok;
switch(op){case '=':ok=__eq(a,e);break;case '≠':ok=!__eq(a,e);break;case 'chứa':ok=__s(a).indexOf(String(e))>=0;break;case 'không chứa':ok=a===undefined||__s(a).indexOf(String(e))<0;break;
case '>':ok=Number(a)>Number(e);break;case '≥':ok=Number(a)>=Number(e);break;case '<':ok=Number(a)<Number(e);break;case '≤':ok=Number(a)<=Number(e);break;
case 'có':ok=a!==undefined;break;case 'không có':ok=a===undefined;break;case 'rỗng':ok=a===undefined||a===null||a===''||(Array.isArray(a)&&!a.length)||(typeof a==='object'&&!Object.keys(a).length);break;default:ok=!(a===undefined||a===null||a===''||(Array.isArray(a)&&!a.length)||(typeof a==='object'&&!Object.keys(a).length));}
__ok(ok,${J(c.path)}+' đang là '+(a===undefined?'(không có)':__s(a)));`;
  return `pm.test(${name},function(){${helpers}${body}});`;
}
// Áp phần sửa vào bản sao collection trước khi chạy
function applyOverrides(col, ov) {
  if (!ov || !Object.keys(ov).length) return col;
  col = JSON.parse(JSON.stringify(col));
  (function walk(items, folders) {
    for (const it of items || []) {
      if (it.item) { walk(it.item, folders.concat(it.name)); continue; }
      const o = ov[itemKey(folders.join(' / '), it.name)]; if (!o) continue;
      const pre = (o.off || []).length ? `(function(){var __off=${JSON.stringify(o.off)};var __t=pm.test;pm.test=function(n,f){if(__off.indexOf(n)>=0)return __t.skip(n+${JSON.stringify(OFF_TAG)},f);return __t.apply(this,arguments);};for(var k in __t){pm.test[k]=__t[k];}})();` : '';
      const add = (o.add || []).filter(c => !checkError(c)).map(checkScript);
      it.event = it.event || [];
      let ev = it.event.find(e => e.listen === 'test');
      if (!ev) { ev = { listen: 'test', script: { type: 'text/javascript', exec: [] } }; it.event.push(ev); }
      ev.script = Object.assign({}, ev.script); ev.script.exec = [].concat(pre ? [pre] : [], [].concat(ev.script.exec || []), add);
    }
  })(col.item, []);
  return col;
}

module.exports = { OFF_TAG, CHECK_KINDS, NO_VALUE, checkError, checkLabel, applyOverrides };
