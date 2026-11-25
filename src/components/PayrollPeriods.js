/* eslint-disable camelcase */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Grid, Link, MenuItem,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@material-ui/core';
import { Payment } from '@material-ui/icons';
import {
  EmptyState, Notice, StatusChip, formatDate, formatDateTime, formatMoney, formatMonth, plural, pwpMessage,
} from './pwpUi';

/*
 * One payroll per programme, region and month: every approved muster roll of the programme's subprojects in that
 * region, each household paid once for all its present days. A period can be paid once every muster roll in it is
 * approved, and only once.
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
const label = (period) => `${period.region.name} · ${formatMonth(period.year, period.month)}`;

function GenerateDialog({
  request, period, onClose, onDone,
}) {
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
    <TextField select fullWidth variant="outlined" margin="dense" label={text} value={values[key] || ''}
      InputLabelProps={{ shrink: true }} SelectProps={{ displayEmpty: optional }} disabled={!options}
      helperText={options && !items.length && !optional ? 'None available' : ' '}
      onChange={(event) => setValues({ ...values, [key]: event.target.value })}>
      {optional && <MenuItem value="">None</MenuItem>}
      {items.map(([value, name]) => <MenuItem key={value} value={value}>{name}</MenuItem>)}
    </TextField>
  </Grid>;
  const generate = async () => {
    setBusy(true); setError('');
    try {
      const data = await request(EXECUTE, {
        action: 'generate_region_payroll',
        data: {
          programme_id: period.programme.id, region_id: period.region.id, year: period.year, month: period.month,
          ...values, payment_point_id: values.payment_point_id || null,
        },
      });
      const result = data?.executePwp?.result || {};
      onDone(`The ${label(period)} payroll was generated: ${plural(result.households, 'household')}, `
        + `TZS ${formatMoney(result.amount)}. It now goes through payroll approval.`);
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  return <Dialog open onClose={onClose} fullWidth maxWidth="md">
    <DialogTitle>Generate the {label(period)} payroll · {period.programme.code}</DialogTitle>
    <DialogContent>
      <DialogContentText>
        {plural(period.approved, 'approved muster roll')}: {plural(period.households, 'household')} paid once each for
        {' '}{plural(period.present_days, 'present day')}, TZS {formatMoney(period.amount)} in all, to each household&apos;s
        primary recipient or head. A region and month are paid only once.
      </DialogContentText>
      {!options && !error && <CircularProgress size={24} />}
      {options && <Grid container spacing={1}>
        {select('payment_plan_id', 'Payment plan', (options.payment_plans || []).map((plan) => [plan.id, `${plan.code} · ${plan.name}`]))}
        {select('payment_cycle_id', 'Payment cycle', (options.payment_cycles || []).map((cycle) => [cycle.id,
          `${cycle.code} · ${formatDate(cycle.start_date)} – ${formatDate(cycle.end_date)}`]))}
        {select('payment_method', 'Payment method', (options.payment_methods || []).map((method) => [method, method]))}
        {select('payment_point_id', 'Payment point (optional)', (options.payment_points || []).map((point) => [point.id, point.name]), true)}
      </Grid>}
      {error && <Typography role="alert" color="error">{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>Cancel</Button>
      <Button color="primary" variant="contained" onClick={generate}
        disabled={busy || !values.payment_plan_id || !values.payment_cycle_id || !values.payment_method}>
        {busy ? 'Generating…' : 'Generate payroll'}
      </Button>
    </DialogActions>
  </Dialog>;
}

export default function PayrollPeriods({ request, openMuster }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [generating, setGenerating] = useState(null);
  const load = useCallback(() => request(PERIODS)
    .then((data) => { setState(data?.pwpPayrollPeriods || null); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request]);
  useEffect(() => { load(); }, [load]);

  if (!state) return error ? <Typography role="alert" color="error">{error}</Typography> : <CircularProgress size={24} />;
  return <>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      Each programme pays a region once a month, for every approved muster roll of its subprojects there. A period can be
      paid once all its muster rolls are approved.
    </Typography>
    <Notice error={error} notice={notice} />
    {!state.periods.length && <EmptyState icon={Payment} title="No muster rolls to pay yet">
      Periods appear here as soon as a subproject has a muster roll, and become ready for payroll once PAA and TMU have
      approved every muster roll of the region and month.
    </EmptyState>}
    {!!state.periods.length && <div style={{ overflowX: 'auto' }}>
      <Table size="small">
        <TableHead><TableRow>
          <TableCell>Region · month</TableCell><TableCell>Programme</TableCell><TableCell>Muster rolls</TableCell>
          <TableCell align="right">Households</TableCell><TableCell align="right">Present days</TableCell>
          <TableCell align="right">Amount (TZS)</TableCell><TableCell>Payroll</TableCell><TableCell />
        </TableRow></TableHead>
        <TableBody>
          {state.periods.map((period) => {
            const [chip, word] = STATE[period.state];
            const paid = period.payroll;
            return <TableRow key={`${period.programme.id}-${period.region.id}-${period.year}-${period.month}`} hover
              style={{ verticalAlign: 'top' }}>
              <TableCell><Typography variant="body2" style={{ fontWeight: 600 }}>{label(period)}</Typography></TableCell>
              <TableCell>{period.programme.code}</TableCell>
              <TableCell>
                <Typography variant="body2">{period.musters} in all · {period.approved} approved{period.paid ? ` · ${period.paid} paid` : ''}</Typography>
                {!!period.open.length && <Typography variant="caption" color="textSecondary" component="div">
                  Still open: {period.open.map((roll, index) => <span key={roll.id}>
                    {index > 0 && ', '}<Link component="button" variant="caption" style={{ textAlign: "left", verticalAlign: "baseline" }} onClick={() => openMuster(roll.id)}>{roll.spd}</Link>
                  </span>)}
                </Typography>}
              </TableCell>
              <TableCell align="right">{(paid ? paid.households : period.households).toLocaleString()}</TableCell>
              <TableCell align="right">{(paid ? paid.present_days : period.present_days).toLocaleString()}</TableCell>
              <TableCell align="right">{formatMoney(paid ? paid.amount : period.amount)}</TableCell>
              <TableCell>
                <StatusChip status={chip} label={word} />
                {paid && <Typography variant="caption" color="textSecondary" display="block">
                  {paid.name} · {paid.status}<br />by {paid.generated_by}, {formatDateTime(paid.generated_at)}
                </Typography>}
              </TableCell>
              <TableCell align="right">
                {period.state === 'READY' && state.can_generate && <Button size="small" variant="contained" color="primary"
                  onClick={() => setGenerating(period)}>Generate payroll</Button>}
                {period.state === 'WAITING' && <Tooltip title="Every muster roll of the region and month must be approved first">
                  <span><Button size="small" disabled>Generate payroll</Button></span>
                </Tooltip>}
              </TableCell>
            </TableRow>;
          })}
        </TableBody>
      </Table>
    </div>}
    <GenerateDialog request={request} period={generating} onClose={() => setGenerating(null)}
      onDone={(message) => { setGenerating(null); setNotice(message); load(); }} />
  </>;
}
