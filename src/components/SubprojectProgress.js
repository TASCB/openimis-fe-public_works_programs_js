/* eslint-disable camelcase */
import React, { useEffect, useState } from 'react';
import {
  Button, Card, CardActions, CardContent, CardMedia, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@material-ui/core';
import { AddAPhoto, Print } from '@material-ui/icons';
import {
  Confirm, Fact, Notice, ReturnedNote, ReviewActions, StatusChip, formatDate, formatMoney, formatMonth, pwpMessage,
  signatures, useT,
} from './pwpUi';
import { printProgressReport } from './pwpPrint';

/*
 * A subproject's work after approval (SRS FR 3.1.22-3.1.27): site photos (a baseline before work, then one at each
 * checkpoint), monthly progress against the planned outputs of its sector's data sheet, the completion report the
 * PAA sends for review, and the completion certificate TMU issues and prints.
 */

const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;
const CERTIFICATE = `query PwpCertificate($id: UUID!) { pwpCertificate(certificateId: $id) }`;

export const IMPLEMENTATION = {
  NOT_STARTED: { label: 'Not started', background: '#eceff1' },
  IN_PROGRESS: { label: 'Work in progress', background: '#e3f2fd' },
  COMPLETION_SUBMITTED: { label: 'Completion in review', background: '#fff3e0' },
  COMPLETED: { label: 'Completed', background: '#e8f5e9' },
  NOT_COMPLETED: { label: 'Not completed', background: '#ffebee' },
};
const PHOTO_KIND = { BASELINE: 'Baseline', PROGRESS: 'Progress', COMPLETION: 'Completion' };
const CHECKPOINT = { DONE: 'Taken', DUE: 'Due', OVERDUE: 'Overdue' };
const today = () => new Date().toISOString().slice(0, 10);

export function ImplementationChip({ status }) {
  const t = useT();
  const known = IMPLEMENTATION[status] || IMPLEMENTATION.NOT_STARTED;
  return <StatusChip status={status} label={t(known.label)} />;
}

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch]));

/** Opens the completion certificate (RPT-11) in a print window. */
export function printCertificate(data, t) {
  const outputs = (data.outputs || []).map((row) => `<tr><td>${escape(row.label)}</td>`
    + `<td>${escape(row.planned ?? '—')} ${escape(row.unit)}</td><td>${escape(row.actual ?? '—')} ${escape(row.unit)}</td></tr>`).join('');
  const place = [data.village, data.ward, data.paa, data.region].filter(Boolean).map(escape).join(', ');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escape(data.number)}</title><style>
    body{font-family:Georgia,serif;margin:40px;color:#222} .frame{border:6px double #2e7d32;padding:36px 48px}
    h1{text-align:center;font-size:26px;margin:4px 0} h2{text-align:center;font-weight:normal;font-size:16px;margin:0 0 24px}
    .number{text-align:right;font-size:13px} p{font-size:15px;line-height:1.6} table{border-collapse:collapse;width:100%;margin:12px 0}
    td,th{border:1px solid #999;padding:6px 8px;font-size:13px;text-align:left} .sign{display:flex;justify-content:space-between;margin-top:56px}
    .sign div{width:40%;border-top:1px solid #444;padding-top:6px;font-size:13px;text-align:center}
    .void{color:#c62828;text-align:center;font-size:22px;font-weight:bold} @media print{body{margin:0}}
  </style></head><body><div class="frame">
    <div class="number">${escape(t('Certificate No.'))} <strong>${escape(data.number)}</strong></div>
    ${data.is_cancelled ? `<div class="void">${escape(t('CANCELLED'))}</div>` : ''}
    <h1>${escape(t('Subproject Completion Certificate'))}</h1>
    <h2>${escape(data.programme)}</h2>
    <p>${escape(t('This certifies that the subproject'))} <strong>${escape(data.subproject)}</strong>
      (${escape(data.sector)}) ${escape(t('at'))} ${place} ${escape(t('was completed on'))}
      <strong>${escape(formatDate(data.completion_date))}</strong>.</p>
    <table><tr><th>${escape(t('Started'))}</th><td>${escape(formatDate(data.start_date))}</td>
      <th>${escape(t('Budget'))}</th><td>TZS ${escape(formatMoney(data.budget))}</td></tr>
      <tr><th>${escape(t('Person-days worked'))}</th><td>${escape(Number(data.total_person_days).toLocaleString())}</td>
      <th>${escape(t('Paid to date'))}</th><td>TZS ${escape(formatMoney(data.total_paid))}</td></tr></table>
    ${outputs ? `<table><tr><th>${escape(t('Output'))}</th><th>${escape(t('Planned'))}</th><th>${escape(t('Achieved'))}</th></tr>${outputs}</table>` : ''}
    <p>${escape(t('Community Management Committee'))}: ${escape(data.cmc || '—')}${data.cmc_signoff_by ? `, ${escape(t('signed off by'))} ${escape(data.cmc_signoff_by)}` : ''}.</p>
    <p>${escape(t('Issued on'))} ${escape(formatDate(data.issued_on))}.</p>
    <div class="sign"><div>${escape(t('CMC Chairperson'))}${data.cmc_chair ? `<br>${escape(data.cmc_chair)}` : ''}</div>
      <div>${escape(t('TASAF Management Unit'))}</div></div>
  </div><script>window.onload=function(){window.print()}</script></body></html>`;
  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}

function PhotoDialog({
  open, progress, onClose, onSaved, request, spd,
}) {
  const t = useT();
  const [kind, setKind] = useState('BASELINE');
  const [checkpoint, setCheckpoint] = useState('');
  const [takenOn, setTakenOn] = useState(today());
  const [caption, setCaption] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [content, setContent] = useState(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setKind(progress.has_baseline ? (progress.implementation_status === 'IN_PROGRESS' ? 'PROGRESS' : 'BASELINE') : 'BASELINE');
    setCheckpoint(''); setTakenOn(today()); setCaption(''); setLatitude(''); setLongitude('');
    setContent(null); setFileName(''); setError('');
  }, [open, progress]);
  const choose = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError(t('Choose a JPEG, PNG or WebP image.')); return;
    }
    if (file.size > progress.photo_max_bytes) {
      setError(t('The photo must be under {size} MB.', { size: Math.floor(progress.photo_max_bytes / 1048576) })); return;
    }
    const reader = new FileReader();
    reader.onload = () => { setContent(reader.result); setFileName(file.name); setError(''); };
    reader.readAsDataURL(file);
  };
  const locate = () => navigator.geolocation?.getCurrentPosition(
    (position) => { setLatitude(position.coords.latitude.toFixed(6)); setLongitude(position.coords.longitude.toFixed(6)); },
    () => setError(t('The location could not be read. Type it in, or leave it blank.')),
  );
  const save = async () => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, {
        action: 'upload_photo',
        data: {
          spd_id: spd.id, kind, content, taken_on: takenOn, caption, checkpoint_day: checkpoint || null,
          latitude: latitude || null, longitude: longitude || null,
        },
      });
      onSaved();
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  return <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
    <DialogTitle>{t('Add a site photo')}</DialogTitle>
    <DialogContent>
      <Notice error={error} />
      <Grid container spacing={2}>
        <Grid item xs={6}>
          <TextField fullWidth select label={t('Photo')} value={kind} onChange={(event) => setKind(event.target.value)}>
            {Object.entries(PHOTO_KIND).map(([value, label]) => <MenuItem key={value} value={value}>{t(label)}</MenuItem>)}
          </TextField>
        </Grid>
        <Grid item xs={6}>
          <TextField fullWidth type="date" label={t('Taken on')} value={takenOn} InputLabelProps={{ shrink: true }}
            inputProps={{ max: today() }} onChange={(event) => setTakenOn(event.target.value)} />
        </Grid>
        {kind === 'PROGRESS' && <Grid item xs={12}>
          <TextField fullWidth select label={t('Checkpoint')} value={checkpoint} onChange={(event) => setCheckpoint(event.target.value)}
            helperText={t('Left blank, the photo counts for the latest checkpoint due on the day it was taken.')}>
            <MenuItem value="">{t('From the date')}</MenuItem>
            {progress.checkpoints.map((row) => <MenuItem key={row.day} value={row.day}>
              {t('Day {day} · due {due}', { day: row.day, due: formatDate(row.due) })}
            </MenuItem>)}
          </TextField>
        </Grid>}
        <Grid item xs={12}>
          <TextField fullWidth label={t('Caption')} value={caption} inputProps={{ maxLength: 500 }}
            onChange={(event) => setCaption(event.target.value)} />
        </Grid>
        <Grid item xs={5}>
          <TextField fullWidth label={t('Latitude')} value={latitude} onChange={(event) => setLatitude(event.target.value)} />
        </Grid>
        <Grid item xs={5}>
          <TextField fullWidth label={t('Longitude')} value={longitude} onChange={(event) => setLongitude(event.target.value)} />
        </Grid>
        <Grid item xs={2} style={{ display: 'flex', alignItems: 'flex-end' }}>
          {!!navigator.geolocation && <Button size="small" onClick={locate}>{t('Here')}</Button>}
        </Grid>
        <Grid item xs={12}>
          <Button variant="outlined" component="label" startIcon={<AddAPhoto />}>
            {t('Choose image')}
            <input type="file" hidden accept="image/jpeg,image/png,image/webp" capture="environment" onChange={choose} />
          </Button>
          <Typography variant="body2" component="span" style={{ marginLeft: 12 }}>{fileName}</Typography>
          {content && <img src={content} alt="" style={{ display: 'block', maxWidth: '100%', maxHeight: 220, marginTop: 8 }} />}
        </Grid>
      </Grid>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button variant="contained" color="primary" disabled={busy || !content} onClick={save}>
        {busy ? t('Uploading…') : t('Upload')}
      </Button>
    </DialogActions>
  </Dialog>;
}

function OutputsTable({ rows, values, onChange }) {
  const t = useT();
  if (!rows.length) {
    return <Typography variant="body2" color="textSecondary">
      {t('The sector has no planned outputs in its data sheet.')}
    </Typography>;
  }
  return <Table size="small">
    <TableHead><TableRow>
      <TableCell>{t('Output')}</TableCell><TableCell>{t('Planned')}</TableCell><TableCell>{t('Achieved')}</TableCell>
    </TableRow></TableHead>
    <TableBody>
      {rows.map((row) => <TableRow key={row.key}>
        <TableCell>{row.label}</TableCell>
        <TableCell>{row.planned ?? '—'} {row.unit}</TableCell>
        <TableCell>{onChange
          ? <TextField size="small" type="number" value={values[row.key] ?? ''} inputProps={{ min: 0, step: 'any', 'aria-label': row.label }}
            onChange={(event) => onChange({ ...values, [row.key]: event.target.value })} />
          : `${row.actual ?? '—'} ${row.unit}`}</TableCell>
      </TableRow>)}
    </TableBody>
  </Table>;
}

function ProgressDialog({
  open, progress, onClose, onSaved, request, spd, initialPeriod,
}) {
  const t = useT();
  const [period, setPeriod] = useState('');
  const [percent, setPercent] = useState('');
  const [outputs, setOutputs] = useState({});
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const existing = progress.progress.find((row) => `${row.year}-${String(row.month).padStart(2, '0')}` === period);
  useEffect(() => { if (open) { setPeriod(initialPeriod || today().slice(0, 7)); setError(''); } }, [open, initialPeriod]);
  useEffect(() => {
    setPercent(existing ? String(Number(existing.progress_percent)) : '');
    setOutputs(Object.fromEntries((existing?.outputs || []).map((row) => [row.key, row.actual ?? ''])));
    setRemarks(existing?.remarks || '');
  }, [existing]);
  const send = async (submit) => {
    const [year, month] = period.split('-').map(Number);
    setBusy(true); setError('');
    try {
      await request(EXECUTE, {
        action: submit ? 'submit_progress' : 'save_progress',
        data: {
          spd_id: spd.id, year, month, progress_percent: percent || 0, outputs, remarks,
        },
      });
      onSaved(submit);
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  const locked = existing?.status === 'SUBMITTED';
  return <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
    <DialogTitle>{t('Progress update')}</DialogTitle>
    <DialogContent>
      <Notice error={error} />
      <Grid container spacing={2}>
        <Grid item xs={6}>
          <TextField fullWidth type="month" label={t('Month')} value={period} InputLabelProps={{ shrink: true }}
            inputProps={{ max: today().slice(0, 7) }} onChange={(event) => setPeriod(event.target.value)}
            helperText={locked ? t('Already submitted') : ' '} />
        </Grid>
        <Grid item xs={6}>
          <TextField fullWidth type="number" label={t('Progress (%)')} value={percent} disabled={locked}
            inputProps={{ min: 0, max: 100 }} onChange={(event) => setPercent(event.target.value)} />
        </Grid>
      </Grid>
      <div style={{ margin: '12px 0' }}>
        <OutputsTable rows={progress.planned_outputs} values={outputs} onChange={locked ? null : setOutputs} />
      </div>
      <TextField fullWidth multiline rows={2} label={t('Remarks')} value={remarks} disabled={locked}
        onChange={(event) => setRemarks(event.target.value)} />
      <Typography variant="caption" color="textSecondary" display="block" style={{ marginTop: 8 }}>
        {t('Person-days and amounts paid to date are taken from the approved and paid muster rolls when you save.')}
      </Typography>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button disabled={busy || locked || !period} onClick={() => send(false)}>{t('Save draft')}</Button>
      <Button variant="contained" color="primary" disabled={busy || locked || !period || percent === ''} onClick={() => send(true)}>
        {t('Submit')}
      </Button>
    </DialogActions>
  </Dialog>;
}

function CompletionDialog({
  open, progress, onClose, onSaved, request, spd,
}) {
  const t = useT();
  const report = progress.completion;
  const [values, setValues] = useState({});
  const [outputs, setOutputs] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setValues({
      outcome: report?.outcome || 'COMPLETED', completion_date: report?.completion_date || today(),
      cmc_signoff_by: report?.cmc_signoff_by || '', cmc_signoff_on: report?.cmc_signoff_on || '',
      not_completed_reason: report?.not_completed_reason || '', remarks: report?.remarks || '',
    });
    setOutputs(Object.fromEntries((report?.outputs || []).map((row) => [row.key, row.actual ?? ''])));
    setError('');
  }, [open, report]);
  const set = (key) => (event) => setValues((old) => ({ ...old, [key]: event.target.value }));
  const save = async () => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, {
        action: 'save_completion',
        data: {
          spd_id: spd.id, ...values, cmc_signoff_on: values.cmc_signoff_on || null, outputs,
        },
      });
      onSaved();
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  const completed = values.outcome === 'COMPLETED';
  return <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
    <DialogTitle>{t('Completion report')}</DialogTitle>
    <DialogContent>
      <Notice error={error} />
      <Grid container spacing={2}>
        <Grid item xs={12} md={6}>
          <TextField fullWidth select label={t('Outcome')} value={values.outcome || 'COMPLETED'} onChange={set('outcome')}>
            <MenuItem value="COMPLETED">{t('Completed')}</MenuItem>
            <MenuItem value="NOT_COMPLETED">{t('Not completed')}</MenuItem>
          </TextField>
        </Grid>
        <Grid item xs={12} md={6}>
          <TextField fullWidth type="date" label={completed ? t('Completion date') : t('Work ended on')} value={values.completion_date || ''}
            InputLabelProps={{ shrink: true }} inputProps={{ min: spd.start_date, max: today() }} onChange={set('completion_date')} />
        </Grid>
        {completed && <>
          <Grid item xs={12} md={6}>
            <TextField fullWidth label={t('Signed off for the committee by')} value={values.cmc_signoff_by || ''}
              placeholder={spd.cmc?.members?.find((member) => member.position === 'CHAIR')
                ? `${spd.cmc.members.find((member) => member.position === 'CHAIR').first_name} …` : ''}
              onChange={set('cmc_signoff_by')} />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField fullWidth type="date" label={t('Committee sign-off date')} value={values.cmc_signoff_on || ''}
              InputLabelProps={{ shrink: true }} onChange={set('cmc_signoff_on')} />
          </Grid>
        </>}
        {!completed && <Grid item xs={12}>
          <TextField fullWidth multiline rows={2} label={t('Why the work was not completed')}
            value={values.not_completed_reason || ''} onChange={set('not_completed_reason')} />
        </Grid>}
      </Grid>
      <div style={{ margin: '12px 0' }}>
        <OutputsTable rows={progress.planned_outputs} values={outputs} onChange={setOutputs} />
      </div>
      <TextField fullWidth multiline rows={2} label={t('Remarks')} value={values.remarks || ''} onChange={set('remarks')} />
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button variant="contained" color="primary" disabled={busy} onClick={save}>{busy ? t('Saving…') : t('Save')}</Button>
    </DialogActions>
  </Dialog>;
}

export default function SubprojectProgress({ request, spd, onChanged }) {
  const t = useT();
  const { progress, permissions } = spd;
  const [dialog, setDialog] = useState('');
  const [duePeriod, setDuePeriod] = useState('');
  const [removing, setRemoving] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const act = async (action, data, message) => {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await request(EXECUTE, { action, data });
      if (message) setNotice(message);
      await onChanged();
      return result?.executePwp?.result || true;
    } catch (failure) {
      setError(pwpMessage(failure.message));
      return false;
    } finally { setBusy(false); }
  };
  const print = async () => {
    const result = await act('print_certificate', { id: progress.certificate.id });
    if (result && !printCertificate(result, t)) setError(t('Allow pop-ups for this site to print the certificate.'));
  };
  const reprint = async (certificate) => {
    try {
      const data = await request(CERTIFICATE, { id: certificate.id });
      printCertificate(data?.pwpCertificate, t);
    } catch (failure) {
      setError(pwpMessage(failure.message));
    }
  };
  if (spd.status !== 'APPROVED') {
    return <Typography color="textSecondary">{t('Progress is reported once the subproject is approved.')}</Typography>;
  }
  const status = progress.implementation_status;
  const closed = ['COMPLETED', 'NOT_COMPLETED'].includes(status);
  const report = progress.completion;
  const reportEditable = permissions.completion && status === 'IN_PROGRESS' && (!report || ['DRAFT', 'RETURNED'].includes(report.status));
  const returned = report?.status === 'RETURNED'
    ? spd.events.find((event) => event.object === 'Completion report' && event.to_status === 'RETURNED') : null;
  const photos = (kind) => progress.photos.filter((photo) => photo.kind === kind);

  return <>
    <Notice error={error} notice={notice} />
    <Grid container spacing={2}>
      <Fact label={t('Work')}><ImplementationChip status={status} /></Fact>
      <Fact label={t('Work started')}>{status === 'NOT_STARTED' ? '—' : formatDate(progress.work_start)}</Fact>
      <Fact label={t('Completed on')}>{progress.completed_on ? formatDate(progress.completed_on) : '—'}</Fact>
      <Fact label={t('Person-days (approved rolls)')}>{progress.to_date.person_days.toLocaleString()}</Fact>
      <Fact label={t('Committee and LSP days')}>{progress.to_date.staff_days.toLocaleString()}</Fact>
      <Fact label={t('Earned to date')}>TZS {formatMoney(progress.to_date.amount_due)}</Fact>
      <Fact label={t('Paid to date')}>
        TZS {formatMoney(progress.to_date.amount_paid)}
        {Number(progress.to_date.amount_paid) < Number(progress.to_date.amount_due) && <Typography variant="caption"
          color="textSecondary" display="block">{t('Actually paid, after unpaid and underpaid payments')}</Typography>}
      </Fact>
    </Grid>
    {status !== 'NOT_STARTED' && <Button size="small" startIcon={<Print />} style={{ marginTop: 8 }}
      onClick={() => { if (!printProgressReport(spd, t)) setError(t('Allow pop-ups for this site to print the report.')); }}>
      {t('Print progress report')}
    </Button>}

    <Typography variant="subtitle1" style={{ marginTop: 24 }}>{t('Site photos')}</Typography>
    {!progress.has_baseline && <Typography variant="body2" style={{ color: '#e65100' }} gutterBottom>
      {t('No baseline photo yet: muster rolls cannot be submitted until one is uploaded.')}
    </Typography>}
    {!closed && progress.checkpoints.some((row) => row.status === 'OVERDUE') && <Typography variant="body2"
      style={{ color: '#e65100' }} gutterBottom>
      {t('Progress photo overdue for {days}.', {
        days: progress.checkpoints.filter((row) => row.status === 'OVERDUE').map((row) => t('Day {day}', { day: row.day })).join(', '),
      })}
    </Typography>}
    {status !== 'NOT_STARTED' && !!progress.checkpoints.length && <Table size="small" style={{ maxWidth: 640, marginBottom: 12 }}>
      <TableHead><TableRow>
        <TableCell>{t('Checkpoint')}</TableCell><TableCell>{t('Due')}</TableCell><TableCell>{t('Photos')}</TableCell>
        <TableCell>{t('Status')}</TableCell>
      </TableRow></TableHead>
      <TableBody>
        {progress.checkpoints.map((row) => <TableRow key={row.day}>
          <TableCell>{t('Day {day}', { day: row.day })}</TableCell>
          <TableCell>{formatDate(row.due)}</TableCell>
          <TableCell>{row.photos}</TableCell>
          <TableCell><StatusChip status={row.status === 'DONE' ? 'APPROVED' : row.status === 'OVERDUE' ? 'RETURNED' : 'DRAFT'}
            label={t(CHECKPOINT[row.status])} /></TableCell>
        </TableRow>)}
      </TableBody>
    </Table>}
    {['BASELINE', 'PROGRESS', 'COMPLETION'].map((kind) => !!photos(kind).length && <div key={kind} style={{ marginBottom: 12 }}>
      <Typography variant="body2" color="textSecondary" gutterBottom>{t(PHOTO_KIND[kind])}</Typography>
      <Grid container spacing={2}>
        {photos(kind).map((photo) => <Grid item xs={12} sm={6} md={3} key={photo.id}>
          <Card variant="outlined">
            <a href={photo.url} target="_blank" rel="noopener noreferrer">
              <CardMedia component="img" height="140" image={photo.url} alt={photo.caption || t(PHOTO_KIND[kind])} />
            </a>
            <CardContent style={{ padding: 8 }}>
              <Typography variant="caption" display="block">
                {formatDate(photo.taken_on)}{photo.checkpoint_day ? ` · ${t('Day {day}', { day: photo.checkpoint_day })}` : ''}
              </Typography>
              {photo.caption && <Typography variant="body2">{photo.caption}</Typography>}
              {photo.latitude && <Typography variant="caption" color="textSecondary">{photo.latitude}, {photo.longitude}</Typography>}
            </CardContent>
            {permissions.progress && !closed && <CardActions style={{ padding: '0 8px 8px' }}>
              <Button size="small" onClick={() => setRemoving(photo)}>{t('Remove')}</Button>
            </CardActions>}
          </Card>
        </Grid>)}
      </Grid>
    </div>)}
    {permissions.progress && !closed && <Button variant="outlined" color="primary" startIcon={<AddAPhoto />}
      onClick={() => setDialog('photo')}>{t('Add photo')}</Button>}

    <Typography variant="subtitle1" style={{ marginTop: 24 }}>{t('Progress updates')}</Typography>
    {!closed && (progress.updates_due || []).map((due) => <div key={due.payroll_id}
      style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', color: '#e65100', marginBottom: 8 }}>
      <Typography variant="body2">
        {t('The {period} payroll is fully paid: bring the data sheet up to date with a progress update for {period}.', {
          period: formatMonth(due.year, due.month),
        })}
      </Typography>
      {permissions.progress && <Button size="small" variant="outlined" color="primary" onClick={() => {
        setDuePeriod(`${due.year}-${String(due.month).padStart(2, '0')}`); setDialog('progress');
      }}>{t('Report progress')}</Button>}
    </div>)}
    {!progress.progress.length && <Typography variant="body2" color="textSecondary" gutterBottom>
      {status === 'NOT_STARTED' ? t('Progress is reported once the first muster roll starts the work.') : t('No progress reported yet.')}
    </Typography>}
    {!!progress.progress.length && <Table size="small">
      <TableHead><TableRow>
        <TableCell>{t('Month')}</TableCell><TableCell align="right">{t('Progress')}</TableCell>
        <TableCell>{t('Outputs achieved')}</TableCell><TableCell align="right">{t('Person-days to date')}</TableCell>
        <TableCell align="right">{t('Paid to date')}</TableCell><TableCell>{t('Status')}</TableCell>
      </TableRow></TableHead>
      <TableBody>
        {progress.progress.map((row) => <TableRow key={row.id}>
          <TableCell>
            {formatMonth(row.year, row.month)}
            {row.payroll && <Typography variant="caption" color="textSecondary" display="block">
              {t('After the {period} payroll', { period: formatMonth(row.payroll.year, row.payroll.month) })}
            </Typography>}
          </TableCell>
          <TableCell align="right">{Number(row.progress_percent)}%</TableCell>
          <TableCell>{row.outputs.map((output) => `${output.label}: ${output.actual ?? '—'}/${output.planned ?? '—'} ${output.unit}`).join('; ') || '—'}</TableCell>
          <TableCell align="right">{row.person_days_to_date.toLocaleString()}</TableCell>
          <TableCell align="right">
            TZS {formatMoney(row.amount_paid_to_date)}
            {Number(row.amount_paid_to_date) !== Number(row.amount_due_to_date) && <Typography variant="caption"
              color="textSecondary" display="block">{t('of TZS {amount} earned', { amount: formatMoney(row.amount_due_to_date) })}</Typography>}
          </TableCell>
          <TableCell><StatusChip status={row.status === 'SUBMITTED' ? 'APPROVED' : 'DRAFT'}
            label={t(row.status === 'SUBMITTED' ? 'Submitted' : 'Draft')} /></TableCell>
        </TableRow>)}
      </TableBody>
    </Table>}
    {permissions.progress && status === 'IN_PROGRESS' && <Button variant="outlined" color="primary" style={{ marginTop: 8 }}
      onClick={() => { setDuePeriod(''); setDialog('progress'); }}>{t('Report progress')}</Button>}

    <Typography variant="subtitle1" style={{ marginTop: 24 }}>{t('Completion report')}</Typography>
    {!report && <Typography variant="body2" color="textSecondary" gutterBottom>
      {status === 'IN_PROGRESS' ? t('When the work ends, the PAA reports it here and sends the report for review.')
        : t('No completion report yet.')}
    </Typography>}
    {report && <>
      <ReturnedNote event={returned} />
      <Grid container spacing={2}>
        <Fact label={t('Outcome')}><ImplementationChip status={report.outcome} /></Fact>
        <Fact label={t('Date')}>{formatDate(report.completion_date)}</Fact>
        <Fact label={t('Report')}><StatusChip status={report.status} /></Fact>
        {report.outcome === 'COMPLETED'
          ? <Fact label={t('Committee sign-off')}>
            {report.cmc_signoff_by ? `${report.cmc_signoff_by} · ${formatDate(report.cmc_signoff_on)}` : '—'}
          </Fact>
          : <Fact label={t('Reason')} md={8}>{report.not_completed_reason || '—'}</Fact>}
        <Fact label={t('Person-days')}>{report.total_person_days.toLocaleString()}</Fact>
        <Fact label={t('Paid')}>TZS {formatMoney(report.total_paid)}</Fact>
        {report.remarks && <Fact label={t('Remarks')} md={12}>{report.remarks}</Fact>}
      </Grid>
      {!!report.outputs.length && <div style={{ marginTop: 8, maxWidth: 640 }}><OutputsTable rows={report.outputs} values={{}} /></div>}
      {report.status === 'APPROVED' && <Typography variant="caption" color="textSecondary" display="block" style={{ marginTop: 4 }}>
        {t('Approved ({signatures}).', { signatures: signatures(report.review) || t('review complete') })}
      </Typography>}
      {report.status === 'IN_REVIEW' && report.review && <div style={{ marginTop: 12 }}>
        <ReviewActions review={report.review} what={t('completion report')} busy={busy}
          onDecide={(decision, comment) => act('review_completion', { id: report.id, decision, comment },
            decision === 'APPROVED' ? t('{step} approved.', { step: report.review.current.label })
              : t('The completion report was returned for correction.'))} />
      </div>}
    </>}
    {reportEditable && <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
      <Button variant="outlined" color="primary" onClick={() => setDialog('completion')}>
        {report ? t('Edit the report') : t('Report completion')}
      </Button>
      {report && <Button variant="contained" color="primary" disabled={busy}
        onClick={() => act('submit_completion', { id: report.id }, t('The completion report was sent for review.'))}>
        {t('Submit for review')}
      </Button>}
    </div>}

    {(status === 'COMPLETED' || progress.certificate || !!progress.cancelled_certificates.length) && <>
      <Typography variant="subtitle1" style={{ marginTop: 24 }}>{t('Completion certificate')}</Typography>
      {progress.certificate && <Grid container spacing={2} alignItems="center">
        <Fact label={t('Number')}>{progress.certificate.number}</Fact>
        <Fact label={t('Issued on')}>{formatDate(progress.certificate.issued_on)}</Fact>
        <Fact label={t('Printed')}>{t('{count, plural, one {# time} other {# times}}', { count: progress.certificate.prints })}</Fact>
      </Grid>}
      {permissions.certificate && <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        {!progress.certificate && status === 'COMPLETED' && <Button variant="contained" color="primary" disabled={busy}
          onClick={() => act('issue_certificate', { spd_id: spd.id }, t('The certificate was issued.'))}>{t('Issue certificate')}</Button>}
        {progress.certificate && <Button variant="contained" color="primary" startIcon={<Print />} disabled={busy} onClick={print}>
          {t('Print')}</Button>}
        {progress.certificate && <Button variant="outlined" disabled={busy} onClick={() => { setReason(''); setCancelling(true); }}>
          {t('Cancel certificate')}</Button>}
      </div>}
      {!!progress.cancelled_certificates.length && <Table size="small" style={{ marginTop: 12, maxWidth: 720 }}>
        <TableHead><TableRow>
          <TableCell>{t('Cancelled certificate')}</TableCell><TableCell>{t('Issued on')}</TableCell>
          <TableCell>{t('Reason')}</TableCell><TableCell />
        </TableRow></TableHead>
        <TableBody>
          {progress.cancelled_certificates.map((certificate) => <TableRow key={certificate.id}>
            <TableCell>{certificate.number}</TableCell>
            <TableCell>{formatDate(certificate.issued_on)}</TableCell>
            <TableCell>{certificate.cancelled_reason}</TableCell>
            <TableCell align="right"><Button size="small" onClick={() => reprint(certificate)}>{t('View')}</Button></TableCell>
          </TableRow>)}
        </TableBody>
      </Table>}
    </>}

    <PhotoDialog open={dialog === 'photo'} progress={progress} spd={spd} request={request} onClose={() => setDialog('')}
      onSaved={async () => { setDialog(''); setNotice(t('The photo was uploaded.')); await onChanged(); }} />
    <ProgressDialog open={dialog === 'progress'} progress={progress} spd={spd} request={request} onClose={() => setDialog('')}
      initialPeriod={duePeriod}
      onSaved={async (submitted) => {
        setDialog(''); setNotice(submitted ? t('The progress update was submitted.') : t('The progress update was saved.'));
        await onChanged();
      }} />
    <CompletionDialog open={dialog === 'completion'} progress={progress} spd={spd} request={request} onClose={() => setDialog('')}
      onSaved={async () => { setDialog(''); setNotice(t('The completion report was saved. Submit it for review when ready.')); await onChanged(); }} />
    <Confirm open={!!removing} title={t('Remove this photo?')} confirm={t('Remove')} busy={busy}
      onCancel={() => setRemoving(null)}
      onConfirm={async () => { const photo = removing; setRemoving(null); await act('remove_photo', { id: photo.id }, t('The photo was removed.')); }}>
      {t('It no longer counts for its checkpoint. The record of it stays in the history.')}
    </Confirm>
    <Dialog open={cancelling} onClose={() => setCancelling(false)} fullWidth maxWidth="sm">
      <DialogTitle>{t('Cancel certificate {number}?', { number: progress.certificate?.number })}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" gutterBottom>
          {t('The cancelled certificate keeps its number. A new one can then be issued with the next number.')}
        </Typography>
        <TextField autoFocus fullWidth multiline rows={2} label={t('Reason')} value={reason}
          onChange={(event) => setReason(event.target.value)} />
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setCancelling(false)}>{t('Back')}</Button>
        <Button variant="contained" color="primary" disabled={busy || !reason.trim()}
          onClick={async () => {
            setCancelling(false);
            await act('cancel_certificate', { id: progress.certificate.id, reason }, t('The certificate was cancelled.'));
          }}>{t('Cancel certificate')}</Button>
      </DialogActions>
    </Dialog>
  </>;
}
