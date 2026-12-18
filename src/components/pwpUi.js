/* eslint-disable camelcase */
import React, { useCallback, useState } from 'react';
import { useIntl } from 'react-intl';
import {
  Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Divider, Grid, IconButton,
  Paper, Step, StepLabel, Stepper, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import { ChevronLeft, InboxOutlined } from '@material-ui/icons';
import { SearcherPane } from '@openimis/fe-core';

/*
 * Building blocks shared by the Public Works pages, so programme, subproject, participant and muster screens look
 * and behave the same: titled panels, one set of status words and colours, the subproject's step tracker, and the
 * PAA → TMU approve / return controls.
 */

/**
 * Text on the Public Works pages is written in English where it is used, `t('Approve · {step}', { step })`, and
 * looked up by that English text in the user's language: translations/sw-texts.json holds the Swahili (`npm run
 * check-sw` lists texts still missing). A text with no translation shows in English. Values use ICU syntax, plurals
 * too: `t('{count, plural, one {# household} other {# households}}', { count })`.
 */
export const TEXT_PREFIX = 'pwp:';

// Text fields use the standard openIMIS floating label. Date, month and time inputs always show the browser's own
// placeholder, so their label stays above the field instead of floating over it.
const PINNED_LABEL_TYPES = ['date', 'month', 'time', 'datetime-local'];
export const pinnedLabel = (type) => (PINNED_LABEL_TYPES.includes(type) ? { shrink: true } : undefined);

export function useT() {
  const intl = useIntl();
  return useCallback((text, values) => intl.formatMessage({ id: `${TEXT_PREFIX}${text}`, defaultMessage: text }, values),
    [intl]);
}

export const useStyles = makeStyles((theme) => ({
  page: theme.page,
  paper: theme.paper.paper,
  header: { ...theme.paper.header, padding: theme.spacing(1.5, 2), minHeight: 56 },
  headerTitle: { paddingLeft: theme.spacing(0.5) },
  item: theme.paper.item,
  body: { padding: theme.spacing(2, 2.5) },
}));

/** A titled panel styled like fe-core's Form and Searcher panels (header bar, divider, body). */
export function Section({
  title, subtitle, back, actions, className, children,
}) {
  const classes = useStyles();
  const t = useT();
  return <Paper className={`${classes.paper} ${className || ''}`}>
    <Grid container alignItems="center" className={classes.header}>
      <Grid item xs={8}>
        <Grid container alignItems="center">
          {back && <Grid item><IconButton aria-label={t('Back')} onClick={back}><ChevronLeft /></IconButton></Grid>}
          <Grid item className={back ? undefined : classes.headerTitle}>
            <Typography variant="h6">{title}</Typography>
            {subtitle && <Typography variant="body2" color="textSecondary">{subtitle}</Typography>}
          </Grid>
        </Grid>
      </Grid>
      {actions && <Grid item xs={4}><Grid container justify="flex-end" spacing={1}>{actions}</Grid></Grid>}
    </Grid>
    <Divider />
    <div className={classes.body}>{children}</div>
  </Paper>;
}

/**
 * The "Search criteria" panel of openIMIS lists (fe-core's SearcherPane, as the Searcher shows it), for the Public
 * Works tables that load their own rows: the filter fields go inside; Search reloads and Reset clears them.
 */
export function SearchCriteria({ children, onSearch, onReset }) {
  return <div style={{ marginBottom: 16 }}>
    <SearcherPane module="publicWorksPrograms" refresh={onSearch} reset={onReset}
      filterPane={<Grid item xs={12}><Grid container spacing={2} alignItems="flex-end">{children}</Grid></Grid>} />
  </div>;
}

/** One label and value, as in the summary blocks of every PWP page. */
export function Fact({ label, children, xs = 12, md = 4 }) {
  return <Grid item xs={xs} md={md}>
    <Typography variant="caption" color="textSecondary" display="block">{label}</Typography>
    <Typography variant="body2" component="div">{children ?? '—'}</Typography>
  </Grid>;
}

export const STATUS = {
  DRAFT: { label: 'Draft', background: '#eceff1' },
  PAA_REVIEW: { label: 'Awaiting PAA review', background: '#fff3e0' },
  TMU_REVIEW: { label: 'Awaiting TMU review', background: '#fff3e0' },
  IN_REVIEW: { label: 'Under review', background: '#fff3e0' },
  APPROVED: { label: 'Approved', background: '#e8f5e9' },
  RETURNED: { label: 'Returned for correction', background: '#ffebee' },
  NONE: { label: 'Not started', background: '#eceff1' },
};

export function StatusChip({ status, label }) {
  const t = useT();
  const known = STATUS[status || 'NONE'] || { label: status, background: '#eceff1' };
  return <Chip size="small" label={label || t(known.label)} style={{ background: known.background }} />;
}

export const STEPS = [
  { key: 'spd', label: 'Subproject approved', short: 'Subproject review' },
  { key: 'participants', label: 'Participants registered', short: 'Register participants' },
  { key: 'review', label: 'Participant list approved', short: 'Participant list review' },
  { key: 'attendance', label: 'Muster rolls & attendance', short: 'Attendance' },
];

/** Where a subproject is in its flow; `step` is 1-4 as the backend counts it. */
export function FlowStepper({ step, captions = [] }) {
  const t = useT();
  return <Stepper activeStep={step - 1} alternativeLabel style={{ padding: '16px 0 8px' }}>
    {STEPS.map((item, index) => <Step key={item.key} completed={index < step - 1}>
      <StepLabel optional={captions[index]
        ? <Typography variant="caption" color="textSecondary" display="block" align="center">{captions[index]}</Typography>
        : undefined}>{t(item.label)}</StepLabel>
    </Step>)}
  </Stepper>;
}

const DAY = { day: 'numeric', month: 'short', year: 'numeric' };
export const formatDate = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, DAY) : '');
export const formatDateTime = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { ...DAY, hour: '2-digit', minute: '2-digit' }) : '');
export const formatPeriod = (start, end) => `${formatDate(start)} – ${formatDate(end)}`;
export const formatMonth = (year, month) => new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
export const formatMoney = (value) => (value == null || value === '' ? '' : Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 }));
export const personName = (person) => [person.first_name, person.last_name].filter(Boolean).join(' ');

/** The backend refuses with a Python list as the message: ['Household X must ...']. */
export function pwpMessage(message) {
  const match = /^\[\s*(['"])([\s\S]*)\1\s*\]$/.exec(String(message || '').trim());
  return match ? match[2].replace(/\\(['"])/g, '$1') : message;
}

/** A page's confirmation and its error; errors from the server keep the server's wording. */
export function Notice({ error, notice }) {
  return <>
    {notice && <Typography role="status" color="primary" gutterBottom>{notice}</Typography>}
    {error && <Typography role="alert" color="error" gutterBottom>{error}</Typography>}
  </>;
}

/** The latest return comment for an object, shown above its form so the maker fixes what was asked. */
export function ReturnedNote({ event }) {
  const t = useT();
  if (!event) return null;
  return <Paper variant="outlined" style={{ padding: 12, margin: '0 0 16px', borderColor: '#f57c00' }}>
    <Typography variant="body2">
      {t('Returned by {by} on {when}:', { by: <strong key="by">{event.by}</strong>, when: formatDateTime(event.at) })}
    </Typography>
    <Typography variant="body2" style={{ whiteSpace: 'pre-wrap' }}>{event.comment}</Typography>
  </Paper>;
}

/** Who signed which step of a review, e.g. "PAA review: Asha · TMU review: Juma". */
export function signatures(review) {
  return (review?.steps || []).filter((step) => step.status === 'APPROVED' && step.by)
    .map((step) => `${step.label}: ${step.by}`).join(' · ');
}

/** The steps of a review in order: signed (with who), current, still to come. */
export function ReviewSteps({ review }) {
  const t = useT();
  if (!review?.steps?.length) return null;
  return <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, margin: '4px 0 12px' }}>
    {review.steps.map((step, index) => {
      const current = review.current?.order === step.order;
      const done = step.status === 'APPROVED';
      return <React.Fragment key={step.order}>
        {index > 0 && <Typography variant="caption" color="textSecondary">→</Typography>}
        <Chip size="small" variant={done || current ? 'default' : 'outlined'}
          style={{ background: done ? '#e8f5e9' : current ? '#fff3e0' : undefined }}
          label={done ? `${step.label} ✓ ${step.by || ''}` : current ? t('{step} · now', { step: step.label }) : step.label} />
      </React.Fragment>;
    })}
  </div>;
}

/**
 * The current step of a review (subproject, participant list, muster roll or participant change). The steps come
 * from the record's approval flow, configured under Approvals → Flow configuration; the buttons show only to someone
 * who may sign the current step, otherwise who is awaited.
 */
export function ReviewActions({
  review, what, busy, onDecide,
}) {
  const t = useT();
  const [returning, setReturning] = useState(false);
  const [comment, setComment] = useState('');
  if (!review?.current) return null;
  const step = review.current.label;
  const decide = async (decision) => {
    const ok = await onDecide(decision, comment);
    if (ok !== false) { setReturning(false); setComment(''); }
  };
  return <>
    <ReviewSteps review={review} />
    {!review.can_decide && <Typography variant="body2" color="textSecondary">{review.why_not}</Typography>}
    {review.can_decide && <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <Button variant="contained" color="primary" disabled={busy} onClick={() => decide('APPROVED')}>
        {t('Approve · {step}', { step })}
      </Button>
      <Button variant="outlined" disabled={busy} onClick={() => setReturning(true)}>{t('Return for correction')}</Button>
    </div>}
    <Dialog open={returning} onClose={() => setReturning(false)} fullWidth maxWidth="sm">
      <DialogTitle>{t('Return for correction')}: {what}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t('Explain what must be corrected. It goes back to whoever sent it.')}</DialogContentText>
        <TextField autoFocus fullWidth multiline rows={3} label={t('Comments')} value={comment}
          onChange={(event) => setComment(event.target.value)} />
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setReturning(false)}>{t('Cancel')}</Button>
        <Button color="primary" variant="contained" disabled={busy || !comment.trim()} onClick={() => decide('RETURNED')}>
          {t('Return')}
        </Button>
      </DialogActions>
    </Dialog>
  </>;
}

/** A question asked before an action that changes records, worded the same way on every page. */
export function Confirm({
  open, title, children, confirm, onCancel, onConfirm, busy,
}) {
  const t = useT();
  return <Dialog open={open} onClose={onCancel}>
    <DialogTitle>{title}</DialogTitle>
    <DialogContent><DialogContentText component="div">{children}</DialogContentText></DialogContent>
    <DialogActions>
      <Button onClick={onCancel}>{t('Cancel')}</Button>
      <Button color="primary" variant="contained" disabled={busy} onClick={onConfirm}>{confirm}</Button>
    </DialogActions>
  </Dialog>;
}

const ACTIONS = {
  review_spd: 'Review', review_list: 'Review', review_muster: 'Review', review_change: 'Review',
  raise_participant_change: 'Exit raised', withdraw_participant_change: 'Withdrawn',
  propose_sector: 'Proposed', review_sector: 'Reviewed', withdraw_sector: 'Withdrawn',
  capture_spd: 'Captured', resubmit_spd: 'Resubmitted', paa_spd: 'PAA decision', tmu_spd: 'TMU decision',
  save_participants: 'List saved', submit_participants: 'List submitted', paa_participants: 'PAA decision',
  tmu_participants: 'TMU decision', create_muster: 'Created', save_attendance: 'Attendance saved',
  submit_muster: 'Submitted', paa_muster: 'PAA decision', tmu_muster: 'TMU decision', generate_payroll: 'Payroll generated',
  review_completion: 'Review', upload_photo: 'Photo added', remove_photo: 'Photo removed', save_progress: 'Progress saved',
  submit_progress: 'Progress submitted', save_completion: 'Completion report saved',
  submit_completion: 'Completion report submitted', issue_certificate: 'Certificate issued',
  print_certificate: 'Certificate printed', cancel_certificate: 'Certificate cancelled',
  review_payroll: 'Review', review_epayment: 'Review', resend_payroll_share: 'Sent again', payroll_stage: 'Payroll stage',
  withdraw_payroll: 'Payroll withdrawn', prepare_epayment_lists: 'Electronic lists prepared',
  record_manual_payments: 'Payments recorded',
};

/** What happened to a subproject, its participant list or its muster rolls, newest first. */
export function EventHistory({ events }) {
  const t = useT();
  if (!events.length) return <Typography color="textSecondary">{t('Nothing recorded yet.')}</Typography>;
  // the backend names the record in English: "Subproject", "Participant list", "Muster roll 2026-11"
  const object = (name) => name.replace(
    /^(Subproject|Participant list|Muster roll|Completion report|Committee|Baseline photo|Progress photo|Completion photo|Progress|Certificate|Payroll|PAA review|Electronic payment list)/,
    (word) => t(word),
  );
  return <Table size="small">
    <TableHead><TableRow>
      <TableCell>{t('When')}</TableCell><TableCell>{t('What')}</TableCell><TableCell>{t('Action')}</TableCell>
      <TableCell>{t('Result')}</TableCell><TableCell>{t('By')}</TableCell><TableCell>{t('Comment')}</TableCell>
    </TableRow></TableHead>
    <TableBody>
      {events.map((event) => <TableRow key={event.id}>
        <TableCell style={{ whiteSpace: 'nowrap' }}>{formatDateTime(event.at)}</TableCell>
        <TableCell>{object(event.object || '')}</TableCell>
        <TableCell>{ACTIONS[event.action] ? t(ACTIONS[event.action]) : event.action}</TableCell>
        <TableCell>{event.to_status ? <StatusChip status={event.to_status} /> : '—'}</TableCell>
        <TableCell>{event.by}</TableCell>
        <TableCell style={{ whiteSpace: 'pre-wrap' }}>{event.comment || '—'}</TableCell>
      </TableRow>)}
    </TableBody>
  </Table>;
}

/** What a list shows when it has nothing: an icon, what is missing, what to do about it. */
export function EmptyState({
  icon: Icon = InboxOutlined, title, children, action,
}) {
  return <div style={{ textAlign: 'center', padding: '40px 16px' }}>
    <Icon style={{ fontSize: 48, color: 'rgba(0,0,0,0.26)' }} />
    <Typography variant="subtitle1" style={{ marginTop: 8 }}>{title}</Typography>
    {children && <Typography variant="body2" color="textSecondary" style={{ maxWidth: 520, margin: '4px auto 0' }}>
      {children}
    </Typography>}
    {action && <div style={{ marginTop: 16 }}>{action}</div>}
  </div>;
}

/** The bar above a table while rows are ticked: how many, clear, and the bulk actions. */
export function SelectionBar({
  count, label, onClear, children,
}) {
  const t = useT();
  if (!count) return null;
  return <Paper variant="outlined" role="status" style={{
    display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    padding: '6px 12px', margin: '0 0 12px', background: '#e3f2fd', borderColor: '#90caf9',
  }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <Typography variant="body2"><strong>{label}</strong></Typography>
      <Button size="small" color="primary" onClick={onClear}>{t('Clear selection')}</Button>
    </div>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{children}</div>
  </Paper>;
}

/** Ticked rows of a table: a Set of ids with page-level select all. */
export function useSelection() {
  const [selected, setSelected] = useState(() => new Set());
  const toggle = (ids, checked) => setSelected((old) => {
    const next = new Set(old);
    ids.forEach((id) => (checked ? next.add(id) : next.delete(id)));
    return next;
  });
  return { selected, toggle, clear: () => setSelected(new Set()), has: (id) => selected.has(id) };
}
