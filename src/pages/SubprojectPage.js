/* eslint-disable camelcase */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button, CircularProgress, Grid, MenuItem, Paper, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField,
  Typography,
} from '@material-ui/core';
import {
  Helmet, historyPush, useHistory, useModulesManager,
} from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import SubprojectParticipants from '../components/SubprojectParticipants';
import {
  Confirm, Fact, FlowStepper, Notice, ReturnedNote, ReviewActions, STATUS, Section, StatusChip, formatDate,
  formatDateTime, formatMoney, formatMonth, formatPeriod, plural, pwpMessage, useStyles,
} from '../components/pwpUi';
import { ROUTE_REF_SUBPROJECTS, ROUTE_WORKSPACE } from '../constants';

/*
 * One subproject (SPD) and its four steps: PAA and TMU approve the subproject; a facilitator registers its
 * participants from the programme's households at its location; PAA and TMU approve that list; then monthly muster
 * rolls record attendance. The step tracker and the tab opened first follow where the subproject is.
 */

const SPD = `query PwpSpd($id: UUID!) { pwpSpd(spdId: $id) }`;
const SECTORS = `query PwpSectors { pwpSectors }`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;
const TAB_FOR_STEP = { 1: 'details', 2: 'participants', 3: 'participants', 4: 'musters' };

function captions(spd) {
  const list = spd.participant_list;
  const listStatus = list?.status;
  return [
    spd.status === 'APPROVED' ? 'PAA and TMU approved' : STATUS[spd.status]?.label,
    spd.step > 2 ? plural(spd.participants, 'participant') : listStatus === 'RETURNED' ? 'Returned for correction'
      : spd.step === 2 ? `${plural(spd.participants || 0, 'participant')} so far` : '',
    spd.step > 3 ? 'Locked' : spd.step === 3 ? STATUS[listStatus]?.label : '',
    spd.step === 4 ? plural(spd.muster_rolls.length, 'muster roll') : '',
  ];
}

function Details({ request, spd, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [values, setValues] = useState({});
  const [sectors, setSectors] = useState([]);
  useEffect(() => setValues({
    name: spd.name, sector_id: spd.sector_id, description: spd.description, budget: spd.budget,
    start_date: spd.start_date, end_date: spd.end_date,
  }), [spd]);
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
  const correcting = spd.status === 'RETURNED' && spd.permissions.capture;
  useEffect(() => {
    if (!correcting) return undefined;
    let active = true;
    request(SECTORS).then((data) => {
      if (!active) return;
      const list = data?.pwpSectors?.sectors || [];
      // a sector deactivated since capture stays selectable for this subproject
      setSectors(list.some((sector) => sector.id === spd.sector_id) ? list : [{ id: spd.sector_id, name: spd.sector }, ...list]);
    }).catch(() => {});
    return () => { active = false; };
  }, [correcting, request, spd.sector_id, spd.sector]);
  const returned = spd.status === 'RETURNED'
    ? spd.events.find((event) => event.object === 'Subproject' && event.to_status === 'RETURNED') : null;
  const field = (key, label, props = {}) => <Grid item xs={12} md={props.md || 6}>
    <TextField fullWidth variant="outlined" margin="dense" label={label} value={values[key] ?? ''}
      InputLabelProps={{ shrink: true }} onChange={(event) => setValues({ ...values, [key]: event.target.value })} {...props} />
  </Grid>;

  return <>
    <Notice error={error} notice={notice} />
    <Grid container spacing={2}>
      <Fact label="Sector">{spd.sector}</Fact>
      <Fact label="Budget">TZS {formatMoney(spd.budget)}</Fact>
      <Fact label="Captured">{spd.submitted_by} · {spd.capture_source === 'MOBILE' ? 'mobile' : 'web'}</Fact>
      <Fact label="Description" md={12}>{spd.description || '—'}</Fact>
      <Fact label="PAA approval">{spd.paa_approved_by || '—'}</Fact>
      <Fact label="TMU approval">{spd.tmu_approved_by || '—'}</Fact>
      <Fact label="Programme working PAAs">{spd.programme.paas.join('; ') || '—'}</Fact>
    </Grid>
    <div style={{ marginTop: 16 }}>
      <ReviewActions status={spd.status} permissions={spd.permissions} what="subproject" busy={busy}
        onDecide={(stage, decision, comment) => act(`${stage}_spd`, { decision, comment },
          decision === 'APPROVED' ? `Approved by ${stage.toUpperCase()}.` : 'The subproject was returned for correction.')} />
    </div>
    {correcting && <Paper variant="outlined" style={{ padding: 16, marginTop: 16 }}>
      <Typography variant="subtitle1" gutterBottom>Correct and resubmit</Typography>
      <ReturnedNote event={returned} />
      <Grid container spacing={1}>
        {field('name', 'Subproject name')}
        {field('sector_id', 'Sector', {
          select: true, children: sectors.map((sector) => <MenuItem key={sector.id} value={sector.id}>{sector.name}</MenuItem>),
        })}
        {field('description', 'Description', { md: 12, multiline: true, rows: 2 })}
        {field('start_date', 'Start date', { md: 4, type: 'date' })}
        {field('end_date', 'End date', { md: 4, type: 'date' })}
        {field('budget', 'Budget (TZS)', { md: 4, type: 'number' })}
      </Grid>
      <Typography variant="caption" color="textSecondary" display="block">
        The programme and location stay as captured.
      </Typography>
      <Button variant="contained" color="primary" style={{ marginTop: 8 }} disabled={busy}
        onClick={() => act('resubmit_spd', values, 'The subproject was resubmitted for PAA review.')}>
        Resubmit for PAA review
      </Button>
    </Paper>}
  </>;
}

function MusterRolls({ request, spd, onChanged, openMuster }) {
  const [period, setPeriod] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const listApproved = spd.participant_list?.status === 'APPROVED';
  const canCreate = listApproved && spd.permissions.capture;
  const [year, month] = period ? period.split('-').map(Number) : [];
  const create = async () => {
    setConfirming(false); setBusy(true); setError(''); setNotice('');
    try {
      await request(EXECUTE, { action: 'create_muster', data: { spd_id: spd.id, year, month } });
      setNotice(`The ${formatMonth(year, month)} muster roll is ready for attendance.`);
      setPeriod('');
      await onChanged();
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  const exists = spd.muster_rolls.some((roll) => roll.year === year && roll.month === month);

  return <>
    {!listApproved && <Typography color="textSecondary" gutterBottom>
      Muster rolls can be created once PAA and TMU have approved the participant list.
    </Typography>}
    {canCreate && <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
      <TextField type="month" variant="outlined" margin="dense" label="Attendance month" value={period}
        InputLabelProps={{ shrink: true }} inputProps={{ min: spd.start_date.slice(0, 7), max: spd.end_date.slice(0, 7) }}
        onChange={(event) => setPeriod(event.target.value)} />
      <Button variant="contained" color="primary" disabled={busy || !period || exists} onClick={() => setConfirming(true)}>
        Create muster roll
      </Button>
      {exists && <Typography variant="caption" color="textSecondary">This month already has a muster roll.</Typography>}
    </div>}
    <Notice error={error} notice={notice} />
    {!!spd.muster_rolls.length && <Table size="small">
      <TableHead><TableRow>
        <TableCell>Month</TableCell><TableCell>Status</TableCell><TableCell align="right">Days captured</TableCell>
        <TableCell align="right">Present days</TableCell><TableCell align="right">Daily wage (TZS)</TableCell>
        <TableCell>Payroll</TableCell><TableCell />
      </TableRow></TableHead>
      <TableBody>
        {spd.muster_rolls.map((roll) => <TableRow key={roll.id} hover>
          <TableCell>{formatMonth(roll.year, roll.month)}</TableCell>
          <TableCell><StatusChip status={roll.status} /></TableCell>
          <TableCell align="right">{roll.days_captured} of {roll.maximum_days}</TableCell>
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
      It takes the programme&apos;s current daily wage and working-day limits; later changes to them do not affect it.
    </Confirm>
  </>;
}

const ACTIONS = {
  capture_spd: 'Captured', resubmit_spd: 'Resubmitted', paa_spd: 'PAA decision', tmu_spd: 'TMU decision',
  save_participants: 'List saved', submit_participants: 'List submitted', paa_participants: 'PAA decision',
  tmu_participants: 'TMU decision', create_muster: 'Created', save_attendance: 'Attendance saved',
  submit_muster: 'Submitted', paa_muster: 'PAA decision', tmu_muster: 'TMU decision', generate_payroll: 'Payroll generated',
};

function History({ events }) {
  if (!events.length) return <Typography color="textSecondary">Nothing recorded yet.</Typography>;
  return <Table size="small">
    <TableHead><TableRow>
      <TableCell>When</TableCell><TableCell>What</TableCell><TableCell>Action</TableCell><TableCell>Result</TableCell>
      <TableCell>By</TableCell><TableCell>Comment</TableCell>
    </TableRow></TableHead>
    <TableBody>
      {events.map((event) => <TableRow key={event.id}>
        <TableCell style={{ whiteSpace: 'nowrap' }}>{formatDateTime(event.at)}</TableCell>
        <TableCell>{event.object}</TableCell>
        <TableCell>{ACTIONS[event.action] || event.action}</TableCell>
        <TableCell>{event.to_status ? <StatusChip status={event.to_status} /> : '—'}</TableCell>
        <TableCell>{event.by}</TableCell>
        <TableCell style={{ whiteSpace: 'pre-wrap' }}>{event.comment || '—'}</TableCell>
      </TableRow>)}
    </TableBody>
  </Table>;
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
  const load = useCallback(() => request(SPD, { id: spdId })
    .then((data) => { setSpd(data?.pwpSpd || null); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request, spdId]);
  useEffect(() => { setSpd(null); setTab(null); load(); }, [load]);
  const back = () => historyPush(modulesManager, history, ROUTE_REF_SUBPROJECTS);
  const current = tab || (spd && TAB_FOR_STEP[spd.step]) || 'details';

  return <div className={classes.page}>
    <Helmet title={spd ? `Subproject: ${spd.name}` : 'Subproject'} />
    {error && <Section title="Subproject" back={back}><Typography role="alert" color="error">{error}</Typography></Section>}
    {!error && !spd && <CircularProgress size={24} style={{ margin: 24 }} />}
    {spd && <>
      <Section title={spd.name} subtitle={`${spd.programme.code} · ${spd.programme.name}`} back={back}>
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
          {current === 'details' && <Details request={request} spd={spd} onChanged={load} />}
          {current === 'participants' && <SubprojectParticipants request={request} spd={spd} onChanged={load} />}
          {current === 'musters' && <MusterRolls request={request} spd={spd} onChanged={load}
            openMuster={(roll) => history.push(`/${ROUTE_WORKSPACE}?programme=${spd.programme.id}&spd=${spd.id}&muster=${roll.id}`)} />}
          {current === 'history' && <History events={spd.events} />}
        </div>
      </Paper>
      <Typography variant="caption" color="textSecondary" style={{ display: 'block', margin: '0 16px' }}>
        Captured {formatDate(spd.created_at)}.
      </Typography>
    </>}
  </div>;
}
