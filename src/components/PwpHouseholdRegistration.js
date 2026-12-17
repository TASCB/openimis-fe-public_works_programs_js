/* eslint-disable camelcase */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, Grid, Paper, Tab, Table, TableBody, TableCell, TableHead, TablePagination, TableRow, Tabs, TextField,
  Typography,
} from '@material-ui/core';

/*
 * Household registration for a PWP programme: households from the registry that meet the programme's criteria
 * (in the facilitator's assigned location, within the programme's approved locations; not enrolled in PCT; PMT score
 * above the cut-off; a member aged 18-65 without a recorded disability), shown with their members; tick rows (or a
 * whole page) and register them in one go (SRS FR 3.1.1). Self-targeting (FR 3.1.2) registers households of a
 * village with fewer than 10 enrolled households whatever their PMT score.
 */

export const PROGRAMME = `query PwpProgramme($id: UUID!) { pwpProgramme(programmeId: $id) }`;
const CANDIDATES = `query PwpRegistrationCandidates($id: UUID!, $search: String, $first: Int, $offset: Int) {
  pwpRegistrationCandidates(programmeId: $id, search: $search, first: $first, offset: $offset)
}`;
const PLAN_CANDIDATES = `query PwpPlanCandidates($plan: UUID!, $search: String, $first: Int, $offset: Int) {
  pwpPlanCandidates(benefitPlanId: $plan, search: $search, first: $first, offset: $offset)
}`;
const SELF_VILLAGES = `query PwpSelfTargetingVillages($id: UUID, $plan: UUID) {
  pwpSelfTargetingVillages(programmeId: $id, benefitPlanId: $plan)
}`;
const SELF_CANDIDATES = `query PwpSelfTargetingCandidates($village: Int!, $id: UUID, $plan: UUID, $search: String, $first: Int, $offset: Int) {
  pwpSelfTargetingCandidates(villageId: $village, programmeId: $id, benefitPlanId: $plan, search: $search, first: $first, offset: $offset)
}`;
const REGISTERED = `query PwpRegisteredHouseholds($id: UUID!, $search: String, $first: Int, $offset: Int) {
  pwpRegisteredHouseholds(programmeId: $id, search: $search, first: $first, offset: $offset)
}`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) {
  executePwp(action: $action, data: $data) { result }
}`;

const MAX_BATCH = 500;
const PAGE_SIZES = [10, 25, 50, 100];

import { pwpMessage, useT } from './pwpUi';

export { pwpMessage };

/** The registry writes roles as HEAD or DAUGHTER IN LAW; show "Head", "Daughter in law". */
export function roleLabel(role) {
  const text = String(role || '').trim().replace(/[_-]+/g, ' ').toLowerCase();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

const GENDER = { F: 'Female', M: 'Male' };

function Members({ members }) {
  const t = useT();
  if (!members?.length) return <Typography variant="body2" color="textSecondary">—</Typography>;
  return members.map((member) => (
    <div key={member.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, margin: '2px 0' }}>
      <Typography variant="body2" style={{ fontWeight: member.able ? 600 : 400 }}
        color={member.able ? 'textPrimary' : 'textSecondary'}>
        {[member.first_name, member.last_name].filter(Boolean).join(' ')}
      </Typography>
      <Typography variant="caption" color="textSecondary">
        {[GENDER[member.gender] ? t(GENDER[member.gender]) : null, member.age == null ? null : t('{age} yrs', { age: member.age }),
          member.role ? t(roleLabel(member.role)) : null].filter(Boolean).join(' · ')}
      </Typography>
      {member.able && <Chip size="small" color="primary" variant="outlined" label={t('Can work')} />}
      {member.disabled && <Chip size="small" variant="outlined" label={t('Disability')} />}
    </div>
  ));
}

function HouseholdCells({ household }) {
  const t = useT();
  const [village, ward, district] = household.place || [];
  const score = Number(household.pmt_score);
  return <>
    <TableCell>
      <Typography variant="body2" style={{ fontWeight: 600 }}>{household.code}</Typography>
      {household.head && <Typography variant="caption" color="textSecondary">
        {t('Head: {name}', { name: household.head })}
      </Typography>}
    </TableCell>
    <TableCell>
      <Typography variant="body2">{village}</Typography>
      <Typography variant="caption" color="textSecondary">{[ward, district].filter(Boolean).join(', ')}</Typography>
    </TableCell>
    <TableCell><Members members={household.members} /></TableCell>
    <TableCell>
      {household.pmt_score == null || household.pmt_score === '' ? '—'
        : Number.isFinite(score) ? score.toLocaleString(undefined, { maximumFractionDigits: 3 }) : household.pmt_score}
      {household.cutoff && <Typography variant="caption" color="textSecondary" display="block">
        {t('cut-off {value}', { value: Number(household.cutoff) })}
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
  const t = useT();
  if (!area) return null;
  return <Paper variant="outlined" style={{ padding: '10px 16px', marginBottom: 16 }}>
    <Grid container spacing={2}>
      <Grid item xs={12} md={6}>
        <Typography variant="caption" color="textSecondary" display="block">{t('Your location')}</Typography>
        <Typography variant="body2" style={{ fontWeight: 600 }} data-testid="pwp-assigned-location">
          {area.assigned == null ? t('All locations (administrator)') : labels(area.assigned) || t('None assigned')}
        </Typography>
      </Grid>
      {!area.reason && <Grid item xs={12} md={6}>
        <Typography variant="caption" color="textSecondary" display="block">{t('Registering households in')}</Typography>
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
export function RegisterList({
  request, programme, canRegister, onRegistered, benefitPlanId, area, village,
}) {
  const t = useT();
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
  // self-targeting lists one village's households, whatever their PMT score
  const owner = benefitPlanId ? { plan: benefitPlanId } : { id: programme.id };
  const fetched = usePaged(request, village ? SELF_CANDIDATES : benefitPlanId ? PLAN_CANDIDATES : CANDIDATES,
    village ? { village: village.id, ...owner, ...filters } : { ...owner, ...filters }, !blocked, refresh);
  const list = blocked ? { loading: false, error: '', total: 0, rows: [] } : fetched;

  const selectable = list.rows.filter((row) => !row.blocked).map((row) => row.id);
  const tickedOnPage = selectable.filter((id) => selected.has(id)).length;
  const limit = Math.min(MAX_BATCH, programme.registration_remaining ?? MAX_BATCH, village ? village.open : MAX_BATCH);
  const tooMany = selected.size > limit;
  const toggle = (ids, checked) => {
    const next = new Set(selected);
    ids.forEach((id) => (checked ? next.add(id) : next.delete(id)));
    setSelected(next);
  };

  const register = async () => {
    setConfirming(false); setSaving(true); setError(''); setNotice('');
    try {
      const targeting = village ? { targeting: 'SELF_TARGETED' } : {};
      const data = await request(EXECUTE, benefitPlanId
        ? {
          action: 'register_plan_households',
          data: { benefit_plan_id: benefitPlanId, household_ids: [...selected], ...targeting },
        }
        : { action: 'register_households', data: { programme_id: programme.id, household_ids: [...selected], ...targeting } });
      const registered = data?.executePwp?.result?.registered ?? selected.size;
      setNotice(t('{count, plural, one {# household was} other {# households were}} registered in {programme}.', { count: registered, programme: programme.name }));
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
    {(!benefitPlanId || village) && <TextField label={t('Search household code or member name')} value={searchText} style={{ minWidth: 360 }}
      onChange={(event) => setSearchText(event.target.value)} />}

    <Paper variant="outlined" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
      gap: 12, padding: '8px 16px', margin: '16px 0', background: 'rgba(0,0,0,0.02)' }}>
      <Typography variant="body2" role="status">
        {selected.size
          ? <>
            <strong>{t('{count, plural, one {# household selected} other {# households selected}}', { count: selected.size })}</strong>{' '}
            <Button size="small" color="primary" onClick={() => setSelected(new Set())}>{t('Clear selection')}</Button>
            {tooMany && <span style={{ color: '#d32f2f', marginLeft: 8 }}>
              {t('Register at most {limit} at a time.', { limit: limit.toLocaleString() })}
            </span>}
          </>
          : list.loading ? t('Searching…')
            : t('{count, plural, one {# household meets} other {# households meet}} the criteria', { count: list.total })}
      </Typography>
      {canRegister && <Button variant="contained" color="primary" disabled={!selected.size || tooMany || saving}
        onClick={() => setConfirming(true)}>
        {saving ? t('Registering…') : selected.size
          ? t('Register {count, plural, one {# household} other {# households}}', { count: selected.size }) : t('Register')}
      </Button>}
    </Paper>
    {notice && <Typography role="status" color="primary" gutterBottom>{notice}</Typography>}
    {(error || list.error) && <Typography role="alert" color="error" gutterBottom>{error || list.error}</Typography>}

    <div style={{ overflowX: 'auto' }}>
      <Table size="small">
        <TableHead><TableRow>
          {canRegister && <TableCell padding="checkbox">
            <Checkbox color="primary" inputProps={{ 'aria-label': t('Select every household on this page') }}
              disabled={!selectable.length} checked={!!selectable.length && tickedOnPage === selectable.length}
              indeterminate={tickedOnPage > 0 && tickedOnPage < selectable.length}
              onChange={(event) => toggle(selectable, event.target.checked)} />
          </TableCell>}
          <TableCell>{t('Household')}</TableCell><TableCell>{t('Village')}</TableCell><TableCell>{t('Members')}</TableCell>
          <TableCell>{t('PMT score')}</TableCell><TableCell>{t('Note')}</TableCell>
        </TableRow></TableHead>
        <TableBody>
          {list.loading && !list.rows.length && <TableRow><TableCell colSpan={6} align="center"><CircularProgress size={24} /></TableCell></TableRow>}
          {!list.loading && !list.rows.length && <TableRow><TableCell colSpan={6} align="center">
            <Typography color="textSecondary">
              {search ? t('No household matches this search.')
                : village ? t('No household of {village} can be self-targeted: each is registered, enrolled in PCT, or has no member aged 18–65 without a recorded disability.', { village: village.name })
                  : t('No household in your area meets the criteria, or all of them are registered.')}
            </Typography>
          </TableCell></TableRow>}
          {list.rows.map((household) => (
            <TableRow key={household.id} hover selected={selected.has(household.id)} style={{ opacity: list.loading ? 0.6 : 1 }}>
              {canRegister && <TableCell padding="checkbox">
                <Checkbox color="primary" disabled={!!household.blocked} checked={selected.has(household.id)}
                  inputProps={{ 'aria-label': t('Select household {code}', { code: household.code }) }}
                  onChange={(event) => toggle([household.id], event.target.checked)} />
              </TableCell>}
              <HouseholdCells household={household} />
              <TableCell>{household.blocked
                && <Typography variant="caption">
                  {t('Already in the benefit plan as {status}: resolve that first', { status: t(roleLabel(household.blocked)) })}
                </Typography>}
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
      <DialogTitle>{t('Register {count, plural, one {# household} other {# households}}?', { count: selected.size })}</DialogTitle>
      <DialogContent><DialogContentText>
        {t('{count, plural, one {The household joins} other {The # households join}} {programme} as active beneficiaries straight away.', { count: selected.size, programme: programme.name })}
        {village && ` ${t('They are recorded as self-targeted.')}`}
      </DialogContentText></DialogContent>
      <DialogActions>
        <Button onClick={() => setConfirming(false)}>{t('Cancel')}</Button>
        <Button color="primary" variant="contained" onClick={register}>
          {t('Register {count, plural, one {# household} other {# households}}', { count: selected.size })}
        </Button>
      </DialogActions>
    </Dialog>
  </>;
}

/**
 * Self-targeting (SRS FR 3.1.2): the villages, mitaa and shehia of the facilitator's area where the programme has
 * fewer than 10 enrolled households; choosing one lists its households for registration whatever their PMT score
 * (still not in PCT, and with a member aged 18-65 without a recorded disability), up to 10 enrolled there.
 */
export function SelfTargeting({
  request, programme, benefitPlanId, canRegister, onRegistered, area,
}) {
  const t = useT();
  const [state, setState] = useState({ loading: true, error: '', villages: [], below: 10 });
  const [village, setVillage] = useState(null);
  const [search, setSearch] = useState('');
  const blocked = !area || !!area.reason;
  const load = useCallback(() => {
    if (blocked) return;
    setState((old) => ({ ...old, loading: true, error: '' }));
    request(SELF_VILLAGES, benefitPlanId ? { plan: benefitPlanId } : { id: programme.id }).then((data) => {
      const result = data?.pwpSelfTargetingVillages || {};
      setState({ loading: false, error: '', villages: result.villages || [], below: result.below || 10 });
    }).catch((failure) => setState({ loading: false, error: pwpMessage(failure.message), villages: [], below: 10 }));
  }, [request, benefitPlanId, programme.id, blocked]);
  useEffect(() => { load(); }, [load]);

  if (blocked) return <RegistrationArea area={area} />;
  if (village) {
    return <>
      <Button size="small" color="primary" onClick={() => { setVillage(null); load(); }} style={{ marginBottom: 8 }}>
        {t('← All villages')}
      </Button>
      <Typography variant="subtitle1" style={{ fontWeight: 600 }}>{village.label}</Typography>
      <Typography variant="body2" color="textSecondary" gutterBottom>
        {t('{enrolled, plural, one {# household is} other {# households are}} enrolled here: up to {open} more can be self-targeted.', { enrolled: village.enrolled, open: village.open })}
      </Typography>
      <RegisterList request={request} programme={programme} benefitPlanId={benefitPlanId} canRegister={canRegister}
        area={area} village={village} onRegistered={() => {
          onRegistered();
          setVillage(null);
          load();
        }} />
    </>;
  }
  const term = search.trim().toLowerCase();
  const shown = state.villages.filter((row) => !term || row.label.toLowerCase().includes(term));
  return <>
    <RegistrationArea area={area} />
    <Typography variant="body2" color="textSecondary" gutterBottom>
      {t('Villages, mitaa and shehia of your area where the programme has fewer than {below} enrolled households. Households there may come forward and be registered whatever their PMT score, until the village has {below}.', { below: state.below })}
    </Typography>
    <TextField label={t('Search village')} value={search} style={{ minWidth: 320 }}
      onChange={(event) => setSearch(event.target.value)} />
    {state.error && <Typography role="alert" color="error">{state.error}</Typography>}
    <div style={{ overflowX: 'auto', marginTop: 16 }}>
      <Table size="small">
        <TableHead><TableRow>
          <TableCell>{t('Village')}</TableCell><TableCell>{t('Ward')}</TableCell><TableCell>{t('District')}</TableCell>
          <TableCell align="right">{t('Enrolled households')}</TableCell><TableCell align="right">{t('Can still join')}</TableCell>
          <TableCell />
        </TableRow></TableHead>
        <TableBody>
          {state.loading && <TableRow><TableCell colSpan={6} align="center"><CircularProgress size={24} /></TableCell></TableRow>}
          {!state.loading && !shown.length && <TableRow><TableCell colSpan={6} align="center">
            <Typography color="textSecondary">
              {term ? t('No village matches this search.')
                : t('Every village of your area has at least {below} enrolled households.', { below: state.below })}
            </Typography>
          </TableCell></TableRow>}
          {!state.loading && shown.map((row) => <TableRow key={row.id} hover>
            <TableCell><Typography variant="body2" style={{ fontWeight: 600 }}>{row.name}</Typography></TableCell>
            <TableCell>{row.ward}</TableCell>
            <TableCell>{row.district}</TableCell>
            <TableCell align="right">{row.enrolled.toLocaleString()}</TableCell>
            <TableCell align="right">{row.open.toLocaleString()}</TableCell>
            <TableCell align="right">
              <Button size="small" color="primary" variant="outlined" onClick={() => setVillage(row)}>
                {t('Self-target households')}
              </Button>
            </TableCell>
          </TableRow>)}
        </TableBody>
      </Table>
    </div>
  </>;
}

function RegisteredList({ request, programme, refreshKey }) {
  const t = useT();
  const [searchText, setSearchText] = useState('');
  const search = useDebounced(searchText.trim());
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  useEffect(() => setPage(0), [search]);
  const list = usePaged(request, REGISTERED, {
    id: programme.id, search: search || null, first: pageSize, offset: page * pageSize,
  }, true, refreshKey);
  return <>
    <TextField label={t('Search household code')} value={searchText} style={{ minWidth: 320 }}
      onChange={(event) => setSearchText(event.target.value)} />
    {list.error && <Typography role="alert" color="error">{list.error}</Typography>}
    <div style={{ overflowX: 'auto', marginTop: 16 }}>
      <Table size="small">
        <TableHead><TableRow>
          <TableCell>{t('Household')}</TableCell><TableCell>{t('Village')}</TableCell><TableCell>{t('Members')}</TableCell>
          <TableCell>{t('PMT at registration')}</TableCell><TableCell>{t('Targeting')}</TableCell>
          <TableCell>{t('Status')}</TableCell><TableCell>{t('Registered on')}</TableCell>
        </TableRow></TableHead>
        <TableBody>
          {!list.loading && !list.rows.length && <TableRow><TableCell colSpan={7} align="center">
            <Typography color="textSecondary">
              {search ? t('No registered household matches this search.') : t('No household has been registered in this programme yet.')}
            </Typography>
          </TableCell></TableRow>}
          {list.rows.map((household) => <TableRow key={household.id}>
            <HouseholdCells household={household} />
            <TableCell>{household.targeting === 'SELF_TARGETED'
              ? <Chip size="small" variant="outlined" label={t('Self-targeted')} /> : t('Targeted')}</TableCell>
            <TableCell>{t(roleLabel(household.status))}</TableCell>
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
  const t = useT();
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
    <Typography variant="h6">{t('Household registration')}</Typography>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      {t("Households listed for registration are in your assigned location, within the programme's approved locations, are not enrolled in PCT, have a PMT score above {cutoff}, and have at least one member aged 18–65 without a recorded disability.", {
        cutoff: programme.pmt_cutoff == null ? t('their own PMT cut-off') : Number(programme.pmt_cutoff),
      })}
    </Typography>
    <Tabs value={current} onChange={(_, next) => setTab(next)} indicatorColor="primary" textColor="primary"
      style={{ marginBottom: 16, borderBottom: '1px solid rgba(0,0,0,0.12)' }}>
      {canRegister && <Tab value="register" label={t('Register households')} />}
      {canRegister && <Tab value="self" label={t('Self-targeting')} />}
      <Tab value="registered" label={`${t('Registered')} (${(programme.registered || 0).toLocaleString()})`} />
    </Tabs>
    {current === 'register'
      && <RegisterList request={request} programme={programme} canRegister={canRegister} onRegistered={registered}
        area={programme.registration_area} />}
    {current === 'self'
      && <SelfTargeting request={request} programme={programme} canRegister={canRegister} onRegistered={registered}
        area={programme.registration_area} />}
    {current === 'registered'
      && <RegisteredList request={request} programme={programme} refreshKey={refresh} />}
  </>;
}
