/* eslint-disable camelcase */
import { formatDate, formatMoney, formatMonth, personName } from './pwpUi';

/*
 * Printouts opened in a print window: the muster roll (FR 3.1.10, with signature lines) and the subproject progress
 * report with its photos and data sheet (RPT-05). They use the data the page already has.
 */

export const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch]));

const STYLE = `body{font-family:Arial,sans-serif;font-size:11px;color:#222;margin:0}
  h1{font-size:17px;margin:0 0 2px} h2{font-size:13px;margin:14px 0 4px} .sub{color:#555;margin-bottom:8px}
  table{border-collapse:collapse;width:100%;margin:6px 0} th,td{border:1px solid #999;padding:3px 4px;text-align:left}
  th{background:#eee} td.c{text-align:center} td.r{text-align:right;white-space:nowrap}
  .facts{display:flex;flex-wrap:wrap;gap:4px 24px;margin:6px 0} .sign{display:flex;gap:48px;margin-top:40px}
  .sign div{border-top:1px solid #444;width:200px;padding-top:4px} .photos{display:flex;flex-wrap:wrap;gap:8px}
  .photos figure{margin:0;width:31%} .photos img{width:100%;height:150px;object-fit:cover;border:1px solid #ccc}
  figcaption{font-size:10px;color:#444}`;

export function openPrint(title, body, orientation = 'portrait') {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escape(title)}</title><style>
    @page{size:A4 ${orientation};margin:12mm} ${STYLE}</style></head><body>${body}
    <script>window.onload=function(){setTimeout(function(){window.print()},300)}</script></body></html>`;
  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.open(); win.document.write(html); win.document.close();
  return true;
}

const fact = (label, value) => `<span><b>${escape(label)}:</b> ${escape(value)}</span>`;

/** The muster roll as signed on site: every member and committee/LSP person against each recorded day. */
export function printMusterRoll(muster, t) {
  const days = muster.days.filter((day) => day.date);
  const byDate = {};
  muster.attendance.forEach((record) => { byDate[`${record.date}|${record.enrollment_id}`] = record; });
  const staffByDate = {};
  (muster.staff?.attendance || []).forEach((record) => { staffByDate[`${record.date}|${record.individual_id}`] = record; });
  const head = `<tr><th>${escape(t('Household'))}</th><th>${escape(t('Member'))}</th>${days.map((day) => `<th>${escape(t('D{number}', { number: day.number }))}<br>${escape(String(day.date).slice(5))}</th>`).join('')}<th>${escape(t('Days'))}</th><th>TZS</th><th>${escape(t('Signature'))}</th></tr>`;
  const rows = muster.households.flatMap((household) => household.members.map((member, index) => {
    const marks = days.map((day) => {
      const record = byDate[`${day.date}|${household.enrollment_id}`];
      return !record ? '' : record.worker_id === member.id ? '✓' : record.present ? '' : '–';
    });
    const worked = marks.filter((mark) => mark === '✓').length;
    return `<tr><td>${index === 0 ? escape(household.code) : ''}</td><td>${escape(personName(member))}</td>`
      + `${marks.map((mark) => `<td class="c">${mark}</td>`).join('')}<td class="r">${worked}</td>`
      + `<td class="r">${escape(formatMoney(worked * Number(muster.daily_wage)))}</td><td></td></tr>`;
  }));
  const staffRows = (muster.staff?.people || []).map((person) => {
    const marks = days.map((day) => staffByDate[`${day.date}|${person.id}`]);
    const worked = marks.filter((record) => record?.present).length;
    const rate = person.kind === 'LSP' ? muster.staff.lsp_daily_wage : muster.staff.cmc_daily_wage;
    return `<tr><td>${escape(person.kind)}</td><td>${escape(personName(person))}</td>`
      + `${marks.map((record) => `<td class="c">${!record ? '' : record.present ? '✓' : '–'}</td>`).join('')}`
      + `<td class="r">${worked}</td><td class="r">${rate == null ? '—' : escape(formatMoney(worked * Number(rate)))}</td><td></td></tr>`;
  });
  const title = `${t('Muster roll')} · ${muster.spd.name} · ${formatMonth(muster.year, muster.month)}`;
  const body = `<h1>${escape(title)}</h1>
    <div class="sub">${escape(muster.spd.programme.code)} · ${escape(muster.spd.place.join(', '))}</div>
    <div class="facts">${fact(t('Status'), muster.status)}${fact(t('Working days'), `${muster.completed_days}/${muster.maximum_days}`)}
      ${fact(t('Daily wage'), `TZS ${formatMoney(muster.daily_wage)}`)}${fact(t('Present days'), muster.present_days)}
      ${fact(t('Amount'), `TZS ${formatMoney(muster.amount)}`)}</div>
    <table><thead>${head}</thead><tbody>${rows.join('')}${staffRows.join('')}</tbody></table>
    <div class="sub">${escape(t('✓ worked · – household absent'))}</div>
    <div class="sign"><div>${escape(t('Prepared by (LSP / supervisor)'))}</div><div>${escape(t('CMC chairperson'))}</div>
      <div>${escape(t('PAA'))}</div></div>`;
  return openPrint(title, body, 'landscape');
}

/** RPT-05 for one subproject: its data sheet, progress, completion and photos. */
export function printProgressReport(spd, t) {
  const { progress } = spd;
  const sheet = (spd.sector_fields || []).map((field) => `<tr><th>${escape(field.label)}${field.unit ? ` (${escape(field.unit)})` : ''}</th>`
    + `<td>${escape(spd.details?.[field.key] ?? '—')}</td></tr>`).join('');
  const updates = progress.progress.map((row) => `<tr><td>${escape(formatMonth(row.year, row.month))}</td>`
    + `<td class="r">${Number(row.progress_percent)}%</td><td>${escape(row.outputs.map((o) => `${o.label}: ${o.actual ?? '—'}/${o.planned ?? '—'} ${o.unit}`).join('; '))}</td>`
    + `<td class="r">${row.person_days_to_date}</td><td class="r">${escape(formatMoney(row.amount_paid_to_date))}</td>`
    + `<td>${escape(row.status)}</td><td>${escape(row.remarks)}</td></tr>`).join('');
  const photos = progress.photos.map((photo) => `<figure><img src="${escape(photo.url)}" alt="">`
    + `<figcaption>${escape(photo.kind)}${photo.checkpoint_day ? ` · ${escape(t('Day {day}', { day: photo.checkpoint_day }))}` : ''}`
    + ` · ${escape(formatDate(photo.taken_on))}${photo.caption ? ` · ${escape(photo.caption)}` : ''}</figcaption></figure>`).join('');
  const report = progress.completion;
  const title = `${t('Subproject progress report')} · ${spd.name}`;
  const body = `<h1>${escape(title)}</h1>
    <div class="sub">${escape(spd.programme.code)} · ${escape(spd.sector)} · ${escape(spd.place.join(', '))}</div>
    <div class="facts">${fact(t('Period'), `${formatDate(spd.start_date)} – ${formatDate(spd.end_date)}`)}
      ${fact(t('Budget'), `TZS ${formatMoney(spd.budget)}`)}${fact(t('Work'), progress.implementation_status)}
      ${fact(t('Person-days'), progress.to_date.person_days)}${fact(t('Paid to date'), `TZS ${formatMoney(progress.to_date.amount_paid)}`)}
      ${fact(t('Checkpoints taken'), `${progress.checkpoints.filter((c) => c.status === 'DONE').length}/${progress.checkpoints.length}`)}</div>
    ${sheet ? `<h2>${escape(t('Data sheet'))}</h2><table>${sheet}</table>` : ''}
    <h2>${escape(t('Progress updates'))}</h2>
    ${updates ? `<table><tr><th>${escape(t('Month'))}</th><th>${escape(t('Progress'))}</th><th>${escape(t('Outputs achieved'))}</th>`
    + `<th>${escape(t('Person-days to date'))}</th><th>${escape(t('Paid to date'))}</th><th>${escape(t('Status'))}</th><th>${escape(t('Remarks'))}</th></tr>${updates}</table>`
    : `<p>${escape(t('No progress reported yet.'))}</p>`}
    ${report ? `<h2>${escape(t('Completion report'))}</h2><div class="facts">${fact(t('Outcome'), report.outcome)}
      ${fact(t('Date'), formatDate(report.completion_date))}${fact(t('Report'), report.status)}
      ${report.cmc_signoff_by ? fact(t('Committee sign-off'), `${report.cmc_signoff_by} · ${formatDate(report.cmc_signoff_on)}`) : ''}
      ${report.not_completed_reason ? fact(t('Reason'), report.not_completed_reason) : ''}</div>` : ''}
    <h2>${escape(t('Site photos'))}</h2><div class="photos">${photos || escape(t('No photos yet.'))}</div>`;
  return openPrint(title, body);
}

/*
 * Paying a payroll (SRS FR 3.1.14, 3.1.17-3.1.19): a PAA's share of the month's payroll for its review, its
 * electronic payment list for review and approval, and the payment receipt notes, one a page.
 */
const PAYEE = { BENEFICIARY: 'Beneficiary household', CMC: 'Committee member (CMC)', LSP: 'Local service provider' };
const signLines = (t, roles) => `<div class="sign">${roles.map((role) => `<div>${escape(t(role))}<br><br>${escape(t('Name, signature and date'))}</div>`).join('')}</div>`;

/** One PAA's lines of a month's payroll, as the PAA reviews them. */
export function printPayrollShare(payroll, paa, lines, t) {
  const month = formatMonth(payroll.year, payroll.month);
  const total = lines.reduce((sum, line) => sum + Number(line.amount), 0);
  const rows = lines.map((line, index) => `<tr><td class="r">${index + 1}</td><td>${escape(line.payee)}</td>`
    + `<td>${escape(t(PAYEE[line.payee_type] || line.payee_type))}</td><td>${escape(line.household)}</td>`
    + `<td class="r">${escape(line.days ?? '')}</td><td class="r">${escape(formatMoney(line.amount))}</td></tr>`).join('');
  const title = `${t('Payroll')} · ${paa.name} · ${month}`;
  return openPrint(title, `<h1>${escape(title)}</h1>
    <div class="sub">${escape(`${payroll.programme.code} · ${payroll.programme.name} · ${payroll.payroll.name}`)}</div>
    <div class="facts">${fact(t('PAA'), paa.name)}${fact(t('Region'), paa.region)}${fact(t('Payees'), lines.length)}${fact(t('Amount (TZS)'), formatMoney(total))}</div>
    <table><tr><th>#</th><th>${escape(t('Payee'))}</th><th>${escape(t('Type'))}</th><th>${escape(t('Household'))}</th><th>${escape(t('Days'))}</th><th>TZS</th></tr>${rows}
    <tr><th colspan="5">${escape(t('Total'))}</th><th class="r">${escape(formatMoney(total))}</th></tr></table>
    ${signLines(t, ['Prepared by (TMU)', 'Reviewed by (PAA)'])}`);
}

/** A PAA's electronic payment list: each line with the account it is paid to, or none (paid outside the lists). */
export function printEpaymentList(list, t) {
  const month = formatMonth(list.year, list.month);
  const rows = list.lines.map((line, index) => `<tr><td class="r">${index + 1}</td><td>${escape(line.payee)}</td>`
    + `<td>${escape(t(PAYEE[line.payee_type] || line.payee_type))}</td>`
    + `<td>${escape(line.fsp_name || t('No eligible account'))}</td><td>${escape(line.account || '—')}</td>`
    + `<td class="r">${escape(formatMoney(line.amount))}</td></tr>`).join('');
  const title = `${t('Electronic payment list')} · ${list.paa.name} · ${month}`;
  return openPrint(title, `<h1>${escape(title)}</h1>
    <div class="sub">${escape(`${list.programme} · ${list.programme_name}`)}</div>
    <div class="facts">${fact(t('With an account'), `${list.with_account} · TZS ${formatMoney(list.with_account_amount)}`)}${fact(t('Without an account'), `${list.without_account} · TZS ${formatMoney(list.without_account_amount)}`)}${fact(t('Prepared by'), list.prepared_by)}</div>
    <table><tr><th>#</th><th>${escape(t('Payee'))}</th><th>${escape(t('Type'))}</th><th>${escape(t('Payment provider'))}</th><th>${escape(t('Account'))}</th><th>TZS</th></tr>${rows}</table>
    ${signLines(t, ['Prepared by (TMU)', 'Reviewed by (PAA)', 'Approved by (PAA)'])}`, 'landscape');
}

/** Payment receipt notes, one a page: who was paid, for what, how much, when, how and the reference. */
export function printReceipts(receipts, t) {
  const pages = receipts.map((receipt, index) => {
    const d = receipt.details || {};
    return `<div style="${index ? 'page-break-before:always;' : ''}padding-top:8px">
      <h1>${escape(t('Payment receipt note'))} · ${escape(receipt.number)}</h1>
      <div class="sub">${escape(t('Public Works'))} · ${escape(`${d.programme || ''} ${d.programme_name || ''}`)}</div>
      <table>
        <tr><th style="width:35%">${escape(t('Paid to'))}</th><td>${escape(receipt.payee)}</td></tr>
        <tr><th>${escape(t('Type'))}</th><td>${escape(t(PAYEE[receipt.payee_type] || receipt.payee_type))}</td></tr>
        ${d.household ? `<tr><th>${escape(t('Household'))}</th><td>${escape(d.household)}</td></tr>` : ''}
        <tr><th>${escape(t('For'))}</th><td>${escape(t('{days} days of work, {period}', { days: d.days ?? '—', period: d.period || '' }))}</td></tr>
        <tr><th>${escape(t('PAA'))}</th><td>${escape(receipt.paa)}${d.region ? ` · ${escape(d.region)}` : ''}</td></tr>
        <tr><th>${escape(t('Amount (TZS)'))}</th><td><b>${escape(formatMoney(receipt.amount))}</b></td></tr>
        <tr><th>${escape(t('Paid on'))}</th><td>${escape(formatDate(receipt.paid_at))}</td></tr>
        <tr><th>${escape(t('Paid by'))}</th><td>${escape(receipt.method === 'ELECTRONIC' ? t('Electronic transfer') : t(receipt.channel))}${receipt.method === 'ELECTRONIC' && receipt.channel ? ` · ${escape(receipt.channel)}` : ''}${receipt.account ? ` · ${escape(receipt.account)}` : ''}</td></tr>
        <tr><th>${escape(t('Reference'))}</th><td>${escape(receipt.reference || '—')}</td></tr>
        <tr><th>${escape(t('Payroll line'))}</th><td>${escape(d.line || '')}</td></tr>
      </table>
      ${signLines(t, ['Received by', 'Issued by (TMU)'])}
    </div>`;
  }).join('');
  return openPrint(`${t('Payment receipt notes')} (${receipts.length})`, pages);
}
