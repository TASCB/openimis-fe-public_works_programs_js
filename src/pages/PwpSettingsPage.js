/* eslint-disable camelcase */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Grid, Table,
  TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@material-ui/core';
import { Add, AccountBalance, Edit } from '@material-ui/icons';
import { Alert } from '@material-ui/lab';
import { Helmet } from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  EmptyState, Notice, Section, SelectionBar, formatMoney, plural, pwpMessage, useSelection, useStyles,
} from '../components/pwpUi';

/*
 * Each programme's daily wage and working-day limits, which its subprojects' muster rolls take when they are
 * created. A missing value is added, an existing one edited; tick several programmes to set a value for all of them.
 * Muster rolls already created keep what they took.
 */

const SETTINGS = `query PwpProgrammeSettings { pwpProgrammeSettings }`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;

const KINDS = {
  wage: {
    action: 'update_wage_settings',
    title: 'wage rate',
    fields: [['daily_wage', 'Daily wage (TZS)', { min: 0.01, step: '0.01' }]],
    empty: { daily_wage: '' },
  },
  working_days: {
    action: 'update_working_day_settings',
    title: 'working-day limits',
    fields: [
      ['maximum_monthly_days', 'Days per member a month', { min: 1, max: 31 }],
      ['maximum_total_days', 'Days per member in all', { min: 1 }],
    ],
    empty: { maximum_monthly_days: '20', maximum_total_days: '180' },
  },
};

/** Set a wage rate or working-day limits for one programme, or for every ticked one. */
function SettingDialog({
  request, editing, onClose, onSaved,
}) {
  const kind = editing && KINDS[editing.kind];
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!editing) return;
    const only = editing.programmes.length === 1 ? editing.programmes[0][editing.kind] : null;
    setValues(only ? Object.fromEntries(kind.fields.map(([key]) => [key, String(Number(only[key]))])) : kind.empty);
    setError('');
  }, [editing, kind]);
  if (!editing) return null;
  const { programmes } = editing;
  const single = programmes.length === 1 ? programmes[0] : null;
  const adding = single && !single[editing.kind];
  const save = async () => {
    setBusy(true); setError('');
    const failed = [];
    // one programme at a time, so one refusal does not stop the others
    // eslint-disable-next-line no-restricted-syntax
    for (const programme of programmes) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await request(EXECUTE, { action: kind.action, data: { programme_id: programme.id, ...values } });
      } catch (failure) {
        failed.push(`${programme.code}: ${pwpMessage(failure.message)}`);
      }
    }
    setBusy(false);
    if (failed.length === programmes.length) { setError(failed.join(' · ')); return; }
    const saved = programmes.length - failed.length;
    onSaved(single ? `${single.code}: ${kind.title} ${adding ? 'added' : 'saved'}.`
      : `The ${kind.title} were set for ${plural(saved, 'programme')}.${failed.length ? ` Not set: ${failed.join(' · ')}` : ''}`);
  };
  return <Dialog open onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>
      {single ? `${adding ? 'Add' : 'Edit'} the ${kind.title}: ${single.code} · ${single.name}`
        : `Set the ${kind.title} for ${plural(programmes.length, 'programme')}`}
    </DialogTitle>
    <DialogContent>
      <DialogContentText component="div">
        New muster rolls of {single ? "this programme's" : "these programmes'"} subprojects take this value. Muster rolls
        already created keep theirs.
        {!single && <Typography variant="body2" style={{ marginTop: 8 }}>
          {programmes.map((programme) => programme.code).join(', ')}
        </Typography>}
      </DialogContentText>
      <Grid container spacing={1}>
        {kind.fields.map(([key, label, inputProps]) => <Grid item xs={12} md={kind.fields.length > 1 ? 6 : 12} key={key}>
          <TextField fullWidth type="number" variant="outlined" margin="dense" label={label} value={values[key] ?? ''}
            InputLabelProps={{ shrink: true }} inputProps={inputProps}
            onChange={(event) => setValues({ ...values, [key]: event.target.value })} />
        </Grid>)}
      </Grid>
      {error && <Typography role="alert" color="error">{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>Cancel</Button>
      <Button color="primary" variant="contained" onClick={save}
        disabled={busy || kind.fields.some(([key]) => values[key] === '' || values[key] == null)}>
        {busy ? 'Saving…' : single ? (adding ? 'Add' : 'Save') : `Set for ${plural(programmes.length, 'programme')}`}
      </Button>
    </DialogActions>
  </Dialog>;
}

/** A setting's value with its Add or Edit button. */
function SettingCell({ value, children, onClick }) {
  return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
    {value ? <div>{children}</div> : <Typography variant="body2" color="textSecondary">Not set</Typography>}
    <Button size="small" color="primary" variant={value ? 'text' : 'outlined'} startIcon={value ? <Edit /> : <Add />}
      onClick={onClick}>{value ? 'Edit' : 'Add'}</Button>
  </div>;
}

export default function PwpSettingsPage() {
  const classes = useStyles();
  const request = usePwpRequest('PWP_SETTINGS');
  const [programmes, setProgrammes] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(null);
  const selection = useSelection();
  const load = useCallback(() => request(SETTINGS)
    .then((data) => { setProgrammes(data?.pwpProgrammeSettings?.programmes || []); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request]);
  useEffect(() => { load(); }, [load]);
  const missing = (programmes || []).filter((programme) => !programme.wage || !programme.working_days).length;
  const ids = (programmes || []).map((programme) => programme.id);
  const ticked = ids.filter((id) => selection.has(id)).length;
  const chosen = () => programmes.filter((programme) => selection.has(programme.id));

  return <div className={classes.page}>
    <Helmet title="Wage & working days" />
    <Section title="Wage & working days" subtitle="What each programme's muster rolls take when they are created">
      <Typography variant="body2" color="textSecondary" gutterBottom>
        A programme needs both before its subprojects can create muster rolls. Changes apply to new muster rolls only;
        existing ones and their payrolls keep the values they took.
      </Typography>
      {!!missing && <Alert severity="warning" style={{ margin: '8px 0 12px' }}>
        {missing} programme{missing === 1 ? ' is' : 's are'} missing a value, so {missing === 1 ? 'its' : 'their'} subprojects
        cannot create muster rolls yet.
      </Alert>}
      <Notice error={error} notice={notice} />
      {!programmes && !error && <CircularProgress size={24} />}
      {programmes && !programmes.length && <EmptyState icon={AccountBalance} title="No programmes in your area">
        Wage rates and working-day limits are set per Public Works programme. Programmes appear here once they are set
        up and active in the locations assigned to you.
      </EmptyState>}
      {!!programmes?.length && <>
        <SelectionBar count={selection.selected.size} noun="programme" onClear={selection.clear}>
          <Button size="small" variant="contained" color="primary" onClick={() => setEditing({ programmes: chosen(), kind: 'wage' })}>
            Set wage rate
          </Button>
          <Button size="small" variant="contained" color="primary"
            onClick={() => setEditing({ programmes: chosen(), kind: 'working_days' })}>Set working-day limits</Button>
        </SelectionBar>
        <Table size="small">
          <TableHead><TableRow>
            <TableCell padding="checkbox">
              <Checkbox color="primary" checked={ticked === ids.length} indeterminate={ticked > 0 && ticked < ids.length}
                inputProps={{ 'aria-label': 'Select every programme' }}
                onChange={(event) => selection.toggle(ids, event.target.checked)} />
            </TableCell>
            <TableCell>Programme</TableCell>
            <TableCell style={{ width: '30%' }}>Wage rate</TableCell>
            <TableCell style={{ width: '35%' }}>Working-day limits (per member)</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {programmes.map((programme) => <TableRow key={programme.id} hover selected={selection.has(programme.id)}>
              <TableCell padding="checkbox">
                <Checkbox color="primary" checked={selection.has(programme.id)}
                  inputProps={{ 'aria-label': `Select ${programme.code}` }}
                  onChange={(event) => selection.toggle([programme.id], event.target.checked)} />
              </TableCell>
              <TableCell>
                <Typography variant="body2" style={{ fontWeight: 600 }}>{programme.code}</Typography>
                <Typography variant="caption" color="textSecondary">{programme.name}</Typography>
              </TableCell>
              <TableCell>
                <SettingCell value={programme.wage} onClick={() => setEditing({ programmes: [programme], kind: 'wage' })}>
                  <Typography variant="body2">TZS {formatMoney(programme.wage?.daily_wage)} a day</Typography>
                </SettingCell>
              </TableCell>
              <TableCell>
                <SettingCell value={programme.working_days}
                  onClick={() => setEditing({ programmes: [programme], kind: 'working_days' })}>
                  <Typography variant="body2">
                    {programme.working_days?.maximum_monthly_days} a month · {programme.working_days?.maximum_total_days} in all
                  </Typography>
                </SettingCell>
              </TableCell>
            </TableRow>)}
          </TableBody>
        </Table>
      </>}
    </Section>
    <SettingDialog request={request} editing={editing} onClose={() => setEditing(null)}
      onSaved={(message) => { setEditing(null); selection.clear(); setNotice(message); load(); }} />
  </div>;
}
