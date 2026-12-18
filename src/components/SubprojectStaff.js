/* eslint-disable camelcase */
import React, { useEffect, useState } from 'react';
import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, MenuItem, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, Typography,
} from '@material-ui/core';
import { Add, Delete } from '@material-ui/icons';
import {
  Confirm, Fact, Notice, ReturnedNote, ReviewActions, StatusChip, formatDate, personName, pwpMessage, signatures, useT,
} from './pwpUi';

/*
 * A subproject's Community Management Committee and its Local Service Providers (SRS FR 3.1.5, 3.1.9): the clerk
 * registers the committee and sends it for review (PAA, then TMU by default); only an approved committee's members
 * are recorded on muster rolls. LSPs registered for the PAA are assigned here, with the dates they serve.
 */

const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;
const LSPS = `query PwpLsps($search: String, $first: Int) { pwpLsps(search: $search, first: $first) }`;
export const POSITIONS = ['CHAIR', 'SECRETARY', 'TREASURER', 'MEMBER'];
export const POSITION_LABEL = {
  CHAIR: 'Chair', SECRETARY: 'Secretary', TREASURER: 'Treasurer', MEMBER: 'Member',
};
export const GENDER_LABEL = { M: 'Male', F: 'Female' };
const blankMember = () => ({
  first_name: '', last_name: '', dob: '', gender: '', position: 'MEMBER', phone: '',
});

function CommitteeDialog({
  open, cmc, spd, onClose, onSaved, request,
}) {
  const t = useT();
  const [name, setName] = useState('');
  const [formedOn, setFormedOn] = useState('');
  const [members, setMembers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setName(cmc?.name || `${spd.name} CMC`);
    setFormedOn(cmc?.formed_on || '');
    setMembers(cmc?.members?.length
      ? cmc.members.map((member) => ({
        individual_id: member.id, first_name: member.first_name, last_name: member.last_name, dob: member.dob,
        gender: member.gender, position: member.position, phone: member.phone,
      }))
      : [{ ...blankMember(), position: 'CHAIR' }, { ...blankMember(), position: 'SECRETARY' }, { ...blankMember(), position: 'TREASURER' }]);
    setError('');
  }, [open, cmc, spd]);
  const change = (index, patch) => setMembers((old) => old.map((member, i) => (i === index ? { ...member, ...patch } : member)));
  const complete = members.length > 0 && members.every((member) => member.individual_id
    || (member.first_name.trim() && member.last_name.trim() && member.dob && member.gender));
  const save = async () => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, {
        action: 'save_cmc',
        data: {
          ...(cmc ? { id: cmc.id } : { spd_id: spd.id }),
          name,
          formed_on: formedOn || null,
          members: members.map((member) => (member.individual_id
            ? { individual_id: member.individual_id, position: member.position, phone: member.phone }
            : member)),
        },
      });
      onSaved();
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  return <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
    <DialogTitle>{cmc ? t('Edit the committee') : t('Register the committee')}</DialogTitle>
    <DialogContent>
      <Notice error={error} />
      <Grid container spacing={2}>
        <Grid item xs={12} md={8}>
          <TextField fullWidth label={t('Committee name')} value={name} onChange={(event) => setName(event.target.value)} />
        </Grid>
        <Grid item xs={12} md={4}>
          <TextField fullWidth type="date" label={t('Formed on')} value={formedOn} InputLabelProps={{ shrink: true }}
            onChange={(event) => setFormedOn(event.target.value)} />
        </Grid>
      </Grid>
      <Table size="small" style={{ marginTop: 16 }}>
        <TableHead><TableRow>
          <TableCell>{t('First name')}</TableCell><TableCell>{t('Last name')}</TableCell>
          <TableCell>{t('Date of birth')}</TableCell><TableCell>{t('Sex')}</TableCell>
          <TableCell>{t('Position')}</TableCell><TableCell>{t('Phone')}</TableCell><TableCell />
        </TableRow></TableHead>
        <TableBody>
          {members.map((member, index) => <TableRow key={member.individual_id || `new-${index}`}>
            <TableCell><TextField size="small" value={member.first_name} disabled={!!member.individual_id}
              inputProps={{ 'aria-label': t('First name') }} onChange={(event) => change(index, { first_name: event.target.value })} /></TableCell>
            <TableCell><TextField size="small" value={member.last_name} disabled={!!member.individual_id}
              inputProps={{ 'aria-label': t('Last name') }} onChange={(event) => change(index, { last_name: event.target.value })} /></TableCell>
            <TableCell><TextField size="small" type="date" value={member.dob || ''} disabled={!!member.individual_id}
              inputProps={{ 'aria-label': t('Date of birth') }} onChange={(event) => change(index, { dob: event.target.value })} /></TableCell>
            <TableCell><TextField size="small" select value={member.gender || ''} disabled={!!member.individual_id}
              style={{ minWidth: 90 }} inputProps={{ 'aria-label': t('Sex') }} onChange={(event) => change(index, { gender: event.target.value })}>
              {Object.entries(GENDER_LABEL).map(([value, label]) => <MenuItem key={value} value={value}>{t(label)}</MenuItem>)}
            </TextField></TableCell>
            <TableCell><TextField size="small" select value={member.position} style={{ minWidth: 120 }}
              inputProps={{ 'aria-label': t('Position') }} onChange={(event) => change(index, { position: event.target.value })}>
              {POSITIONS.map((position) => <MenuItem key={position} value={position}>{t(POSITION_LABEL[position])}</MenuItem>)}
            </TextField></TableCell>
            <TableCell><TextField size="small" value={member.phone || ''} inputProps={{ 'aria-label': t('Phone') }}
              onChange={(event) => change(index, { phone: event.target.value })} /></TableCell>
            <TableCell><IconButton size="small" aria-label={t('Remove')} onClick={() => setMembers((old) => old.filter((_, i) => i !== index))}>
              <Delete fontSize="small" /></IconButton></TableCell>
          </TableRow>)}
        </TableBody>
      </Table>
      <Button startIcon={<Add />} color="primary" style={{ marginTop: 8 }}
        onClick={() => setMembers((old) => [...old, blankMember()])}>{t('Add member')}</Button>
      <Typography variant="caption" color="textSecondary" display="block" style={{ marginTop: 8 }}>
        {t('The committee has one chair, one secretary and one treasurer; everyone else is a member. Members removed here stop being recorded on new muster days.')}
      </Typography>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button variant="contained" color="primary" disabled={busy || !complete || !name.trim()} onClick={save}>
        {busy ? t('Saving…') : t('Save')}
      </Button>
    </DialogActions>
  </Dialog>;
}

function AssignDialog({
  open, spd, onClose, onSaved, request,
}) {
  const t = useT();
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState([]);
  const [lspId, setLspId] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return undefined;
    const timer = setTimeout(() => request(LSPS, { search: search || null, first: 50 })
      .then((data) => setOptions((data?.pwpLsps?.lsps || []).filter((lsp) => !spd.lsps.some((row) => row.id === lsp.id))))
      .catch((failure) => setError(pwpMessage(failure.message))), 300);
    return () => clearTimeout(timer);
  }, [open, search, request, spd]);
  useEffect(() => { if (open) { setLspId(''); setStart(spd.start_date); setEnd(''); setError(''); } }, [open, spd]);
  const save = async () => {
    setBusy(true); setError('');
    try {
      await request(EXECUTE, {
        action: 'assign_lsp', data: { lsp_id: lspId, spd_id: spd.id, start_date: start || null, end_date: end || null },
      });
      onSaved();
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  return <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
    <DialogTitle>{t('Assign an LSP')}</DialogTitle>
    <DialogContent>
      <Notice error={error} />
      <TextField fullWidth margin="dense" label={t('Search by name, phone or NIN')} value={search}
        onChange={(event) => setSearch(event.target.value)} />
      <TextField fullWidth select margin="dense" label={t('LSP')} value={lspId} onChange={(event) => setLspId(event.target.value)}
        helperText={options.length ? ' ' : t('No registered LSP matches. Register LSPs under Public Works → LSPs.')}>
        {options.map((lsp) => <MenuItem key={lsp.id} value={lsp.id}>
          {lsp.name} · {lsp.skill || t('LSP')} · {lsp.paa.name}
        </MenuItem>)}
      </TextField>
      <Grid container spacing={2}>
        <Grid item xs={6}><TextField fullWidth type="date" margin="dense" label={t('From')} value={start}
          InputLabelProps={{ shrink: true }} inputProps={{ min: spd.start_date, max: spd.end_date }}
          onChange={(event) => setStart(event.target.value)} /></Grid>
        <Grid item xs={6}><TextField fullWidth type="date" margin="dense" label={t('Until (optional)')} value={end}
          InputLabelProps={{ shrink: true }} inputProps={{ min: start || spd.start_date }}
          onChange={(event) => setEnd(event.target.value)} /></Grid>
      </Grid>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>{t('Cancel')}</Button>
      <Button variant="contained" color="primary" disabled={busy || !lspId} onClick={save}>{t('Assign')}</Button>
    </DialogActions>
  </Dialog>;
}

export default function SubprojectStaff({ request, spd, onChanged }) {
  const t = useT();
  const { cmc } = spd;
  // seeing and registering the committee, and the LSPs, are four separate rights
  const can = spd.permissions.staff_cmc_register;
  const canLsp = spd.permissions.staff_lsp_register;
  const seesCmc = can || spd.permissions.staff_cmc_search;
  const seesLsps = canLsp || spd.permissions.staff_lsp_search;
  const [editing, setEditing] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [ending, setEnding] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const act = async (action, data, message) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await request(EXECUTE, { action, data });
      setNotice(message);
      await onChanged();
    } catch (failure) {
      setError(pwpMessage(failure.message));
    } finally { setBusy(false); }
  };
  const editable = can && (!cmc || ['DRAFT', 'RETURNED'].includes(cmc.status));
  const returned = cmc?.status === 'RETURNED' ? spd.events.find((event) => event.object === 'Committee' && event.to_status === 'RETURNED') : null;

  if (spd.status !== 'APPROVED') {
    return <Typography color="textSecondary">{t('The committee and LSPs are registered once the subproject is approved.')}</Typography>;
  }
  return <>
    <Notice error={error} notice={notice} />
    {seesCmc && <>
    <Typography variant="subtitle1" gutterBottom>{t('Community Management Committee')}</Typography>
    {!cmc && <>
      <Typography color="textSecondary" gutterBottom>{t('No committee registered yet.')}</Typography>
      {can && <Button variant="contained" color="primary" onClick={() => setEditing(true)}>{t('Register the committee')}</Button>}
    </>}
    {cmc && <>
      <ReturnedNote event={returned} />
      <Grid container spacing={2}>
        <Fact label={t('Name')}>{cmc.name}</Fact>
        <Fact label={t('Formed on')}>{cmc.formed_on ? formatDate(cmc.formed_on) : '—'}</Fact>
        <Fact label={t('Status')}><StatusChip status={cmc.status} /></Fact>
      </Grid>
      <Table size="small" style={{ marginTop: 12 }}>
        <TableHead><TableRow>
          <TableCell>{t('Name')}</TableCell><TableCell>{t('Position')}</TableCell><TableCell>{t('Sex')}</TableCell>
          <TableCell>{t('Phone')}</TableCell>
        </TableRow></TableHead>
        <TableBody>
          {cmc.members.map((member) => <TableRow key={member.member_id}>
            <TableCell>{personName(member)}</TableCell>
            <TableCell>{t(POSITION_LABEL[member.position] || member.position)}</TableCell>
            <TableCell>{GENDER_LABEL[member.gender] ? t(GENDER_LABEL[member.gender]) : '—'}</TableCell>
            <TableCell>{member.phone || '—'}</TableCell>
          </TableRow>)}
        </TableBody>
      </Table>
      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        {editable && <Button variant="outlined" color="primary" onClick={() => setEditing(true)}>{t('Edit')}</Button>}
        {editable && <Button variant="contained" color="primary" disabled={busy || !cmc.members.length}
          onClick={() => act('submit_cmc', { id: cmc.id }, t('The committee was sent for review.'))}>{t('Submit for review')}</Button>}
        {can && cmc.status === 'APPROVED' && <Button variant="outlined" disabled={busy}
          onClick={() => act('reopen_cmc', { id: cmc.id }, t('The committee is open for changes. Send it for review again when done.'))}>
          {t('Reopen for changes')}</Button>}
      </div>
      {cmc.status === 'APPROVED' && <Typography variant="caption" color="textSecondary" display="block" style={{ marginTop: 4 }}>
        {t('Approved ({signatures}).', { signatures: signatures(spd.cmc_review) || t('review complete') })}
      </Typography>}
      {cmc.status === 'IN_REVIEW' && spd.cmc_review && <div style={{ marginTop: 12 }}>
        <ReviewActions review={spd.cmc_review} what={t('committee')} busy={busy}
          onDecide={(decision, comment) => act('review_cmc', { id: cmc.id, decision, comment },
            decision === 'APPROVED' ? t('{step} approved.', { step: spd.cmc_review.current.label })
              : t('The committee was returned for correction.'))} />
      </div>}
    </>}
    </>}

    {seesLsps && <>
    <Typography variant="subtitle1" gutterBottom style={{ marginTop: seesCmc ? 24 : 0 }}>{t('Local Service Providers')}</Typography>
    {!spd.lsps.length && <Typography color="textSecondary" gutterBottom>{t('No LSP assigned yet.')}</Typography>}
    {!!spd.lsps.length && <Table size="small">
      <TableHead><TableRow>
        <TableCell>{t('Name')}</TableCell><TableCell>{t('Skill')}</TableCell><TableCell>{t('Phone')}</TableCell>
        <TableCell>{t('Serves')}</TableCell><TableCell />
      </TableRow></TableHead>
      <TableBody>
        {spd.lsps.map((lsp) => <TableRow key={lsp.assignment.id}>
          <TableCell>{lsp.name}{lsp.user ? <Typography variant="caption" color="textSecondary" display="block">{t('Account: {name}', { name: lsp.user.name })}</Typography> : null}</TableCell>
          <TableCell>{lsp.skill || '—'}</TableCell>
          <TableCell>{lsp.phone}</TableCell>
          <TableCell>{formatDate(lsp.assignment.start_date)} – {lsp.assignment.end_date ? formatDate(lsp.assignment.end_date) : t('open')}</TableCell>
          <TableCell align="right">{canLsp && !lsp.assignment.end_date && <Button size="small" onClick={() => setEnding(lsp)}>{t('End assignment')}</Button>}</TableCell>
        </TableRow>)}
      </TableBody>
    </Table>}
    {canLsp && <Button variant="outlined" color="primary" startIcon={<Add />} style={{ marginTop: 8 }}
      onClick={() => setAssigning(true)}>{t('Assign an LSP')}</Button>}
    </>}

    <CommitteeDialog open={editing} cmc={cmc} spd={spd} request={request} onClose={() => setEditing(false)}
      onSaved={async () => { setEditing(false); setNotice(t('The committee was saved.')); await onChanged(); }} />
    <AssignDialog open={assigning} spd={spd} request={request} onClose={() => setAssigning(false)}
      onSaved={async () => { setAssigning(false); setNotice(t('The LSP was assigned.')); await onChanged(); }} />
    <Confirm open={!!ending} title={t('End {name}\'s assignment today?', { name: ending?.name })} confirm={t('End assignment')}
      busy={busy} onCancel={() => setEnding(null)}
      onConfirm={async () => { const row = ending; setEnding(null); await act('end_lsp_assignment', { id: row.assignment.id }, t('The assignment was ended.')); }}>
      {t('Days already recorded stay; from tomorrow the LSP is no longer expected on this subproject\'s muster days.')}
    </Confirm>
  </>;
}
