/* eslint-disable camelcase */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Breadcrumbs, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, Grid, IconButton, Link, List, ListItem, ListItemIcon, ListItemSecondaryAction, ListItemText,
  Paper, TextField, Tooltip, Typography,
} from '@material-ui/core';
import { ChevronRight, OpenInNew } from '@material-ui/icons';
import {
  Helmet, Searcher, Table, TextInput, historyPush, useHistory, useModulesManager,
} from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  Section, pwpMessage, useStyles, useT,
} from '../components/pwpUi';
import { MODULE_NAME, ROUTE_REF_PROGRAMME_LOCATIONS } from '../constants';

/*
 * Where each Public Works programme operates, under maker-checker: a maker proposes the locations, another user
 * approves them or returns them with comments. Only approved locations count for household registration.
 */

const PROGRAMMES = `query PwpLocationProgrammes($search: String) { pwpLocationProgrammes(search: $search) }`;
const PROGRAMME = `query PwpProgrammeLocations($plan: UUID!) { pwpProgrammeLocations(benefitPlanId: $plan) }`;
const CHILDREN = `query PwpLocationChildren($parent: Int, $search: String) { pwpLocationChildren(parentId: $parent, search: $search) }`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;

const STATUS = {
  PENDING: 'Awaiting review', APPROVED: 'Approved', RETURNED: 'Returned', WITHDRAWN: 'Withdrawn',
};
const when = (value) => (value ? new Date(value).toLocaleString() : '');

function LocationChips({ locations, color, empty, onDelete }) {
  const t = useT();
  if (!locations?.length) return <Typography variant="body2" color="textSecondary">{t(empty)}</Typography>;
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
    {locations.map((location) => <Chip key={location.id} size="small" label={location.label} color={color}
      variant={color ? 'default' : 'outlined'} onDelete={onDelete ? () => onDelete(location) : undefined} />)}
  </div>;
}

/** Browse regions → districts → wards → villages, or search by name, and tick the locations to choose. */
function LocationBrowser({ request, selected, onToggle }) {
  const t = useT();
  const [trail, setTrail] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [state, setState] = useState({ loading: true, error: '', locations: [] });
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 400);
    return () => clearTimeout(timer);
  }, [searchText]);
  const parent = trail.length ? trail[trail.length - 1].id : null;
  useEffect(() => {
    let active = true;
    setState((old) => ({ ...old, loading: true, error: '' }));
    request(CHILDREN, { parent: search ? null : parent, search: search || null })
      .then((data) => active && setState({ loading: false, error: '', locations: data?.pwpLocationChildren?.locations || [] }))
      .catch((failure) => active && setState({ loading: false, error: pwpMessage(failure.message), locations: [] }));
    return () => { active = false; };
  }, [request, parent, search]);

  return <Paper variant="outlined" style={{ padding: 12 }}>
    <TextField fullWidth size="small" variant="outlined" label={t('Find a location by name')} value={searchText}
      onChange={(event) => setSearchText(event.target.value)} />
    {!search && <Breadcrumbs style={{ margin: '12px 4px 4px' }}>
      <Link component="button" variant="body2" onClick={() => setTrail([])}>{t('All')}</Link>
      {trail.map((step, index) => <Link key={step.id} component="button" variant="body2"
        onClick={() => setTrail(trail.slice(0, index + 1))}>{step.name}</Link>)}
    </Breadcrumbs>}
    {state.error && <Typography role="alert" color="error">{state.error}</Typography>}
    <List dense style={{ maxHeight: 360, overflowY: 'auto' }}>
      {state.loading && <ListItem><CircularProgress size={20} /></ListItem>}
      {!state.loading && !state.locations.length && <ListItem>
        <ListItemText secondary={search ? t('No location matches this name.') : t('No locations here.')} />
      </ListItem>}
      {!state.loading && state.locations.map((location) => (
        <ListItem key={location.id} button onClick={() => onToggle(location)}>
          <ListItemIcon style={{ minWidth: 36 }}>
            <Checkbox edge="start" size="small" color="primary" checked={selected.has(location.id)} tabIndex={-1}
              inputProps={{ 'aria-label': t('Choose {name}', { name: location.label }) }} />
          </ListItemIcon>
          <ListItemText primary={`${location.name} · ${location.type_label}`}
            secondary={search ? location.label : undefined} />
          {location.has_children && <ListItemSecondaryAction>
            <IconButton edge="end" size="small" aria-label={t('Open {name}', { name: location.name })}
              onClick={() => { setSearchText(''); setSearch(''); setTrail(search ? [location] : [...trail, location]); }}>
              <ChevronRight />
            </IconButton>
          </ListItemSecondaryAction>}
        </ListItem>
      ))}
    </List>
    <Typography variant="caption" color="textSecondary">
      {t('Choosing a region, district or ward covers every village inside it.')}
    </Typography>
  </Paper>;
}

function ProposeChange({ request, details, onDone }) {
  const t = useT();
  const lastDecided = details.history[0];
  // after a return, start from what was returned so the maker only fixes what the checker asked for
  const start = lastDecided?.status === 'RETURNED' ? lastDecided.locations : details.approved;
  const [chosen, setChosen] = useState(() => new Map(start.map((location) => [location.id, location])));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toggle = (location) => {
    const next = new Map(chosen);
    if (next.has(location.id)) next.delete(location.id); else next.set(location.id, location);
    setChosen(next);
  };
  const approvedIds = details.approved.map((location) => location.id).sort().join();
  const unchanged = [...chosen.keys()].sort().join() === approvedIds;
  const submit = async () => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, { action: 'submit_programme_locations',
        data: { benefit_plan_id: details.benefit_plan.id, location_ids: [...chosen.keys()], note } });
      onDone(t('The locations were submitted for review. They take effect once another user approves them.'));
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  return <Section title={details.approved.length ? t('Propose a change') : t('Set the programme locations')}>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      {t('Choose every location where the programme operates, then submit them for review. Another user must approve them before they take effect.')}
    </Typography>
    {lastDecided?.status === 'RETURNED' && <Paper variant="outlined" style={{ padding: 12, margin: '12px 0', borderColor: '#f57c00' }}>
      <Typography variant="body2">
        <strong>{t('Returned by {name}', { name: lastDecided.reviewed_by })}</strong> · {when(lastDecided.reviewed_at)}:
      </Typography>
      <Typography variant="body2" style={{ whiteSpace: 'pre-wrap' }}>{lastDecided.review_comment}</Typography>
    </Paper>}
    <Grid container spacing={2}>
      <Grid item xs={12} md={6}>
        <LocationBrowser request={request} selected={new Set(chosen.keys())} onToggle={toggle} />
      </Grid>
      <Grid item xs={12} md={6}>
        <Typography variant="subtitle2" gutterBottom>{t('Chosen locations')} ({chosen.size})</Typography>
        <LocationChips locations={[...chosen.values()]} color="primary" onDelete={toggle}
          empty="None chosen yet. Tick locations on the left." />
        <TextField fullWidth multiline rows={2} variant="outlined" margin="normal" label={t('Note for the reviewer (optional)')}
          value={note} onChange={(event) => setNote(event.target.value)} />
        {error && <Typography role="alert" color="error" gutterBottom>{error}</Typography>}
        <Button variant="contained" color="primary" disabled={busy || !chosen.size || unchanged} onClick={submit}>
          {busy ? t('Submitting…') : t('Submit for review')}
        </Button>
        {unchanged && !!chosen.size && <Typography variant="caption" color="textSecondary" display="block" style={{ marginTop: 6 }}>
          {t('These are already the approved locations.')}
        </Typography>}
      </Grid>
    </Grid>
  </Section>;
}

function PendingChange({ request, change, permissions, onDone }) {
  const t = useT();
  const [returning, setReturning] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const act = async (action, data, message) => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, { action, data: { id: change.id, ...data } });
      setReturning(false);
      onDone(message);
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  return <Section title={t('Change awaiting review')}>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      {t('Submitted by {by} on {when}. Until it is approved, households are registered under the approved locations.', { by: change.submitted_by, when: when(change.submitted_at) })}
    </Typography>
    {change.note && <Typography variant="body2" style={{ whiteSpace: 'pre-wrap', margin: '8px 0' }}>“{change.note}”</Typography>}
    <Grid container spacing={2} style={{ marginTop: 4 }}>
      <Grid item xs={12} md={4}>
        <Typography variant="subtitle2" gutterBottom>{t('Added')}</Typography>
        <LocationChips locations={change.added} color="primary" empty="Nothing added." />
      </Grid>
      <Grid item xs={12} md={4}>
        <Typography variant="subtitle2" gutterBottom>{t('Removed')}</Typography>
        <LocationChips locations={change.removed} color="secondary" empty="Nothing removed." />
      </Grid>
      <Grid item xs={12} md={4}>
        <Typography variant="subtitle2" gutterBottom>{t('Proposed locations')} ({change.locations.length})</Typography>
        <LocationChips locations={change.locations} empty="None." />
      </Grid>
    </Grid>
    {error && <Typography role="alert" color="error" style={{ marginTop: 12 }}>{error}</Typography>}
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 16, flexWrap: 'wrap' }}>
      {permissions.review && <>
        <Button variant="contained" color="primary" disabled={busy}
          onClick={() => act('review_programme_locations', { decision: 'APPROVED' }, t('The change was approved and is now in effect.'))}>
          {t('Approve')}
        </Button>
        <Button variant="outlined" disabled={busy} onClick={() => setReturning(true)}>{t('Return with comments')}</Button>
      </>}
      {change.own && <>
        <Button variant="outlined" disabled={busy}
          onClick={() => act('withdraw_programme_locations', {}, t('The change was withdrawn.'))}>{t('Withdraw')}</Button>
        <Typography variant="body2" color="textSecondary">{t('You submitted this change, so another user must review it.')}</Typography>
      </>}
      {!permissions.review && !change.own && <Typography variant="body2" color="textSecondary">
        {t('A user with the right to approve programme locations must review it.')}
      </Typography>}
    </div>
    <Dialog open={returning} onClose={() => setReturning(false)} fullWidth maxWidth="sm">
      <DialogTitle>{t('Return the change')}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t('Explain what {name} must change. The approved locations stay in effect.', { name: change.submitted_by })}</DialogContentText>
        <TextField autoFocus fullWidth multiline rows={3} variant="outlined" label={t('Comments')} value={comment}
          onChange={(event) => setComment(event.target.value)} />
        {error && <Typography role="alert" color="error">{error}</Typography>}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setReturning(false)}>{t('Cancel')}</Button>
        <Button color="primary" variant="contained" disabled={busy || !comment.trim()}
          onClick={() => act('review_programme_locations', { decision: 'RETURNED', comment }, t('The change was returned to its maker.'))}>
          {t('Return')}
        </Button>
      </DialogActions>
    </Dialog>
  </Section>;
}

function History({ history }) {
  const t = useT();
  if (!history.length) return null;
  return <Section title={t('Earlier changes')}>
    <Table
      module={MODULE_NAME}
      headers={['programmeLocations.submitted', 'programmeLocations.outcome', 'programmeLocations.added',
        'programmeLocations.removed', 'programmeLocations.comments']}
      itemFormatters={[
        (change) => <>{change.submitted_by}<Typography variant="caption" color="textSecondary" display="block">
          {when(change.submitted_at)}</Typography></>,
        (change) => <>{STATUS[change.status] ? t(STATUS[change.status]) : change.status}{change.reviewed_by
          && <Typography variant="caption" color="textSecondary" display="block">
            {t('by {by}, {when}', { by: change.reviewed_by, when: when(change.reviewed_at) })}</Typography>}</>,
        (change) => change.added.map((location) => location.name).join(', ') || '—',
        (change) => change.removed.map((location) => location.name).join(', ') || '—',
        (change) => change.review_comment || change.note || '—',
      ]}
      items={history}
      withPagination={false}
    />
  </Section>;
}

/** A plan's locations: approved list, the change awaiting review, the maker's form and earlier changes. */
export function ProgrammeLocations({
  request, benefitPlanId, embedded = false, back,
}) {
  const t = useT();
  const [details, setDetails] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = useCallback(() => request(PROGRAMME, { plan: benefitPlanId })
    .then((data) => { setDetails(data?.pwpProgrammeLocations || null); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request, benefitPlanId]);
  useEffect(() => { load(); }, [load]);
  const done = (message) => { setNotice(message); load(); };

  if (error) return <Typography role="alert" color="error">{error}</Typography>;
  if (!details) return <CircularProgress size={24} />;
  const { permissions } = details;
  const title = embedded ? t('Approved locations')
    : `${t('Programme locations')}: ${details.benefit_plan.code} - ${details.benefit_plan.name}`;
  return <Grid container>
    <Grid item xs={12}>
      <Section title={title} back={embedded ? undefined : back}>
        {notice && <Typography role="status" color="primary" gutterBottom>{notice}</Typography>}
        {!embedded && <Typography variant="subtitle2" gutterBottom>{t('Approved locations')}</Typography>}
        <Typography variant="body2" color="textSecondary" gutterBottom>
          {t('Facilitators register households only where these locations overlap with their own assigned location.')}
        </Typography>
        <LocationChips locations={details.approved} color="primary"
          empty="No locations approved yet, so no households can be registered in this programme." />
      </Section>
    </Grid>
    {details.pending && <Grid item xs={12}>
      <PendingChange request={request} change={details.pending} permissions={permissions} onDone={done} />
    </Grid>}
    {!details.pending && permissions.submit && <Grid item xs={12}>
      <ProposeChange key={details.history[0]?.id || 'new'} request={request} details={details} onDone={done} />
    </Grid>}
    <Grid item xs={12}><History history={details.history} /></Grid>
  </Grid>;
}

function ProgrammeFilter({ filters, onChangeFilters }) {
  const classes = useStyles();
  return <Grid container>
    <Grid item xs={4} className={classes.item}>
      <TextInput module={MODULE_NAME} label="programmeLocations.search" value={filters?.search?.value ?? ''}
        onChange={(value) => onChangeFilters([{ id: 'search', value, filter: `search: ${JSON.stringify(value)}` }])} />
    </Grid>
  </Grid>;
}

/** Every programme with where it operates, as an fe-core Searcher like the other list pages. */
function ProgrammeList({ request, open }) {
  const t = useT();
  const [state, setState] = useState({
    fetching: false, fetched: false, error: null, programmes: [],
  });
  const fetch = (params) => {
    const search = (params || []).find((param) => param.startsWith('search:'));
    setState((old) => ({ ...old, fetching: true, error: null }));
    request(PROGRAMMES, { search: search ? JSON.parse(search.slice('search:'.length)) || null : null })
      .then((data) => setState({
        fetching: false, fetched: true, error: null, programmes: data?.pwpLocationProgrammes?.programmes || [],
      }))
      .catch((failure) => setState({
        fetching: false, fetched: true, error: pwpMessage(failure.message), programmes: [],
      }));
  };
  const count = state.programmes.length;
  return <Searcher
    module={MODULE_NAME}
    FilterPane={ProgrammeFilter}
    fetch={fetch}
    items={state.programmes}
    itemsPageInfo={{ totalCount: count }}
    fetchingItems={state.fetching}
    fetchedItems={state.fetched}
    errorItems={state.error}
    tableTitle={t('{count, plural, one {# programme} other {# programmes}}', { count })}
    headers={() => ['programmeLocations.programme', 'programmeLocations.type', 'programmeLocations.approved',
      'programmeLocations.review', 'emptyLabel']}
    itemFormatters={() => [
      (programme) => `${programme.code} - ${programme.name}`,
      (programme) => ({ GROUP: t('Household'), INDIVIDUAL: t('Individual') }[programme.type] || programme.type),
      (programme) => programme.approved.join(', ') || t('Not set'),
      (programme) => (programme.pending
        ? <Chip size="small" label={`${t('Awaiting review')} · ${programme.pending.submitted_by}`} style={{ background: '#fff3e0' }} />
        : '—'),
      (programme) => <Tooltip title={t('Open')}>
        <IconButton onClick={() => open(programme.benefit_plan_id)}><OpenInNew /></IconButton>
      </Tooltip>,
    ]}
    rowsPerPageOptions={[200]}
    defaultPageSize={200}
    rowIdentifier={(programme) => programme.benefit_plan_id}
    onDoubleClick={(programme) => open(programme.benefit_plan_id)}
  />;
}

export default function ProgrammeLocationsPage({ match }) {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_PROGRAMME_LOCATIONS');
  const modulesManager = useModulesManager();
  const history = useHistory();
  const benefitPlanId = match?.params?.benefit_plan_uuid;
  return <div className={classes.page}>
    <Helmet title={t('Programme locations')} />
    {benefitPlanId
      ? <ProgrammeLocations key={benefitPlanId} request={request} benefitPlanId={benefitPlanId}
        back={() => historyPush(modulesManager, history, ROUTE_REF_PROGRAMME_LOCATIONS)} />
      : <ProgrammeList request={request}
        open={(id) => historyPush(modulesManager, history, ROUTE_REF_PROGRAMME_LOCATIONS, [id])} />}
  </div>;
}
