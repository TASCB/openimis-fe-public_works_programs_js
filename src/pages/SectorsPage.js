/* eslint-disable camelcase */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
  FormControlLabel, Grid, IconButton, MenuItem, Paper, Switch, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@material-ui/core';
import {
  Add, Category, Delete, DoneAll, History as HistoryIcon,
} from '@material-ui/icons';
import { Helmet } from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  EmptyState, Notice, SearchCriteria, Section, SelectionBar, StatusChip, formatDate, formatDateTime, pwpMessage, useSelection,
  useStyles, useT,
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
  code: '', name: '', description: '', is_active: true, note: '', data_sheet_fields: [], assets: [],
};
// a sector's assets: [{ name, unit }]; a name kept before assets had units reads with no unit
const toAssets = (list) => (list || []).map((item) => (typeof item === 'string' ? { name: item, unit: '' } : item));
const cleanAssets = (list) => toAssets(list).map((item) => ({ name: item.name.trim(), unit: (item.unit || '').trim() }))
  .filter((item) => item.name);
const assetText = (list) => toAssets(list).map((item) => (item.unit ? `${item.name} (${item.unit})` : item.name)).join(', ');
const FIELD_TYPES = { number: 'Number', text: 'Text', date: 'Date' };
const blankField = () => ({
  key: '', label: '', type: 'number', unit: '', required: false, output: false,
});
const OUTCOME = {
  APPROVED: 'Approved', RETURNED: 'Returned', WITHDRAWN: 'Withdrawn', PENDING: 'Awaiting review',
};
const FIELDS = [['code', 'Code'], ['name', 'Name'], ['description', 'Description'], ['is_active', 'Status'],
  ['data_sheet_fields', 'Data sheet'], ['assets', 'Assets']];
const sheetText = (fields) => (fields || []).map((field) => `${field.label}${field.unit ? ` (${field.unit})` : ''}`
  + `${field.output ? ' ★' : ''}${field.required ? ' *' : ''}`).join(', ');
const show = (t, key, value) => {
  if (key === 'is_active') return t(value ? 'Active' : 'Inactive');
  if (key === 'data_sheet_fields') return sheetText(value) || '—';
  if (key === 'assets') return assetText(value) || '—';
  return value || '—';
};
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const UNITS = ['number', 'km', 'm', 'm²', 'm³', 'ha', 'litres'];

/** The assets a subproject of the sector can plan or create, each with the unit its quantities are counted in. */
function AssetEditor({ assets, onChange }) {
  const t = useT();
  const change = (index, patch) => onChange(assets.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const names = assets.map((item) => item.name.trim().toLowerCase());
  return <>
    <Typography variant="subtitle2" style={{ marginTop: 8 }}>{t('Assets')}</Typography>
    <Typography variant="caption" color="textSecondary" display="block">
      {t('What a subproject of this sector can plan or create, and the unit its planned and created quantities are counted in. The data sheet offers these assets.')}
    </Typography>
    {!!assets.length && <Table size="small">
      <TableHead><TableRow>
        <TableCell>{t('Asset name')}</TableCell><TableCell>{t('Unit')}</TableCell><TableCell />
      </TableRow></TableHead>
      <TableBody>
        {assets.map((item, index) => {
          const name = item.name.trim().toLowerCase();
          const twice = !!name && names.indexOf(name) !== index;
          const unnamed = !name && !!item.unit.trim();
          // eslint-disable-next-line react/no-array-index-key
          return <TableRow key={index}>
            <TableCell><TextField size="small" fullWidth value={item.name} placeholder={t('Classroom')}
              error={twice || unnamed} helperText={twice ? t('Listed twice') : unnamed ? t('Enter the asset name') : ''}
              inputProps={{ 'aria-label': t('Asset name'), maxLength: 200 }}
              onChange={(event) => change(index, { name: event.target.value })} /></TableCell>
            <TableCell style={{ width: 160 }}>
              <TextField size="small" select fullWidth value={item.unit}
                inputProps={{ 'aria-label': t('Unit') }} onChange={(event) => change(index, { unit: event.target.value })}
                SelectProps={{ displayEmpty: true }}>
                <MenuItem value=""><em>{t('Choose a unit')}</em></MenuItem>
                {[...new Set([...UNITS, ...(item.unit ? [item.unit] : [])])].map((unit) => <MenuItem key={unit}
                  value={unit}>{unit === 'number' ? t('Number (count)') : unit}</MenuItem>)}
              </TextField>
            </TableCell>
            <TableCell padding="checkbox"><IconButton size="small" aria-label={t('Remove')}
              onClick={() => onChange(assets.filter((_, i) => i !== index))}><Delete fontSize="small" /></IconButton></TableCell>
          </TableRow>;
        })}
      </TableBody>
    </Table>}
    <Button size="small" color="primary" startIcon={<Add />} onClick={() => onChange([...assets, { name: '', unit: 'number' }])}>
      {t('Add asset')}
    </Button>
  </>;
}
const assetsReady = (assets) => {
  const names = assets.map((item) => item.name.trim().toLowerCase()).filter(Boolean);
  return new Set(names).size === names.length && assets.every((item) => item.name.trim() || !item.unit.trim());
};

/**
 * The fields of a sector's subproject data sheet (SRS FR 3.1.6): filled in when a subproject is captured, and the
 * planned outputs (★) are what progress and completion are reported against.
 */
function DataSheetEditor({ fields, onChange }) {
  const t = useT();
  const change = (index, patch) => onChange(fields.map((field, i) => (i === index ? { ...field, ...patch } : field)));
  return <>
    <Typography variant="subtitle2" style={{ marginTop: 8 }}>{t('Subproject data sheet')}</Typography>
    <Typography variant="caption" color="textSecondary" display="block">
      {t('The details captured for each subproject of this sector. Mark the planned outputs (numbers) that progress is reported against.')}
    </Typography>
    {!!fields.length && <Table size="small">
      <TableHead><TableRow>
        <TableCell>{t('Label')}</TableCell><TableCell>{t('Type')}</TableCell><TableCell>{t('Unit')}</TableCell>
        <TableCell>{t('Required')}</TableCell><TableCell>{t('Planned output')}</TableCell><TableCell />
      </TableRow></TableHead>
      <TableBody>
        {fields.map((field, index) => <TableRow key={field.key || `new-${index}`}>
          <TableCell><TextField size="small" value={field.label} inputProps={{ 'aria-label': t('Label'), maxLength: 100 }}
            onChange={(event) => change(index, { label: event.target.value })} /></TableCell>
          <TableCell><TextField size="small" select value={field.type} inputProps={{ 'aria-label': t('Type') }}
            onChange={(event) => change(index, { type: event.target.value, output: event.target.value === 'number' && field.output })}>
            {Object.entries(FIELD_TYPES).map(([value, label]) => <MenuItem key={value} value={value}>{t(label)}</MenuItem>)}
          </TextField></TableCell>
          <TableCell><TextField size="small" value={field.unit || ''} style={{ width: 80 }} placeholder="km"
            inputProps={{ 'aria-label': t('Unit'), maxLength: 20 }} onChange={(event) => change(index, { unit: event.target.value })} /></TableCell>
          <TableCell padding="checkbox"><Checkbox color="primary" checked={!!field.required}
            inputProps={{ 'aria-label': t('Required') }} onChange={(event) => change(index, { required: event.target.checked })} /></TableCell>
          <TableCell padding="checkbox"><Checkbox color="primary" checked={!!field.output} disabled={field.type !== 'number'}
            inputProps={{ 'aria-label': t('Planned output') }} onChange={(event) => change(index, { output: event.target.checked })} /></TableCell>
          <TableCell><IconButton size="small" aria-label={t('Remove')}
            onClick={() => onChange(fields.filter((_, i) => i !== index))}><Delete fontSize="small" /></IconButton></TableCell>
        </TableRow>)}
      </TableBody>
    </Table>}
    <Button size="small" color="primary" startIcon={<Add />} onClick={() => onChange([...fields, blankField()])}>
      {t('Add field')}
    </Button>
  </>;
}
const title = (t, change) => (change.kind === 'NEW'
  ? t('New sector: {code} · {name}', { code: change.proposed.code, name: change.proposed.name })
  : t('Change to {name}', { name: change.previous.name }));

/** Propose a new sector, or a change to one; it goes to review. */
function ProposeDialog({
  request, sector, onClose, onDone,
}) {
  const t = useT();
  const [values, setValues] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    setValues(sector?.id ? {
      ...EMPTY, ...sector, data_sheet_fields: sector.data_sheet_fields || [], assets: toAssets(sector.assets), note: '',
    } : EMPTY);
    setError('');
  }, [sector]);
  const set = (key) => (event) => setValues({ ...values, [key]: event.target.value });
  const current = (key) => {
    if (key === 'code') return values.code.trim().toUpperCase();
    return key === 'assets' ? cleanAssets(values.assets) : values[key];
  };
  const unchanged = sector?.id && FIELDS.every(([key]) => same(current(key),
    key === 'assets' ? toAssets(sector[key]) : key === 'data_sheet_fields' ? sector[key] || [] : sector[key]));
  const sheetReady = values.data_sheet_fields.every((field) => field.label.trim());
  const submit = async () => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, {
        action: 'propose_sector',
        data: {
          id: sector.id || null, code: values.code, name: values.name, description: values.description,
          is_active: values.is_active, note: values.note, data_sheet_fields: values.data_sheet_fields,
          assets: cleanAssets(values.assets),
        },
      });
      onDone(t('The proposal was submitted. The sector list changes once another user approves it.'));
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  return <Dialog open={!!sector} onClose={onClose} fullWidth maxWidth="md">
    <DialogTitle>{sector?.id ? t('Propose a change to {name}', { name: sector.name }) : t('Propose a new sector')}</DialogTitle>
    <DialogContent>
      <DialogContentText>{t('Another user must approve it before it takes effect.')}</DialogContentText>
      <Grid container spacing={1}>
        <Grid item xs={12} md={4}>
          <TextField fullWidth margin="dense" label={t('Code')} value={values.code} inputProps={{ maxLength: 32, style: { textTransform: 'uppercase' } }}
            onChange={set('code')} placeholder="ROADS" />
        </Grid>
        <Grid item xs={12} md={8}>
          <TextField fullWidth margin="dense" label={t('Name')} value={values.name} inputProps={{ maxLength: 100 }} onChange={set('name')} placeholder={t('Roads')} />
        </Grid>
        <Grid item xs={12}>
          <TextField fullWidth multiline rows={2} margin="dense" label={t('Description (optional)')}
            value={values.description} onChange={set('description')} />
        </Grid>
        <Grid item xs={12}>
          <DataSheetEditor fields={values.data_sheet_fields}
            onChange={(fields) => setValues((old) => ({ ...old, data_sheet_fields: fields }))} />
        </Grid>
        <Grid item xs={12}>
          <AssetEditor assets={values.assets} onChange={(assets) => setValues((old) => ({ ...old, assets }))} />
        </Grid>
        {sector?.id && <Grid item xs={12}>
          <FormControlLabel label={t('Active: can be chosen for new subprojects')}
            control={<Switch color="primary" checked={!!values.is_active}
              onChange={(event) => setValues({ ...values, is_active: event.target.checked })} />} />
        </Grid>}
        <Grid item xs={12}>
          <TextField fullWidth multiline rows={2} margin="dense" label={t('Note for the reviewer (optional)')}
            value={values.note} onChange={set('note')} />
        </Grid>
      </Grid>
      {unchanged && <Typography variant="caption" color="textSecondary">{t('Change at least one value.')}</Typography>}
      {error && <Typography role="alert" color="error">{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button color="primary" variant="contained" onClick={submit}
        disabled={busy || unchanged || !sheetReady || !assetsReady(values.assets) || !values.code.trim() || !values.name.trim()}>
        {busy ? t('Submitting…') : t('Submit for review')}
      </Button>
    </DialogActions>
  </Dialog>;
}

/** One proposal awaiting review: what changes, who proposed it, and the buttons this user may press. */
function PendingChange({
  request, change, permissions, onDone,
}) {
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
  return <Paper variant="outlined" style={{ padding: 16, marginBottom: 12 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <Typography variant="subtitle1">{title(t, change)}</Typography>
      <StatusChip status="PAA_REVIEW" label={t('Awaiting review')} />
    </div>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      {t('Proposed by {by} on {when}.', { by: change.submitted_by, when: formatDateTime(change.submitted_at) })}
    </Typography>
    {change.note && <Typography variant="body2" style={{ whiteSpace: 'pre-wrap', margin: '4px 0 8px' }}>“{change.note}”</Typography>}
    <Table size="small" style={{ maxWidth: 720 }}>
      <TableHead><TableRow>
        <TableCell>{t('Field')}</TableCell>{change.previous && <TableCell>{t('Now')}</TableCell>}<TableCell>{t('Proposed')}</TableCell>
      </TableRow></TableHead>
      <TableBody>
        {FIELDS.map(([key, label]) => {
          const changed = change.previous && !same(change.previous[key], change.proposed[key]);
          return <TableRow key={key}>
            <TableCell>{t(label)}</TableCell>
            {change.previous && <TableCell>{show(t, key, change.previous[key])}</TableCell>}
            <TableCell style={changed ? { fontWeight: 600, background: '#fff8e1' } : undefined}>
              {show(t, key, change.proposed[key])}
            </TableCell>
          </TableRow>;
        })}
      </TableBody>
    </Table>
    {error && <Typography role="alert" color="error" style={{ marginTop: 12 }}>{error}</Typography>}
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 16, flexWrap: 'wrap' }}>
      {permissions.review && !change.own && <>
        <Button variant="contained" color="primary" disabled={busy}
          onClick={() => act('review_sector_change', { decision: 'APPROVED' }, t('The change was approved and is now in effect.'))}>
          {t('Approve')}
        </Button>
        <Button variant="outlined" disabled={busy} onClick={() => setReturning(true)}>{t('Return with comments')}</Button>
      </>}
      {change.own && <>
        <Button variant="outlined" disabled={busy}
          onClick={() => act('withdraw_sector_change', {}, t('The proposal was withdrawn.'))}>{t('Withdraw')}</Button>
        <Typography variant="body2" color="textSecondary">{t('You proposed this change, so another user must review it.')}</Typography>
      </>}
      {!permissions.review && !change.own && <Typography variant="body2" color="textSecondary">
        {t('A user with the right to approve sector changes must review it.')}
      </Typography>}
    </div>
    <Dialog open={returning} onClose={() => setReturning(false)} fullWidth maxWidth="sm">
      <DialogTitle>{t('Return the proposal')}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t('Explain what {name} must change. The sector list stays as it is.', { name: change.submitted_by })}</DialogContentText>
        <TextField autoFocus fullWidth multiline rows={3} label={t('Comments')} value={comment}
          onChange={(event) => setComment(event.target.value)} />
        {error && <Typography role="alert" color="error">{error}</Typography>}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setReturning(false)}>{t('Cancel')}</Button>
        <Button color="primary" variant="contained" disabled={busy || !comment.trim()}
          onClick={() => act('review_sector_change', { decision: 'RETURNED', comment }, t('The proposal was returned to its maker.'))}>
          {t('Return')}
        </Button>
      </DialogActions>
    </Dialog>
  </Paper>;
}

function History({ history }) {
  const t = useT();
  if (!history?.length) {
    return <EmptyState icon={HistoryIcon} title={t('No earlier changes')}>
      {t('Approved, returned and withdrawn proposals are listed here with who decided and why.')}
    </EmptyState>;
  }
  return <>
    <Table size="small">
      <TableHead><TableRow>
        <TableCell>{t('Proposed')}</TableCell><TableCell>{t('Change')}</TableCell><TableCell>{t('Outcome')}</TableCell>
        <TableCell>{t('Comments')}</TableCell>
      </TableRow></TableHead>
      <TableBody>
        {history.map((change) => <TableRow key={change.id}>
          <TableCell>{change.submitted_by}<Typography variant="caption" color="textSecondary" display="block">
            {formatDateTime(change.submitted_at)}</Typography></TableCell>
          <TableCell>{title(t, change)}{change.previous && <Typography variant="caption" color="textSecondary" display="block">
            {FIELDS.filter(([key]) => !same(change.previous[key], change.proposed[key]))
              .map(([key, label]) => `${t(label)}: ${show(t, key, change.previous[key])} → ${show(t, key, change.proposed[key])}`).join('; ')}
          </Typography>}</TableCell>
          <TableCell>{OUTCOME[change.status] ? t(OUTCOME[change.status]) : change.status}{change.reviewed_by
            && <Typography variant="caption" color="textSecondary" display="block">
              {t('by {by}, {when}', { by: change.reviewed_by, when: formatDateTime(change.reviewed_at) })}</Typography>}</TableCell>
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
  const t = useT();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setNote(''); setError(''); }, [bulk]);
  if (!bulk) return null;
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
    const sent = bulk.sectors.length - failed.length;
    onDone((bulk.active
      ? t('{count, plural, one {# activation proposal} other {# activation proposals}} submitted for review.', { count: sent })
      : t('{count, plural, one {# deactivation proposal} other {# deactivation proposals}} submitted for review.', { count: sent }))
      + (failed.length ? ` ${t('Not submitted:')} ${failed.join(' · ')}` : ''));
  };
  return <Dialog open onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>{bulk.active
      ? t('Propose activation of {count, plural, one {# sector} other {# sectors}}', { count: bulk.sectors.length })
      : t('Propose deactivation of {count, plural, one {# sector} other {# sectors}}', { count: bulk.sectors.length })}</DialogTitle>
    <DialogContent>
      <DialogContentText>
        {bulk.sectors.map((sector) => sector.name).join(', ')}.{' '}
        {t('Each becomes a proposal another user must approve; until then the sectors stay as they are.')}
      </DialogContentText>
      <TextField fullWidth multiline rows={2} margin="dense" label={t('Note for the reviewer (optional)')}
        value={note} onChange={(event) => setNote(event.target.value)} />
      {error && <Typography role="alert" color="error">{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button color="primary" variant="contained" disabled={busy} onClick={submit}>
        {busy ? t('Submitting…') : t('Submit for review')}
      </Button>
    </DialogActions>
  </Dialog>;
}

export default function SectorsPage() {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_SECTORS');
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [proposing, setProposing] = useState(null);
  const [bulk, setBulk] = useState(null);
  const [tab, setTab] = useState(() => (new URLSearchParams(window.location.search).get('tab') || 'sectors'));
  const selection = useSelection();
  const [search, setSearch] = useState('');
  const [active, setActive] = useState('');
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
  const needle = search.trim().toLowerCase();
  const sectors = (state?.sectors || []).filter((sector) => (!needle
    || `${sector.code} ${sector.name} ${sector.description || ''}`.toLowerCase().includes(needle))
    && (!active || (active === 'ACTIVE') === sector.is_active));
  const propose = <Button variant="contained" color="primary" startIcon={<Add />} onClick={() => setProposing({})}>
    {t('Propose a sector')}
  </Button>;

  return <div className={classes.page}>
    <Helmet title={t('Sectors')} />
    <Section title={t('Sectors')} subtitle={t('The sectors subprojects are captured under')}
      actions={permissions.manage && <Grid item>{propose}</Grid>}>
      <Typography variant="body2" color="textSecondary">
        {t('Only active sectors can be chosen when a subproject is captured. New sectors and changes take effect once a second user approves them. Deactivate a sector instead of removing it: subprojects already under it keep it.')}
      </Typography>
    </Section>
    <SearchCriteria onSearch={load} onReset={() => { setSearch(''); setActive(''); }}>
      <Grid item xs={12} md={4}>
        <TextField fullWidth label={t('Search code, name or description')} value={search}
          onChange={(event) => setSearch(event.target.value)} />
      </Grid>
      <Grid item xs={12} md={3}>
        <TextField select fullWidth label={t('Status')} value={active} onChange={(event) => setActive(event.target.value)}
          SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
          <MenuItem value="">{t('All')}</MenuItem>
          <MenuItem value="ACTIVE">{t('Active')}</MenuItem>
          <MenuItem value="INACTIVE">{t('Inactive')}</MenuItem>
        </TextField>
      </Grid>
    </SearchCriteria>
    <Paper className={classes.paper}>
      <Tabs value={tab} onChange={(_, next) => { setTab(next); setNotice(''); }} indicatorColor="primary" textColor="primary"
        style={{ borderBottom: '1px solid rgba(0,0,0,0.12)' }}>
        <Tab value="sectors" label={`${t('Sectors')}${state ? ` (${state.sectors.length})` : ''}`} />
        <Tab value="pending" label={`${t('Awaiting review')} (${pending.length})`} />
        <Tab value="history" label={t('Earlier changes')} />
      </Tabs>
      <div className={classes.body}>
        <Notice error={error} notice={notice} />
        {!state && !error && <CircularProgress size={24} />}
        {state && tab === 'sectors' && !state.sectors.length && <EmptyState icon={Category} title={t('No sectors yet')}
          action={permissions.manage && propose}>
          {t('Subprojects are captured under a sector such as Roads, Water or Forestry. Propose the first one; once another user approves it, it can be chosen when capturing a subproject.')}
        </EmptyState>}
        {state && tab === 'sectors' && !!state.sectors.length && <>
          {permissions.manage && <SelectionBar count={selection.selected.size} onClear={selection.clear}
            label={t('{count, plural, one {# sector selected} other {# sectors selected}}', { count: selection.selected.size })}>
            <Button size="small" variant="contained" color="primary" disabled={!chosen.some((sector) => !sector.is_active)}
              onClick={() => setBulk({ active: true, sectors: chosen.filter((sector) => !sector.is_active) })}>
              {t('Propose activation')}
            </Button>
            <Button size="small" variant="contained" color="primary" disabled={!chosen.some((sector) => sector.is_active)}
              onClick={() => setBulk({ active: false, sectors: chosen.filter((sector) => sector.is_active) })}>
              {t('Propose deactivation')}
            </Button>
          </SelectionBar>}
          <Table size="small">
            <TableHead><TableRow>
              {permissions.manage && <TableCell padding="checkbox">
                <Checkbox color="primary" disabled={!selectable.length}
                  checked={!!selectable.length && ticked === selectable.length}
                  indeterminate={ticked > 0 && ticked < selectable.length}
                  inputProps={{ 'aria-label': t('Select every sector') }}
                  onChange={(event) => selection.toggle(selectable, event.target.checked)} />
              </TableCell>}
              <TableCell>{t('Code')}</TableCell><TableCell>{t('Name')}</TableCell><TableCell>{t('Description')}</TableCell>
              <TableCell align="right">{t('Subprojects')}</TableCell><TableCell>{t('Status')}</TableCell>
              <TableCell>{t('Last changed')}</TableCell>
              {permissions.manage && <TableCell />}
            </TableRow></TableHead>
            <TableBody>
              {!sectors.length && <TableRow><TableCell colSpan={8} align="center">
                <Typography variant="body2" color="textSecondary">{t('No sector matches these filters')}</Typography>
              </TableCell></TableRow>}
              {sectors.map((sector) => <TableRow key={sector.id} hover selected={selection.has(sector.id)}
                style={{ opacity: sector.is_active ? 1 : 0.6 }}>
                {permissions.manage && <TableCell padding="checkbox">
                  <Tooltip title={sector.pending ? t('A change to this sector is awaiting review') : ''}>
                    <span><Checkbox color="primary" disabled={sector.pending} checked={selection.has(sector.id)}
                      inputProps={{ 'aria-label': t('Select {name}', { name: sector.name }) }}
                      onChange={(event) => selection.toggle([sector.id], event.target.checked)} /></span>
                  </Tooltip>
                </TableCell>}
                <TableCell><Typography variant="body2" style={{ fontWeight: 600 }}>{sector.code}</Typography></TableCell>
                <TableCell>{sector.name}</TableCell>
                <TableCell>
                  {sector.description || '—'}
                  {!!sector.assets?.length && <Typography variant="caption" color="textSecondary" display="block">
                    {t('Assets: {assets}', { assets: assetText(sector.assets) })}
                  </Typography>}
                  {!!sector.data_sheet_fields?.length && <Typography variant="caption" color="textSecondary" display="block">
                    {t('Data sheet: {fields}', { fields: sheetText(sector.data_sheet_fields) })}
                  </Typography>}
                </TableCell>
                <TableCell align="right">{sector.used.toLocaleString()}</TableCell>
                <TableCell>
                  <StatusChip status={sector.is_active ? 'APPROVED' : 'DRAFT'} label={t(sector.is_active ? 'Active' : 'Inactive')} />
                  {sector.pending && <Chip size="small" clickable label={t('Change awaiting review')} onClick={() => setTab('pending')}
                    style={{ background: '#fff3e0', marginLeft: 6 }} />}
                </TableCell>
                <TableCell>{formatDate(sector.updated_at)}</TableCell>
                {permissions.manage && <TableCell align="right">
                  <Button size="small" color="primary" disabled={sector.pending} onClick={() => setProposing(sector)}>
                    {t('Propose change')}
                  </Button>
                </TableCell>}
              </TableRow>)}
            </TableBody>
          </Table>
        </>}
        {state && tab === 'pending' && (pending.length
          ? pending.map((change) => <PendingChange key={change.id} request={request} change={change}
            permissions={permissions} onDone={(message) => done(message)} />)
          : <EmptyState icon={DoneAll} title={t('Nothing is awaiting review')}>
            {t('New sectors and changes proposed by settings managers wait here until another user approves or returns them.')}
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
