import React, { useCallback, useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  Button, Checkbox, CircularProgress, FormControlLabel, Grid, MenuItem, Paper,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@material-ui/core';
import { useHistory, useModulesManager, graphqlWithVariables } from '@openimis/fe-core';

const QUERY = `query PwpWorkspace($programmeId: UUID, $spdId: UUID, $musterId: UUID, $search: String, $offset: Int, $benefitPlanId: UUID) {
  pwpWorkspace(programmeId: $programmeId, spdId: $spdId, musterId: $musterId, search: $search, offset: $offset, benefitPlanId: $benefitPlanId)
}`;
const MUTATION = `mutation ExecutePwp($action: String!, $data: GenericScalar!) {
  executePwp(action: $action, data: $data) { result }
}`;

function Field({ label, value, onChange, children, ...props }) {
  return <TextField fullWidth margin="normal" variant="outlined" label={label} value={value ?? ''}
    onChange={(event) => onChange(event.target.value)} InputLabelProps={{ shrink: true }} {...props}>{children}</TextField>;
}

const emptyProgramme = { code: "PWP", name: "Public Works" };

export default function PwpWorkspacePage({ benefitPlanId } = {}) {
  const dispatch = useDispatch();
  const history = useHistory();
  const modulesManager = useModulesManager();
  const [workspace, setWorkspace] = useState({});
  const [chosenProgrammeId, setProgrammeId] = useState('');
  const programmeId = benefitPlanId ? workspace.programme_id : chosenProgrammeId;
  const [spdId, setSpdId] = useState('');
  const [musterId, setMusterId] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState([]);
  const [programme, setProgramme] = useState(emptyProgramme);
  const [spd, setSpd] = useState({});
  const [showProgramme, setShowProgramme] = useState(false);
  const [showSpd, setShowSpd] = useState(false);
  const [payroll, setPayroll] = useState({});
  const [period, setPeriod] = useState('');
  const [workDate, setWorkDate] = useState('');
  const [entries, setEntries] = useState({});
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const permissions = workspace.permissions || {};
  const selectedProgramme = workspace.programmes?.find((item) => item.id === programmeId);
  const nativeRegistration = selectedProgramme?.code === "PWP";
  const showRegistration = benefitPlanId || !nativeRegistration;
  const editingCriteria = Boolean(benefitPlanId && showProgramme && selectedProgramme?.is_active);
  const isDraft = selectedProgramme?.is_active === false && selectedProgramme.location_id == null;
  const selectedSpd = workspace.spds?.find((item) => item.id === spdId);

  const request = useCallback(async (operation, variables) => {
    const response = await dispatch(graphqlWithVariables(operation, variables, 'PWP_WORKSPACE'));
    const payload = response?.payload;
    if (response?.error || payload?.errors?.length) {
      throw new Error(payload?.errors?.map((item) => item.message).join('; ') || payload?.message || 'PWP request failed.');
    }
    return payload?.data;
  }, [dispatch]);

  const load = useCallback(async () => {
    const result = await request(QUERY, { programmeId: chosenProgrammeId || null, spdId: spdId || null,
      musterId: musterId || null, search, offset, benefitPlanId });
    setWorkspace(result?.pwpWorkspace || {});
  }, [request, chosenProgrammeId, spdId, musterId, search, offset, benefitPlanId]);

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError('');
    request(QUERY, { programmeId: chosenProgrammeId || null, spdId: spdId || null,
      musterId: musterId || null, search, offset, benefitPlanId }).then((result) => {
      if (active) setWorkspace(result?.pwpWorkspace || {});
    }).catch((failure) => { if (active) setError(failure.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [request, chosenProgrammeId, spdId, musterId, search, offset, benefitPlanId]);

  useEffect(() => {
    const values = {};
    workspace.attendance?.filter((entry) => entry.work_date === workDate).forEach((entry) => {
      values[entry.enrollment_id] = entry.present ? entry.worker_id : 'ABSENT';
    });
    setEntries(values);
  }, [workspace.attendance, workDate]);

  const act = async (action, data) => {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await request(MUTATION, { action, data });
      await load();
      setNotice('Saved successfully.');
      return result?.executePwp?.result;
    } catch (failure) {
      setError(failure.message);
      return null;
    } finally { setBusy(false); }
  };

  const decisions = (record, kind) => record && (
    <Grid container spacing={1}>
      {['paa', 'tmu'].map((stage) => permissions[stage] && record.status === `${stage.toUpperCase()}_REVIEW` && (
        <Grid item key={stage}>
          <Button disabled={busy} color="primary" variant="contained"
            onClick={() => act(`${stage}_${kind}`, { id: record.id, decision: 'APPROVED', comment })}>
            {stage.toUpperCase()} approve
          </Button>{' '}
          <Button disabled={busy || !comment.trim()} onClick={() => act(`${stage}_${kind}`, {
            id: record.id, decision: 'RETURNED', comment,
          })}>Return for correction</Button>
        </Grid>
      ))}
    </Grid>
  );

  const locations = workspace.locations || [];
  const programmeLocations = workspace.programme_locations || [];
  const registrationDistricts = programmeLocations.filter((location) => location.type === 'D' &&
    (location.id === programme.location_id || String(location.parent_id) === programme.location_id));
  const eligibleHouseholds = workspace.eligible_households || [];
  const registrationRemaining = workspace.registration_remaining ?? 0;
  const locationField = (value, onChange) => <Field select label="Location" value={value} onChange={onChange}>
    {locations.map((location) => <MenuItem key={location.id} value={location.id}>{location.label}</MenuItem>)}
  </Field>;

  return (
    <div style={{ padding: 24 }}>
      {!benefitPlanId && <Typography variant="h5">Public works operations</Typography>}
      {error && <Typography role="alert" color="error">{error}</Typography>}
      {notice && <Typography role="status" color="primary">{notice}</Typography>}
      {busy && <CircularProgress size={24} />}
      <Paper style={{ padding: 20, marginTop: 16 }}>
        {!benefitPlanId && <Field select disabled={busy} label="Public works programme" value={programmeId} onChange={(id) => {
          setProgrammeId(id); setProgramme(emptyProgramme); setShowProgramme(false); setSpdId(''); setMusterId(''); setSelected([]); setOffset(0);
          setWorkspace((old) => ({ programmes: old.programmes, locations: old.locations, programme_locations: old.programme_locations, permissions: old.permissions }));
        }}>
          {(workspace.programmes || []).map((item) => <MenuItem key={item.id} value={item.id}>{item.code} — {item.name}{item.is_active ? "" : " (draft)"}</MenuItem>)}
        </Field>}
        {!benefitPlanId && permissions.manage && !isDraft && <Button onClick={() => setShowProgramme(!showProgramme)}>Define programme</Button>}
        {!showRegistration && <Button color="primary" onClick={() => history.push(
          `/${modulesManager.getRef('socialProtection.route.benefitPlan')}/${selectedProgramme.benefit_plan_id}`,
        )}>Open programme registration</Button>}
        {benefitPlanId && selectedProgramme?.is_active && permissions.manage && !editingCriteria && (
          <Button color="primary" disabled={busy} onClick={() => {
            setProgramme({
              location_id: String(selectedProgramme.location_id),
              pmt_cutoff: selectedProgramme.pmt_cutoff,
              registration_district_ids: (workspace.registration_districts || []).map((district) => district.id),
            });
            setShowProgramme(true);
          }}>Edit registration criteria</Button>
        )}
        {showRegistration && (showProgramme || isDraft) && <Grid container spacing={2}>
          {isDraft && <Grid item xs={12}><Typography>
            {selectedProgramme.start_date} to {selectedProgramme.end_date}. Choose the registration criteria to activate Public Works.
          </Typography></Grid>}
          {((isDraft || editingCriteria) ? ['pmt_cutoff'] : ['code', 'name', 'pmt_cutoff', 'start_date', 'end_date']).map((key) => (
            <Grid item xs={12} md={6} key={key}><Field label={key.replace(/_/g, ' ')} value={programme[key]}
              type={key.endsWith('date') ? 'date' : ['code', 'name'].includes(key) ? 'text' : 'number'}
              onChange={(value) => setProgramme({ ...programme, [key]: value })} /></Grid>
          ))}
          {!isDraft && !editingCriteria && <Grid item xs={12}><Field select label="Household benefit programme" value={programme.benefit_plan_id}
            onChange={(value) => setProgramme({ ...programme, benefit_plan_id: value })}>
            {workspace.benefit_plans?.map((plan) => <MenuItem key={plan.id} value={plan.id}>{plan.code} · {plan.name}</MenuItem>)}
          </Field></Grid>}
          <Grid item xs={12}><Field select label="Programme location" value={programme.location_id}
            onChange={(value) => setProgramme({ ...programme, location_id: value, registration_district_ids: [] })}>
            {programmeLocations.map((location) => <MenuItem key={location.id} value={location.id}>{location.label}</MenuItem>)}
          </Field></Grid>
          <Grid item xs={12}><Field select label="Eligible PAAs / districts" value={programme.registration_district_ids || []}
            SelectProps={{ multiple: true }} disabled={!registrationDistricts.length}
            helperText={isDraft ? "Select eligible districts when the programme location is a region." : "Leave empty to use the full programme location."}
            onChange={(value) => setProgramme({ ...programme, registration_district_ids: value })}>
            {registrationDistricts.map((district) => <MenuItem key={district.id} value={district.id}>{district.label}</MenuItem>)}
          </Field></Grid>
          <Grid item><Button disabled={busy} variant="contained" color="primary" onClick={async () => {
            const result = isDraft || editingCriteria
              ? await act(editingCriteria ? 'update_registration_criteria' : 'configure_programme',
                { ...programme, programme_id: programmeId })
              : await act('create_programme', programme);
            if (result) {
              setShowProgramme(false);
              setProgramme(emptyProgramme);
              setSelected([]);
              setOffset(0);
              if (!benefitPlanId) setProgrammeId(result.id);
            }
          }}>{editingCriteria ? "Save registration criteria" : isDraft ? "Activate programme" : "Create programme"}</Button>
          {editingCriteria && <Button disabled={busy} onClick={() => setShowProgramme(false)}>Cancel</Button>}</Grid>
        </Grid>}
        {selectedProgramme?.is_active && <>
          <Typography>Households must score above {selectedProgramme.pmt_cutoff} and have at least one member aged 18–65.</Typography>
          {!!workspace.registration_districts?.length && <Typography>
            Eligible PAAs / districts: {workspace.registration_districts.map((district) => district.name).join(', ')}
          </Typography>}
          {!benefitPlanId && <>
          <Typography>Daily wage: {workspace.wage_settings?.daily_wage ?? 'Not configured'}. Working days/month: {workspace.working_day_settings?.maximum_monthly_days ?? 'Not configured'}.</Typography>
          <Typography color="textSecondary">These rates and limits apply to all subprojects in this programme.</Typography>
          {permissions.settings && <Button onClick={() => history.push(`/publicWorksPrograms/settings?programmeId=${programmeId}`)}>Manage programme settings</Button>}
          {(!workspace.wage_settings || !workspace.working_day_settings) && <Typography color="textSecondary">
            A PWP settings administrator must configure this programme’s settings before muster rolls can be created. Household registration and SPD capture can continue.
          </Typography>}
          </>}
        </>}
      </Paper>
      {programmeId && !isDraft && showRegistration && !editingCriteria && (
        <Paper style={{ padding: 20, marginTop: 16 }}>
          <Typography variant="h6">Household registration</Typography>
          {workspace.registration_limit != null && <Typography>
            {(workspace.registration_limit - registrationRemaining).toLocaleString()} of {workspace.registration_limit.toLocaleString()} households registered
          </Typography>}
          {permissions.capture && registrationRemaining > 0 && <>
            <Field label="Search household code" value={search} onChange={(value) => { setSearch(value); setOffset(0); setSelected([]); }} />
            {eligibleHouseholds.length > 0 && <Button disabled={busy}
              onClick={() => setSelected(eligibleHouseholds.slice(0, registrationRemaining).map((household) => household.id))}>
              Select eligible households on this page
            </Button>}
            {eligibleHouseholds.map((household) => <FormControlLabel key={household.id}
              control={<Checkbox checked={selected.includes(household.id)} onChange={(_, checked) => setSelected(
                checked ? [...selected, household.id] : selected.filter((id) => id !== household.id),
              )} />} label={`${household.code} · PMT ${household.pmt_score}`} />)}
            <div><Button disabled={busy || !selected.length || selected.length > registrationRemaining} variant="contained" color="primary" onClick={async () => {
              if (await act('register_households', { programme_id: programmeId, household_ids: selected })) {
                setSelected([]);
                setOffset(0);
              }
            }}>Register selected households</Button>
              <Button disabled={busy || !offset} onClick={() => { setSelected([]); setOffset(Math.max(0, offset - 500)); }}>Previous households</Button>
              <Button disabled={busy || workspace.next_offset == null} onClick={() => { setSelected([]); setOffset(workspace.next_offset); }}>More households</Button></div>
          </>}
          <Table size="small"><TableHead><TableRow><TableCell>Registered household</TableCell><TableCell>PMT at registration</TableCell></TableRow></TableHead>
            <TableBody>{workspace.enrollments?.map((item) => <TableRow key={item.id}><TableCell>{item.code}</TableCell><TableCell>{item.pmt_score}</TableCell></TableRow>)}</TableBody></Table>
        </Paper>
      )}
      {!benefitPlanId && programmeId && !isDraft && <>
        <Paper style={{ padding: 20, marginTop: 16 }}>
          <Typography variant="h6">Capture SPDs and approvals</Typography>
          {permissions.capture && <Button onClick={() => { setSpd({}); setShowSpd(!showSpd); }}>Capture SPDs</Button>}
          {showSpd && <>
            {['name', 'sector', 'description', 'start_date', 'end_date', 'budget'].map((key) => <Field key={key}
              label={key.replace(/_/g, ' ')} value={spd[key]} type={key.endsWith('date') ? 'date' : key === 'budget' ? 'number' : 'text'}
              onChange={(value) => setSpd({ ...spd, [key]: value })} />)}
            {locationField(spd.location_id, (value) => setSpd({ ...spd, location_id: value }))}
            <Button disabled={busy} color="primary" variant="contained" onClick={async () => {
              const data = { ...spd, programme_id: programmeId, capture_source: 'WEB',
                client_reference: spd.client_reference || window.crypto.randomUUID() };
              setSpd(data);
              if (await act('capture_spd', data)) { setShowSpd(false); setSpd({}); }
            }}>Submit SPDs to PAA</Button>
          </>}
          <Field select disabled={busy} label="Subproject" value={spdId} onChange={(id) => { setSpdId(id); setMusterId(''); setSpd({}); }}>
            {workspace.spds?.map((item) => <MenuItem key={item.id} value={item.id}>{item.name} · {item.status}</MenuItem>)}
          </Field>
          {selectedSpd && <>
            <Typography>{selectedSpd.sector} · {selectedSpd.start_date} to {selectedSpd.end_date} · Budget {selectedSpd.budget} · {selectedSpd.capture_source}</Typography>
            <Typography>{selectedSpd.description}</Typography>
            <Field label="Review / correction comment" value={comment} onChange={setComment} />
            {decisions(selectedSpd, 'spd')}
            {selectedSpd.status === 'RETURNED' && permissions.capture && <>
              {['name', 'sector', 'description', 'budget', 'start_date', 'end_date'].map((key) => <Field key={key}
                label={`Corrected ${key.replace(/_/g, ' ')}`} value={spd[key] ?? selectedSpd[key]}
                type={key.endsWith('date') ? 'date' : key === 'budget' ? 'number' : 'text'}
                onChange={(value) => setSpd({ ...spd, [key]: value })} />)}
              <Button disabled={busy} onClick={() => act('resubmit_spd', { ...spd, id: selectedSpd.id,
                comment })}>Resubmit to PAA</Button>
            </>}
          </>}
        </Paper>
        {selectedSpd && <Paper style={{ padding: 20, marginTop: 16 }}>
          <Typography variant="h6">3. Muster rolls, attendance and payroll</Typography>
          {permissions.capture && selectedSpd.status === 'APPROVED' && <>
            <Field type="month" label="Attendance period" value={period} onChange={setPeriod} />
            <Button disabled={busy || !period} onClick={async () => {
              const [year, month] = period.split('-').map(Number);
              const result = await act('create_muster', { spd_id: spdId, year, month });
              if (result) setMusterId(result.id);
            }}>Create monthly muster roll</Button>
          </>}
          <Field select disabled={busy} label="Muster roll" value={musterId} onChange={setMusterId}>
            {workspace.musters?.map((item) => <MenuItem key={item.id} value={item.id}>{item.year}-{String(item.month).padStart(2, '0')} · {item.status}</MenuItem>)}
          </Field>
          {workspace.muster && <>
            <Typography>Status: {workspace.muster.status} · Daily wage snapshot: {workspace.muster.daily_wage}</Typography>
            <Field type="date" label="Work date" value={workDate} onChange={setWorkDate} />
            {workspace.enrollments?.filter((item) => String(item.location_id) === String(selectedSpd.location_id)).map((item) => (
              <Field select key={item.id} label={item.code} value={entries[item.id] || ''}
                disabled={!permissions.capture || !['DRAFT', 'RETURNED'].includes(workspace.muster.status)}
                onChange={(value) => setEntries({ ...entries, [item.id]: value })}>
                <MenuItem value="">Not captured</MenuItem><MenuItem value="ABSENT">Absent</MenuItem>
                {item.workers.map((worker) => <MenuItem key={worker.id} value={worker.id}>{worker.first_name} {worker.last_name} · Present</MenuItem>)}
              </Field>
            ))}
            {permissions.capture && ['DRAFT', 'RETURNED'].includes(workspace.muster.status) && <>
              <Button disabled={busy || !workDate || !Object.values(entries).some(Boolean)} onClick={() => act('save_attendance', {
                id: musterId, work_date: workDate, entries: Object.entries(entries).filter(([, value]) => value).map(([id, value]) => ({
                  enrollment_id: id, present: value !== 'ABSENT', worker_id: value === 'ABSENT' ? null : value,
                })),
              })}>Save attendance</Button>
              <Button disabled={busy} onClick={() => act('submit_muster', { id: musterId })}>Submit attendance to PAA</Button>
            </>}
            {decisions(workspace.muster, 'muster')}
            {workspace.muster.status === 'APPROVED' && permissions.payroll && !workspace.muster.payroll_id && <>
              {[['payment_plan_id', 'Payment plan', workspace.payment_plans],
                ['payment_cycle_id', 'Payment cycle', workspace.payment_cycles],
                ['payment_point_id', 'Payment point (optional)', workspace.payment_points]].map(([key, label, options]) => (
                <Field select key={key} label={label} value={payroll[key]} onChange={(value) => setPayroll({ ...payroll, [key]: value })}>
                  <MenuItem value="">Select</MenuItem>
                  {options?.map((option) => <MenuItem key={option.id} value={option.id}>{option.name || option.code}</MenuItem>)}
                </Field>
              ))}
              <Field select label="Payment method" value={payroll.payment_method} onChange={(value) => setPayroll({ ...payroll, payment_method: value })}>
                {workspace.payment_methods?.map((method) => <MenuItem key={method} value={method}>{method}</MenuItem>)}
              </Field>
              <Button disabled={busy || !payroll.payment_plan_id || !payroll.payment_cycle_id || !payroll.payment_method}
                color="primary" variant="contained" onClick={() => act('generate_payroll', { ...payroll, id: musterId })}>Generate attendance payroll</Button>
            </>}
            {workspace.muster.payroll_id && <Typography>Payroll: {workspace.muster.payroll_id}. Continue in the Payroll module for approval, payment and reconciliation.</Typography>}
            <Typography>{workspace.attendance?.filter((item) => item.present).length || 0} payable household days · Amount: {
              ((workspace.attendance?.filter((item) => item.present).length || 0) * Number(workspace.muster.daily_wage)).toLocaleString()
            }</Typography>
          </>}
        </Paper>}
        <Paper style={{ padding: 20, marginTop: 16 }}><Typography variant="h6">Review history</Typography>
          {workspace.events?.map((item) => <Typography key={item.id}>{item.created_at} · {item.action} · {item.to_status} {item.comment}</Typography>)}
        </Paper>
      </>}
    </div>
  );
}
