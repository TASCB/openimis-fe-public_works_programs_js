/* eslint-disable camelcase */
import React, { useEffect, useState } from 'react';
import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, TextField, Typography,
} from '@material-ui/core';
import { formatDate, plural, pwpMessage } from './pwpUi';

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
    <TextField fullWidth variant="outlined" margin="dense" label={label} value={value ?? ''}
      InputLabelProps={{ shrink: true }} onChange={(event) => onChange(event.target.value)} {...props} />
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
  const programme = programmes.find((item) => item.id === programmeId);

  useEffect(() => {
    if (!open) return;
    setProgrammeId(spd ? spd.programme.id : initialProgramme || (programmes.length === 1 ? programmes[0].id : ''));
    setValues(spd ? {
      name: spd.name, sector_id: spd.sector_id, description: spd.description || '', location_id: spd.location_id,
      start_date: spd.start_date, end_date: spd.end_date, budget: String(Number(spd.budget)),
    } : EMPTY);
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
  const complete = programmeId && values.name.trim() && values.sector_id && values.location_id
    && values.start_date && values.end_date && values.budget !== '';
  const submit = async () => {
    setBusy(true); setError('');
    try {
      const data = await request(EXECUTE, spd
        ? { action: 'update_spd', data: { ...values, id: spd.id } }
        : {
          action: 'capture_spd',
          data: {
            ...values, programme_id: programmeId, capture_source: 'WEB', client_reference: reference,
          },
        });
      onCaptured(data?.executePwp?.result?.id || spd?.id);
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };

  return <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
    <DialogTitle>{spd ? `Edit ${spd.name}` : 'Capture a subproject'}</DialogTitle>
    <DialogContent>
      <Typography variant="body2" color="textSecondary" gutterBottom>
        A subproject sits in a ward or village inside one of the programme&apos;s working PAAs. Its participants are
        chosen later from the programme&apos;s registered households there. PAA and TMU review it first.
      </Typography>
      {spd && <Typography variant="body2" style={{ color: '#e65100' }} gutterBottom>
        Saving sends it back to PAA review: any approval it already had no longer stands.
      </Typography>}
      <Grid container spacing={1}>
        <Field md={12} select label="Programme" value={programmeId} disabled={!!spd} onChange={(value) => { setProgrammeId(value); set('location_id')(''); }}>
          {programmes.map((item) => <MenuItem key={item.id} value={item.id}>{item.code} · {item.name}</MenuItem>)}
        </Field>
        <Field md={12} select label="Location (ward or village)" value={values.location_id} onChange={set('location_id')}
          disabled={!programmeId || places.loading || (!places.locations.length && !spd)}
          helperText={places.error || (programmeId && !places.loading && !places.locations.length
            ? 'No registered programme households in its working PAAs yet. Register households under the programme first.'
            : places.paas?.length ? `Working PAAs: ${places.paas.join('; ')}` : ' ')}
          error={!!places.error}>
          {spd && !places.locations.some((location) => location.id === spd.location_id)
            && <MenuItem value={spd.location_id}>{spd.location}</MenuItem>}
          {places.locations.map((location) => <MenuItem key={location.id} value={location.id}>
            {location.label} · {plural(location.households, 'household')}
          </MenuItem>)}
        </Field>
        <Field label="Subproject name" value={values.name} onChange={set('name')} />
        <Field select label="Sector" value={values.sector_id} onChange={set('sector_id')} disabled={!sectors?.length}
          helperText={sectors && !sectors.length ? 'No sectors yet: they are proposed and approved under Public Works → Sectors.' : ' '}>
          {(sectors || []).map((sector) => <MenuItem key={sector.id} value={sector.id}>{sector.name}</MenuItem>)}
        </Field>
        <Field md={12} multiline rows={2} label="Description" value={values.description} onChange={set('description')} />
        <Field md={4} type="date" label="Start date" value={values.start_date} onChange={set('start_date')}
          inputProps={{ min: programme?.start_date, max: programme?.end_date }} />
        <Field md={4} type="date" label="End date" value={values.end_date} onChange={set('end_date')}
          inputProps={{ min: values.start_date || programme?.start_date, max: programme?.end_date }} />
        <Field md={4} type="number" label="Budget (TZS)" value={values.budget} onChange={set('budget')} inputProps={{ min: 0 }} />
      </Grid>
      {programme && <Typography variant="caption" color="textSecondary">
        Dates must fall within the programme: {formatDate(programme.start_date)} – {formatDate(programme.end_date)}.
      </Typography>}
      {error && <Typography role="alert" color="error" style={{ marginTop: 8 }}>{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>Cancel</Button>
      <Button color="primary" variant="contained" disabled={busy || !complete} onClick={submit}>
        {busy ? 'Saving…' : spd ? 'Save and send to PAA review' : 'Submit for PAA review'}
      </Button>
    </DialogActions>
  </Dialog>;
}
