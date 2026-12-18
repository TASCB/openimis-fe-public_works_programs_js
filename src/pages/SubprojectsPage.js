/* eslint-disable camelcase */
import React, {
  createContext, useContext, useEffect, useState,
} from 'react';
import {
  Grid, IconButton, MenuItem, TextField, Tooltip, Typography,
} from '@material-ui/core';
import { Add, OpenInNew } from '@material-ui/icons';
import {
  Helmet, Searcher, historyPush, useHistory, useModulesManager,
} from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  Notice, STEPS, StatusChip, formatPeriod, pwpMessage, useStyles, useT,
} from '../components/pwpUi';
import { MODULE_NAME, ROUTE_REF_CAPTURE_SUBPROJECT, ROUTE_REF_SUBPROJECT } from '../constants';

/*
 * Every subproject (SPD) in the user's area, with the step it has reached: subproject review, register
 * participants, participant list review, attendance. Opening one leads through those steps.
 */

const SPDS = `query PwpSpds($programme: UUID, $search: String, $status: String, $sector: UUID, $first: Int, $offset: Int) {
  pwpSpds(programmeId: $programme, search: $search, status: $status, sectorId: $sector, first: $first, offset: $offset)
  pwpSectors(includeInactive: true)
}`;

const STAGES = [
  ['', 'All stages'],
  ['IN_REVIEW', 'Subproject under review'],
  ['RETURNED', 'Returned for correction'],
  ['PARTICIPANTS', 'Registering participants'],
  ['LIST_REVIEW', 'Participant list under review'],
  ['CHANGE_REVIEW', 'Exit or replacement under review'],
  ['ATTENDANCE', 'In attendance'],
  ['IN_PROGRESS', 'Work in progress'],
  ['PHOTO_OVERDUE', 'Progress photo overdue'],
  ['UPDATE_DUE', 'Progress update due after payment'],
  ['COMPLETION_SUBMITTED', 'Completion in review'],
  ['COMPLETED', 'Completed'],
  ['NOT_COMPLETED', 'Not completed'],
];

const SUBPROJECT_WORDS = {
  IN_REVIEW: 'Subproject: under review', PAA_REVIEW: 'Subproject: awaiting PAA', TMU_REVIEW: 'Subproject: awaiting TMU',
  RETURNED: 'Subproject: returned', APPROVED: 'Subproject: approved',
};
const LIST_WORDS = {
  IN_REVIEW: 'Participant list: under review', PAA_REVIEW: 'Participant list: awaiting PAA',
  TMU_REVIEW: 'Participant list: awaiting TMU', RETURNED: 'Participant list returned', APPROVED: 'Participant list: approved',
};

/** What a subproject is waiting for, in the words of its current step. */
export function StageChip({ spd }) {
  const t = useT();
  if (spd.step === 1) return <StatusChip status={spd.status} label={t(SUBPROJECT_WORDS[spd.status] || spd.status)} />;
  if (spd.step === 2) {
    return spd.participant_status === 'RETURNED'
      ? <StatusChip status="RETURNED" label={t(LIST_WORDS.RETURNED)} />
      : <StatusChip status="DRAFT" label={t('Register participants')} />;
  }
  if (spd.step === 3) return <StatusChip status={spd.participant_status} label={t(LIST_WORDS[spd.participant_status] || spd.participant_status)} />;
  if (spd.implementation_status === 'COMPLETED') return <StatusChip status="APPROVED" label={t('Completed')} />;
  if (spd.implementation_status === 'NOT_COMPLETED') return <StatusChip status="RETURNED" label={t('Not completed')} />;
  return <StatusChip status="APPROVED" label={t(STEPS[3].short)} />;
}

const ProgrammesContext = createContext({ programmes: [], sectors: [] });

function SubprojectFilter({ filters, onChangeFilters }) {
  const classes = useStyles();
  const t = useT();
  const { programmes, sectors } = useContext(ProgrammesContext);
  const value = (id) => filters?.[id]?.value ?? '';
  const change = (id) => (event) => onChangeFilters([{ id, value: event.target.value, filter: event.target.value }]);
  const [searchText, setSearchText] = useState(value('search'));
  useEffect(() => {
    if (searchText === value('search')) return undefined;
    const timer = setTimeout(() => onChangeFilters([{ id: 'search', value: searchText, filter: searchText }]), 400);
    return () => clearTimeout(timer);
  }, [searchText]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Grid container>
    <Grid item xs={12} md={3} className={classes.item}>
      <TextField fullWidth select label={t('Programme')} value={value('programme')} onChange={change('programme')}
        InputLabelProps={{ shrink: true }} SelectProps={{ displayEmpty: true }}>
        <MenuItem value="">{t('All programmes')}</MenuItem>
        {programmes.map((programme) => <MenuItem key={programme.id} value={programme.id}>
          {programme.code} · {programme.name}
        </MenuItem>)}
      </TextField>
    </Grid>
    <Grid item xs={12} md={3} className={classes.item}>
      <TextField fullWidth select label={t('Stage')} value={value('status')} onChange={change('status')}
        InputLabelProps={{ shrink: true }} SelectProps={{ displayEmpty: true }}>
        {STAGES.map(([key, label]) => <MenuItem key={key} value={key}>{t(label)}</MenuItem>)}
      </TextField>
    </Grid>
    <Grid item xs={12} md={2} className={classes.item}>
      <TextField fullWidth select label={t('Sector')} value={value('sector')} onChange={change('sector')}
        InputLabelProps={{ shrink: true }} SelectProps={{ displayEmpty: true }}>
        <MenuItem value="">{t('All sectors')}</MenuItem>
        {sectors.map((sector) => <MenuItem key={sector.id} value={sector.id}>
          {sector.name}{sector.is_active ? '' : ` (${t('inactive')})`}
        </MenuItem>)}
      </TextField>
    </Grid>
    <Grid item xs={12} md={4} className={classes.item}>
      <TextField fullWidth label={t('Search name, sector or village')} value={searchText}
        onChange={(event) => setSearchText(event.target.value)} />
    </Grid>
  </Grid>;
}

export default function SubprojectsPage() {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_SUBPROJECTS');
  const modulesManager = useModulesManager();
  const history = useHistory();
  const [state, setState] = useState({
    fetching: false, fetched: false, error: null, spds: [], total: 0, programmes: [], permissions: {}, sectors: [],
  });
  const [programmeFilter, setProgrammeFilter] = useState('');
  const open = (id) => historyPush(modulesManager, history, ROUTE_REF_SUBPROJECT, [id]);
  // opened from the hub with ?stage=…: start filtered on it
  const [initial] = useState(() => new URLSearchParams(window.location.search).get('stage'));
  // back from capturing with ?captured=1, for someone who may capture but not open subprojects
  const [captured] = useState(() => !!new URLSearchParams(window.location.search).get('captured'));
  const listHidden = state.fetched && !state.error && !state.permissions.spd_search;

  const fetch = ({ filters = {}, page = 0, pageSize = 10 }) => {
    const value = (id) => filters[id]?.value || null;
    setProgrammeFilter(value('programme') || '');
    setState((old) => ({ ...old, fetching: true, error: null }));
    request(SPDS, {
      programme: value('programme'), status: value('status'), sector: value('sector'), search: value('search'),
      first: pageSize, offset: page * pageSize,
    }).then((data) => {
      const result = data?.pwpSpds || {};
      setState({
        fetching: false, fetched: true, error: null, spds: result.spds || [], total: result.total_count || 0,
        programmes: result.programmes || [], permissions: result.permissions || {},
        sectors: data?.pwpSectors?.sectors || [],
      });
    }).catch((failure) => setState((old) => ({
      ...old, fetching: false, fetched: true, error: pwpMessage(failure.message), spds: [], total: 0,
    })));
  };

  return <div className={classes.page}>
    <Helmet title={t('Subprojects')} />
    <Notice notice={captured ? t('The subproject was saved and sent to review.') : ''} />
    {listHidden && <Typography color="textSecondary" style={{ margin: '8px 0' }}>
      {t('You may capture subprojects. Seeing the list of subprojects needs the right to view them.')}
    </Typography>}
    <ProgrammesContext.Provider value={{ programmes: state.programmes, sectors: state.sectors }}>
    <Searcher
      module={MODULE_NAME}
      FilterPane={SubprojectFilter}
      defaultFilters={initial ? { status: { value: initial, filter: initial } } : undefined}
      filtersToQueryParams={(searcherState) => searcherState}
      fetch={fetch}
      items={state.spds}
      itemsPageInfo={{ totalCount: state.total }}
      fetchingItems={state.fetching}
      fetchedItems={state.fetched}
      errorItems={state.error}
      tableTitle={t('{count, plural, one {# subproject} other {# subprojects}}', { count: state.total })}
      headers={() => ['subprojects.name', 'subprojects.programme', 'subprojects.location', 'subprojects.period',
        'subprojects.stage', 'subprojects.participants', 'subprojects.musters', 'emptyLabel']}
      itemFormatters={() => [
        (spd) => <>
          <Typography variant="body2" style={{ fontWeight: 600 }}>{spd.name}</Typography>
          <Typography variant="caption" color="textSecondary">{spd.sector}</Typography>
        </>,
        (spd) => `${spd.programme.code} · ${spd.programme.name}`,
        (spd) => <>
          <Typography variant="body2">{spd.place[0]}</Typography>
          <Typography variant="caption" color="textSecondary">{spd.place.slice(1, 3).join(', ')}</Typography>
        </>,
        (spd) => formatPeriod(spd.start_date, spd.end_date),
        (spd) => <StageChip spd={spd} />,
        (spd) => (spd.participant_status ? (spd.participants ?? 0).toLocaleString() : '—'),
        (spd) => (spd.musters ? spd.musters.toLocaleString() : '—'),
        (spd) => <Tooltip title={t('Open subproject')}><IconButton onClick={() => open(spd.id)}><OpenInNew /></IconButton></Tooltip>,
      ]}
      rowsPerPageOptions={[10, 25, 50, 100]}
      defaultPageSize={25}
      rowIdentifier={(spd) => spd.id}
      onDoubleClick={(spd) => open(spd.id)}
      enableActionButtons
      searcherActionsPosition="header-right"
      searcherActions={[{
        label: t('Capture subproject'), icon: <Add />, authorized: !!state.permissions.spd_capture,
        onClick: () => historyPush(modulesManager, history, ROUTE_REF_CAPTURE_SUBPROJECT,
          programmeFilter ? [`?programme=${programmeFilter}`] : undefined),
      }]}
    />
    </ProgrammesContext.Provider>
  </div>;
}
