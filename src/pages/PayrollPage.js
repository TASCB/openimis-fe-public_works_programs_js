/* eslint-disable camelcase */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Grid, MenuItem,
  Paper, Step, StepLabel, Stepper, Tab, Table, TableBody, TableCell, TableHead, TablePagination, TableRow, Tabs, TextField,
  Typography,
} from '@material-ui/core';
import { Print } from '@material-ui/icons';
import { Helmet, useHistory } from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  Confirm, EmptyState, EventHistory, Fact, Notice, ReviewActions, SearchCriteria, Section, SelectionBar, StatusChip, formatDate,
  formatDateTime, formatMoney, formatMonth, pwpMessage, useSelection, useStyles, useT,
} from '../components/pwpUi';
import { printEpaymentList, printPayrollShare, printReceipts } from '../components/pwpPrint';
import { ROUTE_PAYROLLS } from '../constants';

/*
 * A month's payroll on its way to payment (SRS FR 3.1.14-3.1.19): each PAA reviews its share; TMU prepares the PAAs'
 * electronic payment lists; each PAA reviews and approves its list; the payroll goes to acceptance and on to the
 * payment window, where the payment module pays it; every line paid gets a numbered payment receipt note. Lines paid
 * outside the electronic lists (committee members, service providers, households without an account) are recorded
 * here by TMU.
 */

const PAYROLL = 'query PwpPayroll($id: UUID!) { pwpPayroll(batchId: $id) }';
const LINES = `query PwpPayrollLines($id: UUID!, $paa: Int, $type: String, $state: String, $search: String, $first: Int, $offset: Int) {
  pwpPayrollLines(batchId: $id, paaId: $paa, payeeType: $type, state: $state, search: $search, first: $first, offset: $offset) }`;
const LIST = 'query PwpEpaymentList($id: UUID!) { pwpEpaymentList(id: $id) }';
const RECEIPTS = `query PwpPaymentReceipts($id: UUID!, $paa: Int, $ids: [UUID], $first: Int, $offset: Int) {
  pwpPaymentReceipts(batchId: $id, paaId: $paa, ids: $ids, first: $first, offset: $offset) }`;
const EXECUTE = 'mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }';

const STAGES = [
  ['PAA_REVIEW', 'PAA review of the payroll'],
  ['EPAYMENT', 'Electronic payment lists'],
  ['EPAYMENT_REVIEW', 'PAA review and approval of the lists'],
  ['ACCEPTANCE', 'Acceptance'],
  ['PAYMENT', 'Payment'],
  ['PAID', 'Paid'],
];
const STAGE_LABEL = {
  PAA_REVIEW: 'Awaiting PAA review', RETURNED: 'Returned by a PAA', EPAYMENT: 'Electronic lists to prepare',
  EPAYMENT_REVIEW: 'Electronic lists under PAA review', ACCEPTANCE: 'Awaiting acceptance', PAYMENT: 'Being paid',
  PAID: 'Paid', REJECTED: 'Rejected at acceptance',
};
const STAGE_CHIP = {
  PAA_REVIEW: 'PAA_REVIEW', RETURNED: 'RETURNED', EPAYMENT: 'IN_REVIEW', EPAYMENT_REVIEW: 'IN_REVIEW',
  ACCEPTANCE: 'IN_REVIEW', PAYMENT: 'IN_REVIEW', PAID: 'APPROVED', REJECTED: 'RETURNED',
};
export const stageChip = (stage, t) => <StatusChip status={STAGE_CHIP[stage]} label={t(STAGE_LABEL[stage] || stage)} />;
const PAYEE = { BENEFICIARY: 'Beneficiary household', CMC: 'Committee member (CMC)', LSP: 'Local service provider' };
const PAGE = 25;

async function allPages(request, query, variables, key, rows) {
  const out = [];
  for (let offset = 0; ; offset += 100) {
    // eslint-disable-next-line no-await-in-loop
    const data = (await request(query, { ...variables, first: 100, offset }))?.[key];
    out.push(...(data?.[rows] || []));
    if (out.length >= (data?.total_count || 0) || !data?.[rows]?.length) return out;
  }
}

function useExecute(request, onDone) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // `message` is null for an action after which the page is left (a withdrawn payroll no longer exists)
  const run = async (action, data, message) => {
    setBusy(true); setError('');
    try {
      const result = (await request(EXECUTE, { action, data }))?.executePwp?.result;
      if (message !== null) onDone(typeof message === 'function' ? message(result) : t(message));
      return true;
    } catch (failure) {
      setError(pwpMessage(failure.message));
      return false;
    } finally { setBusy(false); }
  };
  return { busy, error, run };
}

function Shares({ payroll, request, act }) {
  const t = useT();
  const [resend, setResend] = useState(null);
  const [comment, setComment] = useState('');
  const print = async (review) => {
    const lines = await allPages(request, LINES, { id: payroll.id, paa: review.paa.id }, 'pwpPayrollLines', 'lines');
    printPayrollShare(payroll, review.paa, lines, t);
  };
  if (!payroll.reviews.length) return <EmptyState title={t('No PAA share of this payroll lies in your area')} />;
  return <>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      {t('Each PAA reviews the lines of its own subprojects. A PAA that finds a mistake returns its share; TMU then sends it again with what was done, or withdraws the payroll to correct the muster rolls.')}
    </Typography>
    <Table size="small">
      <TableHead><TableRow>
        <TableCell>{t('PAA')}</TableCell><TableCell align="right">{t('Payees')}</TableCell>
        <TableCell align="right">{t('Amount (TZS)')}</TableCell><TableCell>{t('Status')}</TableCell>
        <TableCell>{t('Review')}</TableCell><TableCell />
      </TableRow></TableHead>
      <TableBody>
        {payroll.reviews.map((review) => <TableRow key={review.id} style={{ verticalAlign: 'top' }}>
          <TableCell><Typography variant="body2" style={{ fontWeight: 600 }}>{review.paa.name}</Typography>
            <Typography variant="caption" color="textSecondary">{review.paa.region}</Typography></TableCell>
          <TableCell align="right">{review.payees.toLocaleString()}</TableCell>
          <TableCell align="right">{formatMoney(review.amount)}</TableCell>
          <TableCell><StatusChip status={review.status} /></TableCell>
          <TableCell style={{ minWidth: 280 }}>
            <ReviewActions review={review.review} busy={act.busy}
              what={`${t('Payroll')} · ${review.paa.name}`}
              onDecide={(decision, text) => act.run('review_payroll_share', { id: review.id, decision, comment: text },
                decision === 'APPROVED' ? 'The PAA review was recorded.' : 'The share was returned to TMU.')} />
            {review.status === 'RETURNED' && payroll.permissions.resend && <Button size="small" variant="outlined"
              style={{ marginTop: 8 }} onClick={() => { setResend(review); setComment(''); }}>{t('Send to the PAA again')}</Button>}
          </TableCell>
          <TableCell align="right">
            <Button size="small" startIcon={<Print />} onClick={() => print(review)}>{t('Print')}</Button>
          </TableCell>
        </TableRow>)}
      </TableBody>
    </Table>
    <Dialog open={!!resend} onClose={() => setResend(null)} fullWidth maxWidth="sm">
      <DialogTitle>{t('Send to the PAA again')}{resend ? `: ${resend.paa.name}` : ''}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t('Say what was checked or corrected. The PAA reviews its share again.')}</DialogContentText>
        <TextField autoFocus fullWidth multiline rows={3} label={t('Comments')} value={comment}
          onChange={(event) => setComment(event.target.value)} />
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setResend(null)}>{t('Cancel')}</Button>
        <Button color="primary" variant="contained" disabled={act.busy || !comment.trim()} onClick={async () => {
          if (await act.run('resend_payroll_share', { id: resend.id, comment }, 'The share was sent to the PAA again.')) setResend(null);
        }}>{t('Send')}</Button>
      </DialogActions>
    </Dialog>
  </>;
}

function EpaymentLists({ payroll, request, act }) {
  const t = useT();
  const [confirm, setConfirm] = useState(false);
  const print = async (list) => {
    const data = (await request(LIST, { id: list.id }))?.pwpEpaymentList;
    if (data) printEpaymentList(data, t);
  };
  return <>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      {t("Once every PAA has approved its share, TMU prepares one electronic payment list per PAA: each line with the verified, pre-audited account the payment module pays it to. Each PAA reviews its list and a second PAA officer approves it; the payroll then goes to acceptance. Lines without an eligible account are paid outside the electronic lists and recorded on the Payment tab.")}
    </Typography>
    {payroll.permissions.prepare && <Button variant="contained" color="primary" style={{ margin: '8px 0 16px' }}
      onClick={() => setConfirm(true)}>
      {payroll.epayment_lists.some((list) => list.status === 'RETURNED') ? t('Prepare the returned lists again') : t('Prepare the electronic payment lists')}
    </Button>}
    {!payroll.epayment_lists.length && <EmptyState title={t('No electronic payment lists yet')}>
      {t('They are prepared once every PAA has approved its share of the payroll.')}
    </EmptyState>}
    {!!payroll.epayment_lists.length && <Table size="small">
      <TableHead><TableRow>
        <TableCell>{t('PAA')}</TableCell><TableCell align="right">{t('With an account')}</TableCell>
        <TableCell align="right">{t('Without an account')}</TableCell><TableCell>{t('Status')}</TableCell>
        <TableCell>{t('Review and approval')}</TableCell><TableCell />
      </TableRow></TableHead>
      <TableBody>
        {payroll.epayment_lists.map((list) => <TableRow key={list.id} style={{ verticalAlign: 'top' }}>
          <TableCell><Typography variant="body2" style={{ fontWeight: 600 }}>{list.paa.name}</Typography>
            <Typography variant="caption" color="textSecondary">{list.paa.region}</Typography></TableCell>
          <TableCell align="right">{list.with_account.toLocaleString()}<br />
            <Typography variant="caption" color="textSecondary">TZS {formatMoney(list.with_account_amount)}</Typography></TableCell>
          <TableCell align="right">{list.without_account.toLocaleString()}<br />
            <Typography variant="caption" color="textSecondary">TZS {formatMoney(list.without_account_amount)}</Typography></TableCell>
          <TableCell><StatusChip status={list.status} /></TableCell>
          <TableCell style={{ minWidth: 280 }}>
            <ReviewActions review={list.review} busy={act.busy} what={`${t('Electronic payment list')} · ${list.paa.name}`}
              onDecide={(decision, text) => act.run('review_epayment_list', { id: list.id, decision, comment: text },
                decision === 'APPROVED' ? 'The decision on the electronic payment list was recorded.' : 'The list was returned to TMU.')} />
          </TableCell>
          <TableCell align="right">
            <Button size="small" startIcon={<Print />} onClick={() => print(list)}>{t('Print')}</Button>
          </TableCell>
        </TableRow>)}
      </TableBody>
    </Table>}
    <Confirm open={confirm} busy={act.busy} title={t('Prepare the electronic payment lists')}
      confirm={t('Prepare')} onCancel={() => setConfirm(false)} onConfirm={async () => {
        if (await act.run('prepare_epayment_lists', { id: payroll.id }, 'The electronic payment lists were prepared and sent to the PAAs.')) setConfirm(false);
      }}>
      {t('Each line is paired with the account the payment module would pay it to today. Each PAA then reviews and approves its list.')}
    </Confirm>
  </>;
}

function RecordDialog({
  open, count, amount, channels, act, onClose, onRecord,
}) {
  const t = useT();
  const [values, setValues] = useState({ channel: '', reference: '', paid_on: '' });
  useEffect(() => { if (open) setValues({ channel: '', reference: '', paid_on: new Date().toISOString().slice(0, 10) }); }, [open]);
  return <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>{t('Record payments made outside the electronic lists')}</DialogTitle>
    <DialogContent>
      <DialogContentText>
        {t('{count, plural, one {# line} other {# lines}}, TZS {amount}. Each gets a numbered payment receipt note.', { count, amount: formatMoney(amount) })}
      </DialogContentText>
      <TextField select fullWidth margin="dense" label={t('Paid by')} value={values.channel}
        onChange={(event) => setValues({ ...values, channel: event.target.value })}>
        {channels.map((channel) => <MenuItem key={channel} value={channel}>{t(channel)}</MenuItem>)}
      </TextField>
      <TextField fullWidth margin="dense" label={t('Reference (voucher, cheque or transaction number)')} value={values.reference}
        onChange={(event) => setValues({ ...values, reference: event.target.value })} />
      <TextField fullWidth margin="dense" type="date" label={t('Paid on')} value={values.paid_on} InputLabelProps={{ shrink: true }}
        inputProps={{ max: new Date().toISOString().slice(0, 10) }}
        onChange={(event) => setValues({ ...values, paid_on: event.target.value })} />
      {act.error && <Typography role="alert" color="error">{act.error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button color="primary" variant="contained" onClick={() => onRecord(values)}
        disabled={act.busy || !values.channel || !values.reference.trim() || !values.paid_on}>{t('Record payment')}</Button>
    </DialogActions>
  </Dialog>;
}

/* A payroll line's payment, as reconciled (FR 3.1.20): see the backend's reconciliation.py. */
const LINE_STATE = {
  PAID: ['APPROVED', 'Paid'],
  UNDERPAID: ['RETURNED', 'Underpaid'],
  UNPAID: ['RETURNED', 'Unpaid'],
  UNDER_REVIEW: ['PAA_REVIEW', 'Case under review'],
  ELECTRONIC: ['IN_REVIEW', 'On electronic lists, not yet paid'],
  RETURNED: ['RETURNED', 'Returned unapplied'],
  OUTSTANDING: ['DRAFT', 'To pay'],
  NOT_ACCEPTED: ['NONE', 'Not yet accepted for payment'],
};
const lineState = (state, t) => <StatusChip status={LINE_STATE[state]?.[0] || 'NONE'} label={t(LINE_STATE[state]?.[1] || state)} />;
const CASE_STATUS = {
  IN_REVIEW: ['IN_REVIEW', 'Under review'],
  RETURNED: ['RETURNED', 'Returned for correction'],
  APPROVED: ['APPROVED', 'Approved'],
  RESOLVED: ['APPROVED', 'Balance paid'],
  CANCELLED: ['DRAFT', 'Cancelled'],
};
const caseStatus = (status, t) => <StatusChip status={CASE_STATUS[status]?.[0]} label={t(CASE_STATUS[status]?.[1] || status)} />;
const CASE_KIND = { UNPAID: 'Unpaid', UNDERPAID: 'Underpaid' };

/** Record a line as unpaid or underpaid (FR 3.1.20), or correct a returned case: why, and what was received. */
function CaseDialog({
  line, existing, payroll, act, onClose, onDone,
}) {
  const t = useT();
  const today = new Date().toISOString().slice(0, 10);
  const blank = {
    kind: '', reason: '', note: '', amount_paid: '', channel: '', reference: '', paid_on: today,
  };
  const [values, setValues] = useState(blank);
  useEffect(() => {
    if (existing) {
      setValues({
        kind: existing.kind, reason: existing.reason, note: existing.note || '', amount_paid: existing.amount_paid || '',
        channel: existing.channel || '', reference: existing.reference || '', paid_on: existing.paid_on || today,
      });
    } else if (line) setValues({ ...blank, kind: Number(line.paid) > 0 ? 'UNDERPAID' : '' });
  }, [line, existing]);
  if (!line && !existing) return null;
  const paid = existing ? (existing.paid_before ? Number(existing.amount_due) : 0) : Number(line.paid);
  const due = Number(existing ? existing.amount_due : line.amount);
  const byHand = values.kind === 'UNDERPAID' && !(existing ? existing.paid_before : paid > 0);
  const set = (key) => (event) => setValues({ ...values, [key]: event.target.value });
  const ready = values.kind && values.reason && (values.reason !== 'OTHER' || values.note.trim())
    && (values.kind === 'UNPAID' || (values.amount_paid !== '' && (!byHand || (values.channel && values.reference.trim() && values.paid_on))));
  const submit = async () => {
    const data = { ...values };
    if (values.kind === 'UNPAID') ['amount_paid', 'channel', 'reference', 'paid_on'].forEach((key) => delete data[key]);
    const ok = existing
      ? await act.run('resubmit_payment_case', { case_id: existing.id, ...data }, 'The case was corrected and sent for review again.')
      : await act.run('record_payment_case', { id: payroll.id, benefit_id: line.id, ...data },
        'The case was recorded and sent for review.');
    if (ok) onDone();
  };
  const payee = existing ? existing.payee : line.payee;
  return <Dialog open onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>{existing ? t('Correct the case') : t('Record unpaid or underpaid')}: {payee}</DialogTitle>
    <DialogContent>
      <DialogContentText>
        {t('Due TZS {due}; recorded paid TZS {paid}. The case is reviewed by the PAA, then TMU, before it counts in the reconciliation.', {
          due: formatMoney(due), paid: formatMoney(paid),
        })}
      </DialogContentText>
      {!existing && <TextField select fullWidth margin="dense" label={t('Case')} value={values.kind} onChange={set('kind')}>
        <MenuItem value="UNPAID" disabled={paid > 0}>{t('Unpaid: the payee received nothing')}</MenuItem>
        <MenuItem value="UNDERPAID">{t('Underpaid: the payee received less than due')}</MenuItem>
      </TextField>}
      <TextField select fullWidth margin="dense" label={t('Reason')} value={values.reason} onChange={set('reason')}>
        {(payroll.reasons || []).map(([code, label]) => <MenuItem key={code} value={code}>{t(label)}</MenuItem>)}
      </TextField>
      <TextField fullWidth multiline rows={2} margin="dense" label={values.reason === 'OTHER' ? t('Explain the reason') : t('Note (optional)')}
        value={values.note} onChange={set('note')} />
      {values.kind === 'UNDERPAID' && <TextField fullWidth margin="dense" type="number" label={t('Amount the payee received (TZS)')}
        value={values.amount_paid} onChange={set('amount_paid')} inputProps={{ min: 0, step: '0.01' }}
        helperText={byHand ? t('Paid now by hand: it gets its receipt once the case is approved.') : t('Less than what was recorded paid.')} />}
      {byHand && <>
        <TextField select fullWidth margin="dense" label={t('Paid by')} value={values.channel} onChange={set('channel')}>
          {payroll.channels.map((channel) => <MenuItem key={channel} value={channel}>{t(channel)}</MenuItem>)}
        </TextField>
        <TextField fullWidth margin="dense" label={t('Reference (voucher, cheque or transaction number)')} value={values.reference}
          onChange={set('reference')} />
        <TextField fullWidth margin="dense" type="date" label={t('Paid on')} value={values.paid_on} InputLabelProps={{ shrink: true }}
          inputProps={{ max: today }} onChange={set('paid_on')} />
      </>}
      {act.error && <Typography role="alert" color="error">{act.error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button color="primary" variant="contained" disabled={act.busy || !ready} onClick={submit}>
        {existing ? t('Send again') : t('Record and send for review')}
      </Button>
    </DialogActions>
  </Dialog>;
}

function ReconciliationFacts({ progress }) {
  const t = useT();
  const states = progress.states;
  return <Grid container spacing={2} style={{ marginBottom: 8 }}>
    <Fact label={t('Due')} md={2}>TZS {formatMoney(progress.due)}</Fact>
    <Fact label={t('Paid electronically')} md={2}>TZS {formatMoney(progress.paid_electronic)}</Fact>
    <Fact label={t('Paid by hand')} md={2}>TZS {formatMoney(progress.paid_manual)}</Fact>
    <Fact label={t('Outstanding')} md={2}>TZS {formatMoney(progress.outstanding)}</Fact>
    <Fact label={t('Underpaid · unpaid')} md={2}>
      {states.UNDERPAID.lines} · TZS {formatMoney(states.UNDERPAID.amount)}<br />
      {states.UNPAID.lines} · TZS {formatMoney(states.UNPAID.amount)}
    </Fact>
    <Fact label={t('Cases under review')} md={2}>{states.UNDER_REVIEW.lines} · TZS {formatMoney(states.UNDER_REVIEW.amount)}</Fact>
  </Grid>;
}

function Payment({
  payroll, request, act, reload,
}) {
  const t = useT();
  const [filters, setFilters] = useState({ paa: '', type: '', state: '', search: '' });
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [recording, setRecording] = useState(false);
  const [casing, setCasing] = useState(null);
  const selection = useSelection();
  const [amounts, setAmounts] = useState({});
  const load = useCallback(() => request(LINES, {
    id: payroll.id, paa: filters.paa || null, type: filters.type || null, state: filters.state || null,
    search: filters.search || null, first: PAGE, offset: page * PAGE,
  }).then((result) => { setData(result?.pwpPayrollLines); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request, payroll.id, filters, page]);
  useEffect(() => { load(); }, [load]);
  const progress = payroll.progress;
  const recordable = (data?.lines || []).filter((line) => line.recordable);
  const selectedAmount = Array.from(selection.selected).reduce((sum, id) => sum + Number(amounts[id] || 0), 0);
  const tick = (lines, checked) => {
    setAmounts((old) => ({ ...old, ...Object.fromEntries(lines.map((line) => [line.id, line.outstanding])) }));
    selection.toggle(lines.map((line) => line.id), checked);
  };
  const set = (key) => (event) => { setFilters({ ...filters, [key]: event.target.value }); setPage(0); };
  return <>
    {!progress && <Typography variant="body2" color="textSecondary" gutterBottom>
      {t('Payment starts once the electronic payment lists are approved and the payroll is accepted.')}
    </Typography>}
    {progress && <ReconciliationFacts progress={progress} />}
    {payroll.stage === 'PAYMENT' && <Typography variant="body2" color="textSecondary" gutterBottom>
      {t('The payment module sends the lines with an account to MUSE in the payment window and records what MUSE reports paid; receipts follow automatically. Lines without an account, committee members and service providers are paid by other means and recorded here. A payee not paid, or paid less than due, is recorded as unpaid or underpaid.')}
    </Typography>}
    <SearchCriteria onSearch={load}
      onReset={() => { setFilters({ paa: '', type: '', state: '', search: '' }); setPage(0); }}>
      <Grid item xs={12} md={3}>
        <TextField select fullWidth margin="dense" label={t('PAA')} value={filters.paa} onChange={set('paa')}
          SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
          <MenuItem value="">{t('All')}</MenuItem>
          {payroll.reviews.map((review) => <MenuItem key={review.paa.id} value={review.paa.id}>{review.paa.name}</MenuItem>)}
        </TextField>
      </Grid>
      <Grid item xs={12} md={3}>
        <TextField select fullWidth margin="dense" label={t('Payee type')} value={filters.type} onChange={set('type')}
          SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
          <MenuItem value="">{t('All')}</MenuItem>
          {Object.entries(PAYEE).map(([key, text]) => <MenuItem key={key} value={key}>{t(text)}</MenuItem>)}
        </TextField>
      </Grid>
      <Grid item xs={12} md={3}>
        <TextField select fullWidth margin="dense" label={t('Payment')} value={filters.state} onChange={set('state')}
          SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
          <MenuItem value="">{t('All')}</MenuItem>
          <MenuItem value="TO_RECORD">{t('To pay by hand')}</MenuItem>
          {['OUTSTANDING', 'ELECTRONIC', 'RETURNED', 'UNDER_REVIEW', 'UNDERPAID', 'UNPAID', 'PAID'].map((key) => <MenuItem
            key={key} value={key}>{t(LINE_STATE[key][1])}</MenuItem>)}
        </TextField>
      </Grid>
      <Grid item xs={12} md={3}>
        <TextField fullWidth margin="dense" label={t('Search by name or line')} value={filters.search} onChange={set('search')} />
      </Grid>
    </SearchCriteria>
    <Notice error={error} />
    <SelectionBar count={selection.selected.size} onClear={selection.clear}
      label={t('{count, plural, one {# line} other {# lines}} selected · TZS {amount}', { count: selection.selected.size, amount: formatMoney(selectedAmount) })}>
      {payroll.permissions.record && <Button size="small" variant="contained" color="primary"
        onClick={() => setRecording(true)}>{t('Record payment')}</Button>}
    </SelectionBar>
    {!data && !error && <CircularProgress size={24} />}
    {data && <>
      <Typography variant="caption" color="textSecondary">
        {t('{count, plural, one {# line} other {# lines}} · TZS {amount} due · TZS {outstanding} outstanding', {
          count: data.total_count, amount: formatMoney(data.amount), outstanding: formatMoney(data.outstanding),
        })}
      </Typography>
      <div style={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox">
                {payroll.permissions.record && <Checkbox size="small" disabled={!recordable.length}
                  checked={!!recordable.length && recordable.every((line) => selection.has(line.id))}
                  onChange={(event) => tick(recordable, event.target.checked)} inputProps={{ 'aria-label': t('Select all on this page') }} />}
              </TableCell>
              <TableCell>{t('Payee')}</TableCell>
              <TableCell>{t('Household')}</TableCell>
              <TableCell>{t('PAA')}</TableCell>
              <TableCell align="right">{t('Days')}</TableCell>
              <TableCell align="right">{t('Due (TZS)')}</TableCell>
              <TableCell align="right">{t('Paid (TZS)')}</TableCell>
              <TableCell align="right">{t('Outstanding (TZS)')}</TableCell>
              <TableCell>{t('Payment')}</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {data.lines.map((line) => <TableRow key={line.id} hover style={{ verticalAlign: 'top' }}>
              <TableCell padding="checkbox">
                {payroll.permissions.record && line.recordable && <Checkbox size="small" checked={selection.has(line.id)}
                  onChange={(event) => tick([line], event.target.checked)} inputProps={{ 'aria-label': line.payee }} />}
              </TableCell>
              <TableCell>
                {line.payee}
                <Typography variant="caption" color="textSecondary" display="block">
                  {t(PAYEE[line.payee_type] || line.payee_type)} · {line.code}
                </Typography>
              </TableCell>
              <TableCell>{line.household || '—'}</TableCell>
              <TableCell>{line.paa}</TableCell>
              <TableCell align="right">{line.days ?? '—'}</TableCell>
              <TableCell align="right">{formatMoney(line.amount)}</TableCell>
              <TableCell align="right">{formatMoney(line.paid)}</TableCell>
              <TableCell align="right">{formatMoney(line.outstanding)}</TableCell>
              <TableCell>
                {lineState(line.state, t)}
                {line.state === 'ELECTRONIC' && line.electronic && <Typography variant="caption" color="textSecondary" display="block">
                  {line.electronic.paylist}
                </Typography>}
                {!!line.receipts.length && <Typography variant="caption" color="textSecondary" display="block">
                  {line.receipts.map((receipt) => receipt.number).join(', ')}
                </Typography>}
              </TableCell>
              <TableCell align="right">
                {line.case_allowed && <Button size="small" onClick={() => setCasing(line)}>{t('Unpaid or underpaid')}</Button>}
              </TableCell>
            </TableRow>)}
          </TableBody>
        </Table>
      </div>
      <TablePagination component="div" count={data.total_count} page={page} rowsPerPage={PAGE} rowsPerPageOptions={[PAGE]}
        onPageChange={(_, next) => setPage(next)} onChangePage={(_, next) => setPage(next)} />
    </>}
    <RecordDialog open={recording} count={selection.selected.size} amount={selectedAmount} channels={payroll.channels}
      act={act} onClose={() => setRecording(false)} onRecord={async (values) => {
        const ok = await act.run('record_manual_payments', { id: payroll.id, benefit_ids: Array.from(selection.selected), ...values },
          (result) => t('{count, plural, one {# payment was} other {# payments were}} recorded; receipts {first} to {last}.', {
            count: result.receipts.length, first: result.receipts[0], last: result.receipts[result.receipts.length - 1],
          }));
        if (ok) { setRecording(false); selection.clear(); load(); reload(); }
      }} />
    {casing && <CaseDialog line={casing} payroll={payroll} act={act} onClose={() => setCasing(null)}
      onDone={() => { setCasing(null); load(); reload(); }} />}
  </>;
}

/** FR 3.1.20: the payroll's unpaid and underpaid cases, their review, correction and cancellation. */
function Reconciliation({ payroll, act }) {
  const t = useT();
  const [correcting, setCorrecting] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const [reason, setReason] = useState('');
  const cases = payroll.cases || [];
  return <>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      {t('Payees not paid, or paid less than due. Each case is recorded from the Payment tab with its reason, reviewed by the PAA and then TMU, and stays until the balance is paid by hand. The subproject payment reconciliation report is under Reports.')}
    </Typography>
    {payroll.progress && <ReconciliationFacts progress={payroll.progress} />}
    {!cases.length && <EmptyState title={t('No unpaid or underpaid cases')} />}
    {!!cases.length && <div style={{ overflowX: 'auto' }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>{t('Payee')}</TableCell>
            <TableCell>{t('Case')}</TableCell>
            <TableCell>{t('Reason')}</TableCell>
            <TableCell align="right">{t('Due (TZS)')}</TableCell>
            <TableCell align="right">{t('Received (TZS)')}</TableCell>
            <TableCell align="right">{t('Short (TZS)')}</TableCell>
            <TableCell>{t('Status')}</TableCell>
            <TableCell>{t('Review')}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {cases.map((row) => <TableRow key={row.id} style={{ verticalAlign: 'top' }}>
            <TableCell>
              {row.payee}
              <Typography variant="caption" color="textSecondary" display="block">{row.paa} · {row.line}</Typography>
            </TableCell>
            <TableCell>{t(CASE_KIND[row.kind])}</TableCell>
            <TableCell>
              {t(row.reason_label)}
              {row.note && <Typography variant="caption" color="textSecondary" display="block">{row.note}</Typography>}
              {row.reference && <Typography variant="caption" color="textSecondary" display="block">
                {t(row.channel)} · {row.reference} · {formatDate(row.paid_on)}
              </Typography>}
            </TableCell>
            <TableCell align="right">{formatMoney(row.amount_due)}</TableCell>
            <TableCell align="right">{formatMoney(row.amount_paid)}</TableCell>
            <TableCell align="right">{formatMoney(row.shortfall)}</TableCell>
            <TableCell>
              {caseStatus(row.status, t)}
              <Typography variant="caption" color="textSecondary" display="block">
                {t('by {by}, {when}', { by: row.recorded_by, when: formatDateTime(row.recorded_at) })}
              </Typography>
              {row.receipt && <Typography variant="caption" color="textSecondary" display="block">{row.receipt}</Typography>}
            </TableCell>
            <TableCell style={{ minWidth: 260 }}>
              <ReviewActions review={row.review} busy={act.busy} what={`${t(CASE_KIND[row.kind])} · ${row.payee}`}
                onDecide={(decision, comment) => act.run('review_payment_case', { case_id: row.id, decision, comment },
                  decision === 'APPROVED' ? 'The decision on the case was recorded.' : 'The case was returned for correction.')} />
              {row.mine && ['IN_REVIEW', 'RETURNED'].includes(row.status) && <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                {row.status === 'RETURNED' && <Button size="small" variant="outlined" onClick={() => setCorrecting(row)}>{t('Correct')}</Button>}
                <Button size="small" onClick={() => { setCancelling(row); setReason(''); }}>{t('Cancel case')}</Button>
              </div>}
            </TableCell>
          </TableRow>)}
        </TableBody>
      </Table>
    </div>}
    {correcting && <CaseDialog existing={correcting} payroll={payroll} act={act} onClose={() => setCorrecting(null)}
      onDone={() => setCorrecting(null)} />}
    <Dialog open={!!cancelling} onClose={() => setCancelling(null)} fullWidth maxWidth="sm">
      <DialogTitle>{t('Cancel case')}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t('The line goes back to what was recorded before the case. Say why.')}</DialogContentText>
        <TextField autoFocus fullWidth multiline rows={2} label={t('Reason')} value={reason} onChange={(event) => setReason(event.target.value)} />
        {act.error && <Typography role="alert" color="error">{act.error}</Typography>}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setCancelling(null)}>{t('Back')}</Button>
        <Button color="primary" variant="contained" disabled={act.busy || !reason.trim()} onClick={async () => {
          if (await act.run('cancel_payment_case', { case_id: cancelling.id, reason }, 'The case was cancelled.')) setCancelling(null);
        }}>{t('Cancel case')}</Button>
      </DialogActions>
    </Dialog>
  </>;
}

function Receipts({ payroll, request }) {
  const t = useT();
  const [page, setPage] = useState(0);
  const [paa, setPaa] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const selection = useSelection();
  const load = useCallback(() => request(RECEIPTS, { id: payroll.id, paa: paa || null, first: PAGE, offset: page * PAGE })
    .then((result) => { setData(result?.pwpPaymentReceipts); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request, payroll.id, paa, page]);
  useEffect(() => { load(); }, [load]);
  const printSelected = async () => {
    const ids = Array.from(selection.selected);
    const rows = await allPages(request, RECEIPTS, { id: payroll.id, ids }, 'pwpPaymentReceipts', 'receipts');
    printReceipts(rows, t);
  };
  const printAll = async () => {
    const rows = await allPages(request, RECEIPTS, { id: payroll.id, paa: paa || null }, 'pwpPaymentReceipts', 'receipts');
    printReceipts(rows, t);
  };
  const rows = data?.receipts || [];
  return <>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      {t('A payment receipt note for each line paid: electronic transfers as the payment module records them paid, and payments recorded here.')}
    </Typography>
    <SearchCriteria onSearch={load} onReset={() => { setPaa(''); setPage(0); }}>
      <Grid item xs={12} md={4}><TextField select fullWidth margin="dense" label={t('PAA')} value={paa}
        onChange={(event) => { setPaa(event.target.value); setPage(0); }} SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
        <MenuItem value="">{t('All')}</MenuItem>
        {payroll.reviews.map((review) => <MenuItem key={review.paa.id} value={review.paa.id}>{review.paa.name}</MenuItem>)}
      </TextField></Grid>
    </SearchCriteria>
    <Grid container justify="flex-end">
      <Grid item><Button variant="outlined" startIcon={<Print />} disabled={!data?.total_count} onClick={printAll}>
        {t('Print all ({count})', { count: data?.total_count || 0 })}</Button></Grid>
    </Grid>
    <Notice error={error} />
    <SelectionBar count={selection.selected.size} onClear={selection.clear}
      label={t('{count, plural, one {# receipt} other {# receipts}} selected', { count: selection.selected.size })}>
      <Button size="small" variant="contained" color="primary" startIcon={<Print />} onClick={printSelected}>{t('Print')}</Button>
    </SelectionBar>
    {!data && !error && <CircularProgress size={24} />}
    {data && !rows.length && <EmptyState title={t('No receipts yet')}>{t('Receipts appear as lines are paid.')}</EmptyState>}
    {!!rows.length && <>
      <Table size="small">
        <TableHead><TableRow>
          <TableCell padding="checkbox"><Checkbox size="small" checked={rows.every((row) => selection.has(row.id))}
            onChange={(event) => selection.toggle(rows.map((row) => row.id), event.target.checked)}
            inputProps={{ 'aria-label': t('Select all on this page') }} /></TableCell>
          <TableCell>{t('Receipt')}</TableCell><TableCell>{t('Paid to')}</TableCell><TableCell>{t('PAA')}</TableCell>
          <TableCell align="right">{t('Amount (TZS)')}</TableCell><TableCell>{t('Paid on')}</TableCell>
          <TableCell>{t('Paid by')}</TableCell><TableCell>{t('Reference')}</TableCell>
        </TableRow></TableHead>
        <TableBody>
          {rows.map((row) => <TableRow key={row.id} hover>
            <TableCell padding="checkbox"><Checkbox size="small" checked={selection.has(row.id)}
              onChange={(event) => selection.toggle([row.id], event.target.checked)} inputProps={{ 'aria-label': row.number }} /></TableCell>
            <TableCell style={{ whiteSpace: 'nowrap' }}>{row.number}</TableCell>
            <TableCell>{row.payee}<Typography variant="caption" color="textSecondary" display="block">{t(PAYEE[row.payee_type] || row.payee_type)}</Typography></TableCell>
            <TableCell>{row.paa}</TableCell>
            <TableCell align="right">{formatMoney(row.amount)}</TableCell>
            <TableCell>{formatDate(row.paid_at)}</TableCell>
            <TableCell>{row.method === 'ELECTRONIC' ? `${t('Electronic transfer')} · ${row.channel}` : t(row.channel)}
              {row.account && <Typography variant="caption" color="textSecondary" display="block">{row.account}</Typography>}</TableCell>
            <TableCell>{row.reference || '—'}</TableCell>
          </TableRow>)}
        </TableBody>
      </Table>
      <TablePagination component="div" count={data.total_count} page={page} rowsPerPage={PAGE} rowsPerPageOptions={[PAGE]}
        onPageChange={(_, next) => setPage(next)} onChangePage={(_, next) => setPage(next)} />
    </>}
  </>;
}

export default function PayrollPage({ match }) {
  const classes = useStyles();
  const t = useT();
  const history = useHistory();
  const request = usePwpRequest('PWP_PAYROLL');
  const batchId = match?.params?.batch_uuid;
  const [payroll, setPayroll] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [reason, setReason] = useState('');
  const load = useCallback(() => request(PAYROLL, { id: batchId })
    .then((data) => { setPayroll(data?.pwpPayroll || null); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request, batchId]);
  useEffect(() => { load(); }, [load]);
  const act = useExecute(request, (message) => { setNotice(message); load(); });
  const back = () => history.push(`/${ROUTE_PAYROLLS}`);
  const stage = payroll?.stage;
  const current = tab || (!payroll ? 'shares'
    : ['PAA_REVIEW', 'RETURNED'].includes(payroll.status) && !payroll.epayment_lists.length ? 'shares'
      : ['EPAYMENT', 'EPAYMENT_REVIEW', 'RETURNED'].includes(payroll.status) ? 'lists' : 'payment');
  const active = STAGES.findIndex(([key]) => key === (stage === 'RETURNED'
    ? (payroll.epayment_lists.length ? 'EPAYMENT_REVIEW' : 'PAA_REVIEW') : stage === 'REJECTED' ? 'ACCEPTANCE' : stage));
  const title = payroll ? `${t('Payroll')} · ${formatMonth(payroll.year, payroll.month)}` : t('Payroll');

  return <div className={classes.page}>
    <Helmet title={title} />
    {error && <Section title={t('Payroll')} back={back}><Typography role="alert" color="error">{error}</Typography></Section>}
    {!error && !payroll && <CircularProgress size={24} style={{ margin: 24 }} />}
    {payroll && <>
      <Section title={title} subtitle={`${payroll.programme.code} · ${payroll.programme.name} · ${payroll.payroll.name}`} back={back}
        actions={payroll.permissions.withdraw && <Grid item><Button variant="outlined" onClick={() => { setWithdrawing(true); setReason(''); }}>
          {t('Withdraw payroll')}</Button></Grid>}>
        <Notice error={act.error} notice={notice} />
        <Grid container spacing={2}>
          <Fact label={t('Status')} md={3}>{stageChip(stage, t)}</Fact>
          <Fact label={t('Households · present days')} md={3}>{payroll.households.toLocaleString()} · {payroll.present_days.toLocaleString()}</Fact>
          <Fact label={t('Amount (TZS)')} md={3}>{formatMoney(payroll.amount)}
            {['CMC', 'LSP'].filter((kind) => payroll.breakdown?.[kind]?.payees).map((kind) => <Typography key={kind}
              variant="caption" color="textSecondary" display="block">
              {kind} · {payroll.breakdown[kind].payees} · TZS {formatMoney(payroll.breakdown[kind].amount)}</Typography>)}
          </Fact>
          <Fact label={t('Generated')} md={3}>{t('by {by}, {when}', { by: payroll.generated_by, when: formatDateTime(payroll.generated_at) })}
            {payroll.payroll.payment_cycle && <Typography variant="caption" color="textSecondary" display="block">
              {t('Payment cycle')} {payroll.payroll.payment_cycle}</Typography>}
          </Fact>
        </Grid>
        <Stepper activeStep={active} alternativeLabel style={{ padding: '16px 0 0' }}>
          {STAGES.map(([key, text], index) => <Step key={key} completed={index < active || stage === 'PAID'}>
            <StepLabel error={index === active && ['RETURNED', 'REJECTED'].includes(stage)}>{t(text)}</StepLabel>
          </Step>)}
        </Stepper>
        {!payroll.payment_module && <Typography variant="body2" color="textSecondary">
          {t('The payment module is not installed here: every line is paid outside the electronic lists.')}</Typography>}
      </Section>
      <Paper className={classes.paper}>
        <Tabs value={current} onChange={(_, next) => setTab(next)} indicatorColor="primary" textColor="primary"
          variant="scrollable" style={{ borderBottom: '1px solid rgba(0,0,0,0.12)' }}>
          <Tab value="shares" label={t('PAA review')} />
          <Tab value="lists" label={t('Electronic payment lists')} />
          <Tab value="payment" label={t('Payment')} />
          {payroll.permissions.reconciliation && <Tab value="reconciliation"
            label={`${t('Reconciliation')}${payroll.cases?.length ? ` (${payroll.cases.length})` : ''}`} />}
          <Tab value="receipts" label={`${t('Receipts')}${payroll.receipts ? ` (${payroll.receipts})` : ''}`} />
          <Tab value="history" label={t('History')} />
        </Tabs>
        <div className={classes.body}>
          {current === 'shares' && <Shares payroll={payroll} request={request} act={act} />}
          {current === 'lists' && <EpaymentLists payroll={payroll} request={request} act={act} />}
          {current === 'payment' && <Payment payroll={payroll} request={request} act={act} reload={load} />}
          {current === 'reconciliation' && <Reconciliation payroll={payroll} act={act} />}
          {current === 'receipts' && <Receipts payroll={payroll} request={request} />}
          {current === 'history' && <EventHistory events={payroll.events} />}
        </div>
      </Paper>
      <Dialog open={withdrawing} onClose={() => setWithdrawing(false)} fullWidth maxWidth="sm">
        <DialogTitle>{t('Withdraw payroll')}</DialogTitle>
        <DialogContent>
          <DialogContentText>{t('Its lines are removed and its muster rolls released, so they can be corrected and the month generated again. Open reviews are cancelled.')}</DialogContentText>
          <TextField autoFocus fullWidth multiline rows={3} label={t('Reason')} value={reason}
            onChange={(event) => setReason(event.target.value)} />
          {act.error && <Typography role="alert" color="error">{act.error}</Typography>}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setWithdrawing(false)}>{t('Cancel')}</Button>
          <Button color="primary" variant="contained" disabled={act.busy || !reason.trim()} onClick={async () => {
            const ok = await act.run('withdraw_month_payroll', { id: payroll.id, reason }, null);
            if (ok) history.push(`/${ROUTE_PAYROLLS}?withdrawn=1`);
          }}>{t('Withdraw')}</Button>
        </DialogActions>
      </Dialog>
    </>}
  </div>;
}
