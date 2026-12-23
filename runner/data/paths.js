/* Đường dẫn các file dữ liệu của tool. Vị trí file không đổi giữa các phiên bản. */
'use strict';
const fs = require('fs');
const path = require('path');

const HERE = path.join(__dirname, '..');   // thư mục runner
const AUTO = process.env.EASYPOS_DATA_DIR ? path.resolve(process.env.EASYPOS_DATA_DIR) : path.resolve(HERE, '..');   // thư mục chứa collection/environment (mặc định: thư mục cha của runner)
const OUT = path.join(AUTO, 'ketqua');
const CFG_FILE = path.join(HERE, 'config.json');
const SECRET_FILE = path.join(HERE, '.secrets.json');  // mật khẩu / dbToken lưu riêng trên máy, không gửi đi đâu
const INPUT_FILE = path.join(HERE, '.inputs.json');   // giá trị nhập tay không bí mật (tài khoản, công ty...) theo từng file environment
const OV_FILE = path.join(HERE, 'sua-kiem-tra.json');
const DATA_DIR = path.join(HERE, 'du-lieu');   // file dữ liệu (CSV / JSON) cho chạy nhiều vòng – lưu trên máy, không commit

// Đọc file JSON. Lỗi luôn nêu tên file và dòng sai, không chép nội dung file vào thông báo (file có thể chứa mật khẩu).
function viTriLoi(txt, msg) {
  if (!txt.trim()) return ' (file trống)';
  const m = /position (\d+)/.exec(msg); if (m) return ' ở dòng ' + txt.slice(0, Number(m[1])).split('\n').length;
  return /end of JSON|Unterminated/i.test(msg) ? ' (thiếu phần cuối file)' : '';
}
function readJson(f) {
  const ten = path.basename(f); let txt;
  try { txt = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''); } catch (e) { throw new Error(`Không đọc được file ${ten} (${e.code || 'lỗi ổ đĩa'}).`); }
  try { return JSON.parse(txt); } catch (e) { throw new Error(`File ${ten} sai cú pháp JSON${viTriLoi(txt, e.message)}.`); }
}

module.exports = { HERE, AUTO, OUT, CFG_FILE, SECRET_FILE, INPUT_FILE, OV_FILE, DATA_DIR, readJson };
