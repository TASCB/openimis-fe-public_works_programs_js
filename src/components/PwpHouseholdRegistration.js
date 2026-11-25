/* eslint-disable camelcase */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, Grid, Paper, Tab, Table, TableBody, TableCell, TableHead, TablePagination, TableRow, Tabs, TextField,
  Typography,
} from '@material-ui/core';

/*
 * Household registration for a PWP programme: households from the registry that meet the programme's criteria
 * (in the facilitator's assigned location, within the programme's approved locations; PMT score above the
 * cut-off; a member aged 18-65 without a recorded disability), shown with their members; tick rows (or a whole
 * page) and register them in one go.
 */

export const PROGRAMME = `query PwpProgramme($id: UUID!) { pwpProgramme(programmeId: $id) }`;
const CANDIDATES = `query PwpRegistrationCandidates($id: UUID!, $search: String, $first: Int, $offset: Int) {
  pwpRegistrationCandidates(programmeId: $id, search: $search, first: $first, offset: $offset)
}`;
const PLAN_CANDIDATES = `query PwpPlanCandidates($plan: UUID!, $search: String, $first: Int, $offset: Int) {
  pwpPlanCandidates(benefitPlanId: $plan, search: $search, first: $first, offset: $offset)
}`;
const REGISTERED = `query PwpRegisteredHouseholds($id: UUID!, $search: String, $first: Int, $offset: Int) {
  pwpRegisteredHouseholds(programmeId: $id, search: $search, first: $first, offset: $offset)
}`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) {
  executePwp(action: $action, data: $data) { result }
}`;

const MAX_BATCH = 500;
const PAGE_SIZES = [10, 25, 50, 100];

/** The backend refuses with a Python list as the message: ['Household X must ...']. */
export function pwpMessage(message) {
  const match = /^\[\s*(['"])([\s\S]*)\1\s*\]$/.exec(String(message || '').trim());
  return match ? match[2].replace(/\\(['"])/g, '$1') : message;
}

/** The registry writes roles as HEAD or DAUGHTER IN LAW; show "Head", "Daughter in law". */
export function roleLabel(role) {
  const text = String(role || '').trim().replace(/[_-]+/g, ' ').toLowerCase();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

const genderLabel = (gender) => ({ F: 'Female', M: 'Male' }[gender] || '');

function Members({ members }) {
  if (!members?.length) return <Typography variant="body2" color="textSecondary">—</Typography>;
  return members.map((member) => (
    <div key={member.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, margin: '2px 0' }}>
      <Typography variant="body2" style={{ fontWeight: member.able ? 600 : 400 }}
        color={member.able ? 'textPrimary' : 'textSecondary'}>
        {[member.first_name, member.last_name].filter(Boolean).join(' ')}
      </Typography>
      <Typography variant="caption" color="textSecondary">
        {[genderLabel(member.gender), member.age == null ? null : `${member.age} yrs`, roleLabel(member.role)]
          .filter(Boolean).join(' · ')}
      </Typography>
      {member.able && <Chip size="small" color="primary" variant="outlined" label="Can work" />}
      {member.disabled && <Chip size="small" variant="outlined" label="Disability" />}
    </div>
  ));
}

function HouseholdCells({ household }) {
  const [village, ward, district] = household.place || [];
  const score = Number(household.pmt_score);
  return <>
    <TableCell>
      <Typography variant="body2" style={{ fontWeight: 600 }}>{household.code}</Typography>
      {household.head && <Typography variant="caption" color="textSecondary">Head: {household.head}</Typography>}
    </TableCell>
    <TableCell>
      <Typography variant="body2">{village}</Typography>
      <Typography variant="caption" color="textSecondary">{[ward, district].filter(Boolean).join(', ')}</Typography>
    </TableCell>
    <TableCell><Members members={household.members} /></TableCell>
    <TableCell>
      {Number.isFinite(score) ? score.toLocaleString(undefined, { maximumFractionDigits: 3 }) : household.pmt_score}
      {household.cutoff && <Typography variant="caption" color="textSecondary" display="block">
        cut-off {Number(household.cutoff)}
      </Typography>}
    </TableCell>
  </>;
}

const labels = (locations) => (locations || []).map((location) => location.label).join('; ');

/**
 * Where the signed-in facilitator registers: their assigned location (read-only, from their account) and where it
 * overlaps with the programme's approved locations; or why they cannot register.
 */
export function RegistrationArea({ area }) {
  if (!area) return null;
  return <Paper variant="outlined" style={{ padding: '10px 16px', marginBottom: 16 }}>
    <Grid container spacing={2}>
      <Grid item xs={12} md={6}>
        <Typography variant="caption" color="textSecondary" display="block">Your location</Typography>
        <Typography variant="body2" style={{ fontWeight: 600 }} data-testid="pwp-assigned-location">
          {area.assigned == null ? 'All locations (administrator)' : labels(area.assigned) || 'None assigned'}
        </Typography>
      </Grid>
      {!area.reason && <Grid item xs={12} md={6}>
        <Typography variant="caption" color="textSecondary" display="block">Registering households in</Typography>
        <Typography variant="body2">{labels(area.overlap)}</Typography>
      </Grid>}
    </Grid>
    {area.reason && <Typography role="alert" color="error" variant="body2" style={{ marginTop: 8 }}>{area.message}</Typography>}
  </Paper>;
}

/** Runs a query when its inputs change, ignoring answers that arrive after newer ones. */
function usePaged(request, query, variables, enabled, refreshKey) {
  const [state, setState] = useState({ loading: false, error: '', total: 0, rows: [] });
  const latest = useRef(0);
  const key = JSON.stringify(variables);
  useEffect(() => {
    if (!enabled) return undefined;
    const call = ++latest.current;
    setState((old) => ({ ...old, loading: true, error: '' }));
    request(query, variables).then((data) => {
      if (call !== latest.current) return;
      const result = Object.values(data || {})[0] || {};
      setState({ loading: false, error: '', total: result.total_count || 0, rows: result.households || [] });
    }).catch((failure) => {
      if (call === latest.current) setState({ loading: false, error: pwpMessage(failure.message), total: 0, rows: [] });
    });
    return undefined;
  }, [request, query, key, enabled, refreshKey]);
  return state;
}

function useDebounced(value, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/**
 * Eligible households with members, filters and bulk registration. With `benefitPlanId` it registers straight into
 * that household benefit plan (its PWP programme is set up on first use); otherwise into `programme`.
 */
export function RegisterList({ request, programme, canRegister, onRegistered, benefitPlanId, area }) {
  const [searchText, setSearchText] = useState('');
  const search = useDebounced(searchText.trim());
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [selected, setSelected] = useState(() => new Set());
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);

  // new filters start a new selection, so nobody registers ticks they can no longer see
  useEffect(() => { setPage(0); setSelected(new Set()); }, [search]);

  const filters = { search: search || null, first: pageSize, offset: page * pageSize };
  // the facilitator's own area is loaded straight away; with no area there is nothing to list
  const blocked = !area || !!area.reason;
  const fetched = usePaged(request, benefitPlanId ? PLAN_CANDIDATES : CANDIDATES,
    benefitPlanId ? { plan: benefitPlanId, ...filters } : { id: programme.id, ...filters }, !blocked, refresh);
  const list = blocked ? { loading: false, error: '', total: 0, rows: [] } : fetched;

  const selectable = list.rows.filter((row) => !row.blocked).map((row) => row.id);
  const tickedOnPage = selectable.filter((id) => selected.has(id)).length;
  const limit = Math.min(MAX_BATCH, programme.registration_remaining ?? MAX_BATCH);
  const tooMany = selected.size > limit;
  const toggle = (ids, checked) => {
    const next = new Set(selected);
    ids.forEach((id) => (checked ? next.add(id) : next.delete(id)));
    setSelected(next);
  };

  const register = async () => {
    setConfirming(false); setSaving(true); setError(''); setNotice('');
    try {
      const data = await request(EXECUTE, benefitPlanId
        ? {
          action: 'register_plan_households',
          data: { benefit_plan_id: benefitPlanId, household_ids: [...selected] },
        }
        : { action: 'register_households', data: { programme_id: programme.id, household_ids: [...selected] } });
      const registered = data?.executePwp?.result?.registered ?? selected.size;
      setNotice(`${registered} household${registered === 1 ? ' was' : 's were'} registered in ${programme.name}.`);
      setSelected(new Set());
      setRefresh((value) => value + 1);
      onRegistered();
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally {
      setSaving(false);
    }
  };

  if (blocked) return <RegistrationArea area={area} />;
  return <>
    <RegistrationArea area={area} />
    {!benefitPlanId && <TextField label="Search household code or member name" value={searchText} style={{ minWidth: 360 }}
      onChange={(event) => setSearchText(event.target.value)} InputLabelProps={{ shrink: true }} />}

    <Paper variant="outlined" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
      gap: 12, padding: '8px 16px', margin: '16px 0', background: 'rgba(0,0,0,0.02)' }}>
      <Typography variant="body2" role="status">
        {selected.size
          ? <>
            <strong>{selected.size} household{selected.size === 1 ? '' : 's'} selected</strong>{' '}
            <Button size="small" color="primary" onClick={() => setSelected(new Set())}>Clear selection</Button>
            {tooMany && <span style={{ color: '#d32f2f', marginLeft: 8 }}>Register at most {limit.toLocaleString()} at a time.</span>}
          </>
          : list.loading ? 'Searching…'
            : `${list.total.toLocaleString()} household${list.total === 1 ? '' : 's'} meet${list.total === 1 ? 's' : ''} the criteria`}
      </Typography>
      {canRegister && <Button variant="contained" color="primary" disabled={!selected.size || tooMany || saving}
        onClick={() => setConfirming(true)}>
        {saving ? 'Registering…' : selected.size ? `Register ${selected.size} household${selected.size === 1 ? '' : 's'}` : 'Register'}
      </Button>}
    </Paper>
    {notice && <Typography role="status" color="primary" gutterBottom>{notice}</Typography>}
    {(error || list.error) && <Typography role="alert" color="error" gutterBottom>{error || list.error}</Typography>}

    <div style={{ overflowX: 'auto' }}>
      <Table size="small">
        <TableHead><TableRow>
          {canRegister && <TableCell padding="checkbox">
            <Checkbox color="primary" inputProps={{ 'aria-label': 'Select every household on this page' }}
              disabled={!selectable.length} checked={!!selectable.length && tickedOnPage === selectable.length}
              indeterminate={tickedOnPage > 0 && tickedOnPage < selectable.length}
              onChange={(event) => toggle(selectable, event.target.checked)} />
          </TableCell>}
          <TableCell>Household</TableCell><TableCell>Village</TableCell><TableCell>Members</TableCell>
          <TableCell>PMT score</TableCell><TableCell>Note</TableCell>
        </TableRow></TableHead>
        <TableBody>
          {list.loading && !list.rows.length && <TableRow><TableCell colSpan={6} align="center"><CircularProgress size={24} /></TableCell></TableRow>}
          {!list.loading && !list.rows.length && <TableRow><TableCell colSpan={6} align="center">
            <Typography color="textSecondary">
              {search ? 'No household matches this search.'
                : 'No household in your area meets the criteria, or all of them are registered.'}
            </Typography>
          </TableCell></TableRow>}
          {list.rows.map((household) => (
            <TableRow key={household.id} hover selected={selected.has(household.id)} style={{ opacity: list.loading ? 0.6 : 1 }}>
              {canRegister && <TableCell padding="checkbox">
                <Checkbox color="primary" disabled={!!household.blocked} checked={selected.has(household.id)}
                  inputProps={{ 'aria-label': `Select household ${household.code}` }}
                  onChange={(event) => toggle([household.id], event.target.checked)} />
              </TableCell>}
              <HouseholdCells household={household} />
              <TableCell>{household.blocked
                && <Typography variant="caption">Already in the benefit plan as {roleLabel(household.blocked)}: resolve that first</Typography>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
    <TablePagination component="div" count={list.total} page={page} rowsPerPage={pageSize}
      rowsPerPageOptions={PAGE_SIZES} onChangePage={(_, next) => setPage(next)}
      onChangeRowsPerPage={(event) => { setPageSize(Number(event.target.value)); setPage(0); }} />

    <Dialog open={confirming} onClose={() => setConfirming(false)}>
      <DialogTitle>Register {selected.size} household{selected.size === 1 ? '' : 's'}?</DialogTitle>
      <DialogContent><DialogContentText>
        {selected.size === 1 ? 'The household joins' : `The ${selected.size} households join`} {programme.name} as active
        beneficiaries straight away.
      </DialogContentText></DialogContent>
      <DialogActions>
        <Button onClick={() => setConfirming(false)}>Cancel</Button>
        <Button color="primary" variant="contained" onClick={register}>
          Register {selected.size} household{selected.size === 1 ? '' : 's'}
        </Button>
      </DialogActions>
    </Dialog>
  </>;
}

function RegisteredList({ request, programme, refreshKey }) {
  const [searchText, setSearchText] = useState('');
  const search = useDebounced(searchText.trim());
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  useEffect(() => setPage(0), [search]);
  const list = usePaged(request, REGISTERED, {
    id: programme.id, search: search || null, first: pageSize, offset: page * pageSize,
  }, true, refreshKey);
  return <>
    <TextField label="Search household code" value={searchText} style={{ minWidth: 320 }}
      onChange={(event) => setSearchText(event.target.value)} InputLabelProps={{ shrink: true }} />
    {list.error && <Typography role="alert" color="error">{list.error}</Typography>}
    <div style={{ overflowX: 'auto', marginTop: 16 }}>
      <Table size="small">
        <TableHead><TableRow>
          <TableCell>Household</TableCell><TableCell>Village</TableCell><TableCell>Members</TableCell>
          <TableCell>PMT at registration</TableCell><TableCell>Status</TableCell><TableCell>Registered on</TableCell>
        </TableRow></TableHead>
        <TableBody>
          {!list.loading && !list.rows.length && <TableRow><TableCell colSpan={6} align="center">
            <Typography color="textSecondary">
              {search ? 'No registered household matches this search.' : 'No household has been registered in this programme yet.'}
            </Typography>
          </TableCell></TableRow>}
          {list.rows.map((household) => <TableRow key={household.id}>
            <HouseholdCells household={household} />
            <TableCell>{roleLabel(household.status)}</TableCell>
            <TableCell>{household.registered_at ? new Date(household.registered_at).toLocaleDateString() : ''}</TableCell>
          </TableRow>)}
        </TableBody>
      </Table>
    </div>
    <TablePagination component="div" count={list.total} page={page} rowsPerPage={pageSize}
      rowsPerPageOptions={PAGE_SIZES} onChangePage={(_, next) => setPage(next)}
      onChangeRowsPerPage={(event) => { setPageSize(Number(event.target.value)); setPage(0); }} />
  </>;
}

export default function PwpHouseholdRegistration({ request, programmeId, onRegistered }) {
  const [programme, setProgramme] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('register');
  const [refresh, setRefresh] = useState(0);
  const load = useCallback(() => request(PROGRAMME, { id: programmeId }).then((data) => {
    setProgramme(data?.pwpProgramme || null);
    setError('');
  }).catch((failure) => setError(pwpMessage(failure.message))), [request, programmeId]);
  useEffect(() => { setProgramme(null); load(); }, [load]);
  const registered = useCallback(() => {
    setRefresh((value) => value + 1);
    load();
    if (onRegistered) onRegistered();
  }, [load, onRegistered]);

  if (error) return <Typography role="alert" color="error">{error}</Typography>;
  if (!programme) return <CircularProgress size={24} />;
  const canRegister = !!programme.permissions?.capture;
  const current = canRegister ? tab : 'registered';
  return <>
    <Typography variant="h6">Household registration</Typography>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      Households listed for registration are in your assigned location, within the programme's approved locations,
      have a PMT score above {programme.pmt_cutoff == null ? 'their own PMT cut-off' : Number(programme.pmt_cutoff)},
      and have at least one member aged 18–65 without a recorded disability.
    </Typography>
    <Tabs value={current} onChange={(_, next) => setTab(next)} indicatorColor="primary" textColor="primary"
      style={{ marginBottom: 16, borderBottom: '1px solid rgba(0,0,0,0.12)' }}>
      {canRegister && <Tab value="register" label="Register households" />}
      <Tab value="registered" label={`Registered (${(programme.registered || 0).toLocaleString()})`} />
    </Tabs>
    {current === 'register'
      && <RegisterList request={request} programme={programme} canRegister={canRegister} onRegistered={registered}
        area={programme.registration_area} />}
    {current === 'registered'
      && <RegisteredList request={request} programme={programme} refreshKey={refresh} />}
  </>;
}
