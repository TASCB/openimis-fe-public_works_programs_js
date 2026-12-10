/* eslint-disable camelcase */
import React, { useEffect, useMemo, useState } from 'react';
import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Grid, IconButton, MenuItem, Paper, Step,
  StepButton, Stepper, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import { Add, AttachFile, Close } from '@material-ui/icons';
import {
  formatDate, formatMoney, pinnedLabel, pwpMessage, useT,
} from './pwpUi';

const LOCATIONS = `query PwpSpdLocations($id: UUID!) { pwpSpdLocations(programmeId: $id) }`;
const SECTORS = `query PwpSectors { pwpSectors }`;
const EXECUTE = `mutation ExecutePwp($action: String!, $data: GenericScalar!) { executePwp(action: $action, data: $data) { result } }`;

const STEPS = ['Identification', 'Beneficiaries', 'Contributions', 'Approval', 'Assets', 'Attachments'];
const PEOPLE = [['population', 'Population'], ['beneficiaries', 'Beneficiaries'], ['cmc', 'CMC composition']];
const COSTING_ITEMS = [['foundation_to_roofing', 'Foundation to Roofing'],
  ['doors_windows_finishing', 'Doors, Windows and Finishing'], ['furniture', 'Furniture']];
const COST_COLUMNS = ['tools', 'labour', 'community'];
const APPRAISAL_DATES = [['confirmation_date', 'Confirmation Date'], ['application_received', 'Date Application Received'],
  ['desk_appraisal', 'Desk Appraisal Date'], ['field_appraisal', 'Field Appraisal Date'],
  ['vc_approval', 'Approval Date by VC'], ['lga_finance_committee', 'LGA Finance Committee/SC'],
  ['cmc_training_start', 'CMC Training Start Date'], ['cmc_training_end', 'CMC Training End Date']];
const DOCUMENTS = { accept: '.pdf,.doc,.docx', types: 'PDF, DOC, DOCX' };
const ATTACHMENTS = [
  ['community_approval', 'Community approval records', 'Meeting minutes, resolutions or consent records', DOCUMENTS],
  ['beneficiary_lists', 'Beneficiary and committee lists', 'Beneficiary registers and CMC membership lists', DOCUMENTS],
  ['technical_costing', 'Technical and costing documents', 'Drawings, bills of quantities and cost estimates', DOCUMENTS],
  ['approval_letters', 'Approval and endorsement letters', 'Relevant ward, village, PAA or sector approvals', DOCUMENTS],
  ['site_photographs', 'Site photographs', 'Current site conditions and other visual evidence',
    { accept: '.jpg,.jpeg,.png', types: 'JPG, JPEG, PNG' }],
  ['safeguards_land', 'Safeguard and land records', 'Land consent and environmental or social safeguards', DOCUMENTS],
];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 10;

const useStyles = makeStyles((theme) => ({
  stepper: { padding: theme.spacing(2, 0, 3) },
  section: { margin: theme.spacing(1, 0, 1.5) },
  number: { minWidth: 110 },
  total: { fontWeight: 600, whiteSpace: 'nowrap' },
  card: { padding: theme.spacing(1.5, 2), height: '100%' },
  types: { color: theme.palette.primary.main, fontWeight: 500 },
  file: { display: 'flex', alignItems: 'center', gap: theme.spacing(0.5) },
}));

const blankPeople = () => Object.fromEntries(PEOPLE.map(([key]) => [key, { men: '', women: '' }]));
const blankContributions = () => ({
  items: Object.fromEntries(COSTING_ITEMS.map(([key]) => [key, { tools: '', labour: '', community: '' }])), lga: '',
});
const blankAppraisal = () => Object.fromEntries(APPRAISAL_DATES.map(([key]) => [key, '']));
const EMPTY = {
  name: '', sector_id: '', description: '', start_date: '', end_date: '', financial_year: '',
};
const text = (value) => (value === null || value === undefined ? '' : String(value));
const amount = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};
const count = (value) => (/^\d+$/.test(text(value).trim()) ? Number(value) : 0);
const isCount = (value) => text(value).trim() === '' || /^\d+$/.test(text(value).trim());
const isAmount = (value) => text(value).trim() === '' || /^\d+(\.\d{1,2})?$/.test(text(value).trim());
const isQuantity = (value) => text(value).trim() === '' || /^\d+(\.\d+)?$/.test(text(value).trim());

/** The sheet as stored on an existing subproject, shaped for the form (every cell a string). */
function sheetForm(sheet) {
  const people = blankPeople();
  PEOPLE.forEach(([key]) => ['men', 'women'].forEach((sex) => { people[key][sex] = text(sheet?.people?.[key]?.[sex]); }));
  const contributions = blankContributions();
  COSTING_ITEMS.forEach(([key]) => COST_COLUMNS.forEach((column) => {
    const value = sheet?.contributions?.items?.[key]?.[column];
    contributions.items[key][column] = Number(value) ? text(value) : '';
  }));
  contributions.lga = Number(sheet?.contributions?.lga) ? text(sheet.contributions.lga) : '';
  const appraisal = blankAppraisal();
  APPRAISAL_DATES.forEach(([key]) => { appraisal[key] = text(sheet?.appraisal?.[key]); });
  const assets = (sheet?.assets || []).map((row) => ({
    name: row.name, unit: row.unit || '', planned: text(row.planned), created: text(row.created),
  }));
  return {
    people, contributions, appraisal, assets,
  };
}

const readFile = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

/**
 * Capture a subproject (SPD) for a programme through its data sheet (SPDS), one step at a time: identification,
 * population and beneficiaries, contributions, appraisal and approval dates, assets, and supporting documents. Its
 * location can only be a ward or village inside the programme's approved working PAAs that holds registered
 * programme households: those households are where its participants come from. Submitting sends it to PAA review.
 * With `spd` it edits that subproject instead (its programme stays); an edit sends it back to PAA review.
 */
export default function CaptureSubprojectDialog({
  request, open, programmes, programmeId: initialProgramme, onClose, onCaptured, spd,
}) {
  const classes = useStyles();
  const t = useT();
  const [step, setStep] = useState(0);
  // set only when the chosen place lies in more than one programme's working area (or fixed when editing)
  const [chosenProgramme, setChosenProgramme] = useState('');
  const [values, setValues] = useState(EMPTY);
  const [place, setPlace] = useState({
    region: '', district: '', ward: '', village: '',
  });
  const [sheet, setSheet] = useState(sheetForm({}));
  const [details, setDetails] = useState({});
  const [files, setFiles] = useState({});
  const [removed, setRemoved] = useState([]);
  // the places of every programme the subproject could belong to: [{ ...location, programmes: [id] }], and each
  // programme's financial years
  const [places, setPlaces] = useState({
    loading: false, locations: [], years: {}, error: '',
  });
  const [sectors, setSectors] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reference, setReference] = useState(null);

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setChosenProgramme('');
    setValues(spd ? {
      name: spd.name,
      sector_id: spd.sector_id,
      description: spd.description || '',
      start_date: spd.start_date,
      end_date: spd.end_date,
      financial_year: spd.financial_year || '',
    } : EMPTY);
    setSheet(sheetForm(spd?.sheet || {}));
    setDetails(spd?.details && typeof spd.details === 'object' ? spd.details : {});
    setFiles({});
    setRemoved([]);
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
        ? [{ id: spd.sector_id, name: spd.sector, assets: [] }, ...list] : list);
    })
      .catch((failure) => active && setError(pwpMessage(failure.message)));
    return () => { active = false; };
  }, [open, request, spd]);

  // Public Works subprojects need no programme choice: the programme is the one whose working area holds the place
  // kept as a string: the edit page hands over a new programmes array on each render
  const candidateKey = (spd && spd.programme.id) || initialProgramme || programmes.map((item) => item.id).join(',');
  const candidates = useMemo(() => candidateKey.split(',').filter(Boolean), [candidateKey]);
  useEffect(() => {
    const none = {
      loading: false, locations: [], years: {}, error: '',
    };
    if (!open || !candidates.length) { setPlaces(none); return undefined; }
    let active = true;
    setPlaces({ ...none, loading: true });
    Promise.all(candidates.map((id) => request(LOCATIONS, { id }).then((data) => [id, data?.pwpSpdLocations || {}])))
      .then((results) => {
        if (!active) return;
        const merged = new Map();
        results.forEach(([id, data]) => (data.locations || []).forEach((location) => {
          const key = String(location.id);
          if (merged.has(key)) merged.get(key).programmes.push(id);
          else merged.set(key, { ...location, programmes: [id] });
        }));
        setPlaces({
          ...none,
          locations: [...merged.values()],
          years: Object.fromEntries(results.map(([id, data]) => [id, data.financial_years || []])),
        });
      })
      .catch((failure) => active && setPlaces({ ...none, error: pwpMessage(failure.message) }));
    return () => { active = false; };
  }, [open, candidates, request]);

  // Region → District → Ward → Village, from the wards and villages the subproject may sit in
  const tree = useMemo(() => {
    const level = (path, type) => path?.find((node) => node.type === type);
    const rows = places.locations.map((location) => ({
      ...location,
      region: level(location.path, 'R'),
      district: level(location.path, 'D'),
      ward: location.type === 'W' ? { id: location.id, name: location.path?.slice(-1)[0]?.name } : level(location.path, 'W'),
    }));
    const unique = (list) => [...new Map(list.filter(Boolean).map((node) => [String(node.id), node])).values()]
      .sort((a, b) => a.name.localeCompare(b.name));
    return { rows, unique };
  }, [places.locations]);
  const regions = tree.unique(tree.rows.map((row) => row.region));
  const districts = tree.unique(tree.rows.filter((row) => String(row.region?.id) === String(place.region))
    .map((row) => row.district));
  const wards = tree.rows.filter((row) => row.type === 'W' && String(row.district?.id) === String(place.district));
  const villages = tree.rows.filter((row) => row.type !== 'W' && String(row.ward?.id) === String(place.ward));
  const locationId = place.village || place.ward;
  const placeProgrammes = places.locations.find((row) => String(row.id) === String(locationId))?.programmes || [];
  const programmeId = (spd && spd.programme.id)
    || (placeProgrammes.length === 1 ? placeProgrammes[0] : placeProgrammes.find((id) => id === chosenProgramme) || '');
  const programme = programmes.find((item) => item.id === programmeId);
  // the financial years: the place's programme's, or those of every programme until a place is chosen
  const financialYears = programmeId ? places.years[programmeId] || []
    : [...new Set(Object.values(places.years).flat())].sort();

  // an edited subproject opens on its own place; a single region or district is chosen for the user
  useEffect(() => {
    if (!tree.rows.length) return;
    const current = spd && tree.rows.find((row) => String(row.id) === String(spd.location_id));
    if (current) {
      setPlace({
        region: current.region?.id || '',
        district: current.district?.id || '',
        ward: current.ward?.id || '',
        village: current.type === 'W' ? '' : current.id,
      });
    } else {
      setPlace({
        region: '', district: '', ward: '', village: '',
      });
    }
  }, [tree.rows, spd]);
  useEffect(() => {
    if (!place.region && regions.length === 1) setPlace((old) => ({ ...old, region: regions[0].id }));
    else if (place.region && !place.district && districts.length === 1) setPlace((old) => ({ ...old, district: districts[0].id }));
  }, [place.region, place.district, regions, districts]);
  const choose = (key) => (value) => setPlace((old) => {
    const next = { ...old, [key]: value };
    const order = ['region', 'district', 'ward', 'village'];
    order.slice(order.indexOf(key) + 1).forEach((child) => { next[child] = ''; });
    return next;
  });

  const set = (key) => (event) => setValues((old) => ({ ...old, [key]: event.target.value }));
  const setPeople = (group, sex) => (event) => setSheet((old) => ({
    ...old, people: { ...old.people, [group]: { ...old.people[group], [sex]: event.target.value } },
  }));
  const setCost = (item, column) => (event) => setSheet((old) => ({
    ...old,
    contributions: {
      ...old.contributions,
      items: { ...old.contributions.items, [item]: { ...old.contributions.items[item], [column]: event.target.value } },
    },
  }));
  const setAppraisal = (key) => (event) => setSheet((old) => ({
    ...old, appraisal: { ...old.appraisal, [key]: event.target.value },
  }));
  const setAsset = (index, key) => (event) => setSheet((old) => ({
    ...old, assets: old.assets.map((row, at) => (at === index ? { ...row, [key]: event.target.value } : row)),
  }));

  const sector = (sectors || []).find((item) => item.id === values.sector_id);
  // the sector's assets, [{ name, unit }] (a plain name, kept before assets had units, has none)
  const sectorAssets = (sector?.assets || []).map((item) => (typeof item === 'string' ? { name: item, unit: '' } : item));
  // the chosen sector's own data sheet (SRS FR 3.1.6): its fields are filled in here and checked when saved
  const sectorFields = sector?.data_sheet_fields || [];
  const totals = useMemo(() => {
    const items = Object.values(sheet.contributions.items);
    const tasaf = items.reduce((sum, row) => sum + amount(row.tools) + amount(row.labour), 0);
    const community = items.reduce((sum, row) => sum + amount(row.community), 0);
    const lga = amount(sheet.contributions.lga);
    return {
      tasaf, community, lga, total: tasaf + community + lga,
    };
  }, [sheet.contributions]);

  // a subproject captured before the data sheet keeps its budget until a cost breakdown is entered
  const legacyBudget = !!spd && !spd.sheet?.contributions && totals.total <= 0;
  const existing = spd?.attachments || [];
  const kept = (key) => (existing.find((row) => row.key === key)?.files || []).filter((file) => !removed.includes(file.id));
  const fileProblem = Object.entries(files).flatMap(([key, list]) => list.map((file) => {
    const category = ATTACHMENTS.find(([id]) => id === key);
    const extension = file.name.split('.').pop().toLowerCase();
    if (file.size > MAX_BYTES) return t('{name} is larger than 5 MB.', { name: file.name });
    if (!category[3].accept.split(',').includes(`.${extension}`)) {
      return t('{name}: {category} takes {types} files.', { name: file.name, category: t(category[1]), types: category[3].types });
    }
    return null;
  })).find(Boolean);

  const problems = [
    // 1. identification
    (!locationId && t('Choose the ward (and the village if the subproject sits in one).'))
      || (!programmeId && t('Choose the programme.'))
      || (!financialYears.includes(values.financial_year) && t('Choose the financial year.'))
      || (!values.name.trim() && t('Enter the subproject name.'))
      || (!values.sector_id && t('Choose the sector.'))
      || ((!values.start_date || !values.end_date) && t('Enter the start and end dates.'))
      || (values.end_date < values.start_date && t('The end date cannot be before the start date.'))
      || (sectorFields.some((field) => field.required && text(details[field.key]).trim() === '')
        && t('Fill in every required field of the sector data sheet.')),
    // 2. population and beneficiaries
    (PEOPLE.some(([key]) => ['men', 'women'].some((sex) => !isCount(sheet.people[key][sex])))
      && t('Enter whole numbers of people.'))
      || (['men', 'women'].some((sex) => count(sheet.people.beneficiaries[sex]) > count(sheet.people.population[sex])
        && text(sheet.people.population[sex]).trim() !== '')
        && t('Beneficiaries cannot be more than the population.')),
    // 3. contributions
    ((Object.values(sheet.contributions.items).some((row) => COST_COLUMNS.some((column) => !isAmount(row[column])))
      || !isAmount(sheet.contributions.lga)) && t('Enter amounts with at most two decimals.'))
      || (totals.total <= 0 && !legacyBudget && t('Enter the cost breakdown: it makes up the subproject budget.')),
    // 4. appraisal and approval
    (sheet.appraisal.cmc_training_start && sheet.appraisal.cmc_training_end
      && sheet.appraisal.cmc_training_end < sheet.appraisal.cmc_training_start
      && t('CMC training cannot end before it starts.')),
    // 5. assets
    (sheet.assets.some((row) => !row.name) && t('Choose the asset of every row, or remove the row.'))
      || (sheet.assets.some((row) => !isQuantity(row.planned) || !isQuantity(row.created))
        && t('Planned and created must be numbers.'))
      || (new Set(sheet.assets.map((row) => row.name.toLowerCase())).size !== sheet.assets.length
        && t('List each asset once.')),
    // 6. attachments
    fileProblem || (ATTACHMENTS.some(([key]) => kept(key).length + (files[key] || []).length > MAX_FILES)
      && t('Attach at most {count} files of one kind.', { count: MAX_FILES })),
  ];
  const firstProblem = problems.findIndex(Boolean);
  const last = step === STEPS.length - 1;

  const sheetPayload = () => ({
    ...(legacyBudget ? {} : { contributions: contributionsPayload() }),
    people: Object.fromEntries(PEOPLE.map(([key]) => [key, {
      men: text(sheet.people[key].men).trim(), women: text(sheet.people[key].women).trim(),
    }])),
    appraisal: sheet.appraisal,
    assets: sheet.assets.map((row) => ({ name: row.name, planned: row.planned, created: row.created })),
  });

  const contributionsPayload = () => ({
    items: Object.fromEntries(COSTING_ITEMS.map(([key]) => [key, Object.fromEntries(COST_COLUMNS.map((column) => [
      column, text(sheet.contributions.items[key][column]).trim()]))])),
    lga: text(sheet.contributions.lga).trim(),
  });

  const submit = async () => {
    setBusy(true); setError('');
    let id = spd?.id;
    try {
      const data = {
        name: values.name,
        sector_id: values.sector_id,
        description: values.description,
        location_id: locationId,
        start_date: values.start_date,
        end_date: values.end_date,
        financial_year: values.financial_year,
        details,
        sheet: sheetPayload(),
      };
      const result = await request(EXECUTE, spd
        ? { action: 'update_spd', data: { ...data, id: spd.id } }
        : {
          action: 'capture_spd',
          data: {
            ...data, programme_id: programmeId, capture_source: 'WEB', client_reference: reference,
          },
        });
      id = result?.executePwp?.result?.id || id;
    } catch (failure) {
      setError(pwpMessage(failure.message));
      setBusy(false);
      return;
    }
    // the documents go once the subproject exists; a failed one is reported and the rest still go
    const failed = [];
    /* eslint-disable no-await-in-loop, no-restricted-syntax */
    for (const attachmentId of removed) {
      try {
        await request(EXECUTE, { action: 'remove_spd_attachment', data: { spd_id: id, id: attachmentId } });
      } catch (failure) { failed.push(pwpMessage(failure.message)); }
    }
    for (const [category, list] of Object.entries(files)) {
      for (const file of list) {
        try {
          await request(EXECUTE, {
            action: 'upload_spd_attachment',
            data: {
              spd_id: id, category, file_name: file.name, content: await readFile(file),
            },
          });
        } catch (failure) { failed.push(`${file.name}: ${pwpMessage(failure.message)}`); }
      }
    }
    /* eslint-enable no-await-in-loop, no-restricted-syntax */
    setBusy(false);
    if (failed.length) {
      setError(t('The subproject was saved, but some documents were not: {errors}', { errors: failed.join('; ') }));
      return;
    }
    onCaptured(id);
  };

  const field = (label, value, onChange, props = {}) => <TextField fullWidth margin="dense" label={label}
    value={value ?? ''} onChange={onChange} InputLabelProps={pinnedLabel(props.type)} {...props} />;
  const select = (label, value, onChange, options, props = {}) => field(label, value,
    (event) => onChange(event.target.value), {
      select: true, disabled: !options.length, ...props, children: options,
    });
  const heading = (title) => <>
    <Typography variant="h6" className={classes.section}>{title}</Typography>
    <Divider style={{ marginBottom: 8 }} />
  </>;

  const identification = <>
    {heading(t('1. Subproject identification'))}
    <Grid container spacing={2}>
      <Grid item xs={12} md={6}>
        {select(t('Region'), place.region, choose('region'), regions.map((node) => <MenuItem key={node.id}
          value={node.id}>{node.name}</MenuItem>), {
          helperText: places.error || (!places.loading && !places.locations.length
            ? t('No registered programme households in its working PAAs yet. Register households under the programme first.')
            : ' '),
          error: !!places.error,
        })}
      </Grid>
      <Grid item xs={12} md={6}>
        {select(t('District / LGA / Island'), place.district, choose('district'), districts.map((node) => <MenuItem
          key={node.id} value={node.id}>{node.name}</MenuItem>), { helperText: ' ' })}
      </Grid>
      <Grid item xs={12} md={6}>
        {select(t('Ward'), place.ward, choose('ward'), wards.map((row) => <MenuItem key={row.id} value={row.id}>
          {row.ward?.name} · {t('{count, plural, one {# household} other {# households}}', { count: row.households })}
        </MenuItem>))}
      </Grid>
      <Grid item xs={12} md={6}>
        {select(t('Village / Mtaa / Shehia'), place.village, choose('village'), [
          <MenuItem key="" value=""><em>{t('The whole ward')}</em></MenuItem>,
          ...villages.map((row) => <MenuItem key={row.id} value={row.id}>
            {row.path?.slice(-1)[0]?.name} · {t('{count, plural, one {# household} other {# households}}', { count: row.households })}
          </MenuItem>)], { disabled: !place.ward || !villages.length })}
      </Grid>
      <Grid item xs={12} md={6}>
        {select(t('Financial Year'), values.financial_year, (value) => setValues((old) => ({ ...old, financial_year: value })),
          financialYears.map((year) => <MenuItem key={year} value={year}>{year}</MenuItem>))}
      </Grid>
      <Grid item xs={12} md={6}>
        {/* only when the place lies in the working area of more than one programme */}
        {!spd && placeProgrammes.length > 1 && select(t('Programme'), programmeId, setChosenProgramme,
          programmes.filter((item) => placeProgrammes.includes(item.id)).map((item) => <MenuItem key={item.id}
            value={item.id}>{item.code} · {item.name}</MenuItem>), { helperText: t('This place is in more than one programme.') })}
      </Grid>
      <Grid item xs={12}>{field(t('Subproject Name'), values.name, set('name'), { inputProps: { maxLength: 255 } })}</Grid>
      <Grid item xs={12} md={6}>
        {select(t('Sector'), values.sector_id, (value) => setValues((old) => ({ ...old, sector_id: value })),
          (sectors || []).map((item) => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>), {
            helperText: sectors && !sectors.length
              ? t('No sectors yet: they are proposed and approved under Public Works → Sectors.') : ' ',
          })}
      </Grid>
      <Grid item xs={12}>{field(t('Description'), values.description, set('description'), { multiline: true, rows: 2 })}</Grid>
      <Grid item xs={12} md={6}>
        {field(t('Start date'), values.start_date, set('start_date'), {
          type: 'date', inputProps: { min: programme?.start_date, max: programme?.end_date },
        })}
      </Grid>
      <Grid item xs={12} md={6}>
        {field(t('End date'), values.end_date, set('end_date'), {
          type: 'date', inputProps: { min: values.start_date || programme?.start_date, max: programme?.end_date },
        })}
      </Grid>
      {sectorFields.map((item) => <Grid item xs={12} md={4} key={item.key}>
        {field(`${item.label}${item.unit ? ` (${item.unit})` : ''}${item.required ? ' *' : ''}`, details[item.key],
          (event) => setDetails((old) => ({ ...old, [item.key]: event.target.value })), {
            type: item.type === 'text' ? 'text' : item.type,
            inputProps: item.type === 'number' ? { min: 0, step: 'any' } : undefined,
            helperText: item.output ? t('Planned output: progress is reported against it') : ' ',
          })}
      </Grid>)}
    </Grid>
    {programme && <Typography variant="caption" color="textSecondary">
      {t('Dates must fall within the programme: {start} – {end}.', { start: formatDate(programme.start_date), end: formatDate(programme.end_date) })}
    </Typography>}
  </>;

  const number = (value, onChange, label, props = {}) => <TextField fullWidth margin="dense" className={classes.number}
    value={value} onChange={onChange} inputProps={{ 'aria-label': label, inputMode: 'decimal', ...props }} />;

  const beneficiaries = <>
    {heading(t('2. Population and beneficiary details'))}
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell />
          <TableCell>{t('Men')}</TableCell>
          <TableCell>{t('Women')}</TableCell>
          <TableCell align="right">{t('Total')}</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {PEOPLE.map(([key, label]) => <TableRow key={key}>
          <TableCell>{t(label)}</TableCell>
          {['men', 'women'].map((sex) => <TableCell key={sex}>
            {number(sheet.people[key][sex], setPeople(key, sex), `${t(label)} · ${t(sex === 'men' ? 'Men' : 'Women')}`,
              { inputMode: 'numeric' })}
          </TableCell>)}
          <TableCell align="right" className={classes.total}>
            {(count(sheet.people[key].men) + count(sheet.people[key].women)).toLocaleString()}
          </TableCell>
        </TableRow>)}
      </TableBody>
    </Table>
  </>;

  const contributions = <>
    {heading(t('3. Contributions / cost breakdown'))}
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell />
          <TableCell colSpan={2}>TASAF</TableCell>
          <TableCell />
        </TableRow>
        <TableRow>
          <TableCell>{t('Costing item')}</TableCell>
          <TableCell>{t('Tools')}</TableCell>
          <TableCell>{t('Labour')}</TableCell>
          <TableCell>{t('Community')}</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {COSTING_ITEMS.map(([key, label]) => <TableRow key={key}>
          <TableCell>{t(label)}</TableCell>
          {COST_COLUMNS.map((column) => <TableCell key={column}>
            {number(sheet.contributions.items[key][column], setCost(key, column), `${t(label)} · ${t(column === 'tools'
              ? 'Tools' : column === 'labour' ? 'Labour' : 'Community')}`)}
          </TableCell>)}
        </TableRow>)}
      </TableBody>
    </Table>
    <Grid container spacing={2} style={{ marginTop: 8 }}>
      <Grid item xs={12} md={6}>{field(t('TASAF Contribution'), formatMoney(totals.tasaf), undefined, { disabled: true })}</Grid>
      <Grid item xs={12} md={6}>
        {field(t('Community Contribution'), formatMoney(totals.community), undefined, { disabled: true })}
      </Grid>
      <Grid item xs={12} md={6}>
        {field(t('LGA Contribution'), sheet.contributions.lga, (event) => {
          const { value } = event.target;
          setSheet((old) => ({ ...old, contributions: { ...old.contributions, lga: value } }));
        }, { inputProps: { inputMode: 'decimal' } })}
      </Grid>
      <Grid item xs={12} md={6}>
        {field(t('Total Contribution'), formatMoney(totals.total), undefined, {
          disabled: true,
          helperText: legacyBudget ? t('Budget until a breakdown is entered: {budget}', { budget: formatMoney(spd.budget) })
            : t('The subproject budget'),
        })}
      </Grid>
    </Grid>
  </>;

  const approval = <>
    {heading(t('4. Appraisal and approval'))}
    <Grid container spacing={2}>
      {APPRAISAL_DATES.map(([key, label]) => <Grid item xs={12} md={6} key={key}>
        {field(t(label), sheet.appraisal[key], setAppraisal(key), {
          type: 'date', inputProps: key === 'cmc_training_end' ? { min: sheet.appraisal.cmc_training_start } : undefined,
        })}
      </Grid>)}
    </Grid>
  </>;

  const assets = <>
    {heading(t('5. Assets planned / created'))}
    <Grid container justifyContent="flex-end">
      <Button color="primary" startIcon={<Add />} disabled={!sectorAssets.length}
        onClick={() => setSheet((old) => ({ ...old, assets: [...old.assets, { name: '', planned: '', created: '' }] }))}>
        {t('Add row')}
      </Button>
    </Grid>
    {!sectorAssets.length && <Typography variant="body2" color="textSecondary">
      {values.sector_id ? t('This sector has no assets listed yet: they are proposed under Public Works → Sectors.')
        : t('Choose the sector first: its assets are listed here.')}
    </Typography>}
    {!!sheet.assets.length && <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>{t('Asset name')}</TableCell>
          <TableCell>{t('Planned')}</TableCell>
          <TableCell>{t('Created')}</TableCell>
          <TableCell align="right">{t('Actions')}</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {sheet.assets.map((row, index) => {
          // an asset the subproject already lists stays choosable after the sector's list changes
          const options = [...sectorAssets, ...(row.name && !sectorAssets.some((item) => item.name.toLowerCase()
            === row.name.toLowerCase()) ? [{ name: row.name, unit: row.unit }] : [])];
          const unit = options.find((item) => item.name.toLowerCase() === row.name.toLowerCase())?.unit || '';
          const quantity = (label) => (unit ? `${t(label)} (${unit === 'number' ? t('number') : unit})` : t(label));
          // eslint-disable-next-line react/no-array-index-key
          return <TableRow key={index}>
            <TableCell style={{ minWidth: 200 }}>
              <TextField fullWidth select margin="dense" value={row.name} onChange={setAsset(index, 'name')}
                label={t('Select asset')}>
                {options.map((item) => <MenuItem key={item.name} value={item.name}>
                  {item.unit ? `${item.name} · ${item.unit === 'number' ? t('number') : item.unit}` : item.name}
                </MenuItem>)}
              </TextField>
            </TableCell>
            <TableCell>{field(quantity('Planned'), row.planned, setAsset(index, 'planned'), {
              inputProps: { inputMode: 'decimal' },
            })}</TableCell>
            <TableCell>{field(quantity('Created'), row.created, setAsset(index, 'created'), {
              inputProps: { inputMode: 'decimal' },
            })}</TableCell>
            <TableCell align="right">
              <Button color="primary" onClick={() => setSheet((old) => ({
                ...old, assets: old.assets.filter((_, at) => at !== index),
              }))}>{t('Remove')}</Button>
            </TableCell>
          </TableRow>;
        })}
      </TableBody>
    </Table>}
  </>;

  const attachments = <>
    {heading(t('6. Attachments'))}
    <Typography variant="subtitle2">{t('Suggested supporting documents')}</Typography>
    <Typography variant="body2" color="textSecondary" gutterBottom>
      {t('Attach the documents that apply to this subproject.')}
    </Typography>
    <Grid container spacing={2}>
      {ATTACHMENTS.map(([key, label, hint, kind], index) => <Grid item xs={12} md={6} key={key}>
        <Paper variant="outlined" className={classes.card}>
          <Typography variant="subtitle1">{`${index + 1}. ${t(label)}`}</Typography>
          <Typography variant="body2" color="textSecondary">{t(hint)}</Typography>
          <Typography variant="body2" className={classes.types} gutterBottom>{kind.types}</Typography>
          {kept(key).map((file) => <div key={file.id} className={classes.file}>
            <AttachFile fontSize="small" color="action" />
            <a href={file.url} target="_blank" rel="noopener noreferrer">{file.file_name}</a>
            <Tooltip title={t('Remove')}>
              <IconButton size="small" aria-label={t('Remove {name}', { name: file.file_name })}
                onClick={() => setRemoved((old) => [...old, file.id])}><Close fontSize="small" /></IconButton>
            </Tooltip>
          </div>)}
          {(files[key] || []).map((file, at) => <div key={`${file.name}-${file.size}`} className={classes.file}>
            <AttachFile fontSize="small" color="primary" />
            <span>{file.name}</span>
            <Tooltip title={t('Remove')}>
              <IconButton size="small" aria-label={t('Remove {name}', { name: file.name })}
                onClick={() => setFiles((old) => ({ ...old, [key]: old[key].filter((_, i) => i !== at) }))}>
                <Close fontSize="small" />
              </IconButton>
            </Tooltip>
          </div>)}
          <Button component="label" size="small" color="primary" startIcon={<Add />} style={{ marginTop: 4 }}>
            {t('Choose files')}
            <input type="file" hidden multiple accept={kind.accept} onChange={(event) => {
              const chosen = Array.from(event.target.files || []);
              // eslint-disable-next-line no-param-reassign
              event.target.value = '';
              setFiles((old) => ({ ...old, [key]: [...(old[key] || []), ...chosen] }));
            }} />
          </Button>
        </Paper>
      </Grid>)}
    </Grid>
    <Typography variant="body2" color="textSecondary" style={{ marginTop: 8 }}>
      {t('Maximum size: 5 MB per file.')}
    </Typography>
  </>;

  const pages = [identification, beneficiaries, contributions, approval, assets, attachments];

  // a long form: only Cancel (or Escape) closes it, so a stray click outside does not lose what was entered
  return <Dialog open={open} fullWidth maxWidth="lg" PaperProps={{ style: { minHeight: '85vh' } }}
    onClose={(event, reason) => { if (!busy && reason !== 'backdropClick') onClose(); }}>
    <DialogTitle>
      {spd ? t('Edit {name}', { name: spd.name }) : t('Subproject data sheet (SPDS)')}
      <Typography variant="body2" color="textSecondary">
        {t("A subproject sits in a ward or village inside one of the programme's working PAAs. Its participants are chosen later from the programme's registered households there. It is reviewed first.")}
      </Typography>
      {spd && <Typography variant="body2" style={{ color: '#e65100' }}>
        {t('Saving sends it back to review: any approval it already had no longer stands.')}
      </Typography>}
    </DialogTitle>
    <DialogContent>
      <Stepper nonLinear alternativeLabel activeStep={step} className={classes.stepper}>
        {STEPS.map((label, index) => <Step key={label} completed={index < step && !problems[index]}>
          <StepButton onClick={() => setStep(index)} disabled={firstProblem !== -1 && index > firstProblem}>
            {t(label)}
          </StepButton>
        </Step>)}
      </Stepper>
      {pages[step]}
      {problems[step] && <Typography variant="body2" color="textSecondary" style={{ marginTop: 12 }}>{problems[step]}</Typography>}
      {error && <Typography role="alert" color="error" style={{ marginTop: 8 }}>{error}</Typography>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose} disabled={busy}>{t('Cancel')}</Button>
      <div style={{ flex: 1 }} />
      <Button variant="outlined" disabled={busy || step === 0} onClick={() => setStep(step - 1)}>{t('Previous')}</Button>
      {last
        ? <Button color="primary" variant="contained" disabled={busy || firstProblem !== -1} onClick={submit}>
          {busy ? t('Saving…') : spd ? t('Save and send to review') : t('Submit SPDS')}
        </Button>
        : <Button color="primary" variant="contained" disabled={!!problems[step]} onClick={() => setStep(step + 1)}>
          {t('Next')}
        </Button>}
    </DialogActions>
  </Dialog>;
}
