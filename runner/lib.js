/*
 * Cửa vào chung của phần API cho run_folder.js, test và nút "Cập nhật tool". Code nằm ở các lớp:
 *   core/ chạy test · data/ dữ liệu · report/ báo cáo · safety/ che bí mật
 */
'use strict';
module.exports = Object.assign({},
  require('./data/paths'),
  require('./safety/mask'),
  require('./data/collection'),
  require('./data/config'),
  require('./data/variables'),
  require('./data/overrides'),
  require('./core/api-checks'),
  require('./core/curl'),
  require('./core/api-result'),
  require('./core/api-runner'),
  require('./report/format'),
  require('./report/compare'),
  require('./report/api-md'),
  require('./report/api-html'),
  require('./report/api-report'));
