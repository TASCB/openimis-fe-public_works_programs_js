/* eslint-disable camelcase */
import React, { useEffect, useState } from 'react';
import {
  Button, CircularProgress, Grid, MenuItem, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField,
  Typography,
} from '@material-ui/core';
import { Assessment, GetApp, Print } from '@material-ui/icons';
import { Helmet } from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  EmptyState, Notice, Section, StatusChip, formatDate, formatDateTime, formatMoney, formatMonth, pwpMessage, useStyles,
  useT,
} from '../components/pwpUi';

/*
 * The CS-PW reports (SRS RPT-01 to RPT-11, FR 3.1.3, 3.1.15, 3.1.16): choose a report and its filters, read it here,
 * download it as Excel or print it. The PAA payment summary is the PAA payment report printed for one PAA; the
 * village list of enrolled participants is the enrolled report filtered on a village.
 */

const CATALOGUE = `query PwpReports { pwpReports pwpSectors(includeInactive: true) pwpSpds(first: 1) }`;
const REPORT = `query PwpReport($code: String!, $filters: GenericScalar) { pwpReport(code: $code, filters: $filters) }`;
const CHILDREN = `query PwpLocationChildren($parent: Int) { pwpLocationChildren(parentId: $parent) }`;
const LEVELS = ['Region', 'PAA', 'Ward', 'Village'];
const STATUS_WORDS = {
  BENEFICIARY: 'Beneficiary', CMC: 'CMC', LSP: 'LSP', CMC_CHAIR: 'CMC chair', CMC_SECRETARY: 'CMC secretary',
  CMC_TREASURER: 'CMC treasurer', CMC_MEMBER: 'CMC member', PCT_TARGETED: 'PCT-targeted, not enrolled in PCT',
  SELF_TARGETED: 'Self-targeted', IN_PAYROLL: 'In payroll', AWAITING_PAYROLL: 'Awaiting payroll', YES: 'Yes', NO: 'No',
  NOT_STARTED: 'Not started', IN_PROGRESS: 'Work in progress', COMPLETED: 'Completed', NOT_COMPLETED: 'Not completed',
  COMPLETION_SUBMITTED: 'Completion in review', ISSUED: 'Issued', CANCELLED: 'Cancelled', DRAFT: 'Draft',
  IN_REVIEW: 'Under review', APPROVED: 'Approved', RETURNED: 'Returned for correction',
};
const TOTAL_WORDS = {
  people: 'People', subprojects: 'Subprojects', budget: 'Budget', participants: 'Participants', total: 'Total',
  draft: 'Recording', in_review: 'In review', returned: 'Returned', approved: 'Approved', paid: 'In payroll',
  no_roll: 'Running without a roll', present_days: 'Present days', muster_rolls: 'Muster rolls',
  staff_days: 'CMC/LSP days', amount: 'Amount', person_days: 'Person-days', photos: 'Photos',
  overdue: 'Overdue checkpoints', female: 'Women', male: 'Men', unknown: 'Sex not recorded',
  female_days: "Women's person-days", male_days: "Men's person-days", days: 'Person-days', payees: 'Payees',
  households: 'Households', beneficiary_days: 'Person-days', beneficiary_amount: 'Beneficiaries',
  cmc_payees: 'CMC members', cmc_amount: 'CMC', lsp_payees: 'LSPs', lsp_amount: 'LSP', in_payroll: 'In payroll',
  musters_awaiting_payroll: 'Approved rolls awaiting payroll', issued: 'Issued', cancelled: 'Cancelled',
};

/** A total's label: the report's own column for it, else the shared words, else the key. */
const totalLabel = (report, key) => (report.columns || []).find((column) => column.key === key)?.label
  || TOTAL_WORDS[key] || key;

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch]));

function show(t, column, value) {
  if (value === null || value === undefined || value === '') return '—';
  if (column.type === 'money') return formatMoney(value);
  if (column.type === 'number') return Number(value).toLocaleString();
  if (column.type === 'date') return formatDate(value);
  if (column.type === 'status') return STATUS_WORDS[value] ? t(STATUS_WORDS[value]) : value;
  return value;
}

function filterText(t, filters, names) {
  return [
    names.programme && `${t('Programme')}: ${names.programme}`,
    names.location && `${t('Location')}: ${names.location}`,
    names.sector && `${t('Sector')}: ${names.sector}`,
    filters.year && filters.month && `${t('Month')}: ${formatMonth(Number(filters.year), Number(filters.month))}`,
  ].filter(Boolean).join(' · ');
}

/** Opens the report in a print window (A4 landscape), as on screen. */
function printReport(report, t, subtitle) {
  const table = (columns, rows) => `<table><thead><tr>${columns.map((c) => `<th>${escape(t(c.label))}</th>`).join('')}</tr></thead>`
    + `<tbody>${rows.map((row) => `<tr>${columns.map((c) => `<td class="${c.type}">${escape(show(t, c, row[c.key]))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const totals = Object.entries(report.totals || {}).map(([key, value]) => `<span><b>${escape(t(totalLabel(report, key)))}:</b> `
    + `${escape(typeof value === 'number' ? value.toLocaleString() : formatMoney(value))}</span>`).join(' &nbsp; ');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escape(t(report.title))}</title><style>
    @page{size:A4 landscape;margin:12mm} body{font-family:Arial,sans-serif;font-size:11px;color:#222}
    h1{font-size:17px;margin:0} .sub{color:#555;margin:2px 0 10px} table{border-collapse:collapse;width:100%;margin:8px 0 14px}
    th,td{border:1px solid #aaa;padding:3px 5px;text-align:left;vertical-align:top} th{background:#eee}
    td.number,td.money{text-align:right;white-space:nowrap} .totals{margin:6px 0 12px} .sign{margin-top:36px;display:flex;gap:80px}
    .sign div{border-top:1px solid #444;width:220px;padding-top:4px}
  </style></head><body>
    <h1>${escape(t(report.title))}</h1>
    <div class="sub">${escape(subtitle)}${subtitle ? ' · ' : ''}${escape(t('Generated {when}', { when: formatDateTime(report.generated_at) }))}</div>
    ${report.summary ? `<h3>${escape(t(report.summary.title))}</h3>${table(report.summary.columns, report.summary.rows)}` : ''}
    ${table(report.columns, report.rows)}
    <div class="totals">${totals}</div>
    <div class="sign"><div>${escape(t('Prepared by'))}</div><div>${escape(t('Checked by'))}</div><div>${escape(t('Approved by'))}</div></div>
    <script>window.onload=function(){window.print()}</script></body></html>`;
  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.open(); win.document.write(html); win.document.close();
  return true;
}

function ReportTable({ columns, rows }) {
  const t = useT();
  return <div style={{ overflowX: 'auto' }}>
    <Table size="small">
      <TableHead><TableRow>
        {columns.map((column) => <TableCell key={column.key} align={['number', 'money'].includes(column.type) ? 'right' : 'left'}>
          {t(column.label)}
        </TableCell>)}
      </TableRow></TableHead>
      <TableBody>
        {rows.map((row, index) => <TableRow key={index} hover>
          {columns.map((column) => <TableCell key={column.key}
            align={['number', 'money'].includes(column.type) ? 'right' : 'left'}
            style={column.type === 'money' || column.type === 'number' ? { whiteSpace: 'nowrap' } : undefined}>
            {column.type === 'status' && row[column.key]
              ? <StatusChip status={row[column.key]} label={show(t, column, row[column.key])} />
              : show(t, column, row[column.key])}
          </TableCell>)}
        </TableRow>)}
      </TableBody>
    </Table>
  </div>;
}

/** Region → PAA → ward → village, each optional: the report covers everything at and below the last one chosen. */
function LocationFilter({ request, onChange }) {
  const t = useT();
  const [levels, setLevels] = useState([]);
  const [chosen, setChosen] = useState([]);
  useEffect(() => {
    request(CHILDREN, { parent: null }).then((data) => setLevels([data?.pwpLocationChildren?.locations || []]))
      .catch(() => setLevels([]));
  }, [request]);
  const pick = async (depth, id) => {
    const next = [...chosen.slice(0, depth), id].filter((value) => value !== '');
    setChosen(next);
    setLevels((old) => old.slice(0, depth + 1));
    const options = levels[depth] || [];
    const location = options.find((row) => String(row.id) === String(id));
    onChange(id ? Number(id) : (next.length ? Number(next[next.length - 1]) : ''), location?.name || '');
    if (id && location?.type !== 'V') {
      const data = await request(CHILDREN, { parent: Number(id) }).catch(() => null);
      const children = data?.pwpLocationChildren?.locations || [];
      if (children.length) setLevels((old) => [...old.slice(0, depth + 1), children]);
    }
  };
  return <>
    {levels.map((options, depth) => {
      const type = options[0]?.type;
      const label = { R: 'Region', D: 'PAA', W: 'Ward', V: 'Village' }[type] || LEVELS[depth];
      return <Grid item xs={6} md={2} key={depth}>
        <TextField fullWidth select margin="dense" label={t(label)} value={chosen[depth] || ''}
          onChange={(event) => pick(depth, event.target.value)}>
          <MenuItem value="">{t('All')}</MenuItem>
          {options.map((row) => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
        </TextField>
      </Grid>;
    })}
  </>;
}

export default function ReportsPage() {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_REPORTS');
  const [catalogue, setCatalogue] = useState(null);
  const [code, setCode] = useState('');
  const [filters, setFilters] = useState({ period: new Date().toISOString().slice(0, 7) });
  const [names, setNames] = useState({});
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    request(CATALOGUE).then((data) => {
      const reports = data?.pwpReports?.reports || [];
      setCatalogue({ reports, sectors: data?.pwpSectors?.sectors || [], programmes: data?.pwpSpds?.programmes || [] });
      setCode((old) => old || reports[0]?.code || '');
    }).catch((failure) => setError(pwpMessage(failure.message)));
  }, [request]);
  const chosen = catalogue?.reports.find((item) => item.code === code);
  const set = (key, name) => (event) => {
    const { value } = event.target;
    setFilters((old) => ({ ...old, [key]: value }));
    if (name) setNames((old) => ({ ...old, [key.replace('_id', '')]: name(value) }));
  };
  const query = () => {
    const [year, month] = (filters.period || '').split('-');
    return {
      programme_id: filters.programme_id || null, sector_id: filters.sector_id || null,
      location_id: filters.location_id || null, outcome: filters.outcome || null,
      ...(chosen?.needs_month || code === 'CERTIFICATES' ? { year: year ? Number(year) : null } : {}),
      ...(chosen?.needs_month ? { month: month ? Number(month) : null } : {}),
    };
  };
  const run = async () => {
    setBusy(true); setError(''); setReport(null);
    try {
      const data = await request(REPORT, { code, filters: query() });
      setReport(data?.pwpReport || null);
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  const download = () => {
    const params = new URLSearchParams(Object.entries(query()).filter(([, value]) => value !== null && value !== ''));
    window.open(`/api/public_works_programs/reports/${code}/xlsx/?${params}`, '_blank');
  };
  const subtitle = report ? filterText(t, report.filters, names) : '';

  return <div className={classes.page}>
    <Helmet title={t('Reports')} />
    <Section title={t('Reports')} subtitle={t('CS-PW reports for your area. Read them here, download them as Excel or print them.')}>
      <Notice error={error} />
      {!catalogue && !error && <CircularProgress size={24} />}
      {catalogue && !!catalogue.reports.length && <Tabs value={code || false} variant="scrollable" scrollButtons="auto"
        indicatorColor="primary" textColor="primary" aria-label={t('Report')}
        style={{ borderBottom: '1px solid rgba(0,0,0,0.12)', marginBottom: 8 }}
        onChange={(_, next) => { setCode(next); setReport(null); }}>
        {catalogue.reports.map((item) => <Tab key={item.code} value={item.code} style={{ textTransform: 'none', minWidth: 120 }}
          label={t(item.title)} />)}
      </Tabs>}
      {catalogue && <Grid container spacing={2} alignItems="flex-end">
        <Grid item xs={6} md={3}>
          <TextField fullWidth select margin="dense" label={t('Programme')} value={filters.programme_id || ''}
            onChange={set('programme_id', (id) => catalogue.programmes.find((p) => p.id === id)?.code)}>
            <MenuItem value="">{t('All')}</MenuItem>
            {catalogue.programmes.map((item) => <MenuItem key={item.id} value={item.id}>{item.code} · {item.name}</MenuItem>)}
          </TextField>
        </Grid>
        <Grid item xs={6} md={3}>
          {(chosen?.needs_month || code === 'CERTIFICATES') && <TextField fullWidth type="month" margin="dense"
            label={code === 'CERTIFICATES' ? t('Year (from the month)') : t('Month')} value={filters.period || ''}
            InputLabelProps={{ shrink: true }} onChange={set('period')} />}
        </Grid>
        <LocationFilter request={request} onChange={(id, name) => {
          setFilters((old) => ({ ...old, location_id: id })); setNames((old) => ({ ...old, location: name }));
        }} />
        {['SUBPROJECTS', 'PROGRESS', 'COMPLETION', 'CERTIFICATES', 'ENROLLED'].includes(code) && <Grid item xs={6} md={2}>
          <TextField fullWidth select margin="dense" label={t('Sector')} value={filters.sector_id || ''}
            onChange={set('sector_id', (id) => catalogue.sectors.find((s) => s.id === id)?.name)}>
            <MenuItem value="">{t('All')}</MenuItem>
            {catalogue.sectors.map((item) => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
          </TextField>
        </Grid>}
        {code === 'COMPLETION' && <Grid item xs={6} md={2}>
          <TextField fullWidth select margin="dense" label={t('Work')} value={filters.outcome || ''} onChange={set('outcome')}>
            <MenuItem value="">{t('All')}</MenuItem>
            {['COMPLETED', 'NOT_COMPLETED', 'IN_PROGRESS'].map((value) => <MenuItem key={value} value={value}>
              {t(STATUS_WORDS[value])}</MenuItem>)}
          </TextField>
        </Grid>}
        <Grid item xs={12}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button variant="contained" color="primary" disabled={!code || busy} onClick={run}>
              {busy ? t('Running…') : t('Run report')}
            </Button>
            <Button variant="outlined" startIcon={<GetApp />} disabled={!code || busy} onClick={download}>{t('Excel')}</Button>
            <Button variant="outlined" startIcon={<Print />} disabled={!report}
              onClick={() => { if (!printReport(report, t, subtitle)) setError(t('Allow pop-ups for this site to print the report.')); }}>
              {t('Print')}
            </Button>
          </div>
          {code === 'PAA_PAYMENTS' && <Typography variant="caption" color="textSecondary" display="block" style={{ marginTop: 4 }}>
            {t('Choose one PAA and print for the PAA payment summary.')}
          </Typography>}
          {code === 'ENROLLED' && <Typography variant="caption" color="textSecondary" display="block" style={{ marginTop: 4 }}>
            {t('Choose a village for the village list of enrolled participants.')}
          </Typography>}
        </Grid>
      </Grid>}
    </Section>
    {report && <Section title={t(report.title)} subtitle={subtitle}>
      {report.truncated && <Typography variant="body2" style={{ color: '#e65100' }} gutterBottom>
        {t('Only the first 10,000 rows are shown. Narrow the filters, or download it as Excel.')}
      </Typography>}
      {report.summary && <>
        <Typography variant="subtitle1">{t(report.summary.title)}</Typography>
        <ReportTable columns={report.summary.columns} rows={report.summary.rows} />
        <div style={{ height: 16 }} />
      </>}
      {!report.rows.length ? <EmptyState icon={Assessment} title={t('Nothing to report')}>
        {t('No records match these filters.')}
      </EmptyState> : <ReportTable columns={report.columns} rows={report.rows} />}
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginTop: 12 }}>
        {Object.entries(report.totals || {}).map(([key, value]) => <Typography key={key} variant="body2">
          <strong>{t(totalLabel(report, key))}:</strong> {typeof value === 'number' ? value.toLocaleString() : formatMoney(value)}
        </Typography>)}
      </div>
    </Section>}
  </div>;
}
