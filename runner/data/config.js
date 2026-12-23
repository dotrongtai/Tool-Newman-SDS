/* Cấu hình đang chọn: collection, environment, folder chạy mặc định (runner/config.json). */
'use strict';
const fs = require('fs');
const path = require('path');
const { AUTO, CFG_FILE, readJson } = require('./paths');

// ---------------- cấu hình ----------------
// boQuaFile: config.json hỏng thì bỏ qua file đó, tự chọn collection / environment như khi chưa cấu hình
function loadCfg({ boQuaFile } = {}) {
  let cfg = { collection: '', environment: '' };
  if (!boQuaFile && fs.existsSync(CFG_FILE)) cfg = Object.assign(cfg, readJson(CFG_FILE));
  const files = fs.readdirSync(AUTO);
  if (!cfg.collection || !fs.existsSync(path.join(AUTO, cfg.collection))) {
    cfg.collection = files.find(f => /easypos_banhang_core.*\.postman_collection\.json$/i.test(f)) || files.find(f => /\.postman_collection\.json$/i.test(f)) || '';
  }
  if (!cfg.environment || !fs.existsSync(path.join(AUTO, cfg.environment))) {
    cfg.environment = files.find(f => /easypos_banhang_dev_8082\.postman_environment\.json$/i.test(f)) || files.find(f => /\.postman_environment\.json$/i.test(f)) || '';
  }
  if (!cfg.collection) console.warn('[CẢNH BÁO] Chưa có file *.postman_collection.json trong ' + AUTO + ' – import trên giao diện hoặc chép file vào đó.');
  if (!cfg.environment) console.warn('[CẢNH BÁO] Chưa có file *.postman_environment.json trong ' + AUTO + ' – import trên giao diện hoặc chép file vào đó.');
  return cfg;
}

module.exports = { loadCfg };
