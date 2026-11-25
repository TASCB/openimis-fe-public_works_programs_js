/* eslint-disable camelcase */
import React, {
  createContext, useContext, useEffect, useState,
} from 'react';
import {
  Grid, IconButton, LinearProgress, MenuItem, Paper, Tab, Tabs, TextField, Tooltip, Typography,
} from '@material-ui/core';
import { OpenInNew } from '@material-ui/icons';
import {
  Helmet, Searcher, historyPush, useHistory, useModulesManager,
} from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import PayrollPeriods from '../components/PayrollPeriods';
import {
  StatusChip, formatMoney, formatMonth, pwpMessage, useStyles, useT,
} from '../components/pwpUi';
import { MODULE_NAME, ROUTE_REF_MUSTER_ROLL } from '../constants';

/*
 * Attendance & payroll: every muster roll in the user's area, newest month first, with how far its days are
 * recorded, what it comes to and whether it is in a payroll. Opening one leads to its daily attendance, review and
 * payroll. Muster rolls are created from their subproject.
 */

const MUSTERS = `query PwpMusters($programme: UUID, $status: String, $period: String, $search: String, $first: Int, $offset: Int) {
  pwpMusters(programmeId: $programme, status: $status, period: $period, search: $search, first: $first, offset: $offset)
}`;

const STAGES = [
  ['', 'All statuses'],
  ['DRAFT', 'Recording attendance'],
  ['RETURNED', 'Returned for correction'],
  ['IN_REVIEW', 'Under review'],
  ['AWAITING_PAYROLL', 'Approved, payroll not generated'],
  ['PAYROLL', 'In a payroll'],
];

const ProgrammesContext = createContext([]);

function MusterFilter({ filters, onChangeFilters }) {
  const classes = useStyles();
  const t = useT();
  const programmes = useContext(ProgrammesContext);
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
      <TextField fullWidth select label={t('Status')} value={value('status')} onChange={change('status')}
        InputLabelProps={{ shrink: true }} SelectProps={{ displayEmpty: true }}>
        {STAGES.map(([key, label]) => <MenuItem key={key} value={key}>{t(label)}</MenuItem>)}
      </TextField>
    </Grid>
    <Grid item xs={12} md={2} className={classes.item}>
      <TextField fullWidth type="month" label={t('Month')} value={value('period')} onChange={change('period')}
        InputLabelProps={{ shrink: true }} />
    </Grid>
    <Grid item xs={12} md={4} className={classes.item}>
      <TextField fullWidth label={t('Search subproject or village')} value={searchText}
        onChange={(event) => setSearchText(event.target.value)} InputLabelProps={{ shrink: true }} />
    </Grid>
  </Grid>;
}

export default function MusterRollsPage() {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_MUSTERS');
  const modulesManager = useModulesManager();
  const history = useHistory();
  const [state, setState] = useState({
    fetching: false, fetched: false, error: null, musters: [], total: 0, programmes: [],
  });
  const open = (id) => historyPush(modulesManager, history, ROUTE_REF_MUSTER_ROLL, [id]);
  // opened from the hub with ?status=…: start filtered on it
  const [initial] = useState(() => new URLSearchParams(window.location.search).get('status'));
  const [tab, setTab] = useState(() => (new URLSearchParams(window.location.search).get('tab') === 'payrolls'
    ? 'payrolls' : 'musters'));

  const fetch = ({ filters = {}, page = 0, pageSize = 25 }) => {
    const value = (id) => filters[id]?.value || null;
    setState((old) => ({ ...old, fetching: true, error: null }));
    request(MUSTERS, {
      programme: value('programme'), status: value('status'), period: value('period'), search: value('search'),
      first: pageSize, offset: page * pageSize,
    }).then((data) => {
      const result = data?.pwpMusters || {};
      setState({
        fetching: false, fetched: true, error: null, musters: result.musters || [], total: result.total_count || 0,
        programmes: result.programmes || [],
      });
    }).catch((failure) => setState((old) => ({
      ...old, fetching: false, fetched: true, error: pwpMessage(failure.message), musters: [], total: 0,
    })));
  };

  const status = (muster) => {
    if (muster.payroll) return <StatusChip status="APPROVED" label={t('In a payroll')} />;
    if (muster.status === 'DRAFT') return <StatusChip status="DRAFT" label={t('Recording attendance')} />;
    return <StatusChip status={muster.status} />;
  };

  return <div className={classes.page}>
    <Helmet title={t('Attendance & payroll')} />
    <Paper className={classes.paper}>
      <Tabs value={tab} onChange={(_, next) => setTab(next)} indicatorColor="primary" textColor="primary">
        <Tab value="musters" label={t('Muster rolls')} />
        <Tab value="payrolls" label={t('Payrolls')} />
      </Tabs>
    </Paper>
    {tab === 'payrolls' && <Paper className={classes.paper}>
      <div className={classes.body}><PayrollPeriods request={request} openMuster={open} /></div>
    </Paper>}
    {tab === 'musters' && <>
    <ProgrammesContext.Provider value={state.programmes}>
      <Searcher
        module={MODULE_NAME}
        FilterPane={MusterFilter}
        defaultFilters={initial ? { status: { value: initial, filter: initial } } : undefined}
        filtersToQueryParams={(searcherState) => searcherState}
        fetch={fetch}
        items={state.musters}
        itemsPageInfo={{ totalCount: state.total }}
        fetchingItems={state.fetching}
        fetchedItems={state.fetched}
        errorItems={state.error}
        tableTitle={t('{count, plural, one {# muster roll} other {# muster rolls}}', { count: state.total })}
        headers={() => ['musterRolls.subproject', 'musterRolls.month', 'musterRolls.status', 'musterRolls.days',
          'musterRolls.present', 'musterRolls.amount', 'emptyLabel']}
        itemFormatters={() => [
          (muster) => <>
            <Typography variant="body2" style={{ fontWeight: 600 }}>{muster.spd.name}</Typography>
            <Typography variant="caption" color="textSecondary">
              {muster.programme.code} · {muster.spd.place.slice(0, 2).join(', ')}
            </Typography>
          </>,
          (muster) => <>
            {formatMonth(muster.year, muster.month)}
            {muster.programme_month && <Typography variant="caption" color="textSecondary" display="block">
              {t('Month {number}', { number: muster.programme_month })}
            </Typography>}
          </>,
          status,
          (muster) => <div style={{ minWidth: 120 }}>
            <Typography variant="body2">{t('{done} of {total}', { done: muster.days_completed, total: muster.maximum_days })}</Typography>
            <LinearProgress variant="determinate" value={(100 * muster.days_completed) / muster.maximum_days} />
          </div>,
          (muster) => muster.present.toLocaleString(),
          (muster) => `TZS ${formatMoney(muster.amount)}`,
          (muster) => <Tooltip title={t('Open muster roll')}><IconButton onClick={() => open(muster.id)}><OpenInNew /></IconButton></Tooltip>,
        ]}
        rowsPerPageOptions={[10, 25, 50, 100]}
        defaultPageSize={25}
        rowIdentifier={(muster) => muster.id}
        onDoubleClick={(muster) => open(muster.id)}
      />
    </ProgrammesContext.Provider>
    <Typography variant="caption" color="textSecondary" style={{ display: 'block', margin: '0 16px' }}>
      {t("Muster rolls are created on their subproject's Muster rolls tab, once its participant list is approved.")}
    </Typography>
    </>}
  </div>;
}
