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
import SubprojectStaff from '../components/SubprojectStaff';
import SubprojectProgress, { ImplementationChip } from '../components/SubprojectProgress';
import {
  Confirm, EventHistory, Fact, FlowStepper, Notice, ReturnedNote, ReviewActions, STATUS, Section, StatusChip, formatDate,
  signatures,
  formatMoney, formatMonth, formatPeriod, pwpMessage, useStyles, useT,
} from '../components/pwpUi';
import { ROUTE_REF_EDIT_SUBPROJECT, ROUTE_REF_MUSTER_ROLL, ROUTE_REF_SUBPROJECTS } from '../constants';

/*
 * One subproject (SPD) and its four steps: PAA and TMU approve the subproject; a facilitator registers its
 * participants from the programme's households at its location; PAA and TMU approve that list; then monthly muster
 * rolls record attendance. The step tracker and the tab opened first follow where the subproject is.
 */

const SPD = `query PwpSpd($id: UUID!) { pwpSpd(spdId: $id) }`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;
const TAB_FOR_STEP = { 1: 'details', 2: 'participants', 3: 'participants', 4: 'musters' };

function captions(spd, t) {
  const list = spd.participant_list;
  const listStatus = list?.status;
  const awaiting = (review, status) => (review?.current ? t('Awaiting {step}', { step: review.current.label })
    : STATUS[status] ? t(STATUS[status].label) : '');
  const participants = (count) => t('{count, plural, one {# participant} other {# participants}}', { count: count || 0 });
  return [
    spd.status === 'APPROVED' ? t('Approved') : awaiting(spd.review, spd.status),
    spd.step > 2 ? participants(spd.participants) : listStatus === 'RETURNED' ? t('Returned for correction')
      : spd.step === 2 ? t('{participants} so far', { participants: participants(spd.participants) }) : '',
    spd.step > 3 ? t('Locked') : spd.step === 3 ? awaiting(list?.review, listStatus) : '',
    spd.step === 4 ? t('{count, plural, one {# muster roll} other {# muster rolls}}', { count: spd.muster_rolls.length }) : '',
  ];
}

function Details({
  request, spd, onChanged, onEdit,
}) {
  const t = useT();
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
        {t('Correct and send to review')}
      </Button>}
    </>}
    <Grid container spacing={2}>
      <Fact label={t('Sector')}>{spd.sector}</Fact>
      <Fact label={t('Budget')}>TZS {formatMoney(spd.budget)}</Fact>
      <Fact label={t('Captured')}>{spd.submitted_by} · {spd.capture_source === 'MOBILE' ? t('mobile') : t('web')}</Fact>
      <Fact label={t('Description')} md={12}>{spd.description || '—'}</Fact>
      <Fact label={t('Approvals')}>{signatures(spd.review) || '—'}</Fact>
      <Fact label={t('Programme working PAAs')}>{spd.programme.paas.join('; ') || '—'}</Fact>
      {(spd.sector_fields || []).map((field) => <Fact key={field.key} label={`${field.label}${field.unit ? ` (${field.unit})` : ''}`}>
        {spd.details?.[field.key] ?? '—'}
      </Fact>)}
    </Grid>
    <div style={{ marginTop: 16 }}>
      {spd.status === 'IN_REVIEW' && <ReviewActions review={spd.review} what={t('subproject')} busy={busy}
        onDecide={(decision, comment) => act('review_spd', { decision, comment },
          decision === 'APPROVED' ? t('{step} approved.', { step: spd.review.current.label })
            : t('The subproject was returned for correction.'))} />}
    </div>
  </>;
}

function MusterRolls({ spd, request, openMuster }) {
  const t = useT();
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
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  const exists = spd.muster_rolls.some((roll) => roll.year === year && roll.month === month);

  return <>
    {!listApproved && <Typography color="textSecondary" gutterBottom>
      {t('Muster rolls can be created once the participant list is approved.')}
    </Typography>}
    {canCreate && <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
      {spd.has_programme_months
        ? <TextField select margin="dense" label={t('Programme month')} value={period} style={{ minWidth: 240 }} disabled={!spd.programme_months.length}
          helperText={spd.programme_months.length ? ' ' : t('No active programme month falls within this subproject.')}
          onChange={(event) => { setPeriod(event.target.value); setWorkingDays(''); }}>
          {spd.programme_months.map((month) => <MenuItem key={month.id} value={month.period}>
            {t('Month {number}', { number: month.number })} · {formatMonth(Number(month.period.slice(0, 4)), Number(month.period.slice(5, 7)))}
          </MenuItem>)}
        </TextField>
        : <TextField type="month" margin="dense" label={t('Attendance month')} value={period}
          InputLabelProps={{ shrink: true }} inputProps={{ min: spd.start_date.slice(0, 7), max: spd.end_date.slice(0, 7) }}
          onChange={(event) => { setPeriod(event.target.value); setWorkingDays(''); }} />}
      <TextField type="number" margin="dense" label={t('Working days')} value={workingDays}
        style={{ width: 160 }} disabled={!period}
        placeholder={allowed ? String(allowed) : ''} inputProps={{ min: 1, max: allowed || 31 }}
        helperText={allowed ? t('Up to {count}', { count: allowed }) : ' '} onChange={(event) => setWorkingDays(event.target.value)} />
      <Button variant="contained" color="primary" onClick={() => setConfirming(true)}
        disabled={busy || !period || exists || (workingDays !== '' && !(Number(workingDays) >= 1 && Number(workingDays) <= allowed))}>
        {t('Create muster roll')}
      </Button>
      {exists && <Typography variant="caption" color="textSecondary">{t('This month already has a muster roll.')}</Typography>}
    </div>}
    <Notice error={error} notice={notice} />
    {!!spd.muster_rolls.length && <Table size="small">
      <TableHead><TableRow>
        <TableCell>{t('Month')}</TableCell><TableCell>{t('Status')}</TableCell><TableCell align="right">{t('Days completed')}</TableCell>
        <TableCell align="right">{t('Present days')}</TableCell><TableCell align="right">{t('Daily wage (TZS)')}</TableCell>
        <TableCell>{t('Payroll')}</TableCell><TableCell />
      </TableRow></TableHead>
      <TableBody>
        {spd.muster_rolls.map((roll) => <TableRow key={roll.id} hover>
          <TableCell>{roll.programme_month ? `${t('Month {number}', { number: roll.programme_month })} · ` : ''}{formatMonth(roll.year, roll.month)}</TableCell>
          <TableCell><StatusChip status={roll.status} /></TableCell>
          <TableCell align="right">{t('{done} of {total}', { done: roll.days_completed, total: roll.maximum_days })}</TableCell>
          <TableCell align="right">{roll.present.toLocaleString()}</TableCell>
          <TableCell align="right">{formatMoney(roll.daily_wage)}</TableCell>
          <TableCell>{roll.payroll_id ? t('Generated') : '—'}</TableCell>
          <TableCell align="right"><Button size="small" color="primary" onClick={() => openMuster(roll)}>{t('Open')}</Button></TableCell>
        </TableRow>)}
      </TableBody>
    </Table>}
    {listApproved && !spd.muster_rolls.length && <Typography color="textSecondary">{t('No muster roll yet.')}</Typography>}
    <Confirm open={confirming} title={t('Create the {month} muster roll?', { month: period ? formatMonth(year, month) : '' })}
      confirm={t('Create muster roll')} busy={busy} onCancel={() => setConfirming(false)} onConfirm={create}>
      {t("It has {count} working days and takes the daily wage in force for that month and the programme's working-day limits; later changes to them do not affect it.", { count: workingDays || allowed })}
    </Confirm>
  </>;
}

export default function SubprojectPage({ match }) {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_SUBPROJECT');
  const modulesManager = useModulesManager();
  const history = useHistory();
  const spdId = match?.params?.spd_uuid;
  const [spd, setSpd] = useState(null);
  const [error, setError] = useState('');
  // ?tab=staff (from the Committees page) opens straight on that tab
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get('tab'));
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  // back from the edit page with ?saved=1
  const [notice] = useState(() => (new URLSearchParams(window.location.search).get('saved')
    ? t('The subproject was saved and sent to review.') : ''));
  const edit = () => historyPush(modulesManager, history, ROUTE_REF_EDIT_SUBPROJECT, [spdId]);
  const [actionError, setActionError] = useState('');
  const load = useCallback(() => request(SPD, { id: spdId })
    .then((data) => { setSpd(data?.pwpSpd || null); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request, spdId]);
  useEffect(() => { setSpd(null); setTab(new URLSearchParams(window.location.search).get('tab')); load(); }, [load]);
  const back = () => historyPush(modulesManager, history, ROUTE_REF_SUBPROJECTS);
  // the Committee & LSPs tab is for those with a CMC or LSP right
  const staffTab = !!spd && ['cmc_search', 'cmc_register', 'lsp_search', 'lsp_register']
    .some((right) => spd.permissions[`staff_${right}`]);
  const current = (tab === 'staff' && !staffTab ? null : tab) || (spd && TAB_FOR_STEP[spd.step]) || 'details';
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
    <Helmet title={spd ? `${t('Subproject')}: ${spd.name}` : t('Subproject')} />
    {error && <Section title={t('Subproject')} back={back}><Typography role="alert" color="error">{error}</Typography></Section>}
    {!error && !spd && <CircularProgress size={24} style={{ margin: 24 }} />}
    {spd && <>
      <Section title={spd.name} subtitle={`${spd.programme.code} · ${spd.programme.name}`} back={back}
        actions={(spd.editable || spd.deletable) && <>
          {spd.editable && <Grid item>
            <Button variant="outlined" color="primary" startIcon={<Edit />} onClick={edit}>{t('Edit')}</Button>
          </Grid>}
          {spd.deletable && <Grid item>
            <Button variant="outlined" startIcon={<Delete />} style={{ color: '#c62828', borderColor: '#ef9a9a' }}
              onClick={() => setDeleting(true)}>{t('Delete')}</Button>
          </Grid>}
        </>}>
        <Notice error={actionError} notice={notice} />
        <Grid container spacing={2}>
          <Fact label={t('Location')}>{spd.place.slice(0, 3).join(', ')}</Fact>
          <Fact label={t('Period')}>{formatPeriod(spd.start_date, spd.end_date)}</Fact>
          <Fact label={t('Programme households here')}>{spd.available_households.toLocaleString()}</Fact>
          {spd.status === 'APPROVED' && <Fact label={t('Work')}><ImplementationChip status={spd.implementation_status} /></Fact>}
        </Grid>
        <FlowStepper step={spd.step} captions={captions(spd, t)} />
      </Section>
      <Paper className={classes.paper}>
        <Tabs value={current} onChange={(_, next) => setTab(next)} indicatorColor="primary" textColor="primary"
          style={{ borderBottom: '1px solid rgba(0,0,0,0.12)' }}>
          <Tab value="details" label={t('Subproject')} />
          <Tab value="participants" label={`${t('Participants')} (${(spd.participants || 0).toLocaleString()})`} />
          {staffTab && <Tab value="staff" label={`${t('Committee & LSPs')}${spd.cmc ? '' : ' ·'}`} />}
          <Tab value="musters" label={`${t('Muster rolls')} (${spd.muster_rolls.length})`} />
          <Tab value="progress" label={`${t('Progress & completion')}${spd.status === 'APPROVED' && !spd.progress?.has_baseline ? ' ·' : ''}`} />
          <Tab value="history" label={t('History')} />
        </Tabs>
        <div className={classes.body}>
          {current === 'details' && <Details request={request} spd={spd} onChanged={load} onEdit={edit} />}
          {current === 'participants' && <SubprojectParticipants request={request} spd={spd} onChanged={load} />}
          {current === 'staff' && <SubprojectStaff request={request} spd={spd} onChanged={load} />}
          {current === 'musters' && <MusterRolls request={request} spd={spd}
            openMuster={(roll) => historyPush(modulesManager, history, ROUTE_REF_MUSTER_ROLL, [roll.id])} />}
          {current === 'progress' && <SubprojectProgress request={request} spd={spd} onChanged={load} />}
          {current === 'history' && <EventHistory events={spd.events} />}
        </div>
      </Paper>
      <Typography variant="caption" color="textSecondary" style={{ display: 'block', margin: '0 16px' }}>
        {t('Captured {date}.', { date: formatDate(spd.created_at) })}
        {spd.status === 'APPROVED' && ` ${t('Approved subprojects cannot be edited or deleted: their participants and attendance depend on them.')}`}
      </Typography>
      <Confirm open={deleting} title={t('Delete {name}?', { name: spd.name })} confirm={t('Delete subproject')} busy={busy}
        onCancel={() => setDeleting(false)} onConfirm={remove}>
        {t('It is removed with its review so far; its history stays in the audit log. This cannot be undone.')}
      </Confirm>
    </>}
  </div>;
}
