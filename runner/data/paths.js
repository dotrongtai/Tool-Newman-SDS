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
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));

module.exports = { HERE, AUTO, OUT, CFG_FILE, SECRET_FILE, INPUT_FILE, OV_FILE, DATA_DIR, readJson };
