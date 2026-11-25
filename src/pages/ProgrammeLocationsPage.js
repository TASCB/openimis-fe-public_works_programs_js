/* eslint-disable camelcase */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Breadcrumbs, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, Divider, Grid, IconButton, Link, List, ListItem, ListItemIcon, ListItemSecondaryAction, ListItemText,
  Paper, TextField, Tooltip, Typography,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import { ChevronLeft, ChevronRight, OpenInNew } from '@material-ui/icons';
import {
  Helmet, Searcher, Table, TextInput, historyPush, useHistory, useModulesManager,
} from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import { pwpMessage } from '../components/PwpHouseholdRegistration';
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

const useStyles = makeStyles((theme) => ({
  page: theme.page,
  paper: theme.paper.paper,
  header: { ...theme.paper.header, padding: theme.spacing(1.5, 2), minHeight: 56 },
  headerTitle: { paddingLeft: theme.spacing(0.5) },
  item: theme.paper.item,
  body: { padding: theme.spacing(2, 2.5) },
}));

/** A titled panel styled like fe-core's Form and Searcher panels (header bar, divider, body). */
function Section({
  title, back, actions, className, children,
}) {
  const classes = useStyles();
  return <Paper className={`${classes.paper} ${className || ''}`}>
    <Grid container alignItems="center" className={classes.header}>
      <Grid item xs={8}>
        <Grid container alignItems="center">
          {back && <Grid item><IconButton onClick={back}><ChevronLeft /></IconButton></Grid>}
          <Grid item className={back ? undefined : classes.headerTitle}><Typography variant="h6">{title}</Typography></Grid>
        </Grid>
      </Grid>
      {actions && <Grid item xs={4}><Grid container justify="flex-end">{actions}</Grid></Grid>}
    </Grid>
    <Divider />
    <div className={classes.body}>{children}</div>
  </Paper>;
}

function LocationChips({ locations, color, empty, onDelete }) {
  if (!locations?.length) return <Typography variant="body2" color="textSecondary">{empty}</Typography>;
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
    {locations.map((location) => <Chip key={location.id} size="small" label={location.label} color={color}
      variant={color ? 'default' : 'outlined'} onDelete={onDelete ? () => onDelete(location) : undefined} />)}
  </div>;
}

/** Browse regions → districts → wards → villages, or search by name, and tick the locations to choose. */
function LocationBrowser({ request, selected, onToggle }) {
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
    <TextField fullWidth size="small" variant="outlined" label="Find a location by name" value={searchText}
      onChange={(event) => setSearchText(event.target.value)} />
    {!search && <Breadcrumbs style={{ margin: '12px 4px 4px' }}>
      <Link component="button" variant="body2" onClick={() => setTrail([])}>All</Link>
      {trail.map((step, index) => <Link key={step.id} component="button" variant="body2"
        onClick={() => setTrail(trail.slice(0, index + 1))}>{step.name}</Link>)}
    </Breadcrumbs>}
    {state.error && <Typography role="alert" color="error">{state.error}</Typography>}
    <List dense style={{ maxHeight: 360, overflowY: 'auto' }}>
      {state.loading && <ListItem><CircularProgress size={20} /></ListItem>}
      {!state.loading && !state.locations.length && <ListItem>
        <ListItemText secondary={search ? 'No location matches this name.' : 'No locations here.'} />
      </ListItem>}
      {!state.loading && state.locations.map((location) => (
        <ListItem key={location.id} button onClick={() => onToggle(location)}>
          <ListItemIcon style={{ minWidth: 36 }}>
            <Checkbox edge="start" size="small" color="primary" checked={selected.has(location.id)} tabIndex={-1}
              inputProps={{ 'aria-label': `Choose ${location.label}` }} />
          </ListItemIcon>
          <ListItemText primary={`${location.name} · ${location.type_label}`}
            secondary={search ? location.label : undefined} />
          {location.has_children && <ListItemSecondaryAction>
            <IconButton edge="end" size="small" aria-label={`Open ${location.name}`}
              onClick={() => { setSearchText(''); setSearch(''); setTrail(search ? [location] : [...trail, location]); }}>
              <ChevronRight />
            </IconButton>
          </ListItemSecondaryAction>}
        </ListItem>
      ))}
    </List>
    <Typography variant="caption" color="textSecondary">
      Choosing a region, district or ward covers every village inside it.
    </Typography>
  </Paper>;
}

function ProposeChange({ request, details, onDone }) {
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
      onDone('The locations were submitted for review. They take effect once another user approves them.');
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  return <Section title={details.approved.length ? 'Propose a change' : 'Set the programme locations'}>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      Choose every location where the programme operates, then submit them for review. Another user must approve them
      before they take effect.
    </Typography>
    {lastDecided?.status === 'RETURNED' && <Paper variant="outlined" style={{ padding: 12, margin: '12px 0', borderColor: '#f57c00' }}>
      <Typography variant="body2"><strong>Returned by {lastDecided.reviewed_by}</strong> on {when(lastDecided.reviewed_at)}:</Typography>
      <Typography variant="body2" style={{ whiteSpace: 'pre-wrap' }}>{lastDecided.review_comment}</Typography>
    </Paper>}
    <Grid container spacing={2}>
      <Grid item xs={12} md={6}>
        <LocationBrowser request={request} selected={new Set(chosen.keys())} onToggle={toggle} />
      </Grid>
      <Grid item xs={12} md={6}>
        <Typography variant="subtitle2" gutterBottom>Chosen locations ({chosen.size})</Typography>
        <LocationChips locations={[...chosen.values()]} color="primary" onDelete={toggle}
          empty="None chosen yet. Tick locations on the left." />
        <TextField fullWidth multiline rows={2} variant="outlined" margin="normal" label="Note for the reviewer (optional)"
          value={note} onChange={(event) => setNote(event.target.value)} />
        {error && <Typography role="alert" color="error" gutterBottom>{error}</Typography>}
        <Button variant="contained" color="primary" disabled={busy || !chosen.size || unchanged} onClick={submit}>
          {busy ? 'Submitting…' : 'Submit for review'}
        </Button>
        {unchanged && !!chosen.size && <Typography variant="caption" color="textSecondary" display="block" style={{ marginTop: 6 }}>
          These are already the approved locations.
        </Typography>}
      </Grid>
    </Grid>
  </Section>;
}

function PendingChange({ request, change, permissions, onDone }) {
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
  return <Section title="Change awaiting review">
    <Typography variant="body2" color="textSecondary" gutterBottom>
      Submitted by {change.submitted_by} on {when(change.submitted_at)}. Until it is approved, households are registered
      under the approved locations.
    </Typography>
    {change.note && <Typography variant="body2" style={{ whiteSpace: 'pre-wrap', margin: '8px 0' }}>“{change.note}”</Typography>}
    <Grid container spacing={2} style={{ marginTop: 4 }}>
      <Grid item xs={12} md={4}>
        <Typography variant="subtitle2" gutterBottom>Added</Typography>
        <LocationChips locations={change.added} color="primary" empty="Nothing added." />
      </Grid>
      <Grid item xs={12} md={4}>
        <Typography variant="subtitle2" gutterBottom>Removed</Typography>
        <LocationChips locations={change.removed} color="secondary" empty="Nothing removed." />
      </Grid>
      <Grid item xs={12} md={4}>
        <Typography variant="subtitle2" gutterBottom>Proposed locations ({change.locations.length})</Typography>
        <LocationChips locations={change.locations} empty="None." />
      </Grid>
    </Grid>
    {error && <Typography role="alert" color="error" style={{ marginTop: 12 }}>{error}</Typography>}
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 16, flexWrap: 'wrap' }}>
      {permissions.review && <>
        <Button variant="contained" color="primary" disabled={busy}
          onClick={() => act('review_programme_locations', { decision: 'APPROVED' }, 'The change was approved and is now in effect.')}>
          Approve
        </Button>
        <Button variant="outlined" disabled={busy} onClick={() => setReturning(true)}>Return with comments</Button>
      </>}
      {change.own && <>
        <Button variant="outlined" disabled={busy}
          onClick={() => act('withdraw_programme_locations', {}, 'The change was withdrawn.')}>Withdraw</Button>
        <Typography variant="body2" color="textSecondary">You submitted this change, so another user must review it.</Typography>
      </>}
      {!permissions.review && !change.own && <Typography variant="body2" color="textSecondary">
        A user with the right to approve programme locations must review it.
      </Typography>}
    </div>
    <Dialog open={returning} onClose={() => setReturning(false)} fullWidth maxWidth="sm">
      <DialogTitle>Return the change</DialogTitle>
      <DialogContent>
        <DialogContentText>Explain what {change.submitted_by} must change. The approved locations stay in effect.</DialogContentText>
        <TextField autoFocus fullWidth multiline rows={3} variant="outlined" label="Comments" value={comment}
          onChange={(event) => setComment(event.target.value)} />
        {error && <Typography role="alert" color="error">{error}</Typography>}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setReturning(false)}>Cancel</Button>
        <Button color="primary" variant="contained" disabled={busy || !comment.trim()}
          onClick={() => act('review_programme_locations', { decision: 'RETURNED', comment }, 'The change was returned to its maker.')}>
          Return
        </Button>
      </DialogActions>
    </Dialog>
  </Section>;
}

function History({ history }) {
  if (!history.length) return null;
  return <Section title="Earlier changes">
    <Table
      module={MODULE_NAME}
      headers={['programmeLocations.submitted', 'programmeLocations.outcome', 'programmeLocations.added',
        'programmeLocations.removed', 'programmeLocations.comments']}
      itemFormatters={[
        (change) => <>{change.submitted_by}<Typography variant="caption" color="textSecondary" display="block">
          {when(change.submitted_at)}</Typography></>,
        (change) => <>{STATUS[change.status] || change.status}{change.reviewed_by
          && <Typography variant="caption" color="textSecondary" display="block">
            by {change.reviewed_by}, {when(change.reviewed_at)}</Typography>}</>,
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
  const title = embedded ? 'Approved locations'
    : `Programme locations: ${details.benefit_plan.code} - ${details.benefit_plan.name}`;
  return <Grid container>
    <Grid item xs={12}>
      <Section title={title} back={embedded ? undefined : back}>
        {notice && <Typography role="status" color="primary" gutterBottom>{notice}</Typography>}
        {!embedded && <Typography variant="subtitle2" gutterBottom>Approved locations</Typography>}
        <Typography variant="body2" color="textSecondary" gutterBottom>
          Facilitators register households only where these locations overlap with their own assigned location.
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
    tableTitle={`${count} programme${count === 1 ? '' : 's'}`}
    headers={() => ['programmeLocations.programme', 'programmeLocations.type', 'programmeLocations.approved',
      'programmeLocations.review', 'emptyLabel']}
    itemFormatters={() => [
      (programme) => `${programme.code} - ${programme.name}`,
      (programme) => ({ GROUP: 'Household', INDIVIDUAL: 'Individual' }[programme.type] || programme.type),
      (programme) => programme.approved.join(', ') || 'Not set',
      (programme) => (programme.pending
        ? <Chip size="small" label={`Awaiting review · ${programme.pending.submitted_by}`} style={{ background: '#fff3e0' }} />
        : '—'),
      (programme) => <Tooltip title="Open">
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
  const request = usePwpRequest('PWP_PROGRAMME_LOCATIONS');
  const modulesManager = useModulesManager();
  const history = useHistory();
  const benefitPlanId = match?.params?.benefit_plan_uuid;
  return <div className={classes.page}>
    <Helmet title="Programme locations" />
    {benefitPlanId
      ? <ProgrammeLocations key={benefitPlanId} request={request} benefitPlanId={benefitPlanId}
        back={() => historyPush(modulesManager, history, ROUTE_REF_PROGRAMME_LOCATIONS)} />
      : <ProgrammeList request={request}
        open={(id) => historyPush(modulesManager, history, ROUTE_REF_PROGRAMME_LOCATIONS, [id])} />}
  </div>;
}
