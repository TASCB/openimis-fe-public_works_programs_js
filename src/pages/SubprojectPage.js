/* eslint-disable camelcase */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button, CircularProgress, Grid, MenuItem, Paper, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField,
  Typography,
} from '@material-ui/core';
import { Delete, Edit } from '@material-ui/icons';
import {
  Helmet, historyPush, useHistory, useModulesManager,
} from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import SubprojectParticipants from '../components/SubprojectParticipants';
import CaptureSubprojectDialog from '../components/CaptureSubprojectDialog';
import {
  Confirm, EventHistory, Fact, FlowStepper, Notice, ReturnedNote, ReviewActions, STATUS, Section, StatusChip, formatDate,
  signatures,
  formatMoney, formatMonth, formatPeriod, plural, pwpMessage, useStyles,
} from '../components/pwpUi';
import { ROUTE_REF_MUSTER_ROLL, ROUTE_REF_SUBPROJECTS } from '../constants';

/*
 * One subproject (SPD) and its four steps: PAA and TMU approve the subproject; a facilitator registers its
 * participants from the programme's households at its location; PAA and TMU approve that list; then monthly muster
 * rolls record attendance. The step tracker and the tab opened first follow where the subproject is.
 */

const SPD = `query PwpSpd($id: UUID!) { pwpSpd(spdId: $id) }`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;
const TAB_FOR_STEP = { 1: 'details', 2: 'participants', 3: 'participants', 4: 'musters' };

function captions(spd) {
  const list = spd.participant_list;
  const listStatus = list?.status;
  return [
    spd.status === 'APPROVED' ? 'Approved' : spd.review?.current ? `Awaiting ${spd.review.current.label}` : STATUS[spd.status]?.label,
    spd.step > 2 ? plural(spd.participants, 'participant') : listStatus === 'RETURNED' ? 'Returned for correction'
      : spd.step === 2 ? `${plural(spd.participants || 0, 'participant')} so far` : '',
    spd.step > 3 ? 'Locked' : spd.step === 3 ? (list?.review?.current ? `Awaiting ${list.review.current.label}` : STATUS[listStatus]?.label) : '',
    spd.step === 4 ? plural(spd.muster_rolls.length, 'muster roll') : '',
  ];
}

function Details({
  request, spd, onChanged, onEdit,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const act = async (action, data, message) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await request(EXECUTE, { action, data: { id: spd.id, ...data } });
      setNotice(message);
      await onChanged();
      return true;
    } catch (failure) {
      setError(pwpMessage(failure.message));
      return false;
    } finally { setBusy(false); }
  };
  const returned = spd.status === 'RETURNED'
    ? spd.events.find((event) => event.object === 'Subproject' && event.to_status === 'RETURNED') : null;

  return <>
    <Notice error={error} notice={notice} />
    {returned && <>
      <ReturnedNote event={returned} />
      {spd.editable && <Button variant="contained" color="primary" style={{ marginBottom: 16 }} onClick={onEdit}>
        Correct and send to review
      </Button>}
    </>}
    <Grid container spacing={2}>
      <Fact label="Sector">{spd.sector}</Fact>
      <Fact label="Budget">TZS {formatMoney(spd.budget)}</Fact>
      <Fact label="Captured">{spd.submitted_by} · {spd.capture_source === 'MOBILE' ? 'mobile' : 'web'}</Fact>
      <Fact label="Description" md={12}>{spd.description || '—'}</Fact>
      <Fact label="Approvals">{signatures(spd.review) || '—'}</Fact>
      <Fact label="Programme working PAAs">{spd.programme.paas.join('; ') || '—'}</Fact>
    </Grid>
    <div style={{ marginTop: 16 }}>
      {spd.status === 'IN_REVIEW' && <ReviewActions review={spd.review} what="subproject" busy={busy}
        onDecide={(decision, comment) => act('review_spd', { decision, comment },
          decision === 'APPROVED' ? `${spd.review.current.label} approved.` : 'The subproject was returned for correction.')} />}
    </div>
  </>;
}

function MusterRolls({ request, spd, onChanged, openMuster }) {
  const [period, setPeriod] = useState('');
  const [workingDays, setWorkingDays] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const listApproved = spd.participant_list?.status === 'APPROVED';
  const canCreate = listApproved && spd.permissions.capture;
  const [year, month] = period ? period.split('-').map(Number) : [];
  // most working days the month allows: the programme's monthly limit, within the days the subproject runs that month
  const allowed = period ? Math.min(spd.working_day_limit || 31, Math.round((
    Math.min(new Date(year, month, 0), new Date(`${spd.end_date}T00:00:00`))
    - Math.max(new Date(year, month - 1, 1), new Date(`${spd.start_date}T00:00:00`))) / 864e5) + 1) : null;
  const create = async () => {
    setConfirming(false); setBusy(true); setError(''); setNotice('');
    try {
      const data = await request(EXECUTE, {
        action: 'create_muster', data: { spd_id: spd.id, year, month, working_days: workingDays || null },
      });
      setPeriod(''); setWorkingDays('');
      openMuster({ id: data?.executePwp?.result?.id });
      return;
      await onChanged();
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  const exists = spd.muster_rolls.some((roll) => roll.year === year && roll.month === month);

  return <>
    {!listApproved && <Typography color="textSecondary" gutterBottom>
      Muster rolls can be created once the participant list is approved.
    </Typography>}
    {canCreate && <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
      {spd.has_programme_months
        ? <TextField select variant="outlined" margin="dense" label="Programme month" value={period} style={{ minWidth: 240 }}
          InputLabelProps={{ shrink: true }} disabled={!spd.programme_months.length}
          helperText={spd.programme_months.length ? ' ' : 'No active programme month falls within this subproject.'}
          onChange={(event) => { setPeriod(event.target.value); setWorkingDays(''); }}>
          {spd.programme_months.map((month) => <MenuItem key={month.id} value={month.period}>
            Month {month.number} · {formatMonth(Number(month.period.slice(0, 4)), Number(month.period.slice(5, 7)))}
          </MenuItem>)}
        </TextField>
        : <TextField type="month" variant="outlined" margin="dense" label="Attendance month" value={period}
          InputLabelProps={{ shrink: true }} inputProps={{ min: spd.start_date.slice(0, 7), max: spd.end_date.slice(0, 7) }}
          onChange={(event) => { setPeriod(event.target.value); setWorkingDays(''); }} />}
      <TextField type="number" variant="outlined" margin="dense" label="Working days" value={workingDays}
        style={{ width: 160 }} InputLabelProps={{ shrink: true }} disabled={!period}
        placeholder={allowed ? String(allowed) : ''} inputProps={{ min: 1, max: allowed || 31 }}
        helperText={allowed ? `Up to ${allowed}` : ' '} onChange={(event) => setWorkingDays(event.target.value)} />
      <Button variant="contained" color="primary" onClick={() => setConfirming(true)}
        disabled={busy || !period || exists || (workingDays !== '' && !(Number(workingDays) >= 1 && Number(workingDays) <= allowed))}>
        Create muster roll
      </Button>
      {exists && <Typography variant="caption" color="textSecondary">This month already has a muster roll.</Typography>}
    </div>}
    <Notice error={error} notice={notice} />
    {!!spd.muster_rolls.length && <Table size="small">
      <TableHead><TableRow>
        <TableCell>Month</TableCell><TableCell>Status</TableCell><TableCell align="right">Days completed</TableCell>
        <TableCell align="right">Present days</TableCell><TableCell align="right">Daily wage (TZS)</TableCell>
        <TableCell>Payroll</TableCell><TableCell />
      </TableRow></TableHead>
      <TableBody>
        {spd.muster_rolls.map((roll) => <TableRow key={roll.id} hover>
          <TableCell>{roll.programme_month ? `Month ${roll.programme_month} · ` : ''}{formatMonth(roll.year, roll.month)}</TableCell>
          <TableCell><StatusChip status={roll.status} /></TableCell>
          <TableCell align="right">{roll.days_completed} of {roll.maximum_days}</TableCell>
          <TableCell align="right">{roll.present.toLocaleString()}</TableCell>
          <TableCell align="right">{formatMoney(roll.daily_wage)}</TableCell>
          <TableCell>{roll.payroll_id ? 'Generated' : '—'}</TableCell>
          <TableCell align="right"><Button size="small" color="primary" onClick={() => openMuster(roll)}>Open</Button></TableCell>
        </TableRow>)}
      </TableBody>
    </Table>}
    {listApproved && !spd.muster_rolls.length && <Typography color="textSecondary">No muster roll yet.</Typography>}
    <Confirm open={confirming} title={`Create the ${period ? formatMonth(year, month) : ''} muster roll?`}
      confirm="Create muster roll" busy={busy} onCancel={() => setConfirming(false)} onConfirm={create}>
      It has {workingDays || allowed} working days and takes the programme&apos;s current daily wage and working-day
      limits; later changes to them do not affect it.
    </Confirm>
  </>;
}

export default function SubprojectPage({ match }) {
  const classes = useStyles();
  const request = usePwpRequest('PWP_SUBPROJECT');
  const modulesManager = useModulesManager();
  const history = useHistory();
  const spdId = match?.params?.spd_uuid;
  const [spd, setSpd] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(null);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const load = useCallback(() => request(SPD, { id: spdId })
    .then((data) => { setSpd(data?.pwpSpd || null); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request, spdId]);
  useEffect(() => { setSpd(null); setTab(null); load(); }, [load]);
  const back = () => historyPush(modulesManager, history, ROUTE_REF_SUBPROJECTS);
  const current = tab || (spd && TAB_FOR_STEP[spd.step]) || 'details';
  const remove = async () => {
    setBusy(true); setActionError('');
    try {
      await request(EXECUTE, { action: 'delete_spd', data: { id: spd.id } });
      back();
    } catch (failure) {
      setActionError(pwpMessage(failure.message));
      setDeleting(false);
    } finally { setBusy(false); }
  };

  return <div className={classes.page}>
    <Helmet title={spd ? `Subproject: ${spd.name}` : 'Subproject'} />
    {error && <Section title="Subproject" back={back}><Typography role="alert" color="error">{error}</Typography></Section>}
    {!error && !spd && <CircularProgress size={24} style={{ margin: 24 }} />}
    {spd && <>
      <Section title={spd.name} subtitle={`${spd.programme.code} · ${spd.programme.name}`} back={back}
        actions={(spd.editable || spd.deletable) && <>
          {spd.editable && <Grid item>
            <Button variant="outlined" color="primary" startIcon={<Edit />} onClick={() => setEditing(true)}>Edit</Button>
          </Grid>}
          {spd.deletable && <Grid item>
            <Button variant="outlined" startIcon={<Delete />} style={{ color: '#c62828', borderColor: '#ef9a9a' }}
              onClick={() => setDeleting(true)}>Delete</Button>
          </Grid>}
        </>}>
        <Notice error={actionError} notice={notice} />
        <Grid container spacing={2}>
          <Fact label="Location">{spd.place.slice(0, 3).join(', ')}</Fact>
          <Fact label="Period">{formatPeriod(spd.start_date, spd.end_date)}</Fact>
          <Fact label="Programme households here">{spd.available_households.toLocaleString()}</Fact>
        </Grid>
        <FlowStepper step={spd.step} captions={captions(spd)} />
      </Section>
      <Paper className={classes.paper}>
        <Tabs value={current} onChange={(_, next) => setTab(next)} indicatorColor="primary" textColor="primary"
          style={{ borderBottom: '1px solid rgba(0,0,0,0.12)' }}>
          <Tab value="details" label="Subproject" />
          <Tab value="participants" label={`Participants (${(spd.participants || 0).toLocaleString()})`} />
          <Tab value="musters" label={`Muster rolls (${spd.muster_rolls.length})`} />
          <Tab value="history" label="History" />
        </Tabs>
        <div className={classes.body}>
          {current === 'details' && <Details request={request} spd={spd} onChanged={load} onEdit={() => setEditing(true)} />}
          {current === 'participants' && <SubprojectParticipants request={request} spd={spd} onChanged={load} />}
          {current === 'musters' && <MusterRolls request={request} spd={spd} onChanged={load}
            openMuster={(roll) => historyPush(modulesManager, history, ROUTE_REF_MUSTER_ROLL, [roll.id])} />}
          {current === 'history' && <EventHistory events={spd.events} />}
        </div>
      </Paper>
      <Typography variant="caption" color="textSecondary" style={{ display: 'block', margin: '0 16px' }}>
        Captured {formatDate(spd.created_at)}.
        {spd.status === 'APPROVED' && ' Approved subprojects cannot be edited or deleted: their participants and attendance depend on them.'}
      </Typography>
      <CaptureSubprojectDialog request={request} open={editing} spd={spd} programmes={[spd.programme]}
        onClose={() => setEditing(false)}
        onCaptured={async () => {
          setEditing(false); setTab('details');
          setNotice('The subproject was saved and sent to review.');
          await load();
        }} />
      <Confirm open={deleting} title={`Delete ${spd.name}?`} confirm="Delete subproject" busy={busy}
        onCancel={() => setDeleting(false)} onConfirm={remove}>
        It is removed with its review so far; its history stays in the audit log. This cannot be undone.
      </Confirm>
    </>}
  </div>;
}
