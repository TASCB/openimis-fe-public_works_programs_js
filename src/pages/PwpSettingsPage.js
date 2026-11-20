import React, { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Button, CircularProgress, Grid, MenuItem, Paper, TextField, Typography } from '@material-ui/core';
import { graphqlWithVariables } from '@openimis/fe-core';

const QUERY = `query PwpSettings($programmeId: UUID) { pwpSettings(programmeId: $programmeId) }`;
const MUTATION = `mutation SavePwpSettings($action: String!, $data: GenericScalar!) {
  executePwp(action: $action, data: $data) { result }
}`;

export default function PwpSettingsPage() {
  const dispatch = useDispatch();
  const [programmeId, setProgrammeId] = useState(() => new URLSearchParams(window.location.search).get('programmeId') || '');
  const [settings, setSettings] = useState({});
  const [wage, setWage] = useState('');
  const [days, setDays] = useState({ maximum_monthly_days: 20, maximum_total_days: 180 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    setBusy(true); setError(''); setNotice('');
    dispatch(graphqlWithVariables(QUERY, { programmeId: programmeId || null }, 'PWP_SETTINGS'))
      .then((response) => {
        if (!active) return;
        if (response?.error || response?.payload?.errors?.length) {
          throw new Error(response?.payload?.errors?.map((item) => item.message).join('; ') || 'Unable to load settings.');
        }
        const result = response?.payload?.data?.pwpSettings || {};
        setSettings(result);
        setWage(result.wage_settings?.daily_wage ?? '');
        setDays({ maximum_monthly_days: result.working_day_settings?.maximum_monthly_days ?? 20,
          maximum_total_days: result.working_day_settings?.maximum_total_days ?? 180 });
      }).catch((failure) => { if (active) setError(failure.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [dispatch, programmeId]);

  const save = async (action, values, message) => {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await dispatch(graphqlWithVariables(MUTATION, {
        action, data: { programme_id: programmeId, ...values },
      }, 'PWP_SETTINGS_SAVE'));
      if (response?.error || response?.payload?.errors?.length) {
        throw new Error(response?.payload?.errors?.map((item) => item.message).join('; ') || 'Unable to save settings.');
      }
      setSettings((current) => ({ ...current,
        [action === 'update_wage_settings' ? 'wage_settings' : 'working_day_settings']: values }));
      setNotice(message);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  const editable = settings.programme_id === programmeId && settings.permissions?.settings && !busy;

  return <div style={{ padding: 24 }}>
    <Typography variant="h5">PWP wage and working-day settings</Typography>
    <Typography color="textSecondary">Select a programme and define the wage rate and working-day limits used by all its subprojects.</Typography>
    <Typography color="textSecondary">Changes apply to new muster rolls. Existing muster rolls and payrolls retain their recorded values.</Typography>
    {busy && <CircularProgress size={24} />}
    {error && <Typography role="alert" color="error">{error}</Typography>}
    {notice && <Typography role="status" color="primary">{notice}</Typography>}
    {settings.permissions?.settings && <TextField select fullWidth margin="normal" variant="outlined" label="Public works programme"
      disabled={busy} value={programmeId} onChange={(event) => setProgrammeId(event.target.value)}>
      {settings.programmes?.map((programme) => <MenuItem key={programme.id} value={programme.id}>{programme.code} — {programme.name}</MenuItem>)}
    </TextField>}
    {programmeId && settings.programme_id === programmeId && settings.permissions?.settings && <Grid container spacing={2}>
      <Grid item xs={12} md={6}><Paper style={{ padding: 20 }}>
        <Typography variant="h6">Wage rate</Typography>
        {!settings.wage_settings && <Typography color="textSecondary">Not yet configured.</Typography>}
        <TextField fullWidth margin="normal" variant="outlined" type="number" label="Daily wage (TZS)"
          value={wage} disabled={!editable} onChange={(event) => setWage(event.target.value)}
          inputProps={{ min: '0.01', step: '0.01' }} />
        {settings.permissions?.settings && <Button variant="contained" color="primary" disabled={!editable || !wage || Number(wage) <= 0}
          onClick={() => save('update_wage_settings', { daily_wage: wage }, 'Wage rate saved. New muster rolls will use this rate.')}>
          Save wage rate
        </Button>}
      </Paper></Grid>
      <Grid item xs={12} md={6}><Paper style={{ padding: 20 }}>
        <Typography variant="h6">Working-day limits</Typography>
        {!settings.working_day_settings && <Typography color="textSecondary">Not yet configured.</Typography>}
        {[['maximum_monthly_days', 'Maximum working days per month', 31],
          ['maximum_total_days', 'Maximum working days per household per programme', 32767]].map(([key, label, max]) => (
          <TextField key={key} fullWidth margin="normal" variant="outlined" type="number" label={label}
            value={days[key]} disabled={!editable} inputProps={{ min: 1, max, step: 1 }}
            onChange={(event) => setDays({ ...days, [key]: event.target.value })} />
        ))}
        {settings.permissions?.settings && <Button variant="contained" color="primary" disabled={!editable}
          onClick={() => save('update_working_day_settings', days, 'Working-day limits saved. New muster rolls will use these limits.')}>
          Save working-day limits
        </Button>}
      </Paper></Grid>
      {!settings.permissions?.settings && <Grid item xs={12}><Typography>Only authorised PWP settings administrators can define programme wage and working-day settings.</Typography></Grid>}
    </Grid>}
  </div>;
}
