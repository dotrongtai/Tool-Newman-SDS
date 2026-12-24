/*
 * Kho key chung: key-chung/keys.json ở gốc repo, ĐƯỢC commit để người khác pull về là có key.
 * Kho riêng vẫn là ui-test/keys.json (không commit). Tool ghép 2 kho thành một danh sách, mỗi key có trường kho:
 *   rieng  chỉ có trên máy này        chung  lấy từ kho chung        sua  key chung đang được sửa trên máy này
 * Dấu ghi thêm ở kho riêng:
 *   xacNhan   lần gần nhất key tìm đúng 1 phần tử bằng cách tìm 1      trungVoi  key khác trỏ cùng phần tử, thấy lúc kiểm tra
 *   suaTu     bản chung (capNhat) mà bản đang sửa dựa vào             daChung   bản dự phòng của key đã đưa vào kho chung
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { AUTO, readJson } = require('./paths');

const TEN = 'key-chung/keys.json', FILE = path.join(AUTO, 'key-chung', 'keys.json');
const CHUA_RO = '2000-01-01T00:00:00.000Z';   // key ghi tay thiếu capNhat: dùng mốc cố định để so được giữa các lần đọc

function doc() {
  if (!fs.existsSync(FILE)) return [];
  const dong = fs.readFileSync(FILE, 'utf8').split('\n').findIndex(l => /^(<{7}|={7}|>{7})/.test(l)) + 1;
  if (dong) throw new Error(`File ${TEN} còn dấu xung đột git ở dòng ${dong}. Giữ lại key của cả hai bên rồi xoá các dòng <<<<<<<, =======, >>>>>>>.`);
  let d; try { d = readJson(FILE); } catch (e) { throw new Error(e.message.replace('keys.json', TEN)); }
  if (!d || !Array.isArray(d.keys)) throw new Error(`File ${TEN} thiếu danh sách keys.`);
  return d.keys.map(k => Object.assign({}, k, { capNhat: k.capNhat || CHUA_RO }));
}
// mỗi key một dòng, sắp theo tên: hai người thêm key khác nhau thì git ít bị xung đột, xem diff cũng dễ
function ghi(keys) {
  const dong = keys.map(({ key, nhom, moTa, tim, trong, capNhat, xacNhan }) => ({ key, nhom, moTa, tim, trong, capNhat, xacNhan }))
    .sort((a, b) => (a.key < b.key ? -1 : 1)).map(k => JSON.stringify(k));
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, `{"version":1,"keys":[\n${dong.join(',\n')}\n]}\n`); fs.renameSync(tmp, FILE);
}

const cungCho = (a, b) => JSON.stringify([a.tim, a.trong || '']) === JSON.stringify([b.tim, b.trong || '']);   // tìm cùng một cách
const giong = (a, b) => cungCho(a, b) && a.nhom === b.nhom && a.moTa === b.moTa;
const laChung = k => k.kho === 'chung' || k.kho === 'sua';
const theoTen = keys => new Map(keys.map(k => [k.key, k]));
const boNhan = ({ kho, xacNhan, trungVoi, suaTu, daChung, chan, ...k }) => k;   // chỉ còn nội dung key, dùng khi nhập / xuất / nhận từ giao diện
const giuNhan = (cu, moi) => (cu && cungCho(cu, moi) ? Object.assign(moi, { xacNhan: cu.xacNhan, trungVoi: cu.trungVoi }) : moi);   // đổi cách tìm thì phải xác nhận lại
// trùng tên với key chung mà cách tìm khác, không phải do người dùng sửa từ bản chung hiện tại: phải hỏi dùng bản nào
const lechBan = (rieng, chung) => !rieng.daChung && rieng.suaTu !== chung.capNhat && !cungCho(rieng, chung);

// 2 kho thành 1 danh sách. haiBan: key riêng bị che vì trùng tên với key chung, chờ người dùng chọn
function ghep(chung, rieng) {
  const co = theoTen(chung), cu = theoTen(rieng), haiBan = [];
  const keys = chung.map(s => {
    const p = cu.get(s.key); if (p && lechBan(p, s)) haiBan.push(p);
    return p && !p.daChung && p.suaTu === s.capNhat && !giong(p, s) ? Object.assign({}, p, { kho: 'sua' }) : Object.assign({}, s, { kho: 'chung' });
  });
  return { keys: keys.concat(rieng.filter(k => !co.has(k.key)).map(k => Object.assign({}, k, { kho: 'rieng' }))), haiBan };
}
// phần phải ghi vào kho riêng khi lưu danh sách đã ghép. Không bao giờ đụng kho chung.
// Key chung giữ 1 bản dự phòng ở kho riêng: chuyển sang nhánh git chưa có kho chung thì key không biến mất.
function tachRieng(keys, chung, riengCu, chonChung = []) {
  const co = theoTen(chung), ra = keys.filter(k => !co.has(k.key) || !giong(k, co.get(k.key)))
    .map(k => Object.assign({}, k, { kho: undefined }, co.has(k.key) && { suaTu: co.get(k.key).capNhat, daChung: undefined }));
  const da = new Set(ra.map(k => k.key));
  riengCu.filter(p => co.has(p.key) && !da.has(p.key)).forEach(p => {
    const s = co.get(p.key); ra.push(lechBan(p, s) && !chonChung.includes(p.key) ? p : Object.assign({}, s, { daChung: true, suaTu: undefined }));
  });
  return ra;
}

const cach1 = k => JSON.stringify([k.tim[0], k.trong || '']), cuHon = (a, b) => a.capNhat < b.capNhat || (a.capNhat === b.capNhat && a.key < b.key);
// key nào là bản gốc khi nhiều key trỏ cùng phần tử: key chung, rồi key chọn theo tên, rồi key có trước
const uuTien = k => (laChung(k) ? 0 : k.tim.some(l => /\{\{/.test(l.value + (l.name || ''))) ? 1 : 2);
const goc = (a, b) => (uuTien(a) !== uuTien(b) ? uuTien(a) < uuTien(b) : cuHon(a, b));

// vì sao chưa đưa key vào kho chung được ('' = đưa được). mau: key của bộ mẫu demo; cung: tên các key đưa vào cùng lúc
function lyDoChan(k, keys, mau = [], cung = null) {
  if (k.kho === 'chung') return 'Đã ở kho chung';
  if (mau.some(m => m.key === k.key)) return 'Key của bộ mẫu demo, không đưa vào kho chung';
  const khac = keys.filter(x => x.key !== k.key), ten = khac.find(x => laChung(x) && x.key.toLowerCase() === k.key.toLowerCase());
  if (ten) return `Trùng tên với key chung "${ten.key}"`;
  const trung = khac.find(x => x.key === k.trungVoi) || khac.find(x => cach1(x) === cach1(k) && goc(x, k));
  if (trung) return `Trùng với "${trung.key}"${laChung(trung) ? ' đã có ở kho chung' : ''}`;
  if (k.tim.some(l => /https?:\/\/|\b\d{1,3}(\.\d{1,3}){3}\b/.test(l.value + ' ' + (l.name || '')))) return 'Cách tìm có địa chỉ web / IP, đổi máy chủ là hỏng';
  if (!k.xacNhan) return 'Chưa xác nhận';
  const cha = k.trong && keys.find(x => x.key === k.trong);
  if (cha && !laChung(cha) && cung && !cung.includes(cha.key)) return `Cần đưa cả key cha "${cha.key}"`;
  return '';
}
// danh sách kho chung mới sau khi đưa thêm các key đã chọn; key nào chưa đủ điều kiện thì báo hết một lần
function duaVao(chung, keys, ten, mau) {
  const chon = keys.filter(k => ten.includes(k.key)), loi = chon.map(k => [k.key, lyDoChan(k, keys, mau, ten)]).filter(x => x[1]);
  if (!chon.length) throw new Error('Chưa chọn key nào.');
  if (loi.length) throw new Error('Chưa đưa vào kho chung được: ' + loi.slice(0, 5).map(([k, l]) => `${k} (${l})`).join('; ') + (loi.length > 5 ? '...' : '.'));
  return chung.filter(k => !ten.includes(k.key)).concat(chon);
}
/*
 * Ghi kết quả kiểm tra vào danh sách key. kq: { tên key: { tt, cung: [key trỏ cùng phần tử] } }, daThu: key lúc kiểm tra.
 * Key không thấy trên màn này thì giữ nguyên dấu cũ (có thể thuộc màn khác). Trả về tên key gốc của từng key bị trùng.
 */
function ganKetQua(keys, kq, daThu) {
  const co = theoTen(keys), thu = theoTen(daThu), trung = {}, luc = new Date().toISOString();
  Object.entries(kq).forEach(([ten, r]) => {
    const k = co.get(ten); if (!k || r.tt === 'khong' || !cungCho(k, thu.get(ten))) return;
    const g = r.cung.map(x => co.get(x)).filter(Boolean).reduce((a, b) => (goc(b, a) ? b : a), k);
    if (g !== k) trung[ten] = g.key;
    if (k.kho === 'chung') return;
    k.trungVoi = trung[ten]; if (r.tt === 'dat') k.xacNhan = luc;
  });
  return trung;
}

module.exports = { FILE, TEN, doc, ghi, ghep, tachRieng, boNhan, giuNhan, cungCho, giong, laChung, lyDoChan, duaVao, ganKetQua };
