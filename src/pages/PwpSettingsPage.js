/* eslint-disable camelcase */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Grid, Table,
  TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@material-ui/core';
import { Add, Edit } from '@material-ui/icons';
import { Helmet } from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  Notice, Section, formatDate, formatMoney, pwpMessage, useStyles,
} from '../components/pwpUi';

/*
 * Each programme's daily wage and working-day limits, which its subprojects' muster rolls take when they are
 * created. A missing value is added, an existing one edited; muster rolls already created keep what they took.
 */

const SETTINGS = `query PwpProgrammeSettings { pwpProgrammeSettings }`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;

const KINDS = {
  wage: {
    action: 'update_wage_settings',
    title: 'daily wage',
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

function SettingDialog({
  request, editing, onClose, onSaved,
}) {
  const kind = editing && KINDS[editing.kind];
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!editing) return;
    const current = editing.programme[editing.kind];
    setValues(current ? Object.fromEntries(kind.fields.map(([key]) => [key, String(Number(current[key]))])) : kind.empty);
    setError('');
  }, [editing, kind]);
  const save = async () => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, { action: kind.action, data: { programme_id: editing.programme.id, ...values } });
      onSaved(`${editing.programme.code}: ${kind.title} ${editing.programme[editing.kind] ? 'saved' : 'added'}.`);
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  if (!editing) return null;
  const adding = !editing.programme[editing.kind];
  return <Dialog open onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>{adding ? 'Add' : 'Edit'} the {kind.title}: {editing.programme.code} · {editing.programme.name}</DialogTitle>
    <DialogContent>
      <DialogContentText>
        New muster rolls of this programme&apos;s subprojects take this value. Muster rolls already created keep theirs.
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
        {adding ? 'Add' : 'Save'}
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
  const load = useCallback(() => request(SETTINGS)
    .then((data) => { setProgrammes(data?.pwpProgrammeSettings?.programmes || []); setError(''); })
    .catch((failure) => setError(pwpMessage(failure.message))), [request]);
  useEffect(() => { load(); }, [load]);
  const missing = (programmes || []).filter((programme) => !programme.wage || !programme.working_days).length;

  return <div className={classes.page}>
    <Helmet title="Wage & working-day settings" />
    <Section title="Wage & working-day settings" subtitle="What each programme's muster rolls take when they are created">
      <Typography variant="body2" color="textSecondary" gutterBottom>
        A programme needs both before its subprojects can create muster rolls. Changes apply to new muster rolls only;
        existing ones and their payrolls keep the values they took.
      </Typography>
      {!!missing && <Typography variant="body2" style={{ color: '#e65100' }} gutterBottom>
        {missing} programme{missing === 1 ? ' is' : 's are'} missing a value, so {missing === 1 ? 'its' : 'their'} subprojects
        cannot create muster rolls yet.
      </Typography>}
      <Notice error={error} notice={notice} />
      {!programmes && !error && <CircularProgress size={24} />}
      {programmes && <Table size="small">
        <TableHead><TableRow>
          <TableCell>Programme</TableCell>
          <TableCell style={{ width: '30%' }}>Wage rate</TableCell>
          <TableCell style={{ width: '35%' }}>Working-day limits (per member)</TableCell>
        </TableRow></TableHead>
        <TableBody>
          {!programmes.length && <TableRow><TableCell colSpan={3} align="center">
            <Typography color="textSecondary">No active programme in your area.</Typography>
          </TableCell></TableRow>}
          {programmes.map((programme) => <TableRow key={programme.id} hover>
            <TableCell>
              <Typography variant="body2" style={{ fontWeight: 600 }}>{programme.code}</Typography>
              <Typography variant="caption" color="textSecondary">{programme.name}</Typography>
            </TableCell>
            <TableCell>
              <SettingCell value={programme.wage} onClick={() => setEditing({ programme, kind: 'wage' })}>
                <Typography variant="body2">TZS {formatMoney(programme.wage?.daily_wage)} a day</Typography>
                <Typography variant="caption" color="textSecondary">Changed {formatDate(programme.wage?.updated_at)}</Typography>
              </SettingCell>
            </TableCell>
            <TableCell>
              <SettingCell value={programme.working_days} onClick={() => setEditing({ programme, kind: 'working_days' })}>
                <Typography variant="body2">
                  {programme.working_days?.maximum_monthly_days} a month · {programme.working_days?.maximum_total_days} in all
                </Typography>
                <Typography variant="caption" color="textSecondary">Changed {formatDate(programme.working_days?.updated_at)}</Typography>
              </SettingCell>
            </TableCell>
          </TableRow>)}
        </TableBody>
      </Table>}
    </Section>
    <SettingDialog request={request} editing={editing} onClose={() => setEditing(null)}
      onSaved={(message) => { setEditing(null); setNotice(message); load(); }} />
  </div>;
}
