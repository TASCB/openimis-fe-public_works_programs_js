/* eslint-disable camelcase */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Grid, IconButton, Link,
  MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@material-ui/core';
import { ExpandLess, ExpandMore, Payment } from '@material-ui/icons';
import { stageChip } from '../pages/PayrollPage';
import {
  EmptyState, Notice, SearchCriteria, Section, StatusChip, formatDate, formatDateTime, formatMoney, formatMonth, pwpMessage, useT,
} from './pwpUi';

/*
 * One payroll per programme and month, over every location: every approved muster roll of the programme's
 * subprojects that month, each household paid once for all its present days. A month can be paid once every muster
 * roll in it is approved, and only once. Each month opens on its regions, to see where it is still waiting.
 */

const PERIODS = `query PwpPayrollPeriods { pwpPayrollPeriods }`;
const OPTIONS = `query PwpPayrollOptions($programme: UUID!) { pwpPayrollOptions(programmeId: $programme) }`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;
const STATE = {
  READY: ['APPROVED', 'Ready for payroll'],
  WAITING: ['PAA_REVIEW', 'Waiting for muster rolls'],
  PAID: ['APPROVED', 'Payroll generated'],
  EMPTY: ['DRAFT', 'Nothing to pay'],
};
const label = (period) => formatMonth(period.year, period.month);
const SHOWN = [
  ['', 'All'],
  ['READY', 'Ready for payroll'],
  ['WAITING', 'Waiting for muster rolls'],
  ['IN_PROGRESS', 'Payroll in review or payment'],
  ['PAID', 'Paid'],
];
const shown = (period, filter) => {
  if (!filter) return true;
  const stage = period.payroll?.stage;
  if (filter === 'PAID') return stage === 'PAID';
  if (filter === 'IN_PROGRESS') return !!period.payroll && stage !== 'PAID';
  return !period.payroll && period.state === filter;
};

function GenerateDialog({
  request, period, onClose, onDone,
}) {
  const t = useT();
  const [options, setOptions] = useState(null);
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!period) return undefined;
    let active = true;
    setOptions(null); setValues({}); setError('');
    request(OPTIONS, { programme: period.programme.id })
      .then((data) => active && setOptions(data?.pwpPayrollOptions || {}))
      .catch((failure) => active && setError(pwpMessage(failure.message)));
    return () => { active = false; };
  }, [period, request]);
  if (!period) return null;
  const select = (key, text, items, optional) => <Grid item xs={12} md={6}>
    <TextField select fullWidth margin="dense" label={text} value={values[key] || ''}
      InputLabelProps={{ shrink: true }} SelectProps={{ displayEmpty: optional }} disabled={!options}
      helperText={options && !items.length && !optional ? t('None available') : ' '}
      onChange={(event) => setValues({ ...values, [key]: event.target.value })}>
      {optional && <MenuItem value="">{t('None')}</MenuItem>}
      {items.map(([value, name]) => <MenuItem key={value} value={value}>{name}</MenuItem>)}
    </TextField>
  </Grid>;
  const generate = async () => {
    setBusy(true); setError('');
    try {
      const data = await request(EXECUTE, {
        action: 'generate_month_payroll',
        data: {
          programme_id: period.programme.id, year: period.year, month: period.month,
          ...values, payment_point_id: values.payment_point_id || null,
        },
      });
      const result = data?.executePwp?.result || {};
      onDone(t('The {period} payroll was generated: {count, plural, one {# household} other {# households}}, TZS {amount}. Each PAA now reviews its share.', {
        period: label(period), count: result.households, amount: formatMoney(result.amount),
      }));
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  return <Dialog open onClose={onClose} fullWidth maxWidth="md">
    <DialogTitle>{t('Generate the {period} payroll · {programme}', { period: label(period), programme: period.programme.code })}</DialogTitle>
    <DialogContent>
      <DialogContentText>
        {t("{rolls, plural, one {# approved muster roll} other {# approved muster rolls}}: {households, plural, one {# household} other {# households}} paid once each for {days, plural, one {# present day} other {# present days}}, TZS {amount} in all, to each household's primary recipient or head, in every location. A month is paid only once.", {
          rolls: period.approved, households: period.households, days: period.present_days, amount: formatMoney(period.amount),
        })}
      </DialogContentText>
      {!options && !error && <CircularProgress size={24} />}
      {options && <Grid container spacing={1}>
        {select('payment_plan_id', t('Payment plan'), (options.payment_plans || []).map((plan) => [plan.id, `${plan.code} · ${plan.name}`]))}
        {select('payment_cycle_id', t('Payment cycle'), (options.payment_cycles || []).map((cycle) => [cycle.id,
          `${cycle.code} · ${formatDate(cycle.start_date)} – ${formatDate(cycle.end_date)}`]))}
        {select('payment_method', t('Payment method'), (options.payment_methods || []).map((method) => [method, method]))}
        {select('payment_point_id', t('Payment point (optional)'), (options.payment_points || []).map((point) => [point.id, point.name]), true)}
      </Grid>}
      {error && <Typography role="alert" color="error">{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button color="primary" variant="contained" onClick={generate}
        disabled={busy || !values.payment_plan_id || !values.payment_cycle_id || !values.payment_method}>
        {busy ? t('Generating…') : t('Generate payroll')}
      </Button>
    </DialogActions>
  </Dialog>;
}

/** The muster rolls of a month (or of one of its regions): how many, approved, paid, and those still open. */
function MusterCount({ row, openMuster }) {
  const t = useT();
  return <>
    <Typography variant="body2">
      {t('{total} in all · {approved} approved', { total: row.musters, approved: row.approved })}
      {row.paid ? ` · ${t('{paid} paid', { paid: row.paid })}` : ''}
    </Typography>
    {!!row.open.length && openMuster && <Typography variant="caption" color="textSecondary" component="div">
      {t('Still open:')} {row.open.map((roll, index) => <span key={roll.id}>
        {index > 0 && ', '}<Link component="button" variant="caption" style={{ textAlign: 'left', verticalAlign: 'baseline' }}
          onClick={() => openMuster(roll.id)}>{roll.spd}</Link>
      </span>)}
    </Typography>}
    {!!row.open.length && !openMuster && <Typography variant="caption" color="textSecondary" component="div">
      {t('{count, plural, one {# still open} other {# still open}}', { count: row.open.length })}
    </Typography>}
  </>;
}

function PeriodRows({
  period, canGenerate, onGenerate, openMuster, openPayroll,
}) {
  const t = useT();
  const [open, setOpen] = useState(period.state === 'WAITING');
  const [chip, word] = STATE[period.state];
  const paid = period.payroll;
  const regions = period.regions || [];
  return <>
    <TableRow hover style={{ verticalAlign: 'top' }}>
      <TableCell padding="checkbox">
        <Tooltip title={open ? t('Hide regions') : t('Show regions')}>
          <IconButton size="small" aria-expanded={open} onClick={() => setOpen(!open)}
            aria-label={t('{period} by region', { period: label(period) })}>
            {open ? <ExpandLess /> : <ExpandMore />}
          </IconButton>
        </Tooltip>
      </TableCell>
      <TableCell>
        <Typography variant="body2" style={{ fontWeight: 600 }}>{label(period)}</Typography>
        <Typography variant="caption" color="textSecondary">
          {t('{count, plural, one {# region} other {# regions}}', { count: regions.length })}
        </Typography>
      </TableCell>
      <TableCell>{period.programme.code}</TableCell>
      <TableCell><MusterCount row={period} /></TableCell>
      <TableCell align="right">{(paid ? paid.households : period.households).toLocaleString()}</TableCell>
      <TableCell align="right">{(paid ? paid.present_days : period.present_days).toLocaleString()}</TableCell>
      <TableCell align="right">{formatMoney(paid ? paid.amount : period.amount)}</TableCell>
      <TableCell>
        {paid?.stage ? stageChip(paid.stage, t) : <StatusChip status={chip} label={t(word)} />}
        {paid && <Typography variant="caption" color="textSecondary" display="block">
          {paid.name} · {paid.status}<br />
          {t('by {by}, {when}', { by: paid.generated_by, when: formatDateTime(paid.generated_at) })}
        </Typography>}
      </TableCell>
      <TableCell align="right">
        {paid?.batch_id && openPayroll && <Button size="small" variant="outlined" color="primary"
          onClick={() => openPayroll(paid.batch_id)}>{t('Open')}</Button>}
        {period.state === 'READY' && canGenerate && <Button size="small" variant="contained" color="primary"
          onClick={() => onGenerate(period)}>{t('Generate payroll')}</Button>}
        {period.state === 'WAITING' && <Tooltip title={t('Every muster roll of the month, in every location, must be approved first')}>
          <span><Button size="small" disabled>{t('Generate payroll')}</Button></span>
        </Tooltip>}
      </TableCell>
    </TableRow>
    {open && regions.map((region) => <TableRow key={region.name || '-'} style={{ verticalAlign: 'top', background: '#fafafa' }}>
      <TableCell padding="checkbox" />
      <TableCell style={{ paddingLeft: 24 }}>
        <Typography variant="body2">{region.name || t('No region')}</Typography>
      </TableCell>
      <TableCell />
      <TableCell><MusterCount row={region} openMuster={openMuster} /></TableCell>
      <TableCell align="right">{region.households.toLocaleString()}</TableCell>
      <TableCell align="right">{region.present_days.toLocaleString()}</TableCell>
      <TableCell align="right">{formatMoney(region.amount)}</TableCell>
      <TableCell colSpan={2}>
        {!paid && <Typography variant="caption" color="textSecondary">
          {region.open.length ? t('Waiting for muster rolls') : t('Ready')}
        </Typography>}
      </TableCell>
    </TableRow>)}
  </>;
}

export default function PayrollPeriods({
  request, openMuster, openPayroll, title,
}) {
  const t = useT();
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(
    new URLSearchParams(window.location.search).get('withdrawn') ? t('The payroll was withdrawn.') : '',
  );
  const [generating, setGenerating] = useState(null);
  const blank = { programme: '', year: '', status: '' };
  const [filters, setFilters] = useState(blank);
  const set = (key) => (event) => setFilters({ ...filters, [key]: event.target.value });
  const load = useCallback(() => request(PERIODS)
    .then((data) => { setState(data?.pwpPayrollPeriods || null); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request]);
  useEffect(() => { load(); }, [load]);

  const criteria = <SearchCriteria onSearch={load} onReset={() => setFilters(blank)}>
    <Grid item xs={12} md={4}>
      <TextField select fullWidth label={t('Programme')} value={filters.programme} onChange={set('programme')}
        SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
        <MenuItem value="">{t('All programmes')}</MenuItem>
        {[...new Map((state?.periods || []).map((period) => [period.programme.id, period.programme])).values()]
          .map((programme) => <MenuItem key={programme.id} value={programme.id}>
            {programme.code}{programme.name ? ` · ${programme.name}` : ''}
          </MenuItem>)}
      </TextField>
    </Grid>
    <Grid item xs={12} md={2}>
      <TextField select fullWidth label={t('Year')} value={filters.year} onChange={set('year')}
        SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
        <MenuItem value="">{t('All')}</MenuItem>
        {[...new Set((state?.periods || []).map((period) => period.year))].sort((a, b) => b - a)
          .map((year) => <MenuItem key={year} value={year}>{year}</MenuItem>)}
      </TextField>
    </Grid>
    <Grid item xs={12} md={3}>
      <TextField select fullWidth label={t('Status')} value={filters.status} onChange={set('status')}
        SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
        {SHOWN.map(([key, text]) => <MenuItem key={key} value={key}>{t(text)}</MenuItem>)}
      </TextField>
    </Grid>
  </SearchCriteria>;
  if (!state) {
    return <>{criteria}<Section title={title}>
      {error ? <Typography role="alert" color="error">{error}</Typography> : <CircularProgress size={24} />}
    </Section></>;
  }
  const periods = state.periods.filter((period) => (!filters.programme || period.programme.id === filters.programme)
    && (!filters.year || period.year === filters.year) && shown(period, filters.status));
  return <>
    {criteria}
    <Section title={title}>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      {t('Each programme has one payroll a month, for every approved muster roll of its subprojects in every location. A month can be paid once all its muster rolls are approved. Open a month to see it by region.')}
    </Typography>
    <Notice error={error} notice={notice} />
    {!state.periods.length && <EmptyState icon={Payment} title={t('No muster rolls to pay yet')}>
      {t('Months appear here as soon as a subproject has a muster roll, and become ready for payroll once every muster roll of the month is approved.')}
    </EmptyState>}
    {!!state.periods.length && !periods.length && <EmptyState icon={Payment} title={t('No month matches these filters')} />}
    {!!periods.length && <div style={{ overflowX: 'auto' }}>
      <Table size="small">
        <TableHead><TableRow>
          <TableCell padding="checkbox" /><TableCell>{t('Month')}</TableCell><TableCell>{t('Programme')}</TableCell>
          <TableCell>{t('Muster rolls')}</TableCell>
          <TableCell align="right">{t('Households')}</TableCell><TableCell align="right">{t('Present days')}</TableCell>
          <TableCell align="right">{t('Amount (TZS)')}</TableCell><TableCell>{t('Payroll')}</TableCell><TableCell />
        </TableRow></TableHead>
        <TableBody>
          {periods.map((period) => <PeriodRows key={`${period.programme.id}-${period.year}-${period.month}`}
            period={period} canGenerate={state.can_generate} onGenerate={setGenerating} openMuster={openMuster}
            openPayroll={openPayroll} />)}
        </TableBody>
      </Table>
    </div>}
    <GenerateDialog request={request} period={generating} onClose={() => setGenerating(null)}
      onDone={(message) => { setGenerating(null); setNotice(message); load(); }} />
    </Section>
  </>;
}
