/* eslint-disable camelcase */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button, Chip, CircularProgress, FormControlLabel, Grid, LinearProgress, Paper, Radio, RadioGroup, Tab,
  Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@material-ui/core';
import {
  Helmet, historyPush, useHistory, useModulesManager,
} from '@openimis/fe-core';
import { Print } from '@material-ui/icons';
import usePwpRequest from '../hooks/usePwpRequest';
import { printMusterRoll } from '../components/pwpPrint';
import {
  Confirm, EventHistory, Fact, Notice, ReturnedNote, ReviewActions, Section, StatusChip, formatMoney, signatures,
  formatMonth, personName, pwpMessage, useStyles, useT,
} from '../components/pwpUi';
import { ROUTE_MUSTER_ROLLS, ROUTE_REF_SUBPROJECT } from '../constants';

/*
 * One month of attendance for a subproject. Days are recorded in order (Day 1 to N): for each household on the
 * approved participant list, the member who worked or "absent", with remarks. A day is completed once every
 * household is recorded; when all days are completed the roll goes to PAA and TMU review, then to payroll.
 */

const MUSTER = `query PwpMuster($id: UUID!) { pwpMuster(musterId: $id) }`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;
const ABSENT = 'ABSENT';
const STAFF_POSITION = {
  CHAIR: 'Chair', SECRETARY: 'Secretary', TREASURER: 'Treasurer', MEMBER: 'Member',
};
const OPEN = ['DRAFT', 'RETURNED'];
/** A replacement works from the day they join, a leaving member until the day before they leave. */
const activeOn = (member, day) => !day || ((!member.joined_on || day >= member.joined_on) && (!member.exited_on || day < member.exited_on));
const shortDate = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');

/** The day a user lands on: the first one not completed, or the last one. */
const openDay = (muster) => (muster.days.find((day) => day.status !== 'COMPLETED') || muster.days[muster.days.length - 1]).number;

function DayChips({ muster, selected, onSelect }) {
  const t = useT();
  const firstOpen = muster.days.find((day) => day.status !== 'COMPLETED')?.number ?? Infinity;
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 }} role="tablist" aria-label={t('Working days')}>
    {muster.days.map((day) => {
      const locked = day.number > firstOpen;
      const done = day.status === 'COMPLETED';
      const label = `${t('Day {number}', { number: day.number })}${day.date ? ` · ${shortDate(day.date)}` : ''}`;
      return <Tooltip key={day.number} title={locked ? t('Complete Day {number} first', { number: firstOpen })
        : done ? t('{present} present, {absent} absent', { present: day.present, absent: day.absent })
          : day.status === 'CAPTURED' ? t('In progress') : t('Not started')}>
        <span><Chip size="small" clickable={!locked} disabled={locked} label={label} role="tab"
          aria-selected={selected === day.number} onClick={() => !locked && onSelect(day.number)}
          color={selected === day.number ? 'primary' : 'default'}
          variant={selected === day.number ? 'default' : 'outlined'}
          style={selected === day.number ? undefined : {
            background: done ? '#e8f5e9' : day.status === 'CAPTURED' ? '#fff3e0' : undefined,
          }} /></span>
      </Tooltip>;
    })}
  </div>;
}

/** Record one day: the date, then for each household who worked (or absent) and remarks. */
function DailyAttendance({
  request, muster, onChanged,
}) {
  const t = useT();
  const [selected, setSelected] = useState(() => openDay(muster));
  const day = muster.days.find((item) => item.number === selected);
  const [workDate, setWorkDate] = useState('');
  const [choices, setChoices] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const editable = (muster.permissions.capture || muster.permissions.lsp_capture) && OPEN.includes(muster.status)
    && !muster.payroll_id;
  // the approved committee's members and the assigned LSPs (SRS FR 3.1.11), recorded present or absent each day
  const people = muster.staff?.people || [];
  const [staffChoices, setStaffChoices] = useState({});

  useEffect(() => {
    const date = day?.date || muster.suggested_date || '';
    setWorkDate(date);
    const recorded = {};
    muster.attendance.filter((record) => record.date === day?.date).forEach((record) => {
      recorded[record.enrollment_id] = { choice: record.present ? record.worker_id : ABSENT, remarks: record.remarks };
    });
    setChoices(recorded);
    const staffRecorded = {};
    (muster.staff?.attendance || []).filter((record) => record.date === day?.date).forEach((record) => {
      staffRecorded[record.individual_id] = { present: record.present, remarks: record.remarks };
    });
    setStaffChoices(staffRecorded);
    setError('');
  }, [muster, day]);

  // households with someone working on the chosen date; the others are shown but not recorded
  const households = muster.households.filter((household) => household.members.some((member) => activeOn(member, workDate)));
  const idle = muster.households.filter((household) => !households.includes(household));
  const recordedCount = households.filter((household) => choices[household.enrollment_id]?.choice).length;
  const presentCount = households.filter((household) => (choices[household.enrollment_id]?.choice || ABSENT) !== ABSENT).length;
  const staffRecordedCount = people.filter((person) => typeof staffChoices[person.id]?.present === 'boolean').length;
  const setStaff = (id, change) => setStaffChoices((old) => ({ ...old, [id]: { ...old[id], ...change } }));
  const set = (enrollmentId, change) => setChoices((old) => ({ ...old, [enrollmentId]: { ...old[enrollmentId], ...change } }));
  const [year, month] = [muster.year, String(muster.month).padStart(2, '0')];
  const lastOfMonth = new Date(muster.year, muster.month, 0).getDate();
  const minDate = [`${year}-${month}-01`, muster.spd.start_date].sort().pop();
  const maxDate = [`${year}-${month}-${lastOfMonth}`, muster.spd.end_date, muster.today].sort()[0];

  const save = async (complete) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await request(EXECUTE, {
        action: 'save_attendance',
        data: {
          id: muster.id, day_number: selected, work_date: workDate, complete,
          entries: households.filter((household) => choices[household.enrollment_id]?.choice).map((household) => {
            const { choice, remarks } = choices[household.enrollment_id];
            return {
              enrollment_id: household.enrollment_id, present: choice !== ABSENT,
              worker_id: choice === ABSENT ? null : choice, remarks: remarks || '',
            };
          }),
          staff_entries: people.filter((person) => typeof staffChoices[person.id]?.present === 'boolean').map((person) => ({
            individual_id: person.id, present: staffChoices[person.id].present, remarks: staffChoices[person.id].remarks || '',
          })),
        },
      });
      const next = complete && selected < muster.maximum_days ? selected + 1 : selected;
      setNotice(complete
        ? `${t('Day {number} completed.', { number: selected })}${next !== selected ? ` ${t('Day {number} is open.', { number: next })}` : ''}`
        : t('Day {number} saved as in progress.', { number: selected }));
      await onChanged();
      setSelected(next);
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  const markRestAbsent = () => {
    setChoices((old) => {
      const next = { ...old };
      households.forEach((household) => {
        if (!next[household.enrollment_id]?.choice) next[household.enrollment_id] = { ...next[household.enrollment_id], choice: ABSENT };
      });
      return next;
    });
    setStaffChoices((old) => {
      const next = { ...old };
      people.forEach((person) => {
        if (typeof next[person.id]?.present !== 'boolean') next[person.id] = { ...next[person.id], present: false };
      });
      return next;
    });
  };

  if (!muster.households.length) return <Typography color="textSecondary">{t('The participant list has no active households.')}</Typography>;
  return <>
    <DayChips muster={muster} selected={selected} onSelect={(number) => { setNotice(''); setSelected(number); }} />
    <Grid container spacing={2} alignItems="center">
      <Grid item>
        <TextField type="date" variant="outlined" margin="dense" label={t('Date of Day {number}', { number: selected })} value={workDate}
          InputLabelProps={{ shrink: true }} inputProps={{ min: minDate, max: maxDate }} disabled={!editable}
          onChange={(event) => setWorkDate(event.target.value)} />
      </Grid>
      <Grid item>
        <Typography variant="body2" color="textSecondary">
          {day?.status === 'COMPLETED' ? t('Completed') : day?.status === 'CAPTURED' ? t('In progress') : t('Not started')}
          {' · '}{t('{recorded} of {count, plural, one {# household} other {# households}} recorded · {present} present', {
            recorded: recordedCount, count: households.length, present: presentCount,
          })}
        </Typography>
      </Grid>
    </Grid>
    <Notice error={error} notice={notice} />
    <div style={{ overflowX: 'auto', marginTop: 8 }}>
      <Table size="small">
        <TableHead><TableRow>
          <TableCell>{t('Household')}</TableCell><TableCell>{t('Who worked')}</TableCell>
          <TableCell style={{ width: 260 }}>{t('Remarks')}</TableCell>
        </TableRow></TableHead>
        <TableBody>
          {households.map((household) => {
            const entry = choices[household.enrollment_id] || {};
            return <TableRow key={household.enrollment_id} style={{ verticalAlign: 'top' }}
              selected={!entry.choice && editable && recordedCount > 0}>
              <TableCell>
                <Typography variant="body2" style={{ fontWeight: 600 }}>{household.code}</Typography>
                <Typography variant="caption" color="textSecondary">{household.place?.[0]}</Typography>
              </TableCell>
              <TableCell>
                <RadioGroup row value={entry.choice || ''} onChange={(event) => set(household.enrollment_id, { choice: event.target.value })}>
                  {household.members.filter((member) => activeOn(member, workDate)).map((member) => {
                    const full = member.days_month >= muster.maximum_monthly_days || member.days_total >= muster.maximum_total_days;
                    const mine = entry.choice === member.id;
                    return <FormControlLabel key={member.id} value={member.id} disabled={!editable || (full && !mine)}
                      control={<Radio color="primary" size="small" />}
                      label={<span>{personName(member)}<Typography component="span" variant="caption" color="textSecondary">
                        {' '}({full && !mine
                          ? t('{done}/{limit} this month, limit reached', { done: member.days_month, limit: muster.maximum_monthly_days })
                          : t('{done}/{limit} this month', { done: member.days_month, limit: muster.maximum_monthly_days })})
                      </Typography></span>} />;
                  })}
                  <FormControlLabel value={ABSENT} disabled={!editable} control={<Radio size="small" />} label={t('Absent')} />
                </RadioGroup>
              </TableCell>
              <TableCell>
                <TextField fullWidth size="small" placeholder={t('Optional')} value={entry.remarks || ''} disabled={!editable}
                  inputProps={{ maxLength: 1000, 'aria-label': t('Remarks for {code}', { code: household.code }) }}
                  onChange={(event) => set(household.enrollment_id, { remarks: event.target.value })} />
              </TableCell>
            </TableRow>;
          })}
          {idle.map((household) => <TableRow key={household.enrollment_id} style={{ opacity: 0.6 }}>
            <TableCell>
              <Typography variant="body2" style={{ fontWeight: 600 }}>{household.code}</Typography>
              <Typography variant="caption" color="textSecondary">{household.place?.[0]}</Typography>
            </TableCell>
            <TableCell colSpan={2}>
              <Typography variant="body2" color="textSecondary">{t('No participant of this household works on this date.')}</Typography>
            </TableCell>
          </TableRow>)}
        </TableBody>
      </Table>
    </div>
    {!!people.length && <div style={{ overflowX: 'auto', marginTop: 16 }}>
      <Typography variant="subtitle2" gutterBottom>
        {t('Committee and LSPs')} · {t('{recorded} of {count} recorded', { recorded: staffRecordedCount, count: people.length })}
      </Typography>
      <Table size="small">
        <TableHead><TableRow>
          <TableCell>{t('Name')}</TableCell><TableCell>{t('Role')}</TableCell><TableCell>{t('Attendance')}</TableCell>
          <TableCell style={{ width: 260 }}>{t('Remarks')}</TableCell>
        </TableRow></TableHead>
        <TableBody>
          {people.map((person) => {
            const entry = staffChoices[person.id] || {};
            const value = typeof entry.present === 'boolean' ? String(entry.present) : '';
            return <TableRow key={person.id} selected={!value && editable && staffRecordedCount > 0}>
              <TableCell style={{ whiteSpace: 'nowrap' }}>{personName(person)}</TableCell>
              <TableCell>{person.kind === 'LSP' ? t('LSP') : `${t('CMC')} · ${t(STAFF_POSITION[person.position] || 'Member')}`}</TableCell>
              <TableCell>
                <RadioGroup row value={value} onChange={(event) => setStaff(person.id, { present: event.target.value === 'true' })}>
                  <FormControlLabel value="true" disabled={!editable} control={<Radio color="primary" size="small" />} label={t('Present')} />
                  <FormControlLabel value="false" disabled={!editable} control={<Radio size="small" />} label={t('Absent')} />
                </RadioGroup>
              </TableCell>
              <TableCell>
                <TextField fullWidth size="small" placeholder={t('Optional')} value={entry.remarks || ''} disabled={!editable}
                  inputProps={{ maxLength: 1000, 'aria-label': t('Remarks for {code}', { code: personName(person) }) }}
                  onChange={(event) => setStaff(person.id, { remarks: event.target.value })} />
              </TableCell>
            </TableRow>;
          })}
        </TableBody>
      </Table>
    </div>}
    {editable && <Paper variant="outlined" style={{
      display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12,
      padding: '8px 16px', marginTop: 16, background: 'rgba(0,0,0,0.02)',
    }}>
      <Button disabled={busy || (recordedCount === households.length && staffRecordedCount === people.length)}
        onClick={markRestAbsent}>{t('Mark the rest absent')}</Button>
      <div style={{ display: 'flex', gap: 8 }}>
        <Button variant="outlined" color="primary" disabled={busy || !workDate || !(recordedCount + staffRecordedCount)}
          onClick={() => save(false)}>
          {t('Save progress')}
        </Button>
        <Button variant="contained" color="primary"
          disabled={busy || !workDate || recordedCount < households.length || staffRecordedCount < people.length}
          onClick={() => save(true)}>{day?.status === 'COMPLETED' ? t('Save Day {number}', { number: selected })
            : t('Complete Day {number}', { number: selected })}</Button>
      </div>
    </Paper>}
    {!editable && OPEN.includes(muster.status) && !muster.permissions.capture && !muster.permissions.lsp_capture && <Typography color="textSecondary" style={{ marginTop: 12 }}>
      {t('Waiting for a facilitator to record attendance.')}
    </Typography>}
  </>;
}

/** Every listed member against every day: who worked when, and what it comes to. */
function AttendanceGrid({ muster }) {
  const t = useT();
  const byDate = useMemo(() => {
    const result = {};
    muster.attendance.forEach((record) => { result[`${record.date}|${record.enrollment_id}`] = record; });
    return result;
  }, [muster]);
  const staffByDate = useMemo(() => {
    const result = {};
    (muster.staff?.attendance || []).forEach((record) => { result[`${record.date}|${record.individual_id}`] = record; });
    return result;
  }, [muster]);
  const days = muster.days.filter((day) => day.date);
  if (!days.length) return <Typography color="textSecondary">{t('No day recorded yet.')}</Typography>;
  return <div style={{ overflowX: 'auto' }}>
    <Table size="small">
      <TableHead><TableRow>
        <TableCell>{t('Household')}</TableCell><TableCell>{t('Member')}</TableCell>
        {days.map((day) => <TableCell key={day.number} align="center" style={{ whiteSpace: 'nowrap' }}>
          {t('D{number}', { number: day.number })}<Typography variant="caption" display="block" color="textSecondary">{shortDate(day.date)}</Typography>
        </TableCell>)}
        <TableCell align="right">{t('Days')}</TableCell><TableCell align="right">TZS</TableCell>
      </TableRow></TableHead>
      <TableBody>
        {muster.households.flatMap((household) => household.members.map((member, index) => {
          const worked = days.filter((day) => byDate[`${day.date}|${household.enrollment_id}`]?.worker_id === member.id).length;
          return <TableRow key={`${household.enrollment_id}-${member.id}`}>
            <TableCell>{index === 0 ? household.code : ''}</TableCell>
            <TableCell style={{ whiteSpace: 'nowrap' }}>{personName(member)}</TableCell>
            {days.map((day) => {
              const record = byDate[`${day.date}|${household.enrollment_id}`];
              const mark = !record ? '' : record.worker_id === member.id ? '✓' : record.present ? '' : '–';
              return <TableCell key={day.number} align="center" title={record?.remarks || undefined}
                style={{ color: mark === '✓' ? '#2e7d32' : '#9e9e9e', fontWeight: mark === '✓' ? 600 : 400 }}>{mark}</TableCell>;
            })}
            <TableCell align="right">{worked}</TableCell>
            <TableCell align="right">{formatMoney(worked * Number(muster.daily_wage))}</TableCell>
          </TableRow>;
        }))}
        {(muster.staff?.people || []).map((person, index) => {
          const marks = days.map((day) => staffByDate[`${day.date}|${person.id}`]);
          const worked = marks.filter((record) => record?.present).length;
          const rate = person.kind === 'LSP' ? muster.staff.lsp_daily_wage : muster.staff.cmc_daily_wage;
          return <TableRow key={`staff-${person.id}`} style={index === 0 ? { borderTop: '2px solid rgba(0,0,0,0.12)' } : undefined}>
            <TableCell>{person.kind === 'LSP' ? t('LSP') : t('CMC')}</TableCell>
            <TableCell style={{ whiteSpace: 'nowrap' }}>{personName(person)}</TableCell>
            {marks.map((record, i) => <TableCell key={days[i].number} align="center" title={record?.remarks || undefined}
              style={{ color: record?.present ? '#2e7d32' : '#9e9e9e', fontWeight: record?.present ? 600 : 400 }}>
              {!record ? '' : record.present ? '✓' : '–'}</TableCell>)}
            <TableCell align="right">{worked}</TableCell>
            <TableCell align="right">{rate == null ? '—' : formatMoney(worked * Number(rate))}</TableCell>
          </TableRow>;
        })}
      </TableBody>
    </Table>
    <Typography variant="caption" color="textSecondary">{t('✓ worked · – household absent · hover a mark to see remarks')}</Typography>
  </div>;
}

function ReviewAndPayroll({
  request, muster, onChanged, openPayrolls,
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirming, setConfirming] = useState(false);
  const act = async (action, data, message) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await request(EXECUTE, { action, data: { id: muster.id, ...data } });
      setNotice(message);
      await onChanged();
      return true;
    } catch (failure) {
      setError(pwpMessage(failure.message));
      return false;
    } finally { setBusy(false); }
  };
  const remaining = muster.maximum_days - muster.completed_days;
  const returned = muster.status === 'RETURNED' ? muster.events.find((event) => event.to_status === 'RETURNED') : null;
  const period = `${muster.region?.name || t('region')} ${formatMonth(muster.year, muster.month)}`;

  return <>
    <Notice error={error} notice={notice} />
    {OPEN.includes(muster.status) && <>
      <ReturnedNote event={returned} />
      <Typography variant="body2" gutterBottom>
        {remaining > 0
          ? t('{count, plural, one {# working day} other {# working days}} still to complete before the muster roll can be submitted.', { count: remaining })
          : t('Every working day is completed. Submit the muster roll for review.')}
      </Typography>
      {muster.permissions.capture && <Button variant="contained" color="primary" disabled={busy || remaining > 0}
        onClick={() => setConfirming(true)}>{t('Submit for approval')}</Button>}
    </>}
    {muster.status === 'IN_REVIEW' && <ReviewActions review={muster.review} what={t('muster roll')} busy={busy}
      onDecide={(decision, comment) => act('review_muster', { decision, comment },
        decision === 'APPROVED' ? t('{step} approved.', { step: muster.review.current.label })
          : t('The muster roll was returned for correction.'))} />}
    {muster.status === 'APPROVED' && <>
      <Typography variant="body2" gutterBottom>
        {t('Approved ({signatures}). Attendance is locked.', { signatures: signatures(muster.review) || t('review complete') })}
      </Typography>
      <Paper variant="outlined" style={{ padding: 12, marginTop: 8 }}>
        {muster.payroll ? <>
          <Typography variant="body2"><strong>{t('Payroll')}:</strong> {muster.payroll.name} · {muster.payroll.status}</Typography>
          <Typography variant="caption" color="textSecondary">
            {t('It pays this muster roll with every other {period} muster roll of the programme. Continue under Payments for its approval, payment and reconciliation.', { period })}
          </Typography>
        </> : <>
          <Typography variant="body2">
            {t('This muster roll will be paid in the {period} payroll, with every other muster roll of the programme in that region and month, once they are all approved: TZS {amount} from this roll.', { period, amount: formatMoney(muster.amount) })}
          </Typography>
          <Button size="small" color="primary" style={{ marginTop: 4 }} onClick={openPayrolls}>{t('Open payrolls')}</Button>
        </>}
      </Paper>
    </>}
    <Confirm open={confirming} title={t('Submit the muster roll for approval?')} confirm={t('Submit for approval')}
      busy={busy} onCancel={() => setConfirming(false)}
      onConfirm={async () => { setConfirming(false); await act('submit_muster', {}, t('The muster roll was sent for review.')); }}>
      {t('Attendance is locked while it is reviewed.')}
    </Confirm>
  </>;
}

export default function MusterRollPage({ match }) {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_MUSTER');
  const modulesManager = useModulesManager();
  const history = useHistory();
  const musterId = match?.params?.muster_uuid;
  const [muster, setMuster] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(null);
  const load = useCallback(() => request(MUSTER, { id: musterId })
    .then((data) => { setMuster(data?.pwpMuster || null); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request, musterId]);
  useEffect(() => { setMuster(null); setTab(null); load(); }, [load]);
  const back = () => (muster
    ? historyPush(modulesManager, history, ROUTE_REF_SUBPROJECT, [muster.spd.id])
    : history.goBack());
  const current = tab || (muster && (OPEN.includes(muster.status) ? 'days' : 'review')) || 'days';

  return <div className={classes.page}>
    <Helmet title={muster ? `${t('Muster roll')} ${formatMonth(muster.year, muster.month)}` : t('Muster roll')} />
    {error && <Section title={t('Muster roll')} back={back}><Typography role="alert" color="error">{error}</Typography></Section>}
    {!error && !muster && <CircularProgress size={24} style={{ margin: 24 }} />}
    {muster && <>
      <Section title={`${t('Muster roll')} · ${muster.programme_month ? `${t('Month {number}', { number: muster.programme_month })} · ` : ''}${formatMonth(muster.year, muster.month)}`}
        subtitle={`${muster.spd.name} · ${muster.spd.programme.code} · ${muster.spd.place.slice(0, 2).join(', ')}`} back={back}
        actions={<Grid item><Button variant="outlined" startIcon={<Print />} disabled={!muster.days.some((day) => day.date)}
          onClick={() => printMusterRoll(muster, t)}>{t('Print')}</Button></Grid>}>
        <Grid container spacing={2}>
          <Fact label={t('Status')} md={3}><StatusChip status={muster.status} /></Fact>
          <Fact label={t('Working days')} md={3}>
            {t('{done} of {total} completed', { done: muster.completed_days, total: muster.maximum_days })}
            <LinearProgress variant="determinate" value={(100 * muster.completed_days) / muster.maximum_days}
              style={{ marginTop: 6, maxWidth: 220 }} />
          </Fact>
          <Fact label={t('Present days · amount')} md={3}>
            {muster.present_days.toLocaleString()} · TZS {formatMoney(muster.amount)}
          </Fact>
          {!!muster.staff?.people?.length && <Fact label={t('Committee and LSPs · amount')} md={3}>
            {['CMC', 'LSP'].map((kind) => `${kind} ${muster.staff.totals[kind].present_days} · TZS ${muster.staff.totals[kind].amount == null ? '—' : formatMoney(muster.staff.totals[kind].amount)}`).join(' · ')}
          </Fact>}
          <Fact label={t('Daily wage · limits per member')} md={3}>
            TZS {formatMoney(muster.daily_wage)} · {t('{month} days a month, {total} in all', { month: muster.maximum_monthly_days, total: muster.maximum_total_days })}
          </Fact>
        </Grid>
      </Section>
      <Paper className={classes.paper}>
        <Tabs value={current} onChange={(_, next) => setTab(next)} indicatorColor="primary" textColor="primary"
          style={{ borderBottom: '1px solid rgba(0,0,0,0.12)' }}>
          <Tab value="days" label={t('Daily attendance')} />
          <Tab value="grid" label={t('Attendance grid')} />
          <Tab value="review" label={t('Review & payroll')} />
          <Tab value="history" label={t('History')} />
        </Tabs>
        <div className={classes.body}>
          {current === 'days' && <DailyAttendance request={request} muster={muster} onChanged={load} />}
          {current === 'grid' && <AttendanceGrid muster={muster} />}
          {current === 'review' && <ReviewAndPayroll request={request} muster={muster} onChanged={load}
            openPayrolls={() => history.push(`/${ROUTE_MUSTER_ROLLS}?tab=payrolls`)} />}
          {current === 'history' && <EventHistory events={muster.events} />}
        </div>
      </Paper>
    </>}
  </div>;
}
