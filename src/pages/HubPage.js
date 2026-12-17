/* eslint-disable camelcase */
import React, { useEffect, useState } from 'react';
import {
  Button, Chip, CircularProgress, Grid, List, ListItem, ListItemSecondaryAction, ListItemText, Paper, Typography,
} from '@material-ui/core';
import { ChevronRight, DoneAll } from '@material-ui/icons';
import { Helmet, useHistory } from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  EmptyState, Section, formatMonth, pwpMessage, useStyles, useT,
} from '../components/pwpUi';
import {
  ROUTE_COMMITTEES, ROUTE_MUSTER_ROLLS, ROUTE_PAYROLLS, ROUTE_PROGRAMME_LOCATIONS, ROUTE_SECTORS, ROUTE_SUBPROJECTS,
} from '../constants';

/*
 * The Public Works hub, where the menu opens: what waits for the signed-in user (reviews their rights allow,
 * returned work, programmes missing settings, proposals to check), then where subprojects and muster rolls stand.
 * Every count opens the list it counts, already filtered.
 */

const HUB = `query PwpHub { pwpHub }`;
const PAGES = {
  subprojects: (filter) => `/${ROUTE_SUBPROJECTS}${filter ? `?stage=${filter}` : ''}`,
  musterRolls: (filter) => `/${ROUTE_MUSTER_ROLLS}${filter ? `?status=${filter}` : ''}`,
  payrolls: () => `/${ROUTE_PAYROLLS}`,
  committees: (filter) => `/${ROUTE_COMMITTEES}${filter ? `?status=${filter}` : ''}`,
  settings: () => '/publicWorksPrograms/settings',
  sectors: (filter) => `/${ROUTE_SECTORS}${filter ? `?tab=${filter}` : ''}`,
  programmeLocations: () => `/${ROUTE_PROGRAMME_LOCATIONS}`,
};

function StageList({ rows, open }) {
  const t = useT();
  return <List dense disablePadding>
    {rows.map(([label, count, link]) => <ListItem key={label} button disabled={!count} onClick={() => open(link)}
      style={{ borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
      <ListItemText primary={t(label)} />
      <ListItemSecondaryAction style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <Typography variant="subtitle1" style={{ fontWeight: 600, minWidth: 32, textAlign: 'right' }}>{count.toLocaleString()}</Typography>
      </ListItemSecondaryAction>
    </ListItem>)}
  </List>;
}

function Figure({ label, value }) {
  const t = useT();
  return <Grid item xs={12} sm={4}>
    <Paper variant="outlined" style={{ padding: 16, height: '100%' }}>
      <Typography variant="h5" style={{ fontWeight: 600 }}>{value.toLocaleString()}</Typography>
      <Typography variant="body2" color="textSecondary">{t(label)}</Typography>
    </Paper>
  </Grid>;
}

export default function HubPage() {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_HUB');
  const history = useHistory();
  const [hub, setHub] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    request(HUB).then((data) => setHub(data?.pwpHub || null)).catch((failure) => setError(pwpMessage(failure.message)));
  }, [request]);
  const open = (link) => history.push(PAGES[link.page](link.filter));

  return <div className={classes.page}>
    <Helmet title={t('Public Works hub')} />
    <Section title={t('Public Works hub')} subtitle={t('What needs your attention, and where the work stands in your area')}
      actions={hub?.rights?.capture && <Grid item>
        <Button variant="contained" color="primary" onClick={() => history.push(`/${ROUTE_SUBPROJECTS}`)}>{t('Subprojects')}</Button>
      </Grid>}>
      {error && <Typography role="alert" color="error">{error}</Typography>}
      {!hub && !error && <CircularProgress size={24} />}
      {hub && <>
        <Typography variant="subtitle1" gutterBottom>{t('Your to-do')}</Typography>
        {!hub.todo.length && <EmptyState icon={DoneAll} title={t('You are all caught up')}>
          {t('Nothing waits for you right now. Reviews, returned work and missing settings show here when they need you.')}
        </EmptyState>}
        {!!hub.todo.length && <Paper variant="outlined">
          <List disablePadding>
            {hub.todo.map((item) => <ListItem key={item.key} button onClick={() => open(item.link)}
              style={{ borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
              <Chip size="small" label={item.count.toLocaleString()} color="primary" style={{ marginRight: 12, minWidth: 36 }} />
              <ListItemText primary={t(item.label)} />
              <ChevronRight color="action" />
            </ListItem>)}
          </List>
        </Paper>}
      </>}
    </Section>
    {hub && <Grid container spacing={0}>
      <Grid item xs={12} md={6}>
        <Section title={t('Subprojects')} subtitle={t('{count} in your area', { count: hub.subprojects.total.toLocaleString() })}>
          <StageList open={open} rows={[
            ['Under review', hub.subprojects.review, { page: 'subprojects', filter: 'IN_REVIEW' }],
            ['Returned for correction', hub.subprojects.returned, { page: 'subprojects', filter: 'RETURNED' }],
            ['Registering participants', hub.subprojects.participants, { page: 'subprojects', filter: 'PARTICIPANTS' }],
            ['Participant list under review', hub.subprojects.list_review, { page: 'subprojects', filter: 'LIST_REVIEW' }],
            ['In attendance', hub.subprojects.attendance, { page: 'subprojects', filter: 'ATTENDANCE' }],
            ['Work in progress', hub.subprojects.in_progress ?? 0, { page: 'subprojects', filter: 'IN_PROGRESS' }],
            ['Completed', hub.subprojects.completed ?? 0, { page: 'subprojects', filter: 'COMPLETED' }],
            ['Not completed', hub.subprojects.not_completed ?? 0, { page: 'subprojects', filter: 'NOT_COMPLETED' }],
          ]} />
        </Section>
      </Grid>
      <Grid item xs={12} md={6}>
        <Section title={t('Muster rolls')} subtitle={t('{count} in your area', { count: hub.muster_rolls.total.toLocaleString() })}>
          <StageList open={open} rows={[
            ['Recording attendance', hub.muster_rolls.recording, { page: 'musterRolls', filter: 'DRAFT' }],
            ['Returned for correction', hub.muster_rolls.returned, { page: 'musterRolls', filter: 'RETURNED' }],
            ['Under review', hub.muster_rolls.review, { page: 'musterRolls', filter: 'IN_REVIEW' }],
            ['Approved, payroll not generated', hub.muster_rolls.awaiting_payroll, { page: 'musterRolls', filter: 'AWAITING_PAYROLL' }],
            ['In a payroll', hub.muster_rolls.in_payroll, { page: 'musterRolls', filter: 'PAYROLL' }],
          ]} />
        </Section>
      </Grid>
      <Grid item xs={12}>
        <Section title={`${t('This month')} · ${formatMonth(hub.this_month.year, hub.this_month.month)}`}>
          <Grid container spacing={2}>
            <Figure label="Participants on approved lists" value={hub.this_month.participants} />
            <Figure label="Members who worked this month" value={hub.this_month.workers} />
            <Figure label="Present days recorded this month" value={hub.this_month.present_days} />
          </Grid>
        </Section>
      </Grid>
    </Grid>}
  </div>;
}
