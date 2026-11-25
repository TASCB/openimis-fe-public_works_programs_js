/* eslint-disable camelcase */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
  FormControlLabel, Grid, Paper, Switch, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@material-ui/core';
import {
  Add, Category, DoneAll, History as HistoryIcon,
} from '@material-ui/icons';
import { Helmet } from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  EmptyState, Notice, Section, SelectionBar, StatusChip, formatDate, formatDateTime, plural, pwpMessage, useSelection,
  useStyles,
} from '../components/pwpUi';

/*
 * The sectors subprojects are captured under, under maker-checker like the programme locations: a settings
 * manager proposes a new sector or a change (rename, deactivate), another user approves it or returns it with
 * comments, and only then does the list change. An inactive sector cannot be chosen for new subprojects; the
 * subprojects that have it keep it.
 */

const SECTORS = `query PwpSectors { pwpSectors(includeInactive: true) }`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;
const EMPTY = {
  code: '', name: '', description: '', is_active: true, note: '',
};
const OUTCOME = {
  APPROVED: 'Approved', RETURNED: 'Returned', WITHDRAWN: 'Withdrawn', PENDING: 'Awaiting review',
};
const FIELDS = [['code', 'Code'], ['name', 'Name'], ['description', 'Description'], ['is_active', 'Status']];
const show = (key, value) => (key === 'is_active' ? (value ? 'Active' : 'Inactive') : value || '—');
const title = (change) => (change.kind === 'NEW'
  ? `New sector: ${change.proposed.code} · ${change.proposed.name}`
  : `Change to ${change.previous.name}`);

/** Propose a new sector, or a change to one; it goes to review. */
function ProposeDialog({
  request, sector, onClose, onDone,
}) {
  const [values, setValues] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    setValues(sector?.id ? { ...EMPTY, ...sector, note: '' } : EMPTY);
    setError('');
  }, [sector]);
  const set = (key) => (event) => setValues({ ...values, [key]: event.target.value });
  const unchanged = sector?.id && FIELDS.every(([key]) => (key === 'code' ? values.code.trim().toUpperCase() : values[key])
    === sector[key]);
  const submit = async () => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, {
        action: 'propose_sector',
        data: {
          id: sector.id || null, code: values.code, name: values.name, description: values.description,
          is_active: values.is_active, note: values.note,
        },
      });
      onDone('The proposal was submitted. The sector list changes once another user approves it.');
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  return <Dialog open={!!sector} onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>{sector?.id ? `Propose a change to ${sector.name}` : 'Propose a new sector'}</DialogTitle>
    <DialogContent>
      <DialogContentText>Another user must approve it before it takes effect.</DialogContentText>
      <Grid container spacing={1}>
        <Grid item xs={12} md={4}>
          <TextField fullWidth variant="outlined" margin="dense" label="Code" value={values.code}
            InputLabelProps={{ shrink: true }} inputProps={{ maxLength: 32, style: { textTransform: 'uppercase' } }}
            onChange={set('code')} placeholder="ROADS" />
        </Grid>
        <Grid item xs={12} md={8}>
          <TextField fullWidth variant="outlined" margin="dense" label="Name" value={values.name}
            InputLabelProps={{ shrink: true }} inputProps={{ maxLength: 100 }} onChange={set('name')} placeholder="Roads" />
        </Grid>
        <Grid item xs={12}>
          <TextField fullWidth multiline rows={2} variant="outlined" margin="dense" label="Description (optional)"
            value={values.description} InputLabelProps={{ shrink: true }} onChange={set('description')} />
        </Grid>
        {sector?.id && <Grid item xs={12}>
          <FormControlLabel label="Active: can be chosen for new subprojects"
            control={<Switch color="primary" checked={!!values.is_active}
              onChange={(event) => setValues({ ...values, is_active: event.target.checked })} />} />
        </Grid>}
        <Grid item xs={12}>
          <TextField fullWidth multiline rows={2} variant="outlined" margin="dense" label="Note for the reviewer (optional)"
            value={values.note} InputLabelProps={{ shrink: true }} onChange={set('note')} />
        </Grid>
      </Grid>
      {unchanged && <Typography variant="caption" color="textSecondary">Change at least one value.</Typography>}
      {error && <Typography role="alert" color="error">{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>Cancel</Button>
      <Button color="primary" variant="contained" onClick={submit}
        disabled={busy || unchanged || !values.code.trim() || !values.name.trim()}>
        {busy ? 'Submitting…' : 'Submit for review'}
      </Button>
    </DialogActions>
  </Dialog>;
}

/** One proposal awaiting review: what changes, who proposed it, and the buttons this user may press. */
function PendingChange({
  request, change, permissions, onDone,
}) {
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
  return <Paper variant="outlined" style={{ padding: 16, marginBottom: 12 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <Typography variant="subtitle1">{title(change)}</Typography>
      <StatusChip status="PAA_REVIEW" label="Awaiting review" />
    </div>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      Proposed by {change.submitted_by} on {formatDateTime(change.submitted_at)}.
    </Typography>
    {change.note && <Typography variant="body2" style={{ whiteSpace: 'pre-wrap', margin: '4px 0 8px' }}>“{change.note}”</Typography>}
    <Table size="small" style={{ maxWidth: 720 }}>
      <TableHead><TableRow>
        <TableCell>Field</TableCell>{change.previous && <TableCell>Now</TableCell>}<TableCell>Proposed</TableCell>
      </TableRow></TableHead>
      <TableBody>
        {FIELDS.map(([key, label]) => {
          const changed = change.previous && change.previous[key] !== change.proposed[key];
          return <TableRow key={key}>
            <TableCell>{label}</TableCell>
            {change.previous && <TableCell>{show(key, change.previous[key])}</TableCell>}
            <TableCell style={changed ? { fontWeight: 600, background: '#fff8e1' } : undefined}>
              {show(key, change.proposed[key])}
            </TableCell>
          </TableRow>;
        })}
      </TableBody>
    </Table>
    {error && <Typography role="alert" color="error" style={{ marginTop: 12 }}>{error}</Typography>}
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 16, flexWrap: 'wrap' }}>
      {permissions.review && !change.own && <>
        <Button variant="contained" color="primary" disabled={busy}
          onClick={() => act('review_sector_change', { decision: 'APPROVED' }, 'The change was approved and is now in effect.')}>
          Approve
        </Button>
        <Button variant="outlined" disabled={busy} onClick={() => setReturning(true)}>Return with comments</Button>
      </>}
      {change.own && <>
        <Button variant="outlined" disabled={busy}
          onClick={() => act('withdraw_sector_change', {}, 'The proposal was withdrawn.')}>Withdraw</Button>
        <Typography variant="body2" color="textSecondary">You proposed this change, so another user must review it.</Typography>
      </>}
      {!permissions.review && !change.own && <Typography variant="body2" color="textSecondary">
        A user with the right to approve sector changes must review it.
      </Typography>}
    </div>
    <Dialog open={returning} onClose={() => setReturning(false)} fullWidth maxWidth="sm">
      <DialogTitle>Return the proposal</DialogTitle>
      <DialogContent>
        <DialogContentText>Explain what {change.submitted_by} must change. The sector list stays as it is.</DialogContentText>
        <TextField autoFocus fullWidth multiline rows={3} variant="outlined" label="Comments" value={comment}
          onChange={(event) => setComment(event.target.value)} />
        {error && <Typography role="alert" color="error">{error}</Typography>}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setReturning(false)}>Cancel</Button>
        <Button color="primary" variant="contained" disabled={busy || !comment.trim()}
          onClick={() => act('review_sector_change', { decision: 'RETURNED', comment }, 'The proposal was returned to its maker.')}>
          Return
        </Button>
      </DialogActions>
    </Dialog>
  </Paper>;
}

function History({ history }) {
  if (!history?.length) {
    return <EmptyState icon={HistoryIcon} title="No earlier changes">
      Approved, returned and withdrawn proposals are listed here with who decided and why.
    </EmptyState>;
  }
  return <>
    <Table size="small">
      <TableHead><TableRow>
        <TableCell>Proposed</TableCell><TableCell>Change</TableCell><TableCell>Outcome</TableCell><TableCell>Comments</TableCell>
      </TableRow></TableHead>
      <TableBody>
        {history.map((change) => <TableRow key={change.id}>
          <TableCell>{change.submitted_by}<Typography variant="caption" color="textSecondary" display="block">
            {formatDateTime(change.submitted_at)}</Typography></TableCell>
          <TableCell>{title(change)}{change.previous && <Typography variant="caption" color="textSecondary" display="block">
            {FIELDS.filter(([key]) => change.previous[key] !== change.proposed[key])
              .map(([key, label]) => `${label}: ${show(key, change.previous[key])} → ${show(key, change.proposed[key])}`).join('; ')}
          </Typography>}</TableCell>
          <TableCell>{OUTCOME[change.status] || change.status}{change.reviewed_by
            && <Typography variant="caption" color="textSecondary" display="block">
              by {change.reviewed_by}, {formatDateTime(change.reviewed_at)}</Typography>}</TableCell>
          <TableCell style={{ whiteSpace: 'pre-wrap' }}>{change.review_comment || change.note || '—'}</TableCell>
        </TableRow>)}
      </TableBody>
    </Table>
  </>;
}

/** Propose activating or deactivating every ticked sector, one proposal each; they still need a reviewer. */
function BulkStatusDialog({
  request, bulk, onClose, onDone,
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setNote(''); setError(''); }, [bulk]);
  if (!bulk) return null;
  const word = bulk.active ? 'activation' : 'deactivation';
  const submit = async () => {
    setBusy(true); setError('');
    const failed = [];
    // eslint-disable-next-line no-restricted-syntax
    for (const sector of bulk.sectors) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await request(EXECUTE, {
          action: 'propose_sector',
          data: {
            id: sector.id, code: sector.code, name: sector.name, description: sector.description,
            is_active: bulk.active, note,
          },
        });
      } catch (failure) {
        failed.push(`${sector.code}: ${pwpMessage(failure.message)}`);
      }
    }
    setBusy(false);
    if (failed.length === bulk.sectors.length) { setError(failed.join(' · ')); return; }
    onDone(`${plural(bulk.sectors.length - failed.length, `${word} proposal`)} submitted for review.`
      + (failed.length ? ` Not submitted: ${failed.join(' · ')}` : ''));
  };
  return <Dialog open onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>Propose {word} of {plural(bulk.sectors.length, 'sector')}</DialogTitle>
    <DialogContent>
      <DialogContentText>
        {bulk.sectors.map((sector) => sector.name).join(', ')}. Each becomes a proposal another user must approve;
        until then the sectors stay as they are.
      </DialogContentText>
      <TextField fullWidth multiline rows={2} variant="outlined" margin="dense" label="Note for the reviewer (optional)"
        value={note} InputLabelProps={{ shrink: true }} onChange={(event) => setNote(event.target.value)} />
      {error && <Typography role="alert" color="error">{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>Cancel</Button>
      <Button color="primary" variant="contained" disabled={busy} onClick={submit}>
        {busy ? 'Submitting…' : 'Submit for review'}
      </Button>
    </DialogActions>
  </Dialog>;
}

export default function SectorsPage() {
  const classes = useStyles();
  const request = usePwpRequest('PWP_SECTORS');
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [proposing, setProposing] = useState(null);
  const [bulk, setBulk] = useState(null);
  const [tab, setTab] = useState(() => (new URLSearchParams(window.location.search).get('tab') || 'sectors'));
  const selection = useSelection();
  const load = useCallback(() => request(SECTORS)
    .then((data) => { setState(data?.pwpSectors || null); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request]);
  useEffect(() => { load(); }, [load]);
  const permissions = state?.permissions || {};
  const pending = state?.pending || [];
  const done = (message, next) => {
    setProposing(null); setBulk(null); selection.clear(); setNotice(message);
    if (next) setTab(next);
    load();
  };
  // a sector with a change awaiting review cannot take another, so it cannot be ticked
  const selectable = (state?.sectors || []).filter((sector) => !sector.pending).map((sector) => sector.id);
  const ticked = selectable.filter((id) => selection.has(id)).length;
  const chosen = (state?.sectors || []).filter((sector) => selection.has(sector.id));
  const propose = <Button variant="contained" color="primary" startIcon={<Add />} onClick={() => setProposing({})}>
    Propose a sector
  </Button>;

  return <div className={classes.page}>
    <Helmet title="Sectors" />
    <Section title="Sectors" subtitle="The sectors subprojects are captured under"
      actions={permissions.manage && <Grid item>{propose}</Grid>}>
      <Typography variant="body2" color="textSecondary">
        Only active sectors can be chosen when a subproject is captured. New sectors and changes take effect once a
        second user approves them. Deactivate a sector instead of removing it: subprojects already under it keep it.
      </Typography>
    </Section>
    <Paper className={classes.paper}>
      <Tabs value={tab} onChange={(_, next) => { setTab(next); setNotice(''); }} indicatorColor="primary" textColor="primary"
        style={{ borderBottom: '1px solid rgba(0,0,0,0.12)' }}>
        <Tab value="sectors" label={`Sectors${state ? ` (${state.sectors.length})` : ''}`} />
        <Tab value="pending" label={`Awaiting review (${pending.length})`} />
        <Tab value="history" label="Earlier changes" />
      </Tabs>
      <div className={classes.body}>
        <Notice error={error} notice={notice} />
        {!state && !error && <CircularProgress size={24} />}
        {state && tab === 'sectors' && !state.sectors.length && <EmptyState icon={Category} title="No sectors yet"
          action={permissions.manage && propose}>
          Subprojects are captured under a sector such as Roads, Water or Forestry. Propose the first one; once another
          user approves it, it can be chosen when capturing a subproject.
        </EmptyState>}
        {state && tab === 'sectors' && !!state.sectors.length && <>
          {permissions.manage && <SelectionBar count={selection.selected.size} noun="sector" onClear={selection.clear}>
            <Button size="small" variant="contained" color="primary" disabled={!chosen.some((sector) => !sector.is_active)}
              onClick={() => setBulk({ active: true, sectors: chosen.filter((sector) => !sector.is_active) })}>
              Propose activation
            </Button>
            <Button size="small" variant="contained" color="primary" disabled={!chosen.some((sector) => sector.is_active)}
              onClick={() => setBulk({ active: false, sectors: chosen.filter((sector) => sector.is_active) })}>
              Propose deactivation
            </Button>
          </SelectionBar>}
          <Table size="small">
            <TableHead><TableRow>
              {permissions.manage && <TableCell padding="checkbox">
                <Checkbox color="primary" disabled={!selectable.length}
                  checked={!!selectable.length && ticked === selectable.length}
                  indeterminate={ticked > 0 && ticked < selectable.length}
                  inputProps={{ 'aria-label': 'Select every sector' }}
                  onChange={(event) => selection.toggle(selectable, event.target.checked)} />
              </TableCell>}
              <TableCell>Code</TableCell><TableCell>Name</TableCell><TableCell>Description</TableCell>
              <TableCell align="right">Subprojects</TableCell><TableCell>Status</TableCell><TableCell>Last changed</TableCell>
              {permissions.manage && <TableCell />}
            </TableRow></TableHead>
            <TableBody>
              {state.sectors.map((sector) => <TableRow key={sector.id} hover selected={selection.has(sector.id)}
                style={{ opacity: sector.is_active ? 1 : 0.6 }}>
                {permissions.manage && <TableCell padding="checkbox">
                  <Tooltip title={sector.pending ? 'A change to this sector is awaiting review' : ''}>
                    <span><Checkbox color="primary" disabled={sector.pending} checked={selection.has(sector.id)}
                      inputProps={{ 'aria-label': `Select ${sector.name}` }}
                      onChange={(event) => selection.toggle([sector.id], event.target.checked)} /></span>
                  </Tooltip>
                </TableCell>}
                <TableCell><Typography variant="body2" style={{ fontWeight: 600 }}>{sector.code}</Typography></TableCell>
                <TableCell>{sector.name}</TableCell>
                <TableCell>{sector.description || '—'}</TableCell>
                <TableCell align="right">{sector.used.toLocaleString()}</TableCell>
                <TableCell>
                  <StatusChip status={sector.is_active ? 'APPROVED' : 'DRAFT'} label={sector.is_active ? 'Active' : 'Inactive'} />
                  {sector.pending && <Chip size="small" clickable label="Change awaiting review" onClick={() => setTab('pending')}
                    style={{ background: '#fff3e0', marginLeft: 6 }} />}
                </TableCell>
                <TableCell>{formatDate(sector.updated_at)}</TableCell>
                {permissions.manage && <TableCell align="right">
                  <Button size="small" color="primary" disabled={sector.pending} onClick={() => setProposing(sector)}>
                    Propose change
                  </Button>
                </TableCell>}
              </TableRow>)}
            </TableBody>
          </Table>
        </>}
        {state && tab === 'pending' && (pending.length
          ? pending.map((change) => <PendingChange key={change.id} request={request} change={change}
            permissions={permissions} onDone={(message) => done(message)} />)
          : <EmptyState icon={DoneAll} title="Nothing is awaiting review">
            New sectors and changes proposed by settings managers wait here until another user approves or returns them.
          </EmptyState>)}
        {state && tab === 'history' && <History history={state.history} />}
      </div>
    </Paper>
    <ProposeDialog request={request} sector={proposing} onClose={() => setProposing(null)}
      onDone={(message) => done(message, 'pending')} />
    <BulkStatusDialog request={request} bulk={bulk} onClose={() => setBulk(null)}
      onDone={(message) => done(message, 'pending')} />
  </div>;
}
