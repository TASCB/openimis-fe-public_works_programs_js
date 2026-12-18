/* eslint-disable camelcase */
import React, { useEffect, useRef, useState } from 'react';
import {
  Button, CircularProgress, Grid, MenuItem, Tab, Table, TableBody, TableCell, TableHead, TablePagination, TableRow,
  Tabs, TextField, Typography,
} from '@material-ui/core';
import { Group } from '@material-ui/icons';
import {
  Helmet, historyPush, useHistory, useModulesManager,
} from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  EmptyState, SearchCriteria, Section, StatusChip, formatDate, pwpMessage, useStyles, useT,
} from '../components/pwpUi';
import { ROUTE_REF_SUBPROJECT } from '../constants';

/*
 * Community Management Committees (SRS FR 3.1.5): every subproject's committee in the user's area, with its status
 * and the review step it waits for, and the approved subprojects that still have none. A committee is registered,
 * edited and reviewed on its subproject's "Committee & LSPs" tab, which each row opens.
 */

const CMCS = `query PwpCmcs($programme: UUID, $location: Int, $status: String, $search: String, $first: Int, $offset: Int) {
  pwpCmcs(programmeId: $programme, locationId: $location, status: $status, search: $search, first: $first, offset: $offset)
}`;
const PROGRAMMES = `query PwpSpdProgrammes { pwpSpds(first: 1, offset: 0) }`;
const CHILDREN = `query PwpLocationChildren($parent: Int) { pwpLocationChildren(parentId: $parent) }`;

const FILTERS = [
  ['', 'All committees'],
  ['NONE', 'No committee yet'],
  ['DRAFT', 'Draft'],
  ['IN_REVIEW', 'Under review'],
  ['RETURNED', 'Returned for correction'],
  ['APPROVED', 'Approved'],
];
const PAGE_SIZES = [10, 25, 50, 100];

/** Region → district → ward, each optional; the deepest one chosen filters the list. */
function PlaceFilter({ request, onChange }) {
  const t = useT();
  const [levels, setLevels] = useState([{ options: [], value: '' }]);
  const load = (parent, depth) => request(CHILDREN, { parent }).then((data) => {
    const options = data?.pwpLocationChildren?.locations || [];
    setLevels((old) => [...old.slice(0, depth), { options, value: '' }]);
  }).catch(() => {});
  useEffect(() => { load(null, 0); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (depth, value) => {
    const next = levels.slice(0, depth + 1).map((level, at) => (at === depth ? { ...level, value } : level));
    setLevels(next);
    const chosen = [...next].reverse().find((level) => level.value);
    onChange(chosen ? Number(chosen.value) : null);
    if (value && depth < 2) load(Number(value), depth + 1);
  };
  return levels.filter((level) => level.options.length).map((level, depth) => <Grid item xs={12} md={2} key={depth}>
    <TextField fullWidth select label={t(level.options[0]?.type_label || 'Location')} value={level.value}
      InputLabelProps={{ shrink: true }} SelectProps={{ displayEmpty: true }}
      onChange={(event) => choose(depth, event.target.value)}>
      <MenuItem value="">{t('All')}</MenuItem>
      {level.options.map((option) => <MenuItem key={option.id} value={option.id}>{option.name}</MenuItem>)}
    </TextField>
  </Grid>);
}

export default function CommitteesPage() {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_CMCS');
  const modulesManager = useModulesManager();
  const history = useHistory();
  // opened from the hub with ?status=…: start filtered on it
  const [status, setStatus] = useState(() => new URLSearchParams(window.location.search).get('status') || '');
  const [programme, setProgramme] = useState('');
  const [programmes, setProgrammes] = useState([]);
  const [location, setLocation] = useState(null);
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [state, setState] = useState({
    loading: true, error: '', rows: [], total: 0, counts: {},
  });
  const latest = useRef(0);
  const [reload, setReload] = useState(0);
  const [placeKey, setPlaceKey] = useState(0);
  const reset = () => {
    setProgramme(''); setLocation(null); setSearchText(''); setSearch(''); setStatus(''); setPlaceKey((n) => n + 1);
  };

  useEffect(() => {
    request(PROGRAMMES).then((data) => setProgrammes(data?.pwpSpds?.programmes || [])).catch(() => {});
  }, [request]);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 400);
    return () => clearTimeout(timer);
  }, [searchText]);
  useEffect(() => setPage(0), [status, programme, location, search]);
  useEffect(() => {
    const call = ++latest.current;
    setState((old) => ({ ...old, loading: true, error: '' }));
    request(CMCS, {
      programme: programme || null, location, status: status || null, search: search || null,
      first: pageSize, offset: page * pageSize,
    }).then((data) => {
      if (call !== latest.current) return;
      const result = data?.pwpCmcs || {};
      setState({
        loading: false, error: '', rows: result.cmcs || [], total: result.total_count || 0, counts: result.counts || {},
      });
    }).catch((failure) => call === latest.current && setState({
      loading: false, error: pwpMessage(failure.message), rows: [], total: 0, counts: {},
    }));
  }, [request, programme, location, status, search, page, pageSize, reload]);

  const open = (spdId) => historyPush(modulesManager, history, ROUTE_REF_SUBPROJECT, [`${spdId}?tab=staff`]);
  const counted = (key) => {
    if (key === '') return Object.entries(state.counts).filter(([name]) => name !== 'NONE').reduce((sum, [, n]) => sum + n, 0);
    return state.counts[key] || 0;
  };
  const waiting = (row) => {
    if (row.status === 'NONE') return t('A committee to register');
    if (row.status === 'IN_REVIEW') {
      return row.review?.current ? t('Awaiting {step}', { step: row.review.current.label }) : t('Under review');
    }
    if (row.status === 'DRAFT') return t('To be sent for review');
    if (row.status === 'RETURNED') return t('To be corrected and sent again');
    return t('Its members are recorded on muster rolls');
  };

  return <div className={classes.page}>
    <Helmet title={t('Committees (CMC)')} />
    <SearchCriteria onSearch={() => setReload((n) => n + 1)} onReset={reset}>
      <Grid item xs={12} md={3}>
        <TextField fullWidth select label={t('Programme')} value={programme} InputLabelProps={{ shrink: true }}
          SelectProps={{ displayEmpty: true }} onChange={(event) => setProgramme(event.target.value)}>
          <MenuItem value="">{t('All programmes')}</MenuItem>
          {programmes.map((item) => <MenuItem key={item.id} value={item.id}>{item.code} · {item.name}</MenuItem>)}
        </TextField>
      </Grid>
      <PlaceFilter key={placeKey} request={request} onChange={setLocation} />
      <Grid item xs={12} md={3}>
        <TextField fullWidth label={t('Search committee or subproject')} value={searchText}
          onChange={(event) => setSearchText(event.target.value)} />
      </Grid>
    </SearchCriteria>
    <Section title={t('Committees (CMC)')}
      subtitle={t("Each approved subproject has a Community Management Committee. It is registered on the subproject's Committee & LSPs tab, reviewed by PAA then TMU, and once approved its members are recorded on muster rolls and paid.")}>
      <Tabs value={status || 'ALL'} variant="scrollable" scrollButtons="auto" indicatorColor="primary" textColor="primary"
        aria-label={t('Committee status')} style={{ borderBottom: '1px solid rgba(0,0,0,0.12)', marginBottom: 16 }}
        onChange={(_, next) => setStatus(next === 'ALL' ? '' : next)}>
        {FILTERS.map(([key, label]) => <Tab key={key || 'ALL'} value={key || 'ALL'} style={{ textTransform: 'none', minWidth: 120 }}
          label={`${t(label)} (${counted(key).toLocaleString()})`} />)}
      </Tabs>
      {state.error && <Typography role="alert" color="error">{state.error}</Typography>}
      {!state.loading && !state.error && !state.rows.length && <EmptyState icon={Group}
        title={status === 'NONE' ? t('Every approved subproject has a committee') : t('No committee found')}>
        {status === 'NONE' ? '' : t('Committees are registered on an approved subproject\'s Committee & LSPs tab.')}
      </EmptyState>}
      {(state.loading || !!state.rows.length) && <div style={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead><TableRow>
            <TableCell>{t('Committee')}</TableCell><TableCell>{t('Subproject')}</TableCell>
            <TableCell>{t('Location')}</TableCell><TableCell align="right">{t('Members')}</TableCell>
            <TableCell>{t('Status')}</TableCell><TableCell>{t('Next')}</TableCell><TableCell />
          </TableRow></TableHead>
          <TableBody>
            {state.loading && !state.rows.length && <TableRow><TableCell colSpan={7} align="center">
              <CircularProgress size={24} />
            </TableCell></TableRow>}
            {state.rows.map((row) => <TableRow key={row.id || row.spd.id} hover style={{ opacity: state.loading ? 0.6 : 1 }}>
              <TableCell>
                {row.name
                  ? <Typography variant="body2" style={{ fontWeight: 600 }}>{row.name}</Typography>
                  : <Typography variant="body2" color="textSecondary">{t('Not registered')}</Typography>}
                {row.formed_on && <Typography variant="caption" color="textSecondary">
                  {t('Formed {date}', { date: formatDate(row.formed_on) })}
                </Typography>}
              </TableCell>
              <TableCell>
                <Typography variant="body2">{row.spd.name}</Typography>
                <Typography variant="caption" color="textSecondary">{row.programme?.code}</Typography>
              </TableCell>
              <TableCell>
                <Typography variant="body2">{row.spd.place?.[0]}</Typography>
                <Typography variant="caption" color="textSecondary">{(row.spd.place || []).slice(1, 3).join(', ')}</Typography>
              </TableCell>
              <TableCell align="right">{row.status === 'NONE' ? '—' : row.member_count.toLocaleString()}</TableCell>
              <TableCell>
                {row.status === 'NONE' ? <StatusChip status="NONE" label={t('No committee yet')} /> : <StatusChip status={row.status} />}
              </TableCell>
              <TableCell><Typography variant="caption">{waiting(row)}</Typography></TableCell>
              <TableCell align="right">
                <Button size="small" color="primary" variant={row.status === 'NONE' ? 'outlined' : 'text'}
                  onClick={() => open(row.spd.id)}>
                  {row.status === 'NONE' ? t('Register the committee') : t('Open')}
                </Button>
              </TableCell>
            </TableRow>)}
          </TableBody>
        </Table>
      </div>}
      {!!state.total && <TablePagination component="div" count={state.total} page={page} rowsPerPage={pageSize}
        rowsPerPageOptions={PAGE_SIZES} onChangePage={(_, next) => setPage(next)}
        onChangeRowsPerPage={(event) => { setPageSize(Number(event.target.value)); setPage(0); }} />}
    </Section>
  </div>;
}
