/* eslint-disable camelcase */
import React, { useEffect, useState } from 'react';
import {
  Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControlLabel,
  Grid, MenuItem, Paper, Radio, RadioGroup, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@material-ui/core';
import { SwapHoriz } from '@material-ui/icons';
import {
  EmptyState, ReviewActions, StatusChip, formatDate, formatDateTime, personName, pwpMessage,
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
    <TextField fullWidth size="small" variant="outlined" margin="dense" label="Search household code or member name"
      value={search} onChange={(event) => setSearch(event.target.value)} InputLabelProps={{ shrink: true }} />
    {!rows && <CircularProgress size={20} />}
    {rows && !options.length && <Typography variant="body2" color="textSecondary">
      {search ? 'Nobody available matches this search.' : 'No other programme household here has anyone available.'}
    </Typography>}
    {rows && total > rows.length && <Typography variant="caption" color="textSecondary">
      Showing {rows.length} of {total} households with someone available; search to narrow down.
    </Typography>}
    <RadioGroup value={value || ''} onChange={(event) => onChange(event.target.value)}
      style={{ maxHeight: 220, overflowY: 'auto', flexWrap: 'nowrap' }}>
      {options.map((member) => <FormControlLabel key={member.id} value={member.id} control={<Radio size="small" color="primary" />}
        label={`${personName(member)} · ${member.household} · ${member.age} yrs`} />)}
    </RadioGroup>
  </>;
}

export function ChangeDialog({
  request, spd, member, onClose, onDone,
}) {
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
      onDone(`The change for ${personName(member)} was sent for review.`);
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  const sameAvailable = !!standIns?.length;
  return <Dialog open onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>{personName(member)} leaves this subproject</DialogTitle>
    <DialogContent>
      <DialogContentText>
        The change takes effect once its review is complete. Days already worked stay recorded and paid.
      </DialogContentText>
      <Grid container spacing={1}>
        <Grid item xs={12} md={6}>
          <TextField select fullWidth variant="outlined" margin="dense" label="Reason" value={values.reason || ''}
            InputLabelProps={{ shrink: true }} onChange={(event) => set('reason', event.target.value)}>
            {Object.entries(REASONS).map(([key, label]) => <MenuItem key={key} value={key}>{label}</MenuItem>)}
          </TextField>
        </Grid>
        <Grid item xs={12} md={6}>
          <TextField fullWidth type="date" variant="outlined" margin="dense" label="Leaves from (effective date)"
            value={values.effective_date || ''} InputLabelProps={{ shrink: true }}
            inputProps={{ min: spd.start_date, max: spd.end_date }} onChange={(event) => set('effective_date', event.target.value)} />
        </Grid>
      </Grid>
      <Typography variant="subtitle2" style={{ marginTop: 12 }}>Replacement</Typography>
      <RadioGroup value={values.mode || 'none'} onChange={(event) => { set('mode', event.target.value); set('replacement_id', null); }}>
        <FormControlLabel value="none" control={<Radio size="small" color="primary" />} label="No replacement" />
        <FormControlLabel value="same" disabled={!sameAvailable} control={<Radio size="small" color="primary" />}
          label={`Someone from the same household${standIns && !sameAvailable ? ' (nobody there can work)' : ''}`} />
        <FormControlLabel value="other" disabled={!standIns || sameAvailable} control={<Radio size="small" color="primary" />}
          label={`Someone from another household${sameAvailable ? ' (only when the household has nobody)' : ''}`} />
      </RadioGroup>
      {values.mode === 'same' && <RadioGroup value={values.replacement_id || ''} style={{ marginLeft: 28 }}
        onChange={(event) => set('replacement_id', event.target.value)}>
        {standIns.map((person) => <FormControlLabel key={person.id} value={person.id} control={<Radio size="small" color="primary" />}
          label={`${personName(person)} · ${person.age} yrs`} />)}
      </RadioGroup>}
      {values.mode === 'other' && <div style={{ marginLeft: 28 }}>
        <OtherHouseholdPicker request={request} spd={spd} day={values.effective_date} value={values.replacement_id}
          onChange={(id) => set('replacement_id', id)} />
      </div>}
      <TextField fullWidth multiline rows={2} variant="outlined" margin="dense" label="Note for the reviewers (optional)"
        value={values.note || ''} InputLabelProps={{ shrink: true }} onChange={(event) => set('note', event.target.value)} />
      {error && <Typography role="alert" color="error">{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>Cancel</Button>
      <Button color="primary" variant="contained" onClick={submit}
        disabled={busy || !values.effective_date || (values.mode !== 'none' && !values.replacement_id)}>
        {busy ? 'Sending…' : 'Send for review'}
      </Button>
    </DialogActions>
  </Dialog>;
}

/** Where a member stands: joined later as a replacement, or left. */
export function MemberSpan({ member }) {
  if (member.exited_on) {
    return <Chip size="small" variant="outlined" label={`Left ${formatDate(member.exited_on)} · ${REASONS[member.exit_reason] || member.exit_reason}`} />;
  }
  if (member.change_pending) return <Chip size="small" label="Change awaiting review" style={{ background: '#fff3e0' }} />;
  if (member.joined_on) return <Chip size="small" variant="outlined" label={`Joined ${formatDate(member.joined_on)}`} />;
  return null;
}

function PendingChange({
  request, change, onDone,
}) {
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
        {change.participant.name} ({change.participant.household}) leaves from {formatDate(change.effective_date)}
      </Typography>
      <StatusChip status={change.status} />
    </div>
    <Typography variant="body2">
      {REASONS[change.reason]}.{' '}
      {change.replacement ? `Replaced by ${change.replacement.name}${change.replacement.same_household ? ' (same household)' : ` (household ${change.replacement.household})`}.` : 'No replacement.'}
    </Typography>
    <Typography variant="caption" color="textSecondary" display="block">
      Raised by {change.raised_by} on {formatDateTime(change.raised_at)}{change.note ? ` · “${change.note}”` : ''}
    </Typography>
    {error && <Typography role="alert" color="error">{error}</Typography>}
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
      <ReviewActions review={change.review} what="change" busy={busy}
        onDecide={(decision, comment) => act('review_participant_change', { decision, comment },
          decision === 'APPROVED' ? `${change.review.current.label} approved.` : 'The change was returned.')} />
      {change.own && <Button size="small" variant="outlined" disabled={busy}
        onClick={() => act('withdraw_participant_change', {}, 'The change was withdrawn.')}>Withdraw</Button>}
    </div>
  </Paper>;
}

/** Changes awaiting review, then earlier ones. */
export function ParticipantChanges({ request, changes, onDone }) {
  const open = changes.filter((change) => change.status === 'IN_REVIEW');
  const earlier = changes.filter((change) => change.status !== 'IN_REVIEW');
  return <div style={{ marginTop: 24 }}>
    <Typography variant="subtitle1" gutterBottom>Exits and replacements</Typography>
    {!changes.length && <EmptyState icon={SwapHoriz} title="No exits or replacements">
      When a participant drops out, dies, moves away or can no longer work, use Exit or replace on their row. The change
      takes effect once its review is complete.
    </EmptyState>}
    {open.map((change) => <PendingChange key={change.id} request={request} change={change} onDone={onDone} />)}
    {!!earlier.length && <Table size="small" style={{ marginTop: 8 }}>
      <TableHead><TableRow>
        <TableCell>Participant</TableCell><TableCell>Leaves from</TableCell><TableCell>Reason</TableCell>
        <TableCell>Replacement</TableCell><TableCell>Outcome</TableCell><TableCell>Raised</TableCell>
      </TableRow></TableHead>
      <TableBody>
        {earlier.map((change) => <TableRow key={change.id}>
          <TableCell>{change.participant.name}<Typography variant="caption" color="textSecondary" display="block">{change.participant.household}</Typography></TableCell>
          <TableCell>{formatDate(change.effective_date)}</TableCell>
          <TableCell>{REASONS[change.reason]}</TableCell>
          <TableCell>{change.replacement ? change.replacement.name : '—'}</TableCell>
          <TableCell><StatusChip status={OUTCOME[change.status]} label={change.status === 'WITHDRAWN' ? 'Withdrawn' : undefined} /></TableCell>
          <TableCell>{change.raised_by}<Typography variant="caption" color="textSecondary" display="block">{formatDateTime(change.raised_at)}</Typography></TableCell>
        </TableRow>)}
      </TableBody>
    </Table>}
  </div>;
}
