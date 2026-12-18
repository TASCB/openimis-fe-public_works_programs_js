/* eslint-disable camelcase */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Grid, Table,
  Link, MenuItem, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@material-ui/core';
import {
  Add, AccountBalance, Edit, Event,
} from '@material-ui/icons';
import { Alert } from '@material-ui/lab';
import { Helmet } from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  EmptyState, Notice, SearchCriteria, Section, SelectionBar, StatusChip, formatDate, formatMoney, formatMonth, pinnedLabel, pwpMessage,
  useSelection, useStyles, useT,
} from '../components/pwpUi';

/*
 * Each programme's daily wage and working-day limits, which its subprojects' muster rolls take when they are
 * created. A missing value is added, an existing one edited; tick several programmes to set a value for all of them.
 * Muster rolls already created keep what they took.
 */

const SETTINGS = `query PwpProgrammeSettings { pwpProgrammeSettings }`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;

const KINDS = {
  wage: {
    action: 'update_wage_settings',
    texts: {
      added: '{code}: wage rate added.',
      saved: '{code}: wage rate saved.',
      many: 'The wage rate was set for {count, plural, one {# programme} other {# programmes}}.',
      add: 'Add the wage rate: {programme}',
      edit: 'Edit the wage rate: {programme}',
      setMany: 'Set the wage rate for {count, plural, one {# programme} other {# programmes}}',
    },
    fields: [['daily_wage', 'Daily wage (TZS)', { min: 0.01, step: '0.01' }],
      ['effective_from', 'From the month of', {}, 'month']],
    empty: { daily_wage: '', effective_from: new Date().toISOString().slice(0, 7) },
  },
  working_days: {
    action: 'update_working_day_settings',
    texts: {
      added: '{code}: working-day limits added.',
      saved: '{code}: working-day limits saved.',
      many: 'The working-day limits were set for {count, plural, one {# programme} other {# programmes}}.',
      add: 'Add the working-day limits: {programme}',
      edit: 'Edit the working-day limits: {programme}',
      setMany: 'Set the working-day limits for {count, plural, one {# programme} other {# programmes}}',
    },
    fields: [
      ['maximum_monthly_days', 'Days per member a month', { min: 1, max: 31 }],
      ['maximum_total_days', 'Days per member in all', { min: 1 }],
    ],
    empty: { maximum_monthly_days: '20', maximum_total_days: '180' },
  },
};

/** Set a wage rate or working-day limits for one programme, or for every ticked one. */
function SettingDialog({
  request, editing, onClose, onSaved,
}) {
  const t = useT();
  const kind = editing && KINDS[editing.kind];
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!editing) return;
    const only = editing.programmes.length === 1 ? editing.programmes[0][editing.kind] : null;
    setValues(only ? { ...kind.empty, ...Object.fromEntries(kind.fields.filter(([, , , type]) => type !== 'month')
      .map(([key]) => [key, String(Number(only[key]))])) } : kind.empty);
    setError('');
  }, [editing, kind]);
  if (!editing) return null;
  const { programmes } = editing;
  const single = programmes.length === 1 ? programmes[0] : null;
  const adding = single && !single[editing.kind];
  const save = async () => {
    setBusy(true); setError('');
    const failed = [];
    // one programme at a time, so one refusal does not stop the others
    // eslint-disable-next-line no-restricted-syntax
    for (const programme of programmes) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await request(EXECUTE, { action: kind.action, data: { programme_id: programme.id, ...values } });
      } catch (failure) {
        failed.push(`${programme.code}: ${pwpMessage(failure.message)}`);
      }
    }
    setBusy(false);
    if (failed.length === programmes.length) { setError(failed.join(' · ')); return; }
    const saved = programmes.length - failed.length;
    onSaved(single ? t(adding ? kind.texts.added : kind.texts.saved, { code: single.code })
      : `${t(kind.texts.many, { count: saved })}${failed.length ? ` ${t('Not set:')} ${failed.join(' · ')}` : ''}`);
  };
  return <Dialog open onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>
      {single ? t(adding ? kind.texts.add : kind.texts.edit, { programme: `${single.code} · ${single.name}` })
        : t(kind.texts.setMany, { count: programmes.length })}
    </DialogTitle>
    <DialogContent>
      <DialogContentText component="div">
        {editing.kind === 'wage'
          ? t('Muster rolls for this month and later take the new rate; earlier months keep theirs, and muster rolls already created keep the rate they took.')
          : t(single ? "New muster rolls of this programme's subprojects take this value. Muster rolls already created keep theirs."
            : "New muster rolls of these programmes' subprojects take this value. Muster rolls already created keep theirs.")}
        {!single && <Typography variant="body2" style={{ marginTop: 8 }}>
          {programmes.map((programme) => programme.code).join(', ')}
        </Typography>}
      </DialogContentText>
      <Grid container spacing={1}>
        {kind.fields.map(([key, label, inputProps, type]) => <Grid item xs={12} md={kind.fields.length > 1 ? 6 : 12} key={key}>
          <TextField fullWidth type={type || 'number'} margin="dense" label={t(label)} value={values[key] ?? ''}
            inputProps={inputProps} InputLabelProps={pinnedLabel(type)}
            onChange={(event) => setValues({ ...values, [key]: event.target.value })} />
        </Grid>)}
      </Grid>
      {error && <Typography role="alert" color="error">{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button color="primary" variant="contained" onClick={save}
        disabled={busy || kind.fields.some(([key]) => values[key] === '' || values[key] == null)}>
        {busy ? t('Saving…') : single ? t(adding ? 'Add' : 'Save')
          : t('Set for {count, plural, one {# programme} other {# programmes}}', { count: programmes.length })}
      </Button>
    </DialogActions>
  </Dialog>;
}

/** Every rate of a programme, newest first; a rate that has not started yet can be removed. */
function RatesDialog({
  request, programme, onClose, onChanged,
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!programme) return null;
  const remove = async (rate) => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, { action: 'delete_wage_rate', data: { id: rate.id } });
      onChanged();
    } catch (failure) { setError(pwpMessage(failure.message)); } finally { setBusy(false); }
  };
  return <Dialog open onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>{t('Wage rates')}: {programme.code} · {programme.name}</DialogTitle>
    <DialogContent>
      {!programme.wage_rates.length && <Typography color="textSecondary">
        {t('One rate so far: TZS {amount} a day, for every month. Adding a rate from a month keeps it for the months before.', { amount: formatMoney(programme.wage?.daily_wage) })}
      </Typography>}
      {!!programme.wage_rates.length && <Table size="small">
        <TableHead><TableRow>
          <TableCell>{t('From')}</TableCell><TableCell align="right">{t('Daily wage (TZS)')}</TableCell><TableCell />
        </TableRow></TableHead>
        <TableBody>
          {programme.wage_rates.map((rate) => <TableRow key={rate.id}>
            <TableCell>{formatMonth(Number(rate.effective_from.slice(0, 4)), Number(rate.effective_from.slice(5, 7)))}</TableCell>
            <TableCell align="right">{formatMoney(rate.daily_wage)}</TableCell>
            <TableCell align="right">{rate.started ? <Typography variant="caption" color="textSecondary">{t('In history')}</Typography>
              : <Button size="small" disabled={busy} onClick={() => remove(rate)}>{t('Remove')}</Button>}</TableCell>
          </TableRow>)}
        </TableBody>
      </Table>}
      {error && <Typography role="alert" color="error">{error}</Typography>}
    </DialogContent>
    <DialogActions><Button onClick={onClose}>{t('Close')}</Button></DialogActions>
  </Dialog>;
}

/** CMC member and LSP daily rates (SRS FR 3.1.13): dated like the wage; a muster roll keeps its month's rates. */
function StaffRatesDialog({
  request, programme, onClose, onChanged,
}) {
  const t = useT();
  const [kind, setKind] = useState('CMC');
  const [from, setFrom] = useState('');
  const [rate, setRate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!programme) return null;
  const act = async (action, data) => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, { action, data });
      setRate('');
      onChanged();
    } catch (failure) { setError(pwpMessage(failure.message)); } finally { setBusy(false); }
  };
  return <Dialog open onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>{t('CMC and LSP daily rates')}: {programme.code} · {programme.name}</DialogTitle>
    <DialogContent>
      <Typography variant="body2" color="textSecondary" gutterBottom>
        {t('Committee members and LSPs are paid for each present day at the rate in force for the muster roll\'s month.')}
      </Typography>
      {!!programme.staff_rates.length && <Table size="small">
        <TableHead><TableRow>
          <TableCell>{t('For')}</TableCell><TableCell>{t('From')}</TableCell>
          <TableCell align="right">{t('Daily rate (TZS)')}</TableCell><TableCell />
        </TableRow></TableHead>
        <TableBody>
          {programme.staff_rates.map((row) => <TableRow key={row.id}>
            <TableCell>{row.kind === 'CMC' ? t('Committee members') : t('LSPs')}</TableCell>
            <TableCell>{formatMonth(Number(row.effective_from.slice(0, 4)), Number(row.effective_from.slice(5, 7)))}</TableCell>
            <TableCell align="right">{formatMoney(row.daily_rate)}</TableCell>
            <TableCell align="right">{row.started ? <Typography variant="caption" color="textSecondary">{t('In history')}</Typography>
              : <Button size="small" disabled={busy} onClick={() => act('delete_staff_rate', { id: row.id })}>{t('Remove')}</Button>}</TableCell>
          </TableRow>)}
        </TableBody>
      </Table>}
      <Grid container spacing={2} alignItems="flex-end" style={{ marginTop: 8 }}>
        <Grid item xs={4}><TextField fullWidth select SelectProps={{ native: true }} label={t('For')} value={kind}
          onChange={(event) => setKind(event.target.value)}>
          <option value="CMC">{t('Committee members')}</option>
          <option value="LSP">{t('LSPs')}</option>
        </TextField></Grid>
        <Grid item xs={4}><TextField fullWidth type="month" label={t('From')} value={from} InputLabelProps={{ shrink: true }}
          onChange={(event) => setFrom(event.target.value)} /></Grid>
        <Grid item xs={4}><TextField fullWidth type="number" label={t('Daily rate (TZS)')} value={rate}
          inputProps={{ min: 0.01, step: 'any' }} onChange={(event) => setRate(event.target.value)} /></Grid>
      </Grid>
      {error && <Typography role="alert" color="error" style={{ marginTop: 8 }}>{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Close')}</Button>
      <Button variant="contained" color="primary" disabled={busy || !from || !(Number(rate) > 0)}
        onClick={() => act('save_staff_rate', { programme_id: programme.id, kind, effective_from: from, daily_rate: rate })}>
        {t('Save rate')}</Button>
    </DialogActions>
  </Dialog>;
}

/** Month 1, 2, 3... of a programme: add one, generate them from the programme's dates, deactivate or delete. */
function MonthsDialog({
  request, programme, onClose, onChanged,
}) {
  const t = useT();
  const months = programme?.months || [];
  const next = months.reduce((most, month) => Math.max(most, month.number), 0) + 1;
  const [adding, setAdding] = useState({ number: '', period: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setAdding({ number: String(next), period: '' }); setError(''); }, [programme, next]);
  if (!programme) return null;
  const act = async (action, data) => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, { action, data });
      onChanged();
    } catch (failure) { setError(pwpMessage(failure.message)); } finally { setBusy(false); }
  };
  const label = (period) => formatMonth(Number(period.slice(0, 4)), Number(period.slice(5, 7)));
  return <Dialog open onClose={onClose} fullWidth maxWidth="md">
    <DialogTitle>{t('Programme months')}: {programme.code} · {programme.name}</DialogTitle>
    <DialogContent>
      <DialogContentText>
        {t('Once a programme has months, its muster rolls are for one of its active months and show their number, such as “Month 3 · March 2027”. A month with muster rolls can be deactivated but not deleted.')}
      </DialogContentText>
      {!months.length && <EmptyState icon={Event} title={t('No programme months yet')}
        action={<Button variant="contained" color="primary" disabled={busy}
          onClick={() => act('generate_programme_months', { programme_id: programme.id })}>
          {t("Generate from the programme's dates")}
        </Button>}>
        {t("Generate a month for each calendar month from {start} to {end}, or add them one by one below. Until then, muster rolls can be created for any month of a subproject's dates.", { start: formatDate(programme.start_date), end: formatDate(programme.end_date) })}
      </EmptyState>}
      {!!months.length && <Table size="small">
        <TableHead><TableRow>
          <TableCell>{t('Month')}</TableCell><TableCell>{t('Calendar month')}</TableCell>
          <TableCell align="right">{t('Muster rolls')}</TableCell><TableCell>{t('Status')}</TableCell><TableCell />
        </TableRow></TableHead>
        <TableBody>
          {months.map((month) => <TableRow key={month.id} style={{ opacity: month.is_active ? 1 : 0.6 }}>
            <TableCell>{t('Month {number}', { number: month.number })}</TableCell>
            <TableCell>{label(month.period)}</TableCell>
            <TableCell align="right">{month.muster_rolls}</TableCell>
            <TableCell><StatusChip status={month.is_active ? 'APPROVED' : 'DRAFT'} label={t(month.is_active ? 'Active' : 'Inactive')} /></TableCell>
            <TableCell align="right">
              <Button size="small" color="primary" disabled={busy} onClick={() => act('save_programme_month', {
                programme_id: programme.id, id: month.id, number: month.number, period: month.period, is_active: !month.is_active,
              })}>{t(month.is_active ? 'Deactivate' : 'Activate')}</Button>
              {!month.muster_rolls && <Button size="small" disabled={busy}
                onClick={() => act('delete_programme_month', { id: month.id })}>{t('Delete')}</Button>}
            </TableCell>
          </TableRow>)}
        </TableBody>
      </Table>}
      <Grid container spacing={1} alignItems="center" style={{ marginTop: 12 }}>
        <Grid item xs={4} md={2}>
          <TextField fullWidth type="number" margin="dense" label={t('Month no.')} value={adding.number} inputProps={{ min: 1, max: 120 }}
            onChange={(event) => setAdding({ ...adding, number: event.target.value })} />
        </Grid>
        <Grid item xs={8} md={4}>
          <TextField fullWidth type="month" margin="dense" label={t('Calendar month')} value={adding.period}
            InputLabelProps={{ shrink: true }} onChange={(event) => setAdding({ ...adding, period: event.target.value })} />
        </Grid>
        <Grid item>
          <Button variant="outlined" color="primary" disabled={busy || !adding.number || !adding.period}
            onClick={() => act('save_programme_month', { programme_id: programme.id, ...adding })}>{t('Add month')}</Button>
        </Grid>
        {!!months.length && <Grid item>
          <Button disabled={busy} onClick={() => act('generate_programme_months', { programme_id: programme.id })}>
            {t("Fill in missing months from the programme's dates")}
          </Button>
        </Grid>}
      </Grid>
      {error && <Typography role="alert" color="error">{error}</Typography>}
    </DialogContent>
    <DialogActions><Button onClick={onClose}>{t('Close')}</Button></DialogActions>
  </Dialog>;
}

/** A setting's value with its Add or Edit button. */
function SettingCell({ value, children, onClick }) {
  const t = useT();
  return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
    {value ? <div>{children}</div> : <Typography variant="body2" color="textSecondary">{t('Not set')}</Typography>}
    <Button size="small" color="primary" variant={value ? 'text' : 'outlined'} startIcon={value ? <Edit /> : <Add />}
      onClick={onClick}>{t(value ? 'Edit' : 'Add')}</Button>
  </div>;
}

export default function PwpSettingsPage() {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_SETTINGS');
  const [programmes, setProgrammes] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(null);
  const [rates, setRates] = useState(null);
  const [months, setMonths] = useState(null);
  const [staffRates, setStaffRates] = useState(null);
  const selection = useSelection();
  const [search, setSearch] = useState('');
  const [onlyMissing, setOnlyMissing] = useState('');
  const load = useCallback(() => request(SETTINGS)
    .then((data) => {
      const rows = data?.pwpProgrammeSettings?.programmes || [];
      setProgrammes(rows);
      // keep an open dialog on the refreshed programme
      setRates((old) => (old ? rows.find((row) => row.id === old.id) || null : old));
      setMonths((old) => (old ? rows.find((row) => row.id === old.id) || null : old));
      setStaffRates((old) => (old ? rows.find((row) => row.id === old.id) || null : old));
      setError('');
    })
    .catch((failure) => setError(pwpMessage(failure.message))), [request]);
  useEffect(() => { load(); }, [load]);
  const missing = (programmes || []).filter((programme) => !programme.wage || !programme.working_days).length;
  const needle = search.trim().toLowerCase();
  const shown = (programmes || []).filter((programme) => (!needle
    || `${programme.code} ${programme.name}`.toLowerCase().includes(needle))
    && (!onlyMissing || !programme.wage || !programme.working_days));
  const ids = shown.map((programme) => programme.id);
  const ticked = ids.filter((id) => selection.has(id)).length;
  const chosen = () => programmes.filter((programme) => selection.has(programme.id));

  return <div className={classes.page}>
    <Helmet title={t('Wage & working days')} />
    <SearchCriteria onSearch={load} onReset={() => { setSearch(''); setOnlyMissing(''); }}>
      <Grid item xs={12} md={4}>
        <TextField fullWidth label={t('Search programme code or name')} value={search}
          onChange={(event) => setSearch(event.target.value)} />
      </Grid>
      <Grid item xs={12} md={3}>
        <TextField select fullWidth label={t('Settings')} value={onlyMissing} onChange={(event) => setOnlyMissing(event.target.value)}
          SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
          <MenuItem value="">{t('All programmes')}</MenuItem>
          <MenuItem value="MISSING">{t('Missing a value')}</MenuItem>
        </TextField>
      </Grid>
    </SearchCriteria>
    <Section title={t('Wage & working days')} subtitle={t("What each programme's muster rolls take when they are created")}>
      <Typography variant="body2" color="textSecondary" gutterBottom>
        {t('A programme needs both before its subprojects can create muster rolls. Changes apply to new muster rolls only; existing ones and their payrolls keep the values they took.')}
      </Typography>
      {!!missing && <Alert severity="warning" style={{ margin: '8px 0 12px' }}>
        {t('{count, plural, one {# programme is missing a value, so its subprojects cannot create muster rolls yet.} other {# programmes are missing a value, so their subprojects cannot create muster rolls yet.}}', { count: missing })}
      </Alert>}
      <Notice error={error} notice={notice} />
      {!programmes && !error && <CircularProgress size={24} />}
      {programmes && !programmes.length && <EmptyState icon={AccountBalance} title={t('No programmes in your area')}>
        {t('Wage rates and working-day limits are set per Public Works programme. Programmes appear here once they are set up and active in the locations assigned to you.')}
      </EmptyState>}
      {!!programmes?.length && <>
        <SelectionBar count={selection.selected.size} onClear={selection.clear}
          label={t('{count, plural, one {# programme selected} other {# programmes selected}}', { count: selection.selected.size })}>
          <Button size="small" variant="contained" color="primary" onClick={() => setEditing({ programmes: chosen(), kind: 'wage' })}>
            {t('Set wage rate')}
          </Button>
          <Button size="small" variant="contained" color="primary"
            onClick={() => setEditing({ programmes: chosen(), kind: 'working_days' })}>{t('Set working-day limits')}</Button>
        </SelectionBar>
        <Table size="small">
          <TableHead><TableRow>
            <TableCell padding="checkbox">
              <Checkbox color="primary" checked={!!ids.length && ticked === ids.length} indeterminate={ticked > 0 && ticked < ids.length}
                inputProps={{ 'aria-label': t('Select every programme') }}
                onChange={(event) => selection.toggle(ids, event.target.checked)} />
            </TableCell>
            <TableCell>{t('Programme')}</TableCell>
            <TableCell style={{ width: '25%' }}>{t('Wage rate')}</TableCell>
            <TableCell style={{ width: '25%' }}>{t('Working-day limits (per member)')}</TableCell>
            <TableCell style={{ width: '22%' }}>{t('Programme months')}</TableCell>
            <TableCell>{t('CMC / LSP rates')}</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {!shown.length && <TableRow><TableCell colSpan={6} align="center">
              <Typography variant="body2" color="textSecondary">{t('No programme matches these filters')}</Typography>
            </TableCell></TableRow>}
            {shown.map((programme) => <TableRow key={programme.id} hover selected={selection.has(programme.id)}>
              <TableCell padding="checkbox">
                <Checkbox color="primary" checked={selection.has(programme.id)}
                  inputProps={{ 'aria-label': t('Select {name}', { name: programme.code }) }}
                  onChange={(event) => selection.toggle([programme.id], event.target.checked)} />
              </TableCell>
              <TableCell>
                <Typography variant="body2" style={{ fontWeight: 600 }}>{programme.code}</Typography>
                <Typography variant="caption" color="textSecondary">{programme.name}</Typography>
              </TableCell>
              <TableCell>
                <SettingCell value={programme.wage} onClick={() => setEditing({ programmes: [programme], kind: 'wage' })}>
                  <Typography variant="body2">{t('TZS {amount} a day', { amount: formatMoney(programme.wage?.daily_wage) })}</Typography>
                  <Link component="button" variant="caption" onClick={() => setRates(programme)}>
                    {programme.wage_rates.length > 1 ? t('{count} rates', { count: programme.wage_rates.length }) : t('Rate history')}
                  </Link>
                </SettingCell>
              </TableCell>
              <TableCell>
                <SettingCell value={programme.working_days}
                  onClick={() => setEditing({ programmes: [programme], kind: 'working_days' })}>
                  <Typography variant="body2">
                    {t('{month} a month · {total} in all', { month: programme.working_days?.maximum_monthly_days, total: programme.working_days?.maximum_total_days })}
                  </Typography>
                </SettingCell>
              </TableCell>
              <TableCell>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  {programme.months.length ? <div>
                    <Typography variant="body2">{t('{count, plural, one {# month} other {# months}}', { count: programme.months.length })}</Typography>
                    <Typography variant="caption" color="textSecondary">
                      {t('{count} active', { count: programme.months.filter((month) => month.is_active).length })}
                    </Typography>
                  </div> : <Typography variant="body2" color="textSecondary">{t('Any month')}</Typography>}
                  <Button size="small" color="primary" variant={programme.months.length ? 'text' : 'outlined'}
                    startIcon={programme.months.length ? <Edit /> : <Add />}
                    onClick={() => setMonths(programme)}>{t(programme.months.length ? 'Manage' : 'Set up')}</Button>
                </div>
              </TableCell>
              <TableCell>
                {['CMC', 'LSP'].map((kind) => {
                  const current = (programme.staff_rates || []).find((row) => row.kind === kind && row.started);
                  return <Typography key={kind} variant="body2">
                    {kind}: {current ? t('TZS {amount} a day', { amount: formatMoney(current.daily_rate) }) : '—'}
                  </Typography>;
                })}
                <Link component="button" variant="caption" onClick={() => setStaffRates(programme)}>{t('Set rates')}</Link>
              </TableCell>
            </TableRow>)}
          </TableBody>
        </Table>
      </>}
    </Section>
    <RatesDialog request={request} programme={rates} onClose={() => setRates(null)} onChanged={load} />
    <StaffRatesDialog request={request} programme={staffRates} onClose={() => setStaffRates(null)} onChanged={load} />
    <MonthsDialog request={request} programme={months} onClose={() => setMonths(null)} onChanged={load} />
    <SettingDialog request={request} editing={editing} onClose={() => setEditing(null)}
      onSaved={(message) => { setEditing(null); selection.clear(); setNotice(message); load(); }} />
  </div>;
}
