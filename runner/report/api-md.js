/* Báo cáo Markdown của phần API. */
'use strict';
const { LUU_Y } = require('../core/api-cause');
const { isCheckStep } = require('../data/collection');
const { optText, fmtMs, pretty, ST_LABEL, TREND_LABEL, CHUA_CO_MOC, caseTitle } = require('./format');

function toMarkdown(rep) {
  const t = rep.run.totals, cell = x => String(x === undefined || x === null ? '' : x).replace(/\|/g, '/').replace(/\r?\n/g, ' ');
  const fence = (s, n) => { s = pretty(s || ''); if (s.length > n) s = s.slice(0, n) + '\n... (cắt bớt, xem báo cáo HTML)'; return '```json\n' + s.replace(/```/g, "'''") + '\n```\n'; };
  let md = `# Kết quả chạy: ${rep.run.label}\n\n`;
  md += `- Thời gian: ${rep.run.start} → ${rep.run.end}${rep.run.durationMs ? ' (' + fmtMs(rep.run.durationMs) + ')' : ''}\n- Collection: ${rep.run.collection}\n- Environment: ${rep.run.environment}\n- Folder: ${(rep.run.folders || []).join(' ; ') || 'toàn bộ'}\n`;
  if (optText(rep.run.options)) md += `- Tuỳ chọn chạy: ${optText(rep.run.options)}\n`;
  if (rep.run.aborted) md += `- **Lượt chạy bị dừng giữa chừng** – kết quả chưa đủ.\n`;
  md += `\n## Tổng quan\n\n| Tổng case | PASS | FAIL | BỎ QUA | THĂM DÒ | KHÔNG TEST | Request | Assertion lỗi | TB / request | Request chậm (≥ ${fmtMs(rep.run.slowMs)}) |\n|---|---|---|---|---|---|---|---|---|---|\n`;
  md += `| ${t.cases} | ${t.pass} | ${t.fail} | ${t.skip} | ${t.probe} | ${t.noTest || 0} | ${t.requests} | ${t.assertionsFailed}/${t.assertions} | ${fmtMs(t.avgMs)} | ${t.slow || 0} |\n\n`;
  const cmp = rep.run.compare;
  if (cmp) {
    md += `## So với lần lưu trước (${cmp.label}, ${cmp.at})\n\n- Mới FAIL: **${cmp.newFail}**${cmp.newFail ? ' – ' + rep.cases.filter(c => c.trend === 'new-fail').map(caseTitle).join(', ') : ''}\n`;
    md += `- Vẫn FAIL: ${cmp.stillFail}\n- Đã hết lỗi: ${cmp.fixed}${cmp.fixed ? ' – ' + rep.cases.filter(c => c.trend === 'fixed').map(caseTitle).join(', ') : ''}\n\n`;
  }
  if (rep.run.chuaCoMoc) md += `## So với lần lưu trước\n\n${CHUA_CO_MOC}.\n\n`;
  const groups = {}; rep.cases.forEach(c => { (groups[c.folder || '(gốc)'] = groups[c.folder || '(gốc)'] || []).push(c); });
  if (Object.keys(groups).length > 1) {
    md += `## Theo folder\n\n| Folder | Case | PASS | FAIL | BỎ QUA | THĂM DÒ | Thời gian |\n|---|---|---|---|---|---|---|\n`;
    for (const [f, l] of Object.entries(groups)) { const n = s => l.filter(c => c.status === s).length; md += `| ${cell(f)} | ${l.length} | ${n('pass')} | ${n('fail')} | ${n('skip')} | ${n('probe')} | ${fmtMs(l.reduce((a, c) => a + (c.ms || 0), 0))} |\n`; }
    md += '\n';
  }
  const fails = rep.cases.filter(c => c.status === 'fail');
  md += `## Case FAIL (${fails.length})\n\n`;
  if (!fails.length) md += 'Không có case FAIL.\n\n';
  if (fails.some(c => c.cause)) md += `Nguyên nhân ghi ở từng case là phỏng đoán. ${LUU_Y}\n\n`;
  fails.forEach(c => {
    md += `### ${caseTitle(c)} – ${cell(c.name.replace(c.code, '').trim())}${c.trend ? ' `' + TREND_LABEL[c.trend] + '`' : ''}\n\n`;
    md += `- Folder: ${c.folder || '(gốc)'}\n- Kết quả mong muốn: ${cell(c.expected) || '(không ghi kỳ vọng)'}\n- Kết quả hiện tại: ${cell(c.actual)}\n`;
    if (c.failed.length) md += `- Lý do FAIL:\n${c.failed.map(x => '  - ' + cell(x).slice(0, 600)).join('\n')}\n`;
    if (c.cause) md += `- Nguyên nhân có thể: ${cell(c.cause.ten)}. Cách kiểm tra: ${cell(c.cause.cach)}\n`;
    const bad = c.steps.find(s => s.requestError || s.assertions.some(a => !a.passed && !a.skipped)) || c.steps[0];
    if (bad) {
      md += `- Request lỗi: \`${bad.method || ''} ${bad.url || ''}\` → HTTP ${bad.httpStatus === undefined ? '-' : bad.httpStatus} · ${fmtMs(bad.timeMs)}\n\n`;
      const mainS = c.steps.find(s => !isCheckStep(s.name)) || c.steps[0];
      const curlMd = (s, lab) => s && s.curl ? `${lab} (thay <TOKEN> bằng token thật rồi gửi lại):\n\n\`\`\`bash\n${s.curl.replace(/```/g, "'''")}\n\`\`\`\n\n` : '';
      if (mainS && mainS !== bad) md += curlMd(mainS, `cURL request chính \`${mainS.method || ''} ${cell(mainS.name)}\``);
      md += curlMd(bad, mainS && mainS !== bad ? `cURL request lỗi \`${bad.method || ''} ${cell(bad.name)}\`` : 'cURL');
      if (bad.requestBody) md += `Request body:\n\n${fence(bad.requestBody, 1500)}\n`;
      if (bad.responseBody) md += `Response body:\n\n${fence(bad.responseBody, 2500)}\n`;
    }
  });
  const probes = rep.cases.filter(c => c.status === 'probe');
  if (probes.length) {
    md += `## Case THĂM DÒ (${probes.length})\n\n| Case | Folder | Ghi nhận |\n|---|---|---|\n`;
    probes.forEach(c => { const a = c.steps.flatMap(s => s.assertions).find(x => /\[THĂM DÒ\]/.test(x.name)); md += `| ${cell(caseTitle(c))} | ${cell(c.folder)} | ${cell(a ? a.name : c.actual)} |\n`; });
    md += '\n';
  }
  if (rep.run.slowest && rep.run.slowest.length) {
    md += `## Request chậm nhất\n\n| Thời gian | Case | Request | HTTP |\n|---|---|---|---|\n`;
    rep.run.slowest.forEach(s => { md += `| ${fmtMs(s.ms)}${s.ms >= rep.run.slowMs ? ' ⚠' : ''} | ${cell(caseTitle(s))} | ${cell((s.method || '') + ' ' + s.name)} | ${s.http === undefined ? '' : s.http} |\n`; });
    md += '\n';
  }
  md += `## Tất cả case (${rep.cases.length})\n\n| # | Trạng thái | Case | Folder | HTTP | Thời gian | Kết quả hiện tại |\n|---|---|---|---|---|---|---|\n`;
  rep.cases.forEach((c, i) => { const m = c.steps.find(s => !isCheckStep(s.name)) || c.steps[0] || {};
    md += `| ${i + 1} | ${ST_LABEL[c.status] || c.status}${c.trend ? ' (' + TREND_LABEL[c.trend] + ')' : ''} | ${cell(caseTitle(c))} | ${cell(c.folder)} | ${m.httpStatus === undefined ? '' : m.httpStatus} | ${fmtMs(c.ms)} | ${cell(c.actual).slice(0, 200)} |\n`; });
  return md;
}

module.exports = { toMarkdown };
