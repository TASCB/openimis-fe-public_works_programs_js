/* eslint-disable camelcase */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button, Checkbox, Chip, CircularProgress, Paper, Table, TableBody, TableCell, TableHead, TablePagination, TableRow,
  TextField, Typography,
} from '@material-ui/core';
import {
  Confirm, Notice, ReturnedNote, ReviewActions, StatusChip, formatDate, personName, pwpMessage, signatures, useT,
} from './pwpUi';
import { roleLabel } from './PwpHouseholdRegistration';
import { ChangeDialog, MemberSpan, ParticipantChanges } from './ParticipantChanges';

/*
 * Step 2 and 3 of a subproject: pick who works on it from the programme's registered households at its location
 * (households are inherited from the programme, nothing is fetched from the registry), save the list, submit it,
 * and PAA then TMU approve it. Once approved the list is locked and muster rolls can be created.
 */

const CANDIDATES = `query PwpSpdCandidates($id: UUID!, $search: String, $first: Int, $offset: Int) {
  pwpSpdCandidates(spdId: $id, search: $search, first: $first, offset: $offset)
}`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;
const PAGE_SIZES = [10, 25, 50, 100];
const GENDER = { F: 'Female', M: 'Male' };

/** The saved list as {enrollment id: Set of member ids}. */
const fromList = (participantList) => new Map((participantList?.households || []).map(
  (household) => [household.enrollment_id, new Set(household.members.map((member) => member.id))],
));
const countMembers = (selection) => [...selection.values()].reduce((sum, members) => sum + members.size, 0);
const sameSelection = (a, b) => a.size === b.size && [...a].every(([key, members]) => {
  const other = b.get(key);
  return other && other.size === members.size && [...members].every((id) => other.has(id));
});

/** Why a member cannot be ticked, or null. */
function whyNot(member, t) {
  if (member.busy) return t('Works on {name}', { name: member.busy });
  if (member.disabled) return t('Recorded disability');
  if (member.age == null) return t('No date of birth');
  if (!member.able) return t('Aged {age} at start', { age: member.age });
  return null;
}

/** "Female · 34 yrs · Son" */
export function useMemberFacts() {
  const t = useT();
  return (member, withRole = true) => [
    GENDER[member.gender] ? t(GENDER[member.gender]) : null,
    member.age == null ? null : t('{age} yrs', { age: member.age }),
    withRole && member.role ? t(roleLabel(member.role)) : null,
  ].filter(Boolean).join(' · ');
}

function Place({ place }) {
  const [village, ward, district] = place || [];
  return <>
    <Typography variant="body2">{village}</Typography>
    <Typography variant="caption" color="textSecondary">{[ward, district].filter(Boolean).join(', ')}</Typography>
  </>;
}

/** Programme households at the subproject's location, with a tick per member who can work. */
function Candidates({
  request, spd, selection, onChange,
}) {
  const t = useT();
  const facts = useMemberFacts();
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [list, setList] = useState({
    loading: true, error: '', total: 0, rows: [],
  });
  const latest = useRef(0);
  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchText.trim()); setPage(0); }, 400);
    return () => clearTimeout(timer);
  }, [searchText]);
  useEffect(() => {
    const call = ++latest.current;
    setList((old) => ({ ...old, loading: true, error: '' }));
    request(CANDIDATES, {
      id: spd.id, search: search || null, first: pageSize, offset: page * pageSize,
    }).then((data) => {
      if (call !== latest.current) return;
      const result = data?.pwpSpdCandidates || {};
      setList({
        loading: false, error: '', total: result.total_count || 0, rows: result.households || [],
      });
    }).catch((failure) => {
      if (call === latest.current) {
        setList({
          loading: false, error: pwpMessage(failure.message), total: 0, rows: [],
        });
      }
    });
  }, [request, spd.id, search, page, pageSize]);

  const workable = (household) => household.members.filter((member) => !whyNot(member, t));
  const setHousehold = (household, memberIds) => {
    const next = new Map(selection);
    if (memberIds.size) next.set(household.enrollment_id, memberIds); else next.delete(household.enrollment_id);
    onChange(next);
  };
  const toggleMember = (household, member, checked) => {
    const members = new Set(selection.get(household.enrollment_id) || []);
    if (checked) members.add(member.id); else members.delete(member.id);
    setHousehold(household, members);
  };

  return <>
    <TextField label={t('Search household code or member name')} value={searchText} style={{ minWidth: 360 }}
      onChange={(event) => setSearchText(event.target.value)} InputLabelProps={{ shrink: true }} />
    {list.error && <Typography role="alert" color="error" style={{ marginTop: 8 }}>{list.error}</Typography>}
    <div style={{ overflowX: 'auto', marginTop: 16 }}>
      <Table size="small">
        <TableHead><TableRow>
          <TableCell padding="checkbox" />
          <TableCell>{t('Household')}</TableCell><TableCell>{t('Village')}</TableCell>
          <TableCell>{t('Members (tick who works)')}</TableCell>
        </TableRow></TableHead>
        <TableBody>
          {list.loading && !list.rows.length && <TableRow><TableCell colSpan={4} align="center">
            <CircularProgress size={24} />
          </TableCell></TableRow>}
          {!list.loading && !list.rows.length && <TableRow><TableCell colSpan={4} align="center">
            <Typography color="textSecondary">
              {search ? t('No household matches this search.')
                : t('The programme has no active registered households at this location.')}
            </Typography>
          </TableCell></TableRow>}
          {list.rows.map((household) => {
            const able = workable(household);
            const chosen = selection.get(household.enrollment_id) || new Set();
            const ticked = able.filter((member) => chosen.has(member.id)).length;
            return <TableRow key={household.enrollment_id} hover selected={chosen.size > 0}
              style={{ opacity: list.loading ? 0.6 : 1, verticalAlign: 'top' }}>
              <TableCell padding="checkbox">
                <Checkbox color="primary" disabled={!able.length} checked={!!able.length && ticked === able.length}
                  indeterminate={ticked > 0 && ticked < able.length}
                  inputProps={{ 'aria-label': t('Select every eligible member of household {code}', { code: household.code }) }}
                  onChange={(event) => setHousehold(household,
                    new Set(event.target.checked ? able.map((member) => member.id) : []))} />
              </TableCell>
              <TableCell>
                <Typography variant="body2" style={{ fontWeight: 600 }}>{household.code}</Typography>
                {household.head && <Typography variant="caption" color="textSecondary">
                  {t('Head: {name}', { name: household.head })}
                </Typography>}
              </TableCell>
              <TableCell><Place place={household.place} /></TableCell>
              <TableCell>
                {household.members.map((member) => {
                  const reason = whyNot(member, t);
                  return <div key={member.id} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Checkbox size="small" color="primary" style={{ padding: 4 }} disabled={!!reason}
                      checked={chosen.has(member.id)} inputProps={{ 'aria-label': t('Select {name}', { name: personName(member) }) }}
                      onChange={(event) => toggleMember(household, member, event.target.checked)} />
                    <Typography variant="body2" color={reason ? 'textSecondary' : 'textPrimary'}>{personName(member)}</Typography>
                    <Typography variant="caption" color="textSecondary">
                      {facts(member)}
                    </Typography>
                    {reason && <Chip size="small" variant="outlined" label={reason} />}
                  </div>;
                })}
              </TableCell>
            </TableRow>;
          })}
        </TableBody>
      </Table>
    </div>
    <TablePagination component="div" count={list.total} page={page} rowsPerPage={pageSize}
      rowsPerPageOptions={PAGE_SIZES} onChangePage={(_, next) => setPage(next)}
      onChangeRowsPerPage={(event) => { setPageSize(Number(event.target.value)); setPage(0); }} />
  </>;
}

/** The saved participants, read-only: during review and once approved. */
export function ParticipantTable({ households, onChange }) {
  const t = useT();
  const facts = useMemberFacts();
  if (!households?.length) return <Typography color="textSecondary">{t('No participants registered.')}</Typography>;
  return <div style={{ overflowX: 'auto' }}>
    <Table size="small">
      <TableHead><TableRow>
        <TableCell>{t('Household')}</TableCell><TableCell>{t('Village')}</TableCell><TableCell>{t('Participants')}</TableCell>
      </TableRow></TableHead>
      <TableBody>
        {households.map((household) => <TableRow key={household.enrollment_id} style={{ verticalAlign: 'top' }}>
          <TableCell><Typography variant="body2" style={{ fontWeight: 600 }}>{household.code}</Typography></TableCell>
          <TableCell><Place place={household.place} /></TableCell>
          <TableCell>{household.members.map((member) => <div key={member.id}
            style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '2px 0' }}>
            <Typography variant="body2" style={member.exited_on ? { textDecoration: 'line-through', color: '#9e9e9e' } : undefined}>
              {personName(member)}
              <Typography component="span" variant="caption" color="textSecondary">
                {' '}{facts(member, false)}
              </Typography>
            </Typography>
            <MemberSpan member={member} />
            {onChange && !member.exited_on && !member.change_pending && <Button size="small" color="primary"
              onClick={() => onChange(member)}>{t('Exit or replace')}</Button>}
          </div>)}</TableCell>
        </TableRow>)}
      </TableBody>
    </Table>
  </div>;
}

export default function SubprojectParticipants({ request, spd, onChanged }) {
  const t = useT();
  const participantList = spd.participant_list;
  const status = participantList?.status || null;
  const editable = spd.status === 'APPROVED' && (!status || ['DRAFT', 'RETURNED'].includes(status));
  const canEdit = editable && spd.permissions.capture;
  const saved = useMemo(() => fromList(participantList), [participantList]);
  const [selection, setSelection] = useState(saved);
  const [confirming, setConfirming] = useState(false);
  const [leaving, setLeaving] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => setSelection(saved), [saved]);
  const dirty = !sameSelection(selection, saved);
  const members = countMembers(selection);
  const returned = status === 'RETURNED'
    ? spd.events.find((event) => event.object === 'Participant list' && event.to_status === 'RETURNED') : null;

  const act = async (action, data, message) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await request(EXECUTE, { action, data: { spd_id: spd.id, ...data } });
      setNotice(message);
      await onChanged();
      return true;
    } catch (failure) {
      setError(pwpMessage(failure.message));
      return false;
    } finally { setBusy(false); }
  };
  const save = () => act('save_participants', {
    selections: [...selection].map(([enrollment_id, ids]) => ({ enrollment_id, member_ids: [...ids] })),
  }, t('The list was saved with {count, plural, one {# participant} other {# participants}}.', { count: members }));

  if (spd.status !== 'APPROVED') {
    return <Typography color="textSecondary">
      {t('Participants are registered once the subproject is approved.')}
    </Typography>;
  }

  return <>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      {t('Households come from {programme}: its {count, plural, one {# active registered household} other {# active registered households}} at {place}. Tick the members who will work on this subproject: they must be aged 18–65 on {start} with no recorded disability, and not work on another subproject at the same time.', {
        programme: `${spd.programme.code} · ${spd.programme.name}`, count: spd.available_households,
        place: spd.place.slice(0, 2).join(', '), start: formatDate(spd.start_date),
      })}
    </Typography>
    <Paper variant="outlined" style={{
      display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12,
      padding: '8px 16px', margin: '16px 0', background: 'rgba(0,0,0,0.02)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <StatusChip status={status || 'NONE'} />
        <Typography variant="body2" role="status">
          {t('{participants, plural, one {# participant} other {# participants}} from {households, plural, one {# household} other {# households}}', { participants: members, households: selection.size })}
          {canEdit && dirty && <span style={{ color: '#f57c00' }}> · {t('unsaved changes')}</span>}
        </Typography>
      </div>
      {canEdit && <div style={{ display: 'flex', gap: 8 }}>
        {dirty && <Button disabled={busy} onClick={() => setSelection(saved)}>{t('Undo changes')}</Button>}
        <Button variant={dirty ? 'contained' : 'outlined'} color="primary" disabled={busy || !dirty} onClick={save}>
          {t('Save list')}
        </Button>
        <Button variant={dirty ? 'outlined' : 'contained'} color="primary" disabled={busy || dirty || !members}
          onClick={() => setConfirming(true)}>{t('Submit for approval')}</Button>
      </div>}
    </Paper>
    <Notice error={error} notice={notice} />
    {canEdit && <ReturnedNote event={returned} />}
    {canEdit && <Candidates request={request} spd={spd} selection={selection} onChange={setSelection} />}
    {!canEdit && <>
      {status === 'IN_REVIEW' && <div style={{ marginBottom: 16 }}>
        <ReviewActions review={participantList.review} what={t('participant list')} busy={busy}
          onDecide={(decision, comment) => act('review_participants', { decision, comment },
            decision === 'APPROVED' ? t('{step} approved.', { step: participantList.review.current.label })
              : t('The list was returned for correction.'))} />
      </div>}
      {status === 'APPROVED' && <Typography variant="body2" color="textSecondary" gutterBottom>
        {t('Approved ({signatures}). The list is locked: only these members can be marked present on the muster rolls. When someone leaves, use Exit or replace.', { signatures: signatures(participantList.review) || t('review complete') })}
      </Typography>}
      {editable && !spd.permissions.capture && <Typography variant="body2" color="textSecondary" gutterBottom>
        {t('Waiting for a facilitator to register the participants.')}
      </Typography>}
      <ParticipantTable households={participantList?.households}
        onChange={status === 'APPROVED' && spd.permissions.capture ? setLeaving : undefined} />
      {status === 'APPROVED' && <ParticipantChanges request={request} changes={participantList.changes || []}
        onDone={async (message) => { setNotice(message); await onChanged(); }} />}
    </>}
    <ChangeDialog request={request} spd={spd} member={leaving} onClose={() => setLeaving(null)}
      onDone={async (message) => { setLeaving(null); setNotice(message); await onChanged(); }} />
    <Confirm open={confirming} title={t('Submit {count, plural, one {# participant} other {# participants}} for approval?', { count: members })}
      confirm={t('Submit for approval')} busy={busy} onCancel={() => setConfirming(false)}
      onConfirm={async () => { setConfirming(false); await act('submit_participants', {}, t('The list was sent for review.')); }}>
      {t('The list goes to review and cannot be changed while it is reviewed.')}
    </Confirm>
  </>;
}
