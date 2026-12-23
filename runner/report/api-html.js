/* Báo cáo HTML của phần API. */
'use strict';
const { LUU_Y } = require('../core/api-cause');
const { slimData } = require('./compare');
const { optText, fmtMs, pretty, SLOW_MS, CHUA_CO_MOC, esc, caseTitle } = require('./format');

function toHtml(rep, title, cases) {
  const part = !!cases;
  cases = cases || rep.cases;
  const cnt = st => cases.filter(c => c.status === st).length, tcnt = tr => cases.filter(c => c.trend === tr).length;
  const ST = { pass: ['PASS', '#1a7f37'], fail: ['FAIL', '#cf222e'], skip: ['BỎ QUA', '#6e7781'], probe: ['THĂM DÒ', '#9a6700'], 'no-test': ['KHÔNG TEST', '#6e7781'] };
  const TR = { 'new-fail': ['MỚI FAIL', '#cf222e'], 'still-fail': ['VẪN FAIL', '#9a6700'], fixed: ['ĐÃ HẾT LỖI', '#1a7f37'] };
  const groups = {};
  cases.forEach(c => { (groups[c.folder || '(gốc)'] = groups[c.folder || '(gốc)'] || []).push(c); });
  const slowMs = rep.run.slowMs || SLOW_MS;
  let body = '';
  for (const [folder, list] of Object.entries(groups)) {
    const f = list.filter(c => c.status === 'fail').length;
    body += `<section class="folder"><h2>${esc(folder)} <span class="muted">(${list.length} case${f ? `, <b class="cfail">${f} FAIL</b>` : ''} · ${esc(fmtMs(list.reduce((a, c) => a + (c.ms || 0), 0)))})</span></h2>`;
    list.forEach(c => {
      const [lab, col] = ST[c.status] || [c.status, '#555'];
      const tr = c.trend && TR[c.trend];
      body += `<details class="case st-${c.status}" data-st="${c.status}" data-tr="${c.trend || ''}" ${c.status === 'fail' ? 'open' : ''}><summary><span class="badge" style="background:${col}">${lab}</span>${tr ? ` <span class="badge" style="background:#fff;color:${tr[1]};border:1px solid ${tr[1]}">${tr[0]}</span>` : ''} <b>${esc(caseTitle(c))}</b> ${esc(c.name.replace(c.code, '').trim())} <span class="muted">· ${esc(fmtMs(c.ms))}</span>${c.cause ? ` <span class="nn">${esc(c.cause.ten)}</span>` : ''}</summary>`;
      body += `<table class="ea"><tr><th>Kết quả mong muốn</th><th>Kết quả hiện tại</th></tr><tr><td>${esc(c.expected || '(không ghi kỳ vọng)')}</td><td class="${c.status === 'fail' ? 'bad' : ''}">${esc(c.actual || '')}</td></tr></table>`;
      if (c.failed && c.failed.length) body += `<div class="errs"><b>Lý do FAIL:</b>${c.failed.map(x => `<div>✖ ${esc(x)}</div>`).join('')}</div>`;
      if (c.cause) body += `<div class="hd">Có thể do: ${esc(c.cause.ten)}. Cách kiểm tra: ${esc(c.cause.cach)}<div class="muted">${esc(LUU_Y)}</div></div>`;
      c.steps.forEach(s => {
        body += `<div class="step"><div class="sh"><code>${esc(s.method || '')}</code> ${esc(s.name)} <span class="muted">→ HTTP ${esc(s.httpStatus)} · <span class="${s.timeMs >= slowMs ? 'slow' : ''}">${esc(fmtMs(s.timeMs))}</span>${s.tries > 1 ? ` · chạy ${s.tries} lần` : ''}</span></div>`;
        if (s.requestError) body += `<div class="errs">✖ Lỗi gửi request: ${esc(s.requestError)}</div>`;
        body += `<ul class="as">${s.assertions.map(a => `<li class="${a.skipped ? 'sk' : a.passed ? 'ok' : 'ko'}">${a.skipped ? '○' : a.passed ? '✔' : '✖'} ${esc(a.name)}${a.error ? `<div class="em">${esc(a.error)}</div>` : ''}</li>`).join('')}</ul>`;
        if (s.description) body += `<details><summary>Mô tả / kỳ vọng</summary><pre>${esc(s.description)}</pre></details>`;
        if (s.requestBody) body += `<details><summary>Request body</summary><pre>${esc(pretty(s.requestBody))}</pre></details>`;
        if (s.responseBody) body += `<details><summary>Response body</summary><pre>${esc(pretty(s.responseBody))}</pre></details>`;
        if (s.curl) body += `<details class="cu"><summary>cURL</summary><button type="button" class="cp">Copy cURL</button> <span class="muted">thay &lt;TOKEN&gt; bằng token thật</span><pre>${esc(s.curl)}</pre></details>`;
        body += `<div class="muted url">${esc(s.url || '')}</div></div>`;
      });
      body += `</details>`;
    });
    body += `</section>`;
  }
  const cmp = rep.run.compare;
  const slow = (rep.run.slowest || []).filter(s => !part || cases.some(c => c.code === s.code && c.folder === s.folder));
  const slowHtml = slow.length ? `<details class="box"><summary><b>Request chậm nhất</b> <span class="muted">(TB ${esc(fmtMs(rep.run.totals.avgMs))} / request · ${rep.run.totals.slow || 0} request ≥ ${esc(fmtMs(slowMs))})</span></summary><table class="ea"><tr><th style="width:110px">Thời gian</th><th>Case</th><th>Request</th><th style="width:60px">HTTP</th></tr>${slow.map(s => `<tr><td class="${s.ms >= slowMs ? 'slow' : ''}">${esc(fmtMs(s.ms))}</td><td>${esc(caseTitle(s))}</td><td>${esc((s.method || '') + ' ' + s.name)}</td><td>${esc(s.http)}</td></tr>`).join('')}</table></details>` : '';
  const opt = optText(rep.run.options);
  // nhúng trạng thái từng case (không có body) để lần lưu sau so sánh được, thay cho file .json
  const data = part ? '' : `<script type="application/json" id="rep-data">${JSON.stringify(slimData(rep)).replace(/</g, '\\u003c')}</script>`;
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font:14px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;margin:24px;color:#1f2328;background:#f6f8fa}
h1{font-size:20px;margin:0 0 4px}h2{font-size:16px;margin:24px 0 8px}.muted{color:#656d76;font-weight:normal}
.meta{margin-bottom:12px}.cards{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}
.card{background:#fff;border:1px solid #d0d7de;border-radius:8px;padding:10px 16px;cursor:pointer;min-width:90px}.card b{font-size:22px;display:block}
.card.on{outline:2px solid #0969da}.tools{margin:8px 0 16px;display:flex;gap:8px;flex-wrap:wrap}input{padding:6px 10px;border:1px solid #d0d7de;border-radius:6px;width:320px}
button{padding:6px 10px;border:1px solid #d0d7de;border-radius:6px;background:#fff;cursor:pointer}
details.case,details.box{background:#fff;border:1px solid #d0d7de;border-radius:8px;margin:6px 0;padding:6px 12px}
details.case>summary,details.box>summary{cursor:pointer;padding:2px 0}.badge{color:#fff;border-radius:4px;padding:1px 6px;font-size:12px;font-weight:600}
.st-fail{border-left:4px solid #cf222e}.errs{background:#ffebe9;border-radius:6px;padding:6px 10px;margin:6px 0;color:#82071e;white-space:pre-wrap}
.nn{background:#ddf4ff;color:#0a3069;border-radius:4px;padding:1px 6px;font-size:12px;font-weight:600}.hd{background:#ddf4ff;border-radius:6px;padding:6px 10px;margin:6px 0;color:#0a3069}
.step{border-top:1px dashed #d0d7de;margin-top:8px;padding-top:6px}.sh code{background:#eaeef2;border-radius:4px;padding:0 4px}
ul.as{margin:4px 0;padding-left:18px;list-style:none}li.ok{color:#1a7f37}li.ko{color:#cf222e}li.sk{color:#6e7781}.em{color:#82071e;margin-left:16px;white-space:pre-wrap}
pre{background:#f6f8fa;border:1px solid #d0d7de;border-radius:6px;padding:8px;overflow:auto;max-height:360px;font-size:12px}
.url{font-size:12px;word-break:break-all}.slow{color:#bc4c00;font-weight:600}.cmp{background:#fff;border:1px solid #d0d7de;border-radius:8px;padding:8px 12px;margin:8px 0}
table.ea{width:100%;border-collapse:collapse;margin:8px 0;table-layout:fixed}table.ea th{background:#f6f8fa;text-align:left;font-size:12px;color:#656d76;padding:5px 8px;border:1px solid #d0d7de}
table.ea td{padding:6px 8px;border:1px solid #d0d7de;vertical-align:top;white-space:pre-wrap;word-break:break-word}table.ea td.bad{background:#fff5f5;color:#82071e}.cfail{color:#cf222e}.hide{display:none}
</style></head><body>
<h1>${esc(title)}</h1>
<div class="meta muted">Chạy lúc ${esc(rep.run.start)} → ${esc(rep.run.end)}${rep.run.durationMs ? ' (' + esc(fmtMs(rep.run.durationMs)) + ')' : ''} · Collection: ${esc(rep.run.collection)} · Environment: ${esc(rep.run.environment)}${opt ? ' · ' + esc(opt) : ''}${rep.run.aborted ? ' · <b class="cfail">bị dừng giữa chừng</b>' : ''}</div>
${cmp ? `<div class="cmp">So với lần lưu trước (<b>${esc(cmp.label)}</b>, ${esc(cmp.at)}): <b class="cfail">${cmp.newFail} mới FAIL</b> · ${cmp.stillFail} vẫn FAIL · <b style="color:#1a7f37">${cmp.fixed} đã hết lỗi</b></div>` : rep.run.chuaCoMoc ? `<div class="cmp muted">${esc(CHUA_CO_MOC)}.</div>` : ''}
<div class="cards">
<div class="card on" data-f="all"><b>${cases.length}</b>Tổng case</div>
<div class="card" data-f="pass"><b style="color:#1a7f37">${cnt('pass')}</b>PASS</div>
<div class="card" data-f="fail"><b style="color:#cf222e">${cnt('fail')}</b>FAIL</div>
${cmp ? `<div class="card" data-f="tr:new-fail"><b style="color:#cf222e">${tcnt('new-fail')}</b>Mới FAIL</div><div class="card" data-f="tr:fixed"><b style="color:#1a7f37">${tcnt('fixed')}</b>Đã hết lỗi</div>` : ''}
<div class="card" data-f="skip"><b style="color:#6e7781">${cnt('skip')}</b>BỎ QUA</div>
<div class="card" data-f="probe"><b style="color:#9a6700">${cnt('probe')}</b>THĂM DÒ</div>
</div>
${slowHtml}
<div class="tools"><input id="q" placeholder="Tìm theo mã case, tên, nội dung lỗi..."><button type="button" id="ex">Mở hết</button><button type="button" id="co">Thu gọn hết</button></div>
${body}
${data}
<script>
let F='all';const q=document.getElementById('q');
function apply(){const t=q.value.toLowerCase();document.querySelectorAll('details.case').forEach(d=>{const okF=F==='all'||(F.startsWith('tr:')?d.dataset.tr===F.slice(3):d.dataset.st===F);const okQ=!t||d.textContent.toLowerCase().includes(t);d.classList.toggle('hide',!(okF&&okQ));});
document.querySelectorAll('section.folder').forEach(s=>s.classList.toggle('hide',!s.querySelector('details.case:not(.hide)')));}
document.querySelectorAll('.card').forEach(c=>c.onclick=()=>{document.querySelectorAll('.card').forEach(x=>x.classList.remove('on'));c.classList.add('on');F=c.dataset.f;apply();});
q.oninput=apply;
document.getElementById('ex').onclick=()=>document.querySelectorAll('details.case:not(.hide)').forEach(d=>d.open=true);
document.getElementById('co').onclick=()=>document.querySelectorAll('details.case').forEach(d=>d.open=false);
document.addEventListener('click',e=>{const b=e.target.closest('.cp');if(!b)return;e.preventDefault();const t=b.parentElement.querySelector('pre').textContent;
const ok=()=>{b.textContent='Đã copy';setTimeout(()=>b.textContent='Copy cURL',1500);};
const fb=()=>{const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();try{document.execCommand('copy');ok();}catch(x){}a.remove();};
if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(t).then(ok,fb);else fb();});
</script></body></html>`;
}

module.exports = { toHtml };
