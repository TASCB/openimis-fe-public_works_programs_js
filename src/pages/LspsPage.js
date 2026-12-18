/* eslint-disable camelcase */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, MenuItem, Switch, Table, TableBody,
  TableCell, TableHead, TableRow, TextField, Typography,
} from '@material-ui/core';
import { Add } from '@material-ui/icons';
import { Helmet } from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  Confirm, EmptyState, Notice, SearchCriteria, Section, formatDate, pwpMessage, useStyles, useT,
} from '../components/pwpUi';
import { GENDER_LABEL } from '../components/SubprojectStaff';

/*
 * Local Service Providers (SRS FR 3.1.9): registered for a PAA (district) by a data entry clerk, optionally linked
 * to a user account so the LSP records attendance on the subprojects they are assigned to. A person, NIN, phone or
 * user account belongs to one active LSP only.
 */

const LSPS = `query PwpLsps($search: String, $includeInactive: Boolean, $first: Int, $offset: Int) {
  pwpLsps(search: $search, includeInactive: $includeInactive, first: $first, offset: $offset) }`;
const LSP = `query PwpLsp($id: UUID!) { pwpLsp(lspId: $id) }`;
const CHILDREN = `query PwpLocationChildren($parent: Int, $search: String) { pwpLocationChildren(parentId: $parent, search: $search) }`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;
const PAGE = 25;
const EMPTY = {
  first_name: '', last_name: '', dob: '', gender: '', nin: '', phone: '', skill: '',
};

/** Region, then PAA (district): where the LSP is registered. */
function PaaPicker({ request, value, onChange }) {
  const t = useT();
  const [regions, setRegions] = useState([]);
  const [region, setRegion] = useState('');
  const [districts, setDistricts] = useState([]);
  useEffect(() => {
    request(CHILDREN, { parent: null }).then((data) => {
      const rows = data?.pwpLocationChildren?.locations || [];
      // a user assigned to a district sees it at the top: offer it directly
      if (rows.some((row) => row.type === 'D')) {
        setDistricts(rows.filter((row) => row.type === 'D'));
        setRegions([]);
      } else setRegions(rows);
    }).catch(() => setRegions([]));
  }, [request]);
  useEffect(() => {
    if (!region) return;
    request(CHILDREN, { parent: Number(region) }).then((data) => setDistricts(
      (data?.pwpLocationChildren?.locations || []).filter((row) => row.type === 'D'),
    )).catch(() => setDistricts([]));
  }, [request, region]);
  return <Grid container spacing={2}>
    {!!regions.length && <Grid item xs={6}>
      <TextField fullWidth select margin="dense" label={t('Region')} value={region}
        onChange={(event) => { setRegion(event.target.value); onChange(''); }}>
        {regions.map((row) => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
      </TextField>
    </Grid>}
    <Grid item xs={regions.length ? 6 : 12}>
      <TextField fullWidth select margin="dense" label={t('PAA (district)')} value={value || ''} disabled={!districts.length}
        onChange={(event) => onChange(event.target.value)}>
        {districts.map((row) => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
      </TextField>
    </Grid>
  </Grid>;
}

function RegisterDialog({
  open, lsp, request, onClose, onSaved,
}) {
  const t = useT();
  const [values, setValues] = useState(EMPTY);
  const [locationId, setLocationId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setValues(lsp ? { ...EMPTY, ...lsp } : EMPTY);
    setLocationId(lsp?.paa?.id || '');
    setError('');
  }, [open, lsp]);
  const set = (key) => (event) => setValues({ ...values, [key]: event.target.value });
  const complete = values.phone.trim() && locationId
    && (lsp || (values.first_name.trim() && values.last_name.trim() && values.dob && values.gender));
  const save = async () => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, {
        action: 'save_lsp',
        data: lsp ? {
          id: lsp.id, phone: values.phone, nin: values.nin, skill: values.skill, location_id: locationId,
        } : { ...values, location_id: locationId },
      });
      onSaved(lsp ? t('The LSP was updated.') : t('The LSP was registered.'));
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  return <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
    <DialogTitle>{lsp ? t('Edit {name}', { name: lsp.name }) : t('Register an LSP')}</DialogTitle>
    <DialogContent>
      <Notice error={error} />
      <Grid container spacing={2}>
        <Grid item xs={6}><TextField fullWidth margin="dense" label={t('First name')} value={values.first_name}
          disabled={!!lsp} onChange={set('first_name')} /></Grid>
        <Grid item xs={6}><TextField fullWidth margin="dense" label={t('Last name')} value={values.last_name}
          disabled={!!lsp} onChange={set('last_name')} /></Grid>
        <Grid item xs={6}><TextField fullWidth type="date" margin="dense" label={t('Date of birth')} value={values.dob || ''}
          InputLabelProps={{ shrink: true }} disabled={!!lsp} onChange={set('dob')} /></Grid>
        <Grid item xs={6}><TextField fullWidth select margin="dense" label={t('Sex')} value={values.gender || ''}
          disabled={!!lsp} onChange={set('gender')}>
          {Object.entries(GENDER_LABEL).map(([value, label]) => <MenuItem key={value} value={value}>{t(label)}</MenuItem>)}
        </TextField></Grid>
        <Grid item xs={6}><TextField fullWidth margin="dense" label={t('NIN')} value={values.nin} onChange={set('nin')} /></Grid>
        <Grid item xs={6}><TextField fullWidth margin="dense" label={t('Phone')} required value={values.phone} onChange={set('phone')} /></Grid>
        <Grid item xs={12}><TextField fullWidth margin="dense" label={t('Skill or trade')} value={values.skill}
          placeholder={t('e.g. mason, technician, supervisor')} onChange={set('skill')} /></Grid>
      </Grid>
      <PaaPicker request={request} value={locationId} onChange={setLocationId} />
      {lsp?.paa && <Typography variant="caption" color="textSecondary">{t('Currently registered for {paa}.', { paa: lsp.paa.label })}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button variant="contained" color="primary" disabled={busy || !complete} onClick={save}>{busy ? t('Saving…') : t('Save')}</Button>
    </DialogActions>
  </Dialog>;
}

function Assignments({ request, lspId }) {
  const t = useT();
  const [rows, setRows] = useState(null);
  useEffect(() => {
    request(LSP, { id: lspId }).then((data) => setRows(data?.pwpLsp?.lsp?.assignments || [])).catch(() => setRows([]));
  }, [request, lspId]);
  if (rows === null) return <Typography variant="caption">…</Typography>;
  if (!rows.length) return <Typography variant="caption" color="textSecondary">{t('Not assigned to any subproject.')}</Typography>;
  return <>{rows.map((row) => <Typography key={row.id} variant="caption" display="block">
    {row.spd.name} · {formatDate(row.start_date)} – {row.end_date ? formatDate(row.end_date) : t('open')}
  </Typography>)}</>;
}

export default function LspsPage() {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_LSPS');
  const [search, setSearch] = useState('');
  const [inactive, setInactive] = useState(false);
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(null);
  const [deactivating, setDeactivating] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => request(LSPS, {
    search: search || null, includeInactive: inactive, first: PAGE, offset: page * PAGE,
  }).then((result) => { setData(result?.pwpLsps || null); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request, search, inactive, page]);
  useEffect(() => { const timer = setTimeout(load, 300); return () => clearTimeout(timer); }, [load]);
  const can = data?.permissions?.lsp_register;
  const deactivate = async () => {
    const row = deactivating;
    setDeactivating(null); setBusy(true); setError('');
    try {
      await request(EXECUTE, { action: 'deactivate_lsp', data: { id: row.id } });
      setNotice(t('{name} is inactive and no longer assigned to subprojects.', { name: row.name }));
      await load();
    } catch (failure) { setError(pwpMessage(failure.message)); } finally { setBusy(false); }
  };

  return <div className={classes.page}>
    <Helmet title={t('Local Service Providers')} />
    <SearchCriteria onSearch={load} onReset={() => { setSearch(''); setInactive(false); setPage(0); }}>
      <Grid item xs={12} md={4}>
        <TextField fullWidth label={t('Search by name, phone or NIN')} value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
      </Grid>
      <Grid item xs={12} md={3}>
        <FormControlLabel control={<Switch checked={inactive} onChange={(event) => { setInactive(event.target.checked); setPage(0); }} />}
          label={t('Show inactive')} />
      </Grid>
    </SearchCriteria>
    <Section title={t('Local Service Providers')} subtitle={t('Registered per PAA and assigned to subprojects, where they record attendance.')}
      actions={can && <Grid item><Button variant="contained" color="primary" startIcon={<Add />}
        onClick={() => setEditing({})}>{t('Register an LSP')}</Button></Grid>}>
      <Notice error={error} notice={notice} />
      {data && !data.lsps.length && <EmptyState title={t('No LSP yet')}>
        {can ? t('Register the LSPs of your PAA, then assign them to subprojects.') : t('No LSP is registered in your area.')}
      </EmptyState>}
      {data && !!data.lsps.length && <Table size="small">
        <TableHead><TableRow>
          <TableCell>{t('Name')}</TableCell><TableCell>{t('Sex')}</TableCell><TableCell>{t('Skill')}</TableCell>
          <TableCell>{t('Phone')}</TableCell><TableCell>{t('NIN')}</TableCell><TableCell>{t('PAA')}</TableCell>
          <TableCell align="right">{t('Subprojects')}</TableCell><TableCell />
        </TableRow></TableHead>
        <TableBody>
          {data.lsps.map((lsp) => <React.Fragment key={lsp.id}>
            <TableRow hover style={{ opacity: lsp.is_active ? 1 : 0.55 }}>
              <TableCell>{lsp.name}{!lsp.is_active && ` · ${t('Inactive')}`}</TableCell>
              <TableCell>{GENDER_LABEL[lsp.gender] ? t(GENDER_LABEL[lsp.gender]) : '—'}</TableCell>
              <TableCell>{lsp.skill || '—'}</TableCell>
              <TableCell>{lsp.phone}</TableCell>
              <TableCell>{lsp.nin || '—'}</TableCell>
              <TableCell>{lsp.paa.name}</TableCell>
              <TableCell align="right">
                <Button size="small" onClick={() => setExpanded(expanded === lsp.id ? null : lsp.id)}>{lsp.assignments}</Button>
              </TableCell>
              <TableCell align="right" style={{ whiteSpace: 'nowrap' }}>
                {can && lsp.is_active && <>
                  <Button size="small" color="primary" onClick={() => setEditing(lsp)}>{t('Edit')}</Button>
                  <Button size="small" disabled={busy} onClick={() => setDeactivating(lsp)}>{t('Deactivate')}</Button>
                </>}
              </TableCell>
            </TableRow>
            {expanded === lsp.id && <TableRow><TableCell colSpan={8}><Assignments request={request} lspId={lsp.id} /></TableCell></TableRow>}
          </React.Fragment>)}
        </TableBody>
      </Table>}
      {data && data.total_count > PAGE && <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
        <Button size="small" disabled={page === 0} onClick={() => setPage(page - 1)}>{t('Previous')}</Button>
        <Typography variant="body2" style={{ alignSelf: 'center' }}>
          {t('{from}–{to} of {total}', { from: page * PAGE + 1, to: Math.min((page + 1) * PAGE, data.total_count), total: data.total_count })}
        </Typography>
        <Button size="small" disabled={(page + 1) * PAGE >= data.total_count} onClick={() => setPage(page + 1)}>{t('Next')}</Button>
      </div>}
    </Section>
    <RegisterDialog open={!!editing} lsp={editing?.id ? editing : null} request={request} onClose={() => setEditing(null)}
      onSaved={async (message) => { setEditing(null); setNotice(message); await load(); }} />
    <Confirm open={!!deactivating} title={t('Deactivate {name}?', { name: deactivating?.name })} confirm={t('Deactivate')}
      busy={busy} onCancel={() => setDeactivating(null)} onConfirm={deactivate}>
      {t('Their open subproject assignments end today. Attendance already recorded stays.')}
    </Confirm>
  </div>;
}
