/* eslint-disable camelcase */
import React, { useEffect, useState } from 'react';
import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, TextField, Typography,
} from '@material-ui/core';
import {
  formatDate, pinnedLabel, pwpMessage, useT,
} from './pwpUi';

const LOCATIONS = `query PwpSpdLocations($id: UUID!) { pwpSpdLocations(programmeId: $id) }`;
const SECTORS = `query PwpSectors { pwpSectors }`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;

const EMPTY = {
  name: '', sector_id: '', description: '', location_id: '', start_date: '', end_date: '', budget: '',
};

function Field({
  label, value, onChange, md = 6, ...props
}) {
  return <Grid item xs={12} md={md}>
    <TextField fullWidth margin="dense" label={label} value={value ?? ''} InputLabelProps={pinnedLabel(props.type)}
      onChange={(event) => onChange(event.target.value)} {...props} />
  </Grid>;
}

/**
 * Capture a subproject (SPD) for a programme. Its location can only be a ward or village inside the programme's
 * approved working PAAs that holds registered programme households: those households are where its participants
 * come from. Submitting sends it to PAA review. With `spd` it edits that subproject instead (its programme stays);
 * an edit sends it back to PAA review.
 */
export default function CaptureSubprojectDialog({
  request, open, programmes, programmeId: initialProgramme, onClose, onCaptured, spd,
}) {
  const [programmeId, setProgrammeId] = useState(initialProgramme || '');
  const [values, setValues] = useState(EMPTY);
  const [places, setPlaces] = useState({ loading: false, locations: [], paas: [], error: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reference, setReference] = useState(null);
  const [sectors, setSectors] = useState(null);
  const [details, setDetails] = useState({});
  const t = useT();
  const programme = programmes.find((item) => item.id === programmeId);

  useEffect(() => {
    if (!open) return;
    setProgrammeId(spd ? spd.programme.id : initialProgramme || (programmes.length === 1 ? programmes[0].id : ''));
    setValues(spd ? {
      name: spd.name, sector_id: spd.sector_id, description: spd.description || '', location_id: spd.location_id,
      start_date: spd.start_date, end_date: spd.end_date, budget: String(Number(spd.budget)),
    } : EMPTY);
    setDetails(spd?.details && typeof spd.details === 'object' ? spd.details : {});
    setError('');
    setReference(window.crypto.randomUUID());
  }, [open, initialProgramme, programmes, spd]);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    request(SECTORS).then((data) => {
      if (!active) return;
      const list = data?.pwpSectors?.sectors || [];
      // a sector deactivated since capture stays available to the subproject that has it
      setSectors(spd && !list.some((sector) => sector.id === spd.sector_id)
        ? [{ id: spd.sector_id, name: spd.sector }, ...list] : list);
    })
      .catch((failure) => active && setError(pwpMessage(failure.message)));
    return () => { active = false; };
  }, [open, request, spd]);

  useEffect(() => {
    if (!open || !programmeId) { setPlaces({ loading: false, locations: [], paas: [], error: '' }); return undefined; }
    let active = true;
    setPlaces({ loading: true, locations: [], paas: [], error: '' });
    request(LOCATIONS, { id: programmeId })
      .then((data) => active && setPlaces({ loading: false, error: '', ...data?.pwpSpdLocations }))
      .catch((failure) => active && setPlaces({ loading: false, locations: [], paas: [], error: pwpMessage(failure.message) }));
    return () => { active = false; };
  }, [open, programmeId, request]);

  const set = (key) => (value) => setValues((old) => ({ ...old, [key]: value }));
  // the chosen sector's data sheet (SRS FR 3.1.6): its fields are filled in here and checked when saved
  const sheet = (sectors || []).find((sector) => sector.id === values.sector_id)?.data_sheet_fields || [];
  const sheetComplete = sheet.every((field) => !field.required || String(details[field.key] ?? '').trim() !== '');
  const complete = programmeId && values.name.trim() && values.sector_id && values.location_id
    && values.start_date && values.end_date && values.budget !== '' && sheetComplete;
  const submit = async () => {
    setBusy(true); setError('');
    try {
      const data = await request(EXECUTE, spd
        ? { action: 'update_spd', data: { ...values, details, id: spd.id } }
        : {
          action: 'capture_spd',
          data: {
            ...values, details, programme_id: programmeId, capture_source: 'WEB', client_reference: reference,
          },
        });
      onCaptured(data?.executePwp?.result?.id || spd?.id);
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };

  return <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
    <DialogTitle>{spd ? t('Edit {name}', { name: spd.name }) : t('Capture a subproject')}</DialogTitle>
    <DialogContent>
      <Typography variant="body2" color="textSecondary" gutterBottom>
        {t("A subproject sits in a ward or village inside one of the programme's working PAAs. Its participants are chosen later from the programme's registered households there. It is reviewed first.")}
      </Typography>
      {spd && <Typography variant="body2" style={{ color: '#e65100' }} gutterBottom>
        {t('Saving sends it back to review: any approval it already had no longer stands.')}
      </Typography>}
      <Grid container spacing={1}>
        <Field md={12} select label={t('Programme')} value={programmeId} disabled={!!spd} onChange={(value) => { setProgrammeId(value); set('location_id')(''); }}>
          {programmes.map((item) => <MenuItem key={item.id} value={item.id}>{item.code} · {item.name}</MenuItem>)}
        </Field>
        <Field md={12} select label={t('Location (ward or village)')} value={values.location_id} onChange={set('location_id')}
          disabled={!programmeId || places.loading || (!places.locations.length && !spd)}
          helperText={places.error || (programmeId && !places.loading && !places.locations.length
            ? t('No registered programme households in its working PAAs yet. Register households under the programme first.')
            : places.paas?.length ? t('Working PAAs: {paas}', { paas: places.paas.join('; ') }) : ' ')}
          error={!!places.error}>
          {spd && !places.locations.some((location) => location.id === spd.location_id)
            && <MenuItem value={spd.location_id}>{spd.location}</MenuItem>}
          {places.locations.map((location) => <MenuItem key={location.id} value={location.id}>
            {location.label} · {t('{count, plural, one {# household} other {# households}}', { count: location.households })}
          </MenuItem>)}
        </Field>
        <Field label={t('Subproject name')} value={values.name} onChange={set('name')} />
        <Field select label={t('Sector')} value={values.sector_id} onChange={set('sector_id')} disabled={!sectors?.length}
          helperText={sectors && !sectors.length ? t('No sectors yet: they are proposed and approved under Public Works → Sectors.') : ' '}>
          {(sectors || []).map((sector) => <MenuItem key={sector.id} value={sector.id}>{sector.name}</MenuItem>)}
        </Field>
        <Field md={12} multiline rows={2} label={t('Description')} value={values.description} onChange={set('description')} />
        <Field md={4} type="date" label={t('Start date')} value={values.start_date} onChange={set('start_date')}
          inputProps={{ min: programme?.start_date, max: programme?.end_date }} />
        <Field md={4} type="date" label={t('End date')} value={values.end_date} onChange={set('end_date')}
          inputProps={{ min: values.start_date || programme?.start_date, max: programme?.end_date }} />
        <Field md={4} type="number" label={t('Budget (TZS)')} value={values.budget} onChange={set('budget')} inputProps={{ min: 0 }} />
      </Grid>
      {!!sheet.length && <>
        <Typography variant="subtitle2" style={{ marginTop: 12 }}>{t('Data sheet')}</Typography>
        <Grid container spacing={1}>
          {sheet.map((field) => <Field key={field.key} md={4} type={field.type === 'text' ? 'text' : field.type}
            label={`${field.label}${field.unit ? ` (${field.unit})` : ''}${field.required ? ' *' : ''}`}
            value={details[field.key]} inputProps={field.type === 'number' ? { min: 0, step: 'any' } : undefined}
            helperText={field.output ? t('Planned output: progress is reported against it') : ' '}
            onChange={(value) => setDetails((old) => ({ ...old, [field.key]: value }))} />)}
        </Grid>
      </>}
      {programme && <Typography variant="caption" color="textSecondary">
        {t('Dates must fall within the programme: {start} – {end}.', { start: formatDate(programme.start_date), end: formatDate(programme.end_date) })}
      </Typography>}
      {error && <Typography role="alert" color="error" style={{ marginTop: 8 }}>{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button color="primary" variant="contained" disabled={busy || !complete} onClick={submit}>
        {busy ? t('Saving…') : spd ? t('Save and send to review') : t('Submit for review')}
      </Button>
    </DialogActions>
  </Dialog>;
}
