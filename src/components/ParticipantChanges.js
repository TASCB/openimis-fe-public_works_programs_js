/* eslint-disable camelcase */
import React, { useEffect, useState } from 'react';
import {
  Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControlLabel,
  Grid, MenuItem, Paper, Radio, RadioGroup, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@material-ui/core';
import { SwapHoriz } from '@material-ui/icons';
import {
  EmptyState, ReviewActions, StatusChip, formatDate, formatDateTime, personName, pwpMessage, useT,
} from './pwpUi';

/*
 * After a participant list is approved it stays locked; a member leaves it (drop-out, death, migration...) through a
 * change that PAA and TMU approve. The change may name a replacement: someone from the same household first, from
 * another programme household at the subproject's location only when the household has nobody who can work.
 */

const STAND_INS = `query PwpParticipantStandIns($spd: UUID!, $participant: UUID!, $day: Date) {
  pwpParticipantStandIns(spdId: $spd, participantId: $participant, effectiveDate: $day)
}`;
const CANDIDATES = `query PwpSpdCandidates($id: UUID!, $search: String, $first: Int, $day: Date) {
  pwpSpdCandidates(spdId: $id, search: $search, first: $first, available: true, onDate: $day)
}`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;

export const REASONS = {
  DROPOUT: 'Dropped out', DEATH: 'Died', MIGRATION: 'Moved away', INELIGIBLE: 'No longer eligible', OTHER: 'Other reason',
};
const OUTCOME = {
  IN_REVIEW: 'IN_REVIEW', APPROVED: 'APPROVED', RETURNED: 'RETURNED', WITHDRAWN: 'DRAFT',
};
const today = () => new Date().toISOString().slice(0, 10);

/** Someone from another programme household at the location: search, then pick a member who can work. */
function OtherHouseholdPicker({
  request, spd, day, value, onChange,
}) {
  const t = useT();
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      request(CANDIDATES, { id: spd.id, search: search.trim() || null, first: 50, day })
        .then((data) => {
          if (!active) return;
          setRows(data?.pwpSpdCandidates?.households || []);
          setTotal(data?.pwpSpdCandidates?.total_count || 0);
        })
        .catch(() => active && setRows([]));
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [request, spd.id, search, day]);
  const options = (rows || []).flatMap((household) => household.members
    .filter((member) => member.able && !member.busy && !member.listed)
    .map((member) => ({ ...member, household: household.code })));
  return <>
    <TextField fullWidth size="small" variant="outlined" margin="dense" label={t('Search household code or member name')}
      value={search} onChange={(event) => setSearch(event.target.value)} InputLabelProps={{ shrink: true }} />
    {!rows && <CircularProgress size={20} />}
    {rows && !options.length && <Typography variant="body2" color="textSecondary">
      {search ? t('Nobody available matches this search.') : t('No other programme household here has anyone available.')}
    </Typography>}
    {rows && total > rows.length && <Typography variant="caption" color="textSecondary">
      {t('Showing {shown} of {total} households with someone available; search to narrow down.', { shown: rows.length, total })}
    </Typography>}
    <RadioGroup value={value || ''} onChange={(event) => onChange(event.target.value)}
      style={{ maxHeight: 220, overflowY: 'auto', flexWrap: 'nowrap' }}>
      {options.map((member) => <FormControlLabel key={member.id} value={member.id} control={<Radio size="small" color="primary" />}
        label={`${personName(member)} · ${member.household} · ${t('{age} yrs', { age: member.age })}`} />)}
    </RadioGroup>
  </>;
}

export function ChangeDialog({
  request, spd, member, onClose, onDone,
}) {
  const t = useT();
  const [values, setValues] = useState({});
  const [standIns, setStandIns] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!member) return;
    const start = [today(), spd.start_date].sort().pop();
    setValues({ reason: 'DROPOUT', effective_date: start > spd.end_date ? spd.end_date : start, mode: 'none', note: '' });
    setError('');
  }, [member, spd]);
  useEffect(() => {
    if (!member || !values.effective_date) return undefined;
    let active = true;
    setStandIns(null);
    request(STAND_INS, { spd: spd.id, participant: member.id, day: values.effective_date })
      .then((data) => active && setStandIns(data?.pwpParticipantStandIns?.members || []))
      .catch((failure) => active && setError(pwpMessage(failure.message)));
    return () => { active = false; };
  }, [member, values.effective_date, request, spd.id]);
  if (!member) return null;
  const set = (key, value) => setValues((old) => ({ ...old, [key]: value }));
  const replacementId = values.mode === 'none' ? null : values.replacement_id;
  const submit = async () => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, {
        action: 'raise_participant_change',
        data: {
          spd_id: spd.id, participant_id: member.id, reason: values.reason, effective_date: values.effective_date,
          replacement_id: replacementId || null, note: values.note,
        },
      });
      onDone(t('The change for {name} was sent for review.', { name: personName(member) }));
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  const sameAvailable = !!standIns?.length;
  return <Dialog open onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>{t('{name} leaves this subproject', { name: personName(member) })}</DialogTitle>
    <DialogContent>
      <DialogContentText>
        {t('The change takes effect once its review is complete. Days already worked stay recorded and paid.')}
      </DialogContentText>
      <Grid container spacing={1}>
        <Grid item xs={12} md={6}>
          <TextField select fullWidth variant="outlined" margin="dense" label={t('Reason')} value={values.reason || ''}
            InputLabelProps={{ shrink: true }} onChange={(event) => set('reason', event.target.value)}>
            {Object.entries(REASONS).map(([key, label]) => <MenuItem key={key} value={key}>{t(label)}</MenuItem>)}
          </TextField>
        </Grid>
        <Grid item xs={12} md={6}>
          <TextField fullWidth type="date" variant="outlined" margin="dense" label={t('Leaves from (effective date)')}
            value={values.effective_date || ''} InputLabelProps={{ shrink: true }}
            inputProps={{ min: spd.start_date, max: spd.end_date }} onChange={(event) => set('effective_date', event.target.value)} />
        </Grid>
      </Grid>
      <Typography variant="subtitle2" style={{ marginTop: 12 }}>{t('Replacement')}</Typography>
      <RadioGroup value={values.mode || 'none'} onChange={(event) => { set('mode', event.target.value); set('replacement_id', null); }}>
        <FormControlLabel value="none" control={<Radio size="small" color="primary" />} label={t('No replacement')} />
        <FormControlLabel value="same" disabled={!sameAvailable} control={<Radio size="small" color="primary" />}
          label={standIns && !sameAvailable ? t('Someone from the same household (nobody there can work)') : t('Someone from the same household')} />
        <FormControlLabel value="other" disabled={!standIns || sameAvailable} control={<Radio size="small" color="primary" />}
          label={sameAvailable ? t('Someone from another household (only when the household has nobody)') : t('Someone from another household')} />
      </RadioGroup>
      {values.mode === 'same' && <RadioGroup value={values.replacement_id || ''} style={{ marginLeft: 28 }}
        onChange={(event) => set('replacement_id', event.target.value)}>
        {standIns.map((person) => <FormControlLabel key={person.id} value={person.id} control={<Radio size="small" color="primary" />}
          label={`${personName(person)} · ${t('{age} yrs', { age: person.age })}`} />)}
      </RadioGroup>}
      {values.mode === 'other' && <div style={{ marginLeft: 28 }}>
        <OtherHouseholdPicker request={request} spd={spd} day={values.effective_date} value={values.replacement_id}
          onChange={(id) => set('replacement_id', id)} />
      </div>}
      <TextField fullWidth multiline rows={2} variant="outlined" margin="dense" label={t('Note for the reviewers (optional)')}
        value={values.note || ''} InputLabelProps={{ shrink: true }} onChange={(event) => set('note', event.target.value)} />
      {error && <Typography role="alert" color="error">{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button color="primary" variant="contained" onClick={submit}
        disabled={busy || !values.effective_date || (values.mode !== 'none' && !values.replacement_id)}>
        {busy ? t('Sending…') : t('Send for review')}
      </Button>
    </DialogActions>
  </Dialog>;
}

/** Where a member stands: joined later as a replacement, or left. */
export function MemberSpan({ member }) {
  const t = useT();
  if (member.exited_on) {
    return <Chip size="small" variant="outlined" label={t('Left {date} · {reason}', {
      date: formatDate(member.exited_on), reason: REASONS[member.exit_reason] ? t(REASONS[member.exit_reason]) : member.exit_reason,
    })} />;
  }
  if (member.change_pending) return <Chip size="small" label={t('Change awaiting review')} style={{ background: '#fff3e0' }} />;
  if (member.joined_on) return <Chip size="small" variant="outlined" label={t('Joined {date}', { date: formatDate(member.joined_on) })} />;
  return null;
}

function PendingChange({
  request, change, onDone,
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const act = async (action, data, message) => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, { action, data: { id: change.id, ...data } });
      onDone(message);
      return true;
    } catch (failure) {
      setError(pwpMessage(failure.message));
      return false;
    } finally { setBusy(false); }
  };
  return <Paper variant="outlined" style={{ padding: 12, marginBottom: 8 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <Typography variant="body2" style={{ fontWeight: 600 }}>
        {t('{name} ({household}) leaves from {date}', { name: change.participant.name, household: change.participant.household, date: formatDate(change.effective_date) })}
      </Typography>
      <StatusChip status={change.status} />
    </div>
    <Typography variant="body2">
      {t(REASONS[change.reason])}.{' '}
      {!change.replacement ? t('No replacement.') : change.replacement.same_household
        ? t('Replaced by {name} (same household).', { name: change.replacement.name })
        : t('Replaced by {name} (household {household}).', { name: change.replacement.name, household: change.replacement.household })}
    </Typography>
    <Typography variant="caption" color="textSecondary" display="block">
      {t('Raised by {by} on {when}', { by: change.raised_by, when: formatDateTime(change.raised_at) })}{change.note ? ` · “${change.note}”` : ''}
    </Typography>
    {error && <Typography role="alert" color="error">{error}</Typography>}
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
      <ReviewActions review={change.review} what={t('change')} busy={busy}
        onDecide={(decision, comment) => act('review_participant_change', { decision, comment },
          decision === 'APPROVED' ? t('{step} approved.', { step: change.review.current.label }) : t('The change was returned.'))} />
      {change.own && <Button size="small" variant="outlined" disabled={busy}
        onClick={() => act('withdraw_participant_change', {}, t('The change was withdrawn.'))}>{t('Withdraw')}</Button>}
    </div>
  </Paper>;
}

/** Changes awaiting review, then earlier ones. */
export function ParticipantChanges({ request, changes, onDone }) {
  const t = useT();
  const open = changes.filter((change) => change.status === 'IN_REVIEW');
  const earlier = changes.filter((change) => change.status !== 'IN_REVIEW');
  return <div style={{ marginTop: 24 }}>
    <Typography variant="subtitle1" gutterBottom>{t('Exits and replacements')}</Typography>
    {!changes.length && <EmptyState icon={SwapHoriz} title={t('No exits or replacements')}>
      {t('When a participant drops out, dies, moves away or can no longer work, use Exit or replace on their row. The change takes effect once its review is complete.')}
    </EmptyState>}
    {open.map((change) => <PendingChange key={change.id} request={request} change={change} onDone={onDone} />)}
    {!!earlier.length && <Table size="small" style={{ marginTop: 8 }}>
      <TableHead><TableRow>
        <TableCell>{t('Participant')}</TableCell><TableCell>{t('Leaves from')}</TableCell><TableCell>{t('Reason')}</TableCell>
        <TableCell>{t('Replacement')}</TableCell><TableCell>{t('Outcome')}</TableCell><TableCell>{t('Raised')}</TableCell>
      </TableRow></TableHead>
      <TableBody>
        {earlier.map((change) => <TableRow key={change.id}>
          <TableCell>{change.participant.name}<Typography variant="caption" color="textSecondary" display="block">{change.participant.household}</Typography></TableCell>
          <TableCell>{formatDate(change.effective_date)}</TableCell>
          <TableCell>{t(REASONS[change.reason])}</TableCell>
          <TableCell>{change.replacement ? change.replacement.name : '—'}</TableCell>
          <TableCell><StatusChip status={OUTCOME[change.status]} label={change.status === 'WITHDRAWN' ? t('Withdrawn') : undefined} /></TableCell>
          <TableCell>{change.raised_by}<Typography variant="caption" color="textSecondary" display="block">{formatDateTime(change.raised_at)}</Typography></TableCell>
        </TableRow>)}
      </TableBody>
    </Table>}
  </div>;
}
